const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const stateDir='/var/lib/mos/suite-manager';
if(process.platform!=='linux'||process.getuid()!==fs.statSync(stateDir).uid)throw Error('Run as the disposable lab Suite Manager user.');
const mos=process.env.MOS_SOURCE_ROOT,root=process.env.ARRCHIVE_SOURCE_ROOT;
assert(mos&&root,'Provide both source roots explicitly.');
assert.equal(execFileSync('git',['-c','safe.directory='+root,'status','--porcelain','--','.mos/arrchive'],{cwd:root,encoding:'utf8'}).trim(),'','Commit the package before testing.');
const revision=execFileSync('git',['-c','safe.directory='+root,'rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const {createServices}=require(path.join(mos,'suite-manager/backend/src/server/services.cjs'));
const {ExternalSourceClient}=require(path.join(mos,'suite-manager/backend/src/apps/external-source-client.cjs'));
const {createCandidateDir,releaseCandidateDir}=require(path.join(mos,'suite-manager/backend/src/apps/candidate-storage.cjs'));
const services=createServices({stateDir}),apps=services.appPackages;
const client=new ExternalSourceClient({stateDir,platformVersion:fs.readFileSync(path.join(mos,'VERSION'),'utf8').trim(),officialPackageIds:fs.readdirSync(path.join(mos,'apps'))});
const packageId=process.env.ARRCHIVE_NATIVE_SINGLE_PACKAGE;
assert.match(packageId||'',/^x-[a-f0-9]{8}-arrchive$/);
function configFingerprint(instance,keys=null){
  return crypto.createHash('sha256').update(JSON.stringify(apps.configWithSecrets(instance.id).filter(row=>!keys||keys.has(row.key)).map(row=>[row.key,row.rawValue??row.value]).sort())).digest('hex');
}
apps.externalClient={
  async resolveRevision(source){assert.equal(source.repository,'https://github.com/ThePeopleProtocol/the-arrchive');return {...source,revision};},
  async downloadCandidate(source,{packageId:requested}){
    assert.equal(requested,packageId);
    const dir=createCandidateDir(stateDir,'local-update-');
    try{
      fs.cpSync(path.join(root,'.mos/arrchive'),path.join(dir,'arrchive'),{recursive:true});
      const candidate=client.readPackage({...source,kind:'external-git',catalogPath:'.mos',trust:'unverified'},{dir:path.join(dir,'arrchive'),folder:'arrchive'});
      assert.equal(candidate.namespacedPackageId,packageId);assert.deepEqual(candidate.errors,[]);
      return {...candidate,cleanup:()=>releaseCandidateDir(dir)};
    }catch(error){releaseCandidateDir(dir);throw error;}
  },
};
async function main(){
  const before=services.setup.store.getAppInstanceByPackageId(packageId);assert(before);
  const keys=new Set(apps.configWithSecrets(before.id).map(row=>row.key));
  const fingerprint=configFingerprint(before),folders=services.setup.store.getAppInstanceFolders(before.id);
  const comparison=await apps.preparePackageUpdate(packageId);
  assert.notEqual(comparison.compatibility,'unsupported');assert.equal(comparison.updateStatus,'update-available');
  console.log(JSON.stringify({mode:'unpublished local download fixture through native update transaction',from:comparison.installed.packageVersion,to:comparison.candidate.packageVersion}));
  await apps.stagePackageUpdate(packageId,{confirmationToken:comparison.confirmationToken},{...services.appUrls.publicUrlOf(packageId),homepageService:services.homepageConfig,publicUrlFor:services.appUrls.publicUrls()},stage=>console.log('NATIVE_UPDATE_STAGE '+stage));
  const after=services.setup.store.getAppInstanceByPackageId(packageId);
  assert.equal(after.id,before.id);assert.equal(after.packageVersion,comparison.candidate.packageVersion);assert.equal(after.packageDigest,comparison.candidate.packageDigest);
  assert.equal(configFingerprint(after,keys),fingerprint,'Update changed existing configuration or machine secrets');
  const fields=JSON.parse(fs.readFileSync(path.join(root,'.mos/arrchive/manifest.json'))).setup.fields;
  for(const row of apps.configWithSecrets(after.id).filter(row=>!keys.has(row.key))){const field=fields.find(field=>field.id===row.key);assert(field?.generated,'Unexpected configuration added during update');assert(row.rawValue??row.value,'New machine key was not generated');}
  for(const field of fields.filter(field=>field.generated))assert(apps.configWithSecrets(after.id).some(row=>row.key===field.id&&(row.rawValue??row.value)),'Required machine key missing after update');
  assert.deepEqual(services.setup.store.getAppInstanceFolders(after.id),folders,'Update moved or duplicated the media folder');
  console.log('NATIVE_UPDATE_AND_CONFIG_PRESERVATION_PASSED');
}
main().catch(error=>{console.error(error.code||error.message);process.exitCode=1;}).finally(()=>services.stop());
