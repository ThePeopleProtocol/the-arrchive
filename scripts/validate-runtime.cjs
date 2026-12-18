const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const recordedRevision = '995b4bbf28e0d8f8b42456ec2840b8ed9eb5e2ba';

function loadTarget() {
  if (!process.env.MOS_SOURCE_ROOT) {
    throw new Error('Set MOS_SOURCE_ROOT to the checkout of the intended MOS runtime.');
  }
  const root = path.resolve(process.env.MOS_SOURCE_ROOT);
  const version = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  if (process.env.MOS_PLATFORM_VERSION && process.env.MOS_PLATFORM_VERSION !== version) {
    throw new Error(`MOS_PLATFORM_VERSION is ${process.env.MOS_PLATFORM_VERSION}, but the runtime checkout is ${version}.`);
  }
  const {
    appPublicIdentity, materializeRuntimeCaddy, materializeRuntimeCompose,
    renderDryRunProjections, runtimeHealthFor,
  } = require(path.join(root, 'suite-manager/backend/src/apps/app-package-internals.cjs'));
  const { assertRuntimeRequest } = require(path.join(root, 'system-agents/apps/agent-core.cjs'));

  function project(manifest) {
    const packageId = `x-abcdef01-${manifest.id}`;
    const configRows = manifest.setup.fields.map(field => field.generated ? {
      key: field.id,
      secret: true,
      rawValue: Buffer.alloc(field.generated.bytes, 1).toString(field.generated.encoding),
    } : { key: field.id, value: 'arrchive-fixture@example.test' });
    const folders = (manifest.storage?.folders ?? []).map(({ name }) => ({ name, driveId: 'fixture-drive' }));
    const projections = renderDryRunProjections(manifest, configRows, { folders, packageId });
    const projection = kind => projections.find(row => row.kind === kind);
    const { appHost, publicUrl } = appPublicIdentity(projections, { baseHost: 'mos.home', scheme: 'http' });
    return {
      appHost,
      awaitingAccount: true,
      caddy: materializeRuntimeCaddy(projection('caddy').content, configRows),
      compose: materializeRuntimeCompose(projection('compose').content, configRows),
      health: runtimeHealthFor(manifest, projection('health')),
      instanceId: '0d027943-c5c6-4d1c-aef7-c15fcf8c200c',
      packageDigest: `sha256:${'a'.repeat(64)}`,
      packageId,
      packageVersion: manifest.version,
      publicUrl,
      sourceRevision: 'e'.repeat(40),
    };
  }

  return { assertRuntimeRequest, project, revision, version };
}

if (require.main === module) {
  try {
    const manifest = require('../.mos/arrchive/manifest.json');
    const target = loadTarget();
    const request = target.project(manifest);
    const limits = target.revision === recordedRevision ? ' (limits: 1–8 services and 1–8 routes)' : '';
    const summary = `${manifest.id} ${manifest.version} on MOS ${target.version} at ${target.revision}: ${request.compose.services.length} services, ${request.caddy.routes.length} routes${limits}`;
    console.log(summary);
    try {
      target.assertRuntimeRequest(request);
      console.log('Runtime acceptance: passed. Native installation unverified.');
    } catch (error) {
      console.error(`Runtime acceptance: failed (${error.code || 'error'}). ${error.message}`);
      console.error('Use a package accepted by this runtime or validate against a compatible MOS checkout before staging.');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`Runtime acceptance: blocked. ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { loadTarget, recordedRevision };
