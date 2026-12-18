const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const mosRoot = process.env.MOS_SOURCE_ROOT;
if (!mosRoot) {
  console.error('Set MOS_SOURCE_ROOT to a MOS source checkout. Validation uses its actual manifest and external-package gates.');
  process.exit(1);
}
const contracts = path.join(path.resolve(mosRoot), 'suite-manager/backend/src/apps');
const { validateAppPackageManifest } = require(path.join(contracts, 'package-manifest.cjs'));
const { collectPackageFiles, digestAppPackage, namespacedPackageId } = require(path.join(contracts, 'package-contracts.cjs'));
const { buildSourceRecord, validateExternalCandidate } = require(path.join(contracts, 'external-source-registry.cjs'));
const { execFileSync } = require('node:child_process');
const officialPackageIds = fs.readdirSync(path.join(mosRoot, 'apps')).filter(id => fs.existsSync(path.join(mosRoot, 'apps', id, 'manifest.json')));
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
const source = { ...buildSourceRecord({repository: 'https://github.com/ThePeopleProtocol/the-arrchive'}), path: '.mos', revision };
const platformVersion = process.env.MOS_PLATFORM_VERSION || fs.readFileSync(path.join(mosRoot, 'VERSION'), 'utf8').trim();
let failures = 0;
const packages = [];
for (const entry of fs.readdirSync(path.join(root, '.mos'), {withFileTypes: true})) {
  if (!entry.isDirectory()) continue;
  const packageDir = path.join(root, '.mos', entry.name);
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(packageDir, 'manifest.json'), 'utf8'));
    const errors = validateAppPackageManifest(manifest, {packageDir});
    errors.push(...validateExternalCandidate({manifest, officialPackageIds, platformVersion, source: {...source, path: `.mos/${entry.name}`}}).errors);
    if (manifest.id !== entry.name) errors.push('Package directory must match its manifest id.');
    for (const file of collectPackageFiles(packageDir, {manifest})) {
      if (!file.relativePath.startsWith('Dockerfile')) continue;
      const dockerfile = fs.readFileSync(file.absolutePath, 'utf8');
      for (const line of dockerfile.split(/\r?\n/)) {
        if (/^\s*FROM\s/i.test(line) && !/^\s*FROM\s+\S+@sha256:[a-f0-9]{64}(?:\s+AS\s+\S+)?\s*$/i.test(line)) errors.push(`${file.relativePath} has an unpinned base image.`);
      }
    }
    if (errors.length) throw new Error(errors.join('\n  '));
    packages.push({manifest, packageId:manifest.id,namespacedPackageId:namespacedPackageId(source,manifest.id),packageDigest:digestAppPackage(packageDir),permissions:[],errors:[]});
    console.log(`${manifest.id} ${manifest.version}: valid external package (${digestAppPackage(packageDir)})`);
    if(manifest.storage?.folders?.some(folder=>folder.additionalMounts?.length))console.warn('Unreleased storage amendment: additionalMounts targets MOS 0.25.0 (#378). Schema validation does not qualify native installation or filesystem permissions.');
  } catch (error) {
    failures += 1;
    console.error(`${entry.name}:\n  ${error.message}`);
  }
}
if (fs.existsSync(path.join(root,'.mos/packs.json'))) {
  try {
    const {readPackCatalog} = require(path.join(contracts,'app-pack-manifest.cjs'));
    const {createCorePackResolver}=require(path.join(contracts,'app-pack-core-candidates.cjs'));
    const catalog=readPackCatalog(path.join(root,'.mos'),packages,platformVersion,createCorePackResolver({appsDir:path.join(mosRoot,'apps'),officialPackageIds,platformVersion}));
    for (const error of catalog.packErrors) {failures++;console.error(`pack ${error.id || 'catalog'}: ${error.message}`);}
    for (const pack of catalog.packs) console.log(`${pack.id}: valid coordinated pack (${pack.applications.length} apps, ${pack.connections.length} declared connections)`);
  } catch(error) {failures++;console.error(`Pack validation needs the private MOS app-pack implementation: ${error.message}`);}
}
if (failures) process.exitCode = 1;
