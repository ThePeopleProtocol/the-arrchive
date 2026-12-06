const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFile,spawn}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
const mos=process.env.MOS_SOURCE_ROOT;
if(process.platform!=='linux' || process.getuid()!==0 || !mos)throw Error('Use a disposable Linux Docker host as root, with MOS_SOURCE_ROOT set.');
const source=process.env.ARRCHIVE_SOURCE_ROOT || path.resolve(__dirname,'../..');
const {AppStorage}=require(path.join(mos,'system-agents/apps/storage.cjs'));
const {SystemAppAdapter}=require(path.join(mos,'system-agents/apps/system-adapter.cjs'));
const {collectPackageFiles,digestAppPackage}=require(path.join(mos,'suite-manager/backend/src/apps/package-contracts.cjs'));
const {appVolumeName}=require(path.join(mos,'infrastructure/persistent-state.cjs'));
const root=fs.mkdtempSync('/tmp/arrchive-real-stack-');
const namespace=crypto.randomBytes(4).toString('hex');
const apps=new Map(),containers=[],networks=[],volumes=[];
const redactions=[];
let agent,loop,driveId;
const execute=(file,args,options={})=>run(file,args,{timeout:options.timeoutMs||60000,maxBuffer:2*1024*1024});
const executeCapture=async(...args)=>(await execute(...args)).stdout;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function render(value,app) {
  return String(value).replace(/\$\{secret\.([^}]+)\}/g,(_,key)=>app.secrets[key]).replace(/\$\{config\.([^}]+)\}/g,(_,key)=>app.config[key]).replace(/\$\{app\.publicUrl\}/g,`https://${app.id}.example.test/`).replace(/\$\{app\.host\}/g,`${app.id}.example.test`);
}
async function stdin(file,args,input) {
  return new Promise((resolve,reject)=>{
    const child=spawn(file,args,{stdio:['pipe','pipe','pipe']});
    let stdout='',stderr='';child.stdout.on('data',data=>stdout+=data);child.stderr.on('data',data=>stderr+=data);
    const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Account command timed out'));},120000);
    child.on('error',error=>{clearTimeout(timer);reject(error);});child.on('close',code=>{clearTimeout(timer);resolve({code,stdout,stderr});});child.stdin.on('error',()=>{});child.stdin.end(input);
  });
}
async function request(id,route,{method='GET',data}={}) {
  const app=apps.get(id);
  const headers={'Content-Type':'application/json'};
  if(id==='qbittorrent'){headers.Authorization='Bearer qbt_'+app.secrets.apiKey;headers.Host='qbittorrent:8080';}
  else headers['X-Api-Key']=app.secrets.apiKey || '';
  const response=await fetch(`http://${app.ip}:${app.service.internalPort}${route}`,{method,headers,...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(10000)});
  if(!response.ok){
    const failure=await response.json().catch(()=>null);
    const detail=Array.isArray(failure)?failure.map(item=>item.errorMessage).filter(value=>typeof value==='string').join('; '):'';
    throw Error(`${id} ${route} returned ${response.status}${detail?': '+detail.slice(0,1000):''}`);
  }
  const content=await response.text();
  try{return JSON.parse(content);}catch{return content;}
}
async function until(description,check,timeout=180000) {
  const deadline=Date.now()+timeout;let last;
  do{try{return await check();}catch(error){if(error.fatal)throw error;last=error;await pause(1000);}}while(Date.now()<deadline);
  throw Error(`${description}: ${last?.message || 'not ready'}`);
}
async function claim(app,password) {
  await until(app.id+' account',async()=>{
    const result=await stdin('docker',['exec','-i',app.container,'/usr/local/bin/mos-account'],JSON.stringify({username:'owner@example.test',email:'owner@example.test',password})+'\n');
    let answer;try{answer=JSON.parse(result.stdout.trim().split('\n').pop());}catch{throw Error('Account command returned no valid answer');}
    if(['created','updated'].includes(answer.result))return answer;
    if(answer.error!=='not-ready')throw Object.assign(new Error(`${app.id}: ${answer.detail || answer.error}`),{fatal:true});
    throw Error(`${app.id}: ${answer.detail}`);
  });
  console.log('ACCOUNT_READY',app.id);
}
async function main(){
 try{
  const disk=path.join(root,'media.ntfs');
  await run('truncate',['-s','2G',disk]);await run('mkfs.ntfs',['-F','-Q','-L','ARRCHIVE-REAL-TEST',disk]);
  loop=(await run('losetup',['--find','--show',disk])).stdout.trim();
  assert.match(loop,/^\/dev\/loop[0-9]+$/);
  driveId=(await run('blkid',['-s','UUID','-o','value',loop])).stdout.trim();
  const instances=path.join(root,'instances');
  const storage=new AppStorage({execute,executeCapture,mountRoot:path.join(root,'mounts'),registryPath:path.join(root,'storage.json'),runtimeDir:root});
  agent=new SystemAppAdapter({appPackageRoot:instances,execute,executeCapture,storage,runtimeDir:root,sharedMountRoot:path.join(root,'shared-mounts'),routesPath:path.join(root,'routes.caddy')});
  const pack=JSON.parse(fs.readFileSync(path.join(source,'tests/fixtures/legacy-packages/packs.json'))).packs[0];
  for(const entry of pack.applications){
    const dir=entry.catalog==='mos'?path.join(mos,'apps',entry.package):path.join(source,'tests/fixtures/legacy-packages',entry.package),manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
    const instanceId=crypto.randomUUID(),snapshot=path.join(instances,instanceId,'installed');fs.mkdirSync(snapshot,{recursive:true});
    for(const file of collectPackageFiles(dir,{manifest})){const target=path.join(snapshot,file.relativePath);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(file.absolutePath,target);}
    const serviceId=Object.keys(manifest.resources.services)[0];
    const app={id:entry.package,role:entry.id,manifest,secrets:{},config:{adminName:'owner@example.test'},identity:{packageId:`x-${namespace}-${manifest.id}`,instanceId,packageDigest:digestAppPackage(snapshot)},serviceId};
    for(const field of manifest.setup?.fields||[])if(field.generated)app.secrets[field.id]=crypto.randomBytes(field.generated.bytes).toString(field.generated.encoding);
    for(const field of manifest.setup?.fields||[])if(!field.secret&&!field.generated&&typeof field.default==='string'&&!field.default.includes('${'))app.config[field.id]??=field.default;
    redactions.push(...Object.values(app.secrets));
    app.service={...manifest.resources.services[serviceId],id:serviceId,environment:{},imageTag:`arrchive-dev-${entry.package}:0.1.0`,public:false};
    app.service.environment=Object.fromEntries(Object.entries(app.service.env||{}).map(([key,value])=>[key,render(value,app)]));
    app.service.folders=(manifest.storage?.folders||[]).filter(folder=>folder.service===serviceId).map(folder=>({...folder,drive:driveId}));
    apps.set(entry.package,app);
  }
  const byRole=role=>[...apps.values()].find(app=>app.role===role);
  for(const connection of pack.connections){
    const provider=byRole(connection.provider),consumer=byRole(connection.consumer),slot=consumer.manifest.integrations[connection.slot];
    if(slot.apply.kind==='shared-storage')await agent.sharedStorage.connect({provider:provider.identity,consumer:consumer.identity,capabilityId:connection.capability,slotId:connection.slot,driveId});
    else for(const [key,template]of Object.entries(slot.apply.values)){
      const value=template.replace(/\$\{import\.([^}.]+)\.secrets\.([^}]+)\}/g,(_,s,name)=>{const reference=provider.manifest.exports[connection.capability].secrets[name].ref;return render(reference,provider);}).replace(/\$\{import\.([^}.]+)\.([^}]+)\}/g,(_,s,name)=>render(provider.manifest.exports[connection.capability][name],provider));
      consumer.service.environment[key]=value;
    }
  }
  for(const app of apps.values()){
    const network=agent.networkName(app.identity.packageId);await agent.ensurePackageNetwork(network);networks.push(network);
    await agent.ensureAppVolumes({...app.identity,services:[app.service]});
    for(const volume of app.service.volumes||[])volumes.push(appVolumeName(app.identity.packageId,volume.split(':')[0]));
    const mounts=await agent.containerMountArgs(app.identity.packageId,[app.service],app.identity);
    app.container=agent.containerName(app.identity.packageId,app.serviceId,1);containers.push(app.container);
    try{await run('docker',['run','--detach','--name',app.container,'--network',network,'--network-alias',app.serviceId,'--label','mos.package='+app.identity.packageId,...Object.entries(app.service.environment).flatMap(([key,value])=>['--env',key+'='+value]),...mounts.get(app.serviceId),app.service.imageTag]);}finally{mounts.release();}
    const inspected=JSON.parse((await run('docker',['inspect',app.container])).stdout)[0];
    app.ip=inspected.NetworkSettings.Networks[network].IPAddress;
    assert(!Object.keys(inspected.HostConfig.PortBindings||{}).length,'No test app may publish a port');
  }
  for(const connection of pack.connections){
    const provider=byRole(connection.provider),consumer=byRole(connection.consumer);
    if(consumer.manifest.integrations[connection.slot].apply.kind==='service-env')await agent.connectPackageNetwork({holderPackageId:provider.identity.packageId,holderServices:[provider.serviceId],holderServiceCount:1,joinerPackageId:consumer.identity.packageId,joinerServices:[consumer.serviceId],joinerServiceCount:1});
  }
  for(const app of apps.values())await until(app.id+' readiness',()=>request(app.id,app.id==='seerr'?'/api/v1/status':app.role==='player'?'/System/Info/Public':app.id==='qbittorrent'?'/api/v2/app/version':'/ping'));
  const password=crypto.randomBytes(24).toString('base64url');
  redactions.push(password);
  for(const app of apps.values())await claim(app,password);
  const discovery=apps.get('seerr');
  await claim(discovery,password);
  const wrongPassword=crypto.randomBytes(24).toString('base64url');redactions.push(wrongPassword);
  const rejected=await stdin('docker',['exec','-i',discovery.container,'/usr/local/bin/mos-account'],JSON.stringify({username:'owner@example.test',email:'owner@example.test',password:wrongPassword})+'\n');
  assert.equal(JSON.parse(rejected.stdout.trim()).error,'password-rejected','Discovery must explain an incorrect Jellyfin password');
  await claim(discovery,password);
  await until('actual application connections',async()=>{
    for(const id of ['radarr','sonarr']){
      const clients=await request(id,'/api/v3/downloadclient');assert.equal(clients.filter(item=>item.name==='Arrchive qBittorrent').length,1,id+' downloader missing');
      const folders=await request(id,'/api/v3/rootfolder');assert(folders.some(item=>item.path===`/data/media/${id==='radarr'?'movies':'tv'}`));
    }
    const linked=await request('prowlarr','/api/v1/applications');assert.equal(linked.filter(item=>item.name.startsWith('Arrchive ')).length,2);
    for(const kind of ['radarr','sonarr'])assert.equal((await request('seerr','/api/v1/settings/'+kind)).filter(item=>item.name==='Arrchive '+kind).length,1);
  });
  console.log('REAL_SERVICE_INTEGRATIONS_READY');
  const workflowChecks=process.env.ARRCHIVE_WORKFLOW==='1'?await require('./workflow_fixture.cjs')({apps,root,run,request,until,redactions}):[];
  const app=apps.get('radarr');
  await run('docker',['exec','--user','1000:61000',app.container,'/bin/sh','-c','printf test > /data/downloads/torrents/movies/visibility.txt && ln /data/downloads/torrents/movies/visibility.txt /data/media/movies/visibility.txt']);
  const reader=[...apps.values()].find(item=>item.role==='player');
  const readerRoot=Object.values(reader.manifest.integrations).find(slot=>slot.apply.kind==='shared-storage').apply.path;
  assert.equal((await run('docker',['exec',reader.container,'cat',readerRoot+'/movies/visibility.txt'])).stdout,'test');
  await assert.rejects(run('docker',['exec',reader.container,'/bin/sh','-c','printf forbidden > '+readerRoot+'/movies/forbidden.txt']));
  await pause(17000);
  for(const id of ['radarr','sonarr'])assert.equal((await request(id,'/api/v3/downloadclient')).filter(item=>item.name==='Arrchive qBittorrent').length,1);
  assert.equal((await request('prowlarr','/api/v1/applications')).filter(item=>item.name.startsWith('Arrchive ')).length,2);
  for(const app of apps.values()){
    const logs=await run('docker',['logs',app.container]);
    for(const secret of redactions)assert(!(logs.stdout+logs.stderr).includes(secret),app.id+' leaked a generated credential into logs');
  }
  console.log(JSON.stringify({status:'passed',checks:['real-six-app-readiness','real-account-setup','repeated-discovery-account','incorrect-password-rejected','real-api-integrations','same-drive-shared-files','read-only-player','reconciliation-without-duplicates','credential-log-redaction',...workflowChecks],scope:'Isolated API integration test using native storage and network adapters; not the owner installation or browser playback acceptance test.'}));
 }finally{
  for(const name of containers)await run('docker',['rm','--force',name]).catch(()=>{});
  if(agent)for(const grant of agent.sharedStorage.list())await agent.sharedStorage.revoke(grant.id).catch(()=>{});
  for(const network of networks)await run('docker',['network','rm',network]).catch(()=>{});
  for(const volume of volumes)await run('docker',['volume','rm',volume]).catch(()=>{});
  if(agent && driveId)await agent.storage.eject(driveId).catch(()=>{});
  if(loop)await run('losetup',['-d',loop]).catch(()=>{});
  if(root.startsWith('/tmp/arrchive-real-stack-'))fs.rmSync(root,{recursive:true,force:true});
 }
}
main().catch(error=>{let message=error.message;for(const value of redactions)message=message.split(value).join('[redacted]');console.error(message);process.exitCode=1;});
