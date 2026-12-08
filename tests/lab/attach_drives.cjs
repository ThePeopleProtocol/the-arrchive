const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
if(process.platform!=='linux'||process.getuid()!==0)throw Error('Use only the disposable Linux lab as root.');
const config=process.argv[2];
assert(config?.startsWith('/etc/mos-lab/'),'Use the root-owned lab fixture configuration.');
const permissions=fs.statSync(config);
assert.equal(permissions.uid,0);assert.equal(permissions.mode&0o022,0);
const files=JSON.parse(fs.readFileSync(config,'utf8'));
assert(Array.isArray(files)&&files.length>0&&files.length<=4);
const run=(file,args,timeout=30000)=>execFileSync(file,args,{encoding:'utf8',timeout,stdio:['ignore','pipe','pipe']});
async function main(){
  const deadline=Date.now()+240000;
  for(;;){
    let open=false;try{run('mountpoint',['-q','/var/lib/mos-vault']);open=true;}catch{}
    if(open&&files.every(file=>fs.existsSync(file)))break;
    if(Date.now()>deadline)throw Error('The lab vault did not open; no disk image was attached.');
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  for(const file of files){
    assert(typeof file==='string'&&path.isAbsolute(file));
    assert(fs.realpathSync(file).startsWith('/var/lib/mos-vault/'));
    const stat=fs.lstatSync(file);assert(stat.isFile());assert.equal(stat.uid,0);
    const devices=JSON.parse(run('losetup',['--json','--list'])).loopdevices;
    if(!devices.some(device=>device['back-file']===file))assert.match(run('losetup',['--find','--show',file]).trim(),/^\/dev\/loop\d+$/);
  }
  run('udevadm',['settle']);
  for(const file of files){
    const driveId=run('blkid',['-s','UUID','-o','value',file]).trim();
    assert(/^[A-Fa-f0-9-]+$/.test(driveId));
    run('systemctl',['start',`mos-storage-attach@${driveId}.service`],210000);
  }
  console.log('Lab disk images attached. MOS retains control of mounting them and app access.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
