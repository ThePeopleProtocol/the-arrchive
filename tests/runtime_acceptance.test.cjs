const assert = require('node:assert/strict');
const test = require('node:test');
const { loadTarget, recordedRevision } = require('../scripts/validate-runtime.cjs');
const manifest = require('../.mos/arrchive/manifest.json');

const target = loadTarget();

test('recorded MOS runtime independently limits services and routes to eight', {
  skip: target.revision === recordedRevision ? false : 'Boundary expectations target the recorded MOS revision',
}, async t => {
  const control = structuredClone(manifest);
  const ninthService = control.resources.services.unpackerr ?? control.resources.services.qbittorrent;
  delete control.resources.services.unpackerr;
  const route = host => ({ ...control.routes[0], host });
  control.routes.push(route('arrchive-fixture-eight'));
  const accepts = candidate => target.assertRuntimeRequest(target.project(candidate));
  const countError = {
    code: 'INVALID_APP_RUNTIME_REQUEST',
    message: 'The app runtime request must declare one to eight services and routes.',
  };

  await t.test('accepts eight services and eight routes', () => {
    const { services, routes } = accepts(control);
    assert.equal(services.length, 8);
    assert.equal(routes.length, 8);
  });
  await t.test('rejects nine services independently', () => {
    const candidate = structuredClone(control);
    candidate.resources.services['fixture-extra'] = ninthService;
    const request = target.project(candidate);
    assert.equal(request.compose.services.length, 9);
    assert.equal(request.caddy.routes.length, 8);
    assert.throws(() => target.assertRuntimeRequest(request), countError);
  });
  await t.test('rejects nine routes independently', () => {
    const candidate = structuredClone(control);
    candidate.routes.push(route('arrchive-fixture-nine'));
    const request = target.project(candidate);
    assert.equal(request.compose.services.length, 8);
    assert.equal(request.caddy.routes.length, 9);
    assert.throws(() => target.assertRuntimeRequest(request), countError);
  });
});
