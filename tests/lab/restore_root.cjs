const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
if(process.platform!=='linux'||process.getuid()!==0)throw Error('Use the disposable Linux lab as root.');
assert(process.env.MOS_SOURCE_ROOT,'Provide the MOS checkout explicitly.');
const {createEngine}=require(path.join(process.env.MOS_SOURCE_ROOT,'system-agents/backup/engines/engine.cjs'));
const root=fs.mkdtempSync('/var/tmp/project-restore-root-');
const source=path.join(root,'config [one]'),target=path.join(root,'restored');
async function main(){
  fs.chmodSync(root,0o755);fs.mkdirSync(source);fs.writeFileSync(path.join(source,'settings'),'original');
  fs.chownSync(source,12345,12345);fs.chmodSync(source,0o2770);
  execFileSync('python3',['-c',"import os,sys; os.setxattr(sys.argv[1],'user.project-proof',b'preserved')",source]);
  fs.utimesSync(source,1700000000,1700000000);
  const engine=createEngine({agentStateDir:path.join(root,'engine'),binaryDir:'/usr/local/libexec/mos'});
  const repository=await engine.openOrCreateRepository({localPath:path.join(root,'repository'),location:path.join(root,'repository')});
  const {snapshotId}=await engine.snapshotTree({repository,sourceDir:source,tags:{mosrole:'root-permission-regression'}});
  fs.mkdirSync(target);
  await engine.restoreSnapshot({repository,snapshotId,sourcePath:source,targetDir:target});
  const stat=fs.statSync(target);
  assert.equal(stat.uid,12345);assert.equal(stat.gid,12345);assert.equal(stat.mode&0o7777,0o2770);assert.equal(stat.mtimeMs,1700000000000);
  assert.equal(fs.readFileSync(path.join(target,'settings'),'utf8'),'original');
  assert.equal(execFileSync('python3',['-c',"import os,sys; print(os.getxattr(sys.argv[1],'user.project-proof').decode())",target],{encoding:'utf8'}).trim(),'preserved');
  execFileSync('setpriv',['--reuid=12345','--regid=12345','--clear-groups','sh','-c','printf saved > "$1/new-settings"','probe',target]);
  assert.equal(fs.readFileSync(path.join(target,'new-settings'),'utf8'),'saved');
  console.log('REAL_RESTIC_ROOT_OWNER_MODE_XATTR_TIMESTAMP_AND_NONROOT_WRITE_PASSED');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
