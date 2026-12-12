const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
assert(process.platform==='linux'&&process.getuid()===0,'Use the disposable Linux lab as root.');
const packageId=process.env.ARRCHIVE_NATIVE_SINGLE_PACKAGE;
assert(/^x-[a-f0-9]{8}-arrchive$/.test(packageId||''));
const container=id=>'mos-app-'+packageId+'-'+id;
const inspect=id=>JSON.parse(execFileSync('docker',['inspect',container(id)],{encoding:'utf8'}))[0];
const player=inspect('jellyfin'),ip=Object.values(player.NetworkSettings.Networks)[0].IPAddress;
const key=JSON.parse(execFileSync('docker',['exec',container('arrchive'),'cat','/app/config/arrchive-jellyfin-key.json'],{encoding:'utf8'})).token;
async function api(route,method='GET',data){
  const response=await fetch('http://'+ip+':8096'+route,{method,headers:{'Content-Type':'application/json',Authorization:'MediaBrowser Client="Project validation", Device="Test TV", DeviceId="project-validation", Version="1", Token="'+key+'"'},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(20000)});
  assert(response.ok,'Identity fixture API returned '+response.status);
  const text=await response.text();return text?JSON.parse(text):null;
}
async function policy(id,enabled){const user=await api('/Users/'+id);await api('/Users/'+id+'/Policy','POST',{...user.Policy,IsAdministrator:enabled});}
async function input(){let value='';for await(const chunk of process.stdin){value+=chunk;assert(value.length<4096);}return JSON.parse(value);}
function journal(root){
  assert(/^\/tmp\/project-session-users-[A-Za-z0-9_-]+$/.test(root));
  const stat=fs.lstatSync(root);assert(stat.isDirectory()&&!stat.isSymbolicLink()&&stat.uid===0);
  return JSON.parse(fs.readFileSync(path.join(root,'users.json'),'utf8'));
}
async function cleanup(root){
  for(const item of journal(root)){
    const user=await api('/Users/'+item.id);assert.equal(user.Name,item.username);assert(user.Name.startsWith('project-session-'));
    await api('/Users/'+item.id,'DELETE');
  }
  fs.unlinkSync(path.join(root,'users.json'));fs.rmdirSync(root);
}
(async()=>{
  const action=process.argv[2];
  if(action==='create'){
    const root=fs.mkdtempSync('/tmp/project-session-users-'),users=[];
    const save=()=>fs.writeFileSync(path.join(root,'users.json'),JSON.stringify(users),{mode:0o600});save();
    try{
      const identities={root};
      for(const role of ['admin','viewer']){
        const username='project-session-'+role+'-'+crypto.randomUUID()+'@example.test',password=crypto.randomBytes(24).toString('base64url');
        const user=await api('/Users/New','POST',{Name:username,Password:password});users.push({id:user.Id,username});save();
        if(role==='admin')await policy(user.Id,true);
        identities[role]={username,password};
      }
      identities.keys=Object.fromEntries(['radarr','sonarr','prowlarr'].map(id=>[id,inspect(id).Config.Env.find(value=>value.startsWith('MOS_API_KEY=')).slice(12)]));
      process.stdout.write(JSON.stringify(identities));
    }catch(error){await cleanup(root);throw error;}
  }else{
    const payload=await input(),{root}=payload;const users=journal(root);
    if(action==='cleanup')await cleanup(root);
    else if(action==='pair-create')process.stdout.write(JSON.stringify(await api('/QuickConnect/Initiate','POST')));
    else if(action==='pair-authenticate'){
      assert(typeof payload.secret==='string'&&/^[a-f0-9]{16,128}$/i.test(payload.secret));
      const authenticated=await api('/Users/AuthenticateWithQuickConnect','POST',{Secret:payload.secret});
      assert(users.some(user=>user.id===authenticated.User.Id));
      const response=await fetch('http://'+ip+':8096/Sessions/Logout',{method:'POST',headers:{Authorization:'MediaBrowser Token="'+authenticated.AccessToken+'"'}});assert(response.ok);
      process.stdout.write(JSON.stringify({username:authenticated.User.Name,administrator:authenticated.User.Policy.IsAdministrator}));
    }
    else if(action==='reset-viewer'){
      assert(typeof payload.password==='string'&&payload.password.length>=20&&payload.password.length<100);
      const user=await api('/Users/'+users[1].id);assert.equal(user.Name,users[1].username);
      await api('/Users/Password?userId='+users[1].id,'POST',{NewPw:payload.password});
    }
    else {assert(['promote','demote'].includes(action));await policy(users[0].id,action==='promote');}
  }
})().catch(()=>{console.error('Temporary identity fixture failed.');process.exitCode=1;});
