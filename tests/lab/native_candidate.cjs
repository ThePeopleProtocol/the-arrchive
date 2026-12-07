const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const stateDir='/var/lib/mos/suite-manager';
if(process.platform!=='linux'||process.getuid()!==fs.statSync(stateDir).uid)throw Error('Run as the disposable lab Suite Manager user, which owns its state directory.');
const mos=process.env.MOS_SOURCE_ROOT;
if(!mos||!process.env.ARRCHIVE_SOURCE_ROOT)throw Error('Set MOS_SOURCE_ROOT and ARRCHIVE_SOURCE_ROOT explicitly.');
const sourceRoot=path.resolve(process.env.ARRCHIVE_SOURCE_ROOT);
if(execFileSync('git',['-c','safe.directory='+sourceRoot,'status','--porcelain','--','.mos/arrchive'],{cwd:sourceRoot,encoding:'utf8'}).trim())throw Error('Commit the package locally before staging a native candidate.');
const revision=execFileSync('git',['-c','safe.directory='+sourceRoot,'rev-parse','HEAD'],{cwd:sourceRoot,encoding:'utf8'}).trim();
const {createServices}=require(path.join(mos,'suite-manager/backend/src/server/services.cjs'));
const {ExternalSourceClient}=require(path.join(mos,'suite-manager/backend/src/apps/external-source-client.cjs'));
const {createCandidateDir,releaseCandidateDir}=require(path.join(mos,'suite-manager/backend/src/apps/candidate-storage.cjs'));
const services=createServices({stateDir});
const directory=createCandidateDir(stateDir,'local-arrchive-');
async function main(){
  fs.cpSync(path.join(sourceRoot,'.mos/arrchive'),path.join(directory,'arrchive'),{recursive:true});
  const client=new ExternalSourceClient({stateDir,platformVersion:fs.readFileSync(path.join(mos,'VERSION'),'utf8').trim(),officialPackageIds:fs.readdirSync(path.join(mos,'apps'))});
  const candidate=client.readPackage({kind:'external-git',repository:'https://github.com/ThePeopleProtocol/the-arrchive',catalogPath:'.mos',revision,trust:'unverified'}, {dir:path.join(directory,'arrchive'),folder:'arrchive'});
  if(candidate.errors.length)throw Error(candidate.errors.join('\n'));
  if(services.setup.store.getAppInstanceByPackageId(candidate.namespacedPackageId))throw Error('Uninstall the earlier lab candidate through MOS first.');
  await services.appPackages.installExternalPackage({candidate,input:{adminName:'owner@mail.lab.my-demo-domain.site'}});
  console.log(JSON.stringify({packageId:candidate.namespacedPackageId,version:candidate.manifest.version,revision,mode:'unpublished local candidate through native validation and snapshot service'}));
}
main().catch(error=>{console.error(error.code||error.message);process.exitCode=1;}).finally(()=>{releaseCandidateDir(directory);services.stop();});
