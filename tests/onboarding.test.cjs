const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createOnboarding} = require('../.mos/arrchive/onboarding.cjs');
const {authorizeAdministrator, queueAdministratorWrite} = require('../.mos/arrchive/admin-session.cjs');
const {intent, localPath, destination} = require('../.mos/arrchive/navigation.js');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arrchive-onboarding-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const read = (file, fallback) => {
    try { return JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
  };
  const write = (file, value) => fs.writeFileSync(path.join(dir, file), JSON.stringify(value));
  class SetupError extends Error {
    constructor(kind, message, statusCode) { super(message); this.statusCode = statusCode; }
  }
  const open = (save = write) => createOnboarding({read, write: save, SetupError});
  return {dir, read, write, open};
}

test('fresh setup survives reopening, repeated provisioning, reset and restoration', t => {
  const {read, write, open} = fixture(t);
  assert.equal(open().state(), null);
  assert.equal(open().initialize(), 'sources');
  write('arrchive-account.json', {userId: 'owner'});
  assert.equal(open().initialize(), 'sources');
  assert.equal(open().change('sources', 'quality'), 'quality');
  assert.equal(open().change('quality', 'sources'), 'sources');
  assert.equal(open().change('sources', 'quality'), 'quality');
  assert.equal(open().change('quality', 'complete'), 'complete');
  const snapshot = read('arrchive-onboarding.json');
  assert.deepEqual(snapshot, {version: 1, step: 'complete'});
  write('arrchive-account.json', {userId: 'new-owner'});
  write('arrchive-onboarding.json', snapshot);
  assert.equal(open().initialize(), 'complete');
});

test('an existing account migrates to complete; malformed state needs recovery', t => {
  const {dir, write, open} = fixture(t);
  write('arrchive-account.json', {});
  assert.equal(open().initialize(), 'complete');
  assert.throws(() => open().change('complete', 'sources'), {statusCode: 409});
  for (const record of [null, {version: 2, step: 'quality'}, {version: 1, step: 'bogus'}]) {
    write('arrchive-onboarding.json', record);
    assert.throws(() => open().state(), {statusCode: 503});
  }
  fs.writeFileSync(path.join(dir, 'arrchive-onboarding.json'), '{');
  assert.throws(() => open().initialize(), {statusCode: 503});
});

test('a failed write keeps the recorded step and can be retried', t => {
  const {open} = fixture(t);
  assert.throws(() => open(() => { throw Error('disk full'); }).initialize(), {statusCode: 503});
  assert.equal(open().state(), null);
  open().initialize();
  assert.throws(() => open().change('sources', 'unknown'), {statusCode: 400});
  assert.throws(() => open().change('sources', 'complete'), {statusCode: 409});
  assert.throws(() => open(() => { throw Error('disk full'); }).change('sources', 'quality'), {statusCode: 503});
  assert.equal(open().state(), 'sources');
  assert.equal(open().change('sources', 'quality'), 'quality');
  assert.equal(open().change('sources', 'quality'), 'quality');
});

test('queued writes reject viewers, expired sessions and a stale tab after completion', async t => {
  const {open} = fixture(t);
  const state = open();
  state.initialize();
  let release;
  let pending = new Promise(resolve => { release = resolve; });
  let session;
  const getSession = () => session;
  const authorize = current => authorizeAdministrator(current, async () => ({Policy: {IsAdministrator: true}}));
  const exclusive = action => {
    const result = pending.then(action);
    pending = result.catch(() => {});
    return result;
  };
  const write = (from, step) => queueAdministratorWrite({getSession, authorize, exclusive}, () => ({step: state.change(from, step)}));
  assert.deepEqual(await write('sources', 'quality'), {status: 401});
  session = {administrator: false, expires: Date.now() + 50000};
  assert.deepEqual(await write('sources', 'quality'), {status: 403});
  session.administrator = true;
  const queued = write('sources', 'quality');
  await new Promise(resolve => setImmediate(resolve));
  session.expires = 0;
  release();
  assert.deepEqual(await queued, {status: 401});
  assert.equal(state.state(), 'sources');
  session.expires = Date.now() + 50000;
  await write('sources', 'quality');
  const complete = write('quality', 'complete');
  const stale = write('quality', 'sources');
  assert.deepEqual(await complete, {status: 200, step: 'complete'});
  await assert.rejects(stale, {statusCode: 409});
});

test('initial routing keeps settings and deep links ahead of the watch redirect', () => {
  const target = intent(new URLSearchParams());
  const status = {canManage: true, configured: true, services: {jellyfin: true}, storage: true, onboarding: 'complete'};
  const defaultEntry = {target, status};
  const settings = intent(new URLSearchParams('view=settings&section=devices&tab=requests'));
  const manager = intent(new URLSearchParams('returnTo=%2Fsources%2Fsettings%2Findexers'));
  assert.equal(destination({...defaultEntry, failure: true}), 'sign-in');
  assert.equal(destination({...defaultEntry, paused: true}), 'sign-in');
  assert.equal(destination({...defaultEntry, httpStatus: 401}), 'sign-in');
  assert.equal(destination({...defaultEntry, httpStatus: 503}), 'recovery');
  assert.equal(destination({...defaultEntry, target: manager, status: {...status, storage: false}}), 'manager');
  assert.equal(destination({...defaultEntry, target: manager, status: {...status, canManage: false}}), 'viewer');
  assert.equal(destination({...defaultEntry, target: settings, status: {...status, storage: false}}), 'settings');
  assert.equal(destination({...defaultEntry, status: {...status, storage: false}}), 'recovery');
  assert.equal(destination({...defaultEntry, status: {...status, configured: false}}), 'recovery');
  assert.equal(destination({...defaultEntry, status: {...status, services: {jellyfin: false}}}), 'recovery');
  assert.equal(destination({...defaultEntry, status: {...status, onboardingError: 'read failed'}}), 'recovery');
  assert.equal(destination({...defaultEntry, status: {...status, onboarding: 'quality'}}), 'onboarding');
  assert.equal(destination(defaultEntry), 'watch');
  assert.equal(localPath(settings, 'failed'), '/?view=settings&section=devices&tab=requests&signIn=failed');
  const unsafe = intent(new URLSearchParams('returnTo=//evil.test&view=settings&section=unknown&tab=//evil.test'));
  assert.equal(localPath(unsafe), '/?view=settings');
});
