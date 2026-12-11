const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
if(process.platform!=='linux'||process.getuid()!==0)throw Error('Use the disposable Linux lab as root.');
const packageId=process.env.ARRCHIVE_NATIVE_SINGLE_PACKAGE;
assert(/^x-[a-f0-9]{8}-[a-z0-9-]+$/.test(packageId||''));
const run=(file,args)=>execFileSync(file,args,{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}).trim();
const services=['radarr','sonarr','qbittorrent','jellyfin','arrchive'];
const writers=new Set(['radarr','sonarr','qbittorrent']);
const name=id=>'mos-app-'+packageId+'-'+id;
const inspect=id=>JSON.parse(run('docker',['inspect',name(id)]))[0];
const exec=(id,script)=>run('docker',['exec',name(id),'/bin/sh','-c',script]);
const rows=services.map(id=>{
  const info=inspect(id),mount=info.Mounts.find(m=>m.Destination==='/data');
  assert(mount&&mount.Type==='bind',id+' has no native media bind');
  assert.equal(mount.RW,writers.has(id),id+' mount access');
  if(writers.has(id)){
    assert.equal(info.Config.User,'61000:61000',id+' native writer identity');
    assert.equal(exec(id,'id -u; id -g'),'61000\n61000');
    for(const volume of info.Mounts.filter(m=>m.Type==='volume')){
      assert.equal(fs.statSync(volume.Source).uid,61000,id+' configuration-volume owner');
      assert.equal(fs.statSync(volume.Source).gid,61000,id+' configuration-volume group');
    }
  }
  return {service:id,source:mount.Source,writable:mount.RW,user:info.Config.User};
});
assert.equal(new Set(rows.map(r=>r.source)).size,1,'All media mounts must use one native folder');
const mount=JSON.parse(run('findmnt',['--json','--target',rows[0].source,'--output','FSTYPE,SOURCE,TARGET'])).filesystems[0];
assert(['fuseblk','exfat','vfat','cifs','smb3'].includes(mount.fstype),'Unexpected native filesystem');
const fixture='/data/.mos-storage-proof-'+crypto.randomUUID();
let made=false;
try{
  exec('qbittorrent',`mkdir '${fixture}'`);made=true;
  exec('qbittorrent',`printf generated-permission-fixture > '${fixture}/download'; touch -t 202001020304 '${fixture}/download'; chmod 664 '${fixture}/download'`);
  for(const id of services){
    assert.equal(exec(id,`cat '${fixture}/download'`),'generated-permission-fixture');
    assert.equal(exec(id,`stat -c '%u:%g' '${fixture}/download'`),'61000:61000');
  }
  const hardlinks=mount.fstype!=='exfat'&&mount.fstype!=='vfat';
  if(hardlinks){
    exec('radarr',`ln '${fixture}/download' '${fixture}/imported'`);
    assert.equal(exec('radarr',`stat -c '%d:%i' '${fixture}/download'`),exec('jellyfin',`stat -c '%d:%i' '${fixture}/imported'`));
  }else{
    exec('radarr',`cp -p '${fixture}/download' '${fixture}/imported'`);
    assert.notEqual(exec('radarr',`stat -c '%i' '${fixture}/download'`),exec('jellyfin',`stat -c '%i' '${fixture}/imported'`));
  }
  exec('sonarr',`mv '${fixture}/imported' '${fixture}/renamed'; touch -t 202102030405 '${fixture}/renamed'; chmod 664 '${fixture}/renamed'`);
  assert.equal(exec('jellyfin',`cat '${fixture}/renamed'`),'generated-permission-fixture');
  for(const id of ['jellyfin','arrchive'])assert.throws(()=>exec(id,`touch '${fixture}/forbidden-${id}'`),id+' must remain read-only');
  console.log(JSON.stringify({filesystem:mount.fstype,device:mount.source,mounts:rows,hardlinks,visibility:true,rename:true,timestamps:true,chmod:true,readOnlyEnforced:true}));
}finally{
  if(made)exec('qbittorrent',`rm -f '${fixture}/download' '${fixture}/imported' '${fixture}/renamed' '${fixture}/forbidden-jellyfin' '${fixture}/forbidden-arrchive'; rmdir '${fixture}'`);
}
