const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const workflow=require('./workflow_fixture.cjs');
const http=require('node:http');
if(process.platform!=='linux'||process.getuid()!==0)throw Error('Use a disposable Linux Docker lab as root.');
const execute=promisify(execFile);
const source=process.env.ARRCHIVE_SOURCE_ROOT || path.resolve(__dirname,'../..');
const sourceDirectory=path.join(source,'.mos/arrchive');
const manifest=JSON.parse(fs.readFileSync(path.join(sourceDirectory,'manifest.json')));
const temporaryRoot=require('node:os').tmpdir();
const root=fs.mkdtempSync(path.join(temporaryRoot,'arrchive-single-package-'));
const harnessContainer=process.env.ARRCHIVE_HARNESS_CONTAINER;
const directory=path.join(root,'package');
fs.cpSync(sourceDirectory,directory,{recursive:true});
for(const name of fs.readdirSync(directory))if(fs.statSync(path.join(directory,name)).isFile())fs.chmodSync(path.join(directory,name),0o640);
const prefix=path.basename(root),network=prefix+'-network',apps=new Map(),volumes=new Set(),containers=[];
const secrets=Object.fromEntries(manifest.setup.fields.filter(field=>field.generated).map(field=>[field.id,crypto.randomBytes(field.generated.bytes).toString(field.generated.encoding)]));
const account={username:'arrchive-fixture@example.test',email:'arrchive-fixture@example.test',password:crypto.randomBytes(24).toString('base64url')};
const redactions=[account.password,...Object.values(secrets)];
const run=(file,args,options={})=>execute(file,args,{timeout:options.timeout || 60000,maxBuffer:2*1024*1024});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(description,check,timeout=240000){const end=Date.now()+timeout;let failure;do{try{return await check();}catch(error){failure=error;await pause(1500);}}while(Date.now()<end);throw Error(description+': '+failure.message);}
function render(value){return value.replace(/\$\{secret\.([^}]+)\}/g,(_,name)=>secrets[name]).replaceAll('${app.host}','arrchive.fixture.test').replaceAll('${app.scheme}','http');}
async function request(id,route,{method='GET',data,headers={}}={}){
  const app=apps.get(id);
  if(id==='qbittorrent')headers={...headers,Authorization:'Bearer qbt_'+secrets.qbittorrentKey,Host:'qbittorrent:8080'};
  else if(id!=='arrchive' && id!=='jellyfin')headers={...headers,'X-Api-Key':secrets[id+'Key']};
  const response=await fetch('http://'+app.ip+':'+app.service.internalPort+(app.service.env?.MOS_URL_BASE||'')+route,{method,headers:{'Content-Type':'application/json',...headers},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(20000)});
  assert(response.ok,id+' '+route+' returned '+response.status);
  const text=await response.text();try{return JSON.parse(text);}catch{return text;}
}
async function main(){
  let failure;
  try{
    if(process.env.ARRCHIVE_BROWSER==='1'){
      const reader=require('node:readline').createInterface({input:process.stdin,terminal:false});
      for await(const line of reader){assert(line.length<4096);Object.assign(account,JSON.parse(line));break;}reader.close();redactions.push(account.password);
    }
    fs.mkdirSync(path.join(root,'data'),{mode:0o775});fs.chownSync(path.join(root,'data'),61000,61000);fs.chmodSync(path.join(root,'data'),0o2775);
    await run('docker',['network','create',network]);
    if(harnessContainer){
      assert(/^project-local-harness-[a-z0-9-]+$/.test(harnessContainer));
      await run('docker',['network','connect',network,harnessContainer]);
      const harness=JSON.parse((await run('docker',['inspect',harnessContainer])).stdout)[0];
      process.env.FIXTURE_BIND_ADDRESS=harness.NetworkSettings.Networks[network].IPAddress;
    }
    const folder=manifest.storage.folders[0];
    const mounts=[{service:folder.service,path:folder.path,access:folder.access},...folder.additionalMounts];
    assert.equal(new Set(mounts.map(mount=>mount.service)).size,mounts.length);
    for(const [id,service]of Object.entries(manifest.resources.services)){
      const image='arrchive-single-'+id+':dev';
      await run('docker',['build','-q','-t',image,'-f',path.join(directory,service.dockerfile),directory],{timeout:300000});
      const container=prefix+'-'+id,args=['run','-d','--name',container,'--network',network,'--network-alias',id];
      containers.push(container);
      for(const [name,value]of Object.entries(service.env || {}))if(!value.includes('${oidc.'))args.push('-e',name+'='+render(value));
      if(id==='unpackerr'&&process.env.ARRCHIVE_UNPACKERR_FAST==='1')for(const value of ['UN_INTERVAL=1s','UN_START_DELAY=1s','UN_SONARR_0_DELETE_DELAY=15s','UN_RADARR_0_DELETE_DELAY=15s'])args.push('-e',value);
      for(const specification of service.volumes || []){
        const [name,target]=specification.split(':');const volume=prefix+'-'+name;volumes.add(volume);args.push('-v',volume+':'+target);
      }
      for(const mount of mounts.filter(mount=>mount.service===id))args.push('--mount','type=bind,src='+path.join(root,'data')+',dst='+mount.path+(mount.access==='read'?',readonly':''));
      const writer=mounts.some(mount=>mount.service===id&&mount.access==='write');
      if(writer)args.push('--user','61000:61000');
      args.push(image);
      if(writer){
        args[0]='create';args.splice(1,1);
        await run('docker',args);
        for(const specification of service.volumes||[]){
          const volume=prefix+'-'+specification.split(':')[0];
          if(harnessContainer)await run('docker',['run','--rm','--name',prefix+'-permissions-'+id+'-'+specification.split(':')[0],'--user','0:0','--entrypoint','chown','-v',volume+':/fixture',image,'-R','61000:61000','/fixture']);
          else{
            const target=(await run('docker',['volume','inspect','--format','{{.Mountpoint}}',volume])).stdout.trim();
            await run('chown',['-R','61000:61000',target]);
          }
        }
        await run('docker',['start',container]);
      }else await run('docker',args);
      const inspected=JSON.parse((await run('docker',['inspect',container])).stdout)[0];
      assert(!JSON.stringify(inspected.Config.Env).includes(account.password));
      apps.set(id,{container,ip:inspected.NetworkSettings.Networks[network].IPAddress,service,secrets:{apiKey:secrets[id+'Key']},manifest,...(id==='jellyfin'?{role:'player',libraryRoot:'/data/media'}:{})});
      console.log('SERVICE_STARTED '+id);
    }
    await until('All package services become ready',async()=>assert((await request('arrchive','/health')).ready));
    const extractor=apps.get('unpackerr');
    assert.equal((await fetch('http://'+extractor.ip+':5656/api/stats')).status,401);
    assert.equal((await fetch('http://'+extractor.ip+':5656/api/config/general',{headers:{'X-Api-Key':secrets.unpackerrKey}})).status,403);
    await request('unpackerr','/api/stats');
    console.log('EXTRACTOR_PRIVATE_MONITORING_AND_CONFIGURATION_ACCESS_REJECTED');
    const provision=(extraEnv=[])=>new Promise((resolve,reject)=>{
      const child=require('node:child_process').spawn('docker',['exec','-i',...extraEnv.flatMap(value=>['-e',value]),apps.get('arrchive').container,'/usr/local/bin/mos-account'],{stdio:['pipe','pipe','pipe']});
      let output='';child.stdout.on('data',data=>{output+=data;});child.stderr.resume();
      child.on('error',reject);child.on('close',code=>{try{assert.equal(code,0,'Account command refused setup: '+output);assert.equal(JSON.parse(output).result,'updated');resolve();}catch(error){reject(error);}});
      child.stdin.end(JSON.stringify(account)+'\n');
    });
    await provision();await provision();console.log('ACCOUNT_PROVISION_AND_REPEAT_PASSED');
    for(const manager of ['radarr','sonarr']){
      const notifications=await request(manager,'/api/v3/notification');
      const connections=notifications.filter(row=>row.name==='Arrchive Jellyfin library updates');
      assert.equal(connections.length,1,manager+' Jellyfin connection count');
      const [connection]=connections;
      assert.equal(connection.implementation,'Webhook');
      assert(connection.onDownload && connection.onUpgrade,manager+' must notify Jellyfin after imports and upgrades');
      assert.match(connection.fields.find(field=>field.name==='url').value,/^http:\/\/jellyfin:8096\/ScheduledTasks\/Running\/[a-f0-9]+$/);
    }
    const playerKey=JSON.parse((await run('docker',['exec',apps.get('arrchive').container,'cat','/app/config/arrchive-jellyfin-key.json'])).stdout).token;
    apps.get('jellyfin').apiKey=playerKey;redactions.push(playerKey);
    const enhanced='/JellyfinEnhanced';
    await until('Jellyfin discovery is configured',async()=>{
      const config=await request('jellyfin',enhanced+'/public-config');
      for(const field of ['JellyseerrEnabled','JellyseerrShowSearchResults','RecommendationsPageEnabled','RecommendationsUseNativeTab','DownloadsPageEnabled','DownloadsUseNativeTab']){
        assert.equal(config[field],true,field);
      }
      const settings=await request('jellyfin','/Plugins/f69e946a-4b3c-4e9a-8f0a-8d7c1b2c4d9b/Configuration',{headers:{Authorization:`MediaBrowser Client="Arrchive Test", Device="Lab", DeviceId="arrchive-test", Version="1", Token="${playerKey}"`}});
      assert.equal(settings.TriggerSeerrScanOnItemAdded,true);
    });
    assert((await request('jellyfin','/web/index.html')).includes('JellyfinEnhanced'),'Jellyfin Web should load the plugin script');
    const gateway='http://'+apps.get('gateway').ip+':8080';
    const throughGateway=(route,headers={},method='GET',data)=>new Promise((resolve,reject)=>{
      const req=http.request(gateway+route,{method,headers:{Host:'arrchive.fixture.test',...(data?{'Content-Length':Buffer.byteLength(data)}:{}),...headers}},res=>{
        let text='';res.on('data',chunk=>{text+=chunk;});res.on('end',()=>resolve({status:res.statusCode,headers:{get:name=>res.headers[name]},text:async()=>text}));
      });req.on('error',reject);if(data)req.write(data);req.end();
    });
    const watchHeaders={Host:'arrchive-watch.fixture.test'};
    const settingsShortcut=await throughGateway('/arrchive-settings',watchHeaders);
    assert.equal(settingsShortcut.status,302);
    assert.equal(settingsShortcut.headers.get('location'),'http://arrchive.fixture.test/?view=settings');
    assert.equal(settingsShortcut.headers.get('cache-control'),'no-store');
    for(const entry of ['/web/','/web/index.html']){
      const cached=await throughGateway(entry,{...watchHeaders,'If-None-Match':'*','If-Modified-Since':new Date().toUTCString()});
      assert.equal(cached.status,200,entry+' must serve a fresh Jellyfin entry page');
      assert.equal(cached.headers.get('cache-control'),'no-store');
      assert.match(await cached.text(),/JellyfinEnhanced\/script/i);
    }
    const branding=await throughGateway('/Branding/Css',watchHeaders);
    assert.equal(branding.status,200,'Jellyfin branding CSS must pass through the Watch host');
    const installedCss=await branding.text();
    assert.match(installedCss,/#je-native-tab-link-recommendations::after/);
    assert.equal((installedCss.match(/\/\* Arrchive theme start \*\//g)||[]).length,1);
    const art=await throughGateway('/brand/dusk.webp');
    assert.equal(art.status,200);
    assert.equal(art.headers.get('content-type'),'image/webp');
    const icon=await throughGateway('/icon.svg');
    assert.equal(icon.status,200);
    const shortcutIcon=await throughGateway('/arrchive-icon.svg',watchHeaders);
    assert.equal(shortcutIcon.status,200);
    assert.equal(shortcutIcon.headers.get('content-type'),'image/svg+xml');
    assert.equal(await shortcutIcon.text(),await icon.text());
    assert.equal(icon.headers.get('content-type'),'image/svg+xml');
    assert.equal(await icon.text(),fs.readFileSync(path.join(directory,manifest.icon),'utf8'));
    assert.notEqual((await throughGateway('/brand/films.png')).status,200);
    const hub='http://'+apps.get('arrchive').ip+':8088';
    assert.equal((await fetch(hub+'/api/status')).status,401);
    assert.equal((await fetch(hub+'/api/login',{method:'POST',headers:{Origin:'http://wrong.test','Content-Type':'application/json'},body:JSON.stringify(account)})).status,403);
    const signed=await fetch(hub+'/api/login',{method:'POST',headers:{Origin:'http://arrchive.fixture.test','Content-Type':'application/json'},body:JSON.stringify(account)});
    assert.equal(signed.status,200);const cookie=signed.headers.get('set-cookie').split(';')[0];
    const headers={Cookie:cookie,Origin:'http://arrchive.fixture.test'};
    const status=await request('arrchive','/api/status',{headers});assert(status.configured && status.sources===0);
    assert(status.canManage);
    assert.equal(status.onboarding,'sources');
    const changeStep=(from,step,session=cookie)=>fetch(hub+'/api/onboarding',{method:'PUT',headers:{Cookie:session,Origin:headers.Origin,'Content-Type':'application/json'},body:JSON.stringify({from,step})});
    assert.equal((await changeStep('sources','quality','')).status,401);
    assert.equal((await changeStep('sources','invalid')).status,400);
    await request('jellyfin','/Users/New',{method:'POST',data:{Name:'arrchive-viewer@example.test',Password:account.password},headers:{Authorization:'MediaBrowser Token="'+playerKey+'"'}});
    const viewer=await fetch(hub+'/api/login',{method:'POST',headers:{Origin:'http://arrchive.fixture.test','Content-Type':'application/json'},body:JSON.stringify({username:'arrchive-viewer@example.test',password:account.password})});
    assert.equal(viewer.status,200);const viewerCookie=viewer.headers.get('set-cookie').split(';')[0];
    const viewerStatus=await request('arrchive','/api/status',{headers:{Cookie:viewerCookie}});
    assert.equal(viewerStatus.canManage,false);
    assert.equal(viewerStatus.onboarding,undefined);
    assert.equal((await changeStep('sources','quality',viewerCookie)).status,403);
    const playerLogin=await request('jellyfin','/Users/AuthenticateByName',{
      method:'POST',data:{Username:'arrchive-viewer@example.test',Pw:account.password},
      headers:{Authorization:'MediaBrowser Client="Arrchive Lab", Device="Preview", DeviceId="arrchive-enhanced-preview", Version="1"'}
    });
    redactions.push(playerLogin.AccessToken);
    const playerHeaders={Authorization:'MediaBrowser Token="'+playerLogin.AccessToken+'"'};
    try{
      const linked=await request('jellyfin',enhanced+'/jellyseerr/user-status',{headers:playerHeaders});
      assert(linked.active && linked.userFound && linked.reason==='linked','Jellyfin viewer should be linked to Seerr on first use');
      const roster=await request('seerr','/api/v1/user?take=50');
      const seerrUser=roster.results.find(user=>String(user.id)===linked.jellyseerrUserId);
      assert(seerrUser?.jellyfinUserId,'The request user must have a Jellyfin identity');
      assert.equal(seerrUser.jellyfinUserId.replaceAll('-','').toLowerCase(),playerLogin.User.Id.replaceAll('-','').toLowerCase());
      const bootstrap=await request('jellyfin',enhanced+'/bootstrap',{headers:playerHeaders});
      assert(!JSON.stringify(bootstrap).includes(secrets.seerrKey),'Seerr key escaped into the Jellyfin client payload');
    }finally{
      await request('jellyfin','/Sessions/Logout',{method:'POST',headers:playerHeaders});
    }
    console.log('JELLYFIN_DISCOVERY_LINKED_WITHOUT_SEERR_LOGIN');
    assert.equal((await fetch(hub+'/api/quality',{method:'PUT',headers:{Cookie:viewerCookie,Origin:'http://arrchive.fixture.test','Content-Type':'application/json'},body:JSON.stringify({quality:'saver'})})).status,403);
    for(const [route,id,api]of [['sources','prowlarr',1],['movies','radarr',3],['series','sonarr',3]]){
      assert.equal((await throughGateway('/'+route+'/',{Accept:'text/html'})).status,302,route+' anonymous page');
      assert.equal((await throughGateway('/'+route+'/api/v'+api+'/system/status',{'X-Api-Key':secrets[id+'Key']})).status,401);
      assert.equal((await throughGateway('/'+route+'/',{Cookie:viewerCookie})).status,403);
      const page=await throughGateway('/'+route+'/',{Cookie:cookie});assert.equal(page.status,200);assert((await page.text()).includes(id[0].toUpperCase()+id.slice(1)));
      assert.equal((await throughGateway('/'+route+'/api/v'+api+'/system/status',{Cookie:cookie,'X-Api-Key':secrets[id+'Key']})).status,200);
      const old=await throughGateway('/',{Host:'arrchive-'+route+'.fixture.test'});assert.equal(old.status,302);assert.equal(old.headers.get('location'),'http://arrchive.fixture.test/'+route+'/');
    }
    const refused=await throughGateway('/sources/api/v1/tag',{Cookie:cookie,Origin:'http://foreign.test','Content-Type':'application/json','X-Api-Key':secrets.prowlarrKey},'POST','{"label":"must-not-be-created"}');
    assert.equal(refused.status,403);
    console.log('SHARED_SESSION_GATEWAY_AUTHORIZATION_PASSED');
    assert.equal((await throughGateway('/downloads/',{Accept:'text/html'})).status,302);
    assert.equal((await throughGateway('/downloads/api/v2/app/version',{Authorization:'Bearer qbt_'+secrets.qbittorrentKey,'X-Forwarded-For':apps.get('gateway').ip})).status,401);
    assert.equal((await throughGateway('/downloads/',{Cookie:viewerCookie})).status,403);
    const downloaderPage=await throughGateway('/downloads/',{Cookie:cookie});
    assert.equal(downloaderPage.status,200,'Downloader page: '+await downloaderPage.text());
    const downloaderVersion=await throughGateway('/downloads/api/v2/app/version',{Cookie:cookie});
    assert.equal(downloaderVersion.status,200,'Downloader API: '+await downloaderVersion.text());
    const directDownloader='http://'+apps.get('qbittorrent').ip+':8080/api/v2/app/version';
    assert.equal((await fetch(directDownloader,{headers:{'X-Forwarded-For':apps.get('gateway').ip,'X-Real-IP':apps.get('gateway').ip}})).status,403,'Untrusted peers cannot impersonate the whitelisted gateway');
    const downloaderPreferences=await request('qbittorrent','/api/v2/app/preferences');
    assert.equal(downloaderPreferences.bypass_auth_subnet_whitelist,apps.get('gateway').ip+'/32');assert.equal(downloaderPreferences.bypass_local_auth,false);assert.equal(downloaderPreferences.web_ui_reverse_proxy_enabled,false);
    const category='project-gateway-'+Date.now();
    const categoryHeaders={Cookie:cookie,Origin:'http://arrchive.fixture.test','Content-Type':'application/x-www-form-urlencoded'};
    assert.equal((await throughGateway('/downloads/api/v2/torrents/createCategory',{...categoryHeaders,Origin:'http://foreign.test'},'POST','category='+category)).status,403);
    const categoryResponse=await throughGateway('/downloads/api/v2/torrents/createCategory',categoryHeaders,'POST','category='+category+'&savePath=');
    assert.equal(categoryResponse.status,200,'Create downloader category: '+await categoryResponse.text());
    assert(Object.hasOwn(await request('qbittorrent','/api/v2/torrents/categories'),category));
    assert.equal((await throughGateway('/downloads/api/v2/torrents/removeCategories',categoryHeaders,'POST','categories='+category)).status,200);
    console.log('QBITTORRENT_EXACT_PROXY_SHARED_SESSION_AND_SPOOF_REJECTION_PASSED');
    assert.equal(status.urls.watch,'http://arrchive-watch.fixture.test/');
    // The host follows MOS's first-label route convention, including a namespace prefix.
    assert(Object.keys(status.urls).length===6);
    const before={radarr:await request('radarr','/api/v3/qualityprofile'),sonarr:await request('sonarr','/api/v3/qualityprofile')};
    const profileNames={saver:'Arrchive Storage Saver',bluray:'Arrchive Blu-ray',balanced:'Arrchive Balanced'};
    for(const [quality,name]of Object.entries(profileNames)){
      await request('arrchive','/api/quality',{method:'PUT',data:{quality},headers});
      for(const manager of ['radarr','sonarr']){
        assert.deepEqual(await request(manager,'/api/v3/qualityprofile'),before[manager]);
        const servers=await request('seerr','/api/v1/settings/'+manager);assert.equal(servers.length,1);assert.equal(servers[0].activeProfileName,name);
      }
    }
    console.log('AUTH_AND_THREE_PRESETS_PASSED');
    assert.equal((await changeStep('sources','quality')).status,200);
    assert.equal((await request('arrchive','/api/status',{headers})).onboarding,'quality');
    await request('arrchive','/api/quality',{method:'PUT',data:{quality:'balanced',onboardingStep:'quality'},headers});
    assert.equal((await changeStep('quality','complete')).status,200);
    assert.equal((await changeStep('quality','sources')).status,409);
    const setTheme=enabled=>request('arrchive','/api/jellyfin-theme',{method:'PUT',data:{enabled},headers});
    const disabled=await setTheme(false);assert(!disabled.warning);
    const unthemed=await (await throughGateway('/Branding/Css',watchHeaders)).text();
    assert.doesNotMatch(unthemed,/\/\* Arrchive theme start \*\//);
    assert.match(unthemed,/#je-native-tab-link-recommendations::after/);
    const enabled=await setTheme(true);assert(!enabled.warning);
    assert.equal(((await (await throughGateway('/Branding/Css',watchHeaders)).text()).match(/\/\* Arrchive theme start \*\//g)||[]).length,1);
    console.log('PERSISTED_ONBOARDING_AND_REVERSIBLE_JELLYFIN_CSS_PASSED');
    for(const manager of ['radarr','sonarr']){
      const client=(await request(manager,'/api/v3/downloadclient')).find(row=>row.name==='Arrchive qBittorrent');
      assert.equal(client.fields.find(field=>field.name==='contentLayout').value,2,'Managed downloads must have an importable subfolder');
    }
    console.log('SINGLE_FILE_ARCHIVE_SUBFOLDER_LAYOUT_PASSED');
    await run('docker',['exec',apps.get('qbittorrent').container,'/bin/sh','-c','test "$(id -u):$(id -g)" = "61000:61000" && printf fixture > /data/downloads/torrents/movies/visibility.txt && ln /data/downloads/torrents/movies/visibility.txt /data/media/movies/visibility.txt']);
    const first=(await run('docker',['exec',apps.get('radarr').container,'stat','-c','%d:%i','/data/downloads/torrents/movies/visibility.txt'])).stdout;
    const second=(await run('docker',['exec',apps.get('jellyfin').container,'stat','-c','%d:%i','/data/media/movies/visibility.txt'])).stdout;assert.equal(first,second);
    let denied=false;try{await run('docker',['exec',apps.get('jellyfin').container,'/bin/sh','-c','touch /data/media/movies/readonly-probe']);}catch{denied=true;}assert(denied);
    console.log('SHARED_FOLDER_HARDLINK_AND_READONLY_PASSED');
    const verifyPlayback=async({itemId})=>{
      if(process.env.ARRCHIVE_BROWSER!=='1')return;
      const proxies=[];
      async function proxy(id){
        const app=apps.get(id);
        const server=http.createServer((incoming,outgoing)=>{
          const upstream=http.request({hostname:app.ip,port:app.service.internalPort,path:incoming.url,method:incoming.method,headers:incoming.headers},response=>{outgoing.writeHead(response.statusCode,response.headers);response.pipe(outgoing);});
          upstream.on('error',()=>outgoing.writeHead(502).end());incoming.pipe(upstream);
        });
        await new Promise(resolve=>server.listen(0,process.env.FIXTURE_BIND_ADDRESS,resolve));proxies.push(server);return server.address().port;
      }
      try{
        const hubPort=await proxy('arrchive'),playerPort=await proxy('jellyfin');
        console.log('BROWSER_READY '+JSON.stringify({root,hubPort,playerPort,itemId}));
        const deadline=Date.now()+300000;
        while(!fs.existsSync(path.join(root,'browser-passed'))){
          assert(!fs.existsSync(path.join(root,'browser-failed')),'Browser qualification failed');
          assert(Date.now()<deadline,'Browser qualification timed out');await pause(1000);
        }
      }finally{for(const server of proxies){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}}
    };
    if(process.env.ARRCHIVE_WORKFLOW==='1'){
      if(process.env.ARRCHIVE_QUALITY)await request('arrchive','/api/quality',{method:'PUT',data:{quality:process.env.ARRCHIVE_QUALITY},headers});
      console.log(JSON.stringify({workflow:await workflow({apps,root,run,request,until,redactions,verifyPlayback,automaticAvailability:true})}));
      const media=require('./workflow_media.cjs').selectedMedia(),route=media.type==='tv'?'/api/v3/series':'/api/v3/movie';
      const assigned=(await request(media.manager,route)).map(item=>[item.id,item.qualityProfileId]);
      const expected=before[media.manager].find(row=>row.name===profileNames[process.env.ARRCHIVE_QUALITY||'balanced']);
      assert(expected);
      assert.equal(assigned.length,1);
      assert.equal(assigned[0][1],expected.id,'Requested title must use the selected workflow profile');
      console.log('WORKFLOW_SELECTED_PROFILE_VERIFIED');
      await request('arrchive','/api/quality',{method:'PUT',data:{quality:'saver'},headers});
      assert.deepEqual((await request(media.manager,route)).map(item=>[item.id,item.qualityProfileId]),assigned);
      await request('arrchive','/api/quality',{method:'PUT',data:{quality:'balanced'},headers});
      console.log('EXISTING_TITLE_PROFILE_PRESERVED');
    }
    if(process.env.ARRCHIVE_WORKFLOW_ONLY!=='1')await require('./auth_cycle.cjs')({apps,account,run,request,until,redactions,provision,hub,cookie,playerKey});
    await run('docker',['restart',apps.get('arrchive').container]);
    await until('Hub returns after restart',async()=>assert((await request('arrchive','/health')).ready));
    assert.equal((await fetch(hub+'/api/status',{headers:{Cookie:cookie}})).status,401);
    const persisted=JSON.parse((await run('docker',['exec',apps.get('arrchive').container,'cat','/app/config/arrchive-onboarding.json'])).stdout);
    assert.deepEqual(persisted,{version:1,step:'complete'});
    for(const {container}of apps.values()){
      const logs=await run('docker',['logs',container]);
      for(const [index,secret]of redactions.entries())if(logs.stdout.includes(secret)||logs.stderr.includes(secret)){
        let safe=logs.stdout+'\n'+logs.stderr;for(const value of [...redactions].sort((a,b)=>b.length-a.length))safe=safe.split(value).join('[REDACTED]');
        const context=safe.split('\n').filter(line=>line.includes('[REDACTED]')).slice(0,2).join('\n').slice(0,1000);
        throw Error('A generated credential occurred in '+container+' log (fixture index '+index+'): '+context);
      }
    }
    for(const id of ['radarr','sonarr','prowlarr']){
      const app=apps.get(id),version=id==='prowlarr'?1:3;
      const host=await request(id,'/api/v'+version+'/config/host');assert.equal(host.consoleLogLevel.toLowerCase(),'off');
      const files=await run('docker',['exec',app.container,'/bin/sh','-c','cat /config/logs/*.txt']);
      for(const secret of redactions)assert(!files.stdout.includes(secret),'A generated credential occurred in a native '+id+' log file');
    }
    const extractorLogs=await run('docker',['exec',extractor.container,'/bin/sh','-c','cat /config/unpackerr.log*']);
    for(const secret of redactions)assert(!extractorLogs.stdout.includes(secret),'A generated credential occurred in an extractor log file');
    console.log('RESTART_AND_LOG_CREDENTIAL_CHECK_PASSED');
  }catch(error){failure=error;}
  let cleanupFailed=false;
  for(const container of containers.reverse())try{await run('docker',['rm','-f',container]);}catch{cleanupFailed=true;}
  for(const volume of volumes)try{await run('docker',['volume','rm',volume]);}catch{cleanupFailed=true;}
  if(harnessContainer)try{await run('docker',['network','disconnect',network,harnessContainer]);}catch{cleanupFailed=true;}
  try{await run('docker',['network','rm',network]);}catch{cleanupFailed=true;}
  if(cleanupFailed)failure=Error('Fixture cleanup incomplete; inspect only '+root);
  else{assert(root.startsWith(path.join(temporaryRoot,'arrchive-single-package-')));fs.rmSync(root,{recursive:true,force:true});console.log('SINGLE_PACKAGE_CLEANUP_PASSED');}
  account.password=null;
  if(failure){let message=failure.message;for(const secret of redactions)message=message.split(secret).join('[redacted]');throw Error(message);}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
