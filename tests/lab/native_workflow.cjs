const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const workflow=require('./workflow_fixture.cjs');
const {selectedMedia,matches}=require('./workflow_media.cjs');
const media=selectedMedia();
const execute=promisify(execFile);

if(process.platform!=='linux'||process.getuid()!==0)throw Error('Use the disposable Linux lab as root.');
const singlePackage=process.env.ARRCHIVE_NATIVE_SINGLE_PACKAGE;
const identities=singlePackage?Object.fromEntries(['radarr','sonarr','qbittorrent','jellyfin','prowlarr','seerr',...(process.env.ARRCHIVE_ARCHIVE?['unpackerr']:[])].map(id=>[id,singlePackage])):JSON.parse(process.env.ARRCHIVE_NATIVE_PACKAGES||'null');
assert(identities&&process.env.MOS_SOURCE_ROOT,'Provide the installed package identities and MOS_SOURCE_ROOT.');
const {digestAppPackage}=require(path.join(process.env.MOS_SOURCE_ROOT,'suite-manager/backend/src/apps/package-contracts.cjs'));
const root=fs.mkdtempSync('/tmp/arrchive-native-workflow-');
const apps=new Map(),redactions=[],artifacts=[];
const run=(file,args,options={})=>execute(file,args,{timeout:options.timeout||60000,maxBuffer:2*1024*1024});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(description,check,timeout=180000){
  const deadline=Date.now()+timeout;let last;
  do{try{return await check();}catch(error){if(error.terminal)throw error;last=error;await pause(1000);}}while(Date.now()<deadline);
  throw Error(description+': '+(last?.message||'not ready'));
}
async function request(id,route,{method='GET',data}={}){
  const app=apps.get(id),headers={'Content-Type':'application/json'};
  if(id==='qbittorrent'){headers.Authorization='Bearer qbt_'+app.secrets.apiKey;headers.Host='qbittorrent:8080';}
  else headers['X-Api-Key']=app.secrets.apiKey||'';
  const response=await fetch(`http://${app.ip}:${app.service.internalPort}${app.service.env?.MOS_URL_BASE||''}${route}`,{method,headers,...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error(`${id} ${method} ${route} returned ${response.status}`);
  const text=await response.text();try{return JSON.parse(text);}catch{return text;}
}
async function remember(artifact){
  artifacts.push(artifact);
  fs.writeFileSync(path.join(root,'artifacts.json'),JSON.stringify(artifacts),{mode:0o600});
}
async function cleanup(){
  const errors=[];
  const attempt=async work=>{try{await work();}catch(error){errors.push(error.message);}};
  if(artifacts.some(row=>row.kind==='request')&&!artifacts.some(row=>row.kind==='library-entry'))await attempt(async()=>{
    const entry=(await request(media.manager,'/api/v3/'+media.collection)).find(row=>matches(row,media));
    if(entry)await remember({kind:'library-entry',id:entry.id});
  });
  for(const artifact of [...artifacts].reverse()){
    if(artifact.kind==='library-entry')await attempt(()=>request(media.manager,'/api/v3/'+media.collection+'/'+artifact.id+'?deleteFiles=true&addImportExclusion=false',{method:'DELETE'}));
    if(artifact.kind==='request')await attempt(async()=>{
      await request('seerr','/api/v1/request/'+artifact.id,{method:'DELETE'});
    });
    if(artifact.kind==='indexer')await attempt(async()=>{
      await request('prowlarr','/api/v1/indexer/'+artifact.id,{method:'DELETE'});
      await request('prowlarr','/api/v1/command',{method:'POST',data:{name:'ApplicationIndexerSync',forceSync:true}});
      await until('Temporary source removed from managers',async()=>{
        for(const id of ['radarr','sonarr'])assert(!(await request(id,'/api/v3/indexer')).some(row=>row.name.startsWith(artifact.name)));
      });
    });
    if(artifact.kind==='torrent')await attempt(async()=>{
      const response=await fetch(`http://${apps.get('qbittorrent').ip}:8080/api/v2/torrents/delete`,{method:'POST',headers:{Authorization:'Bearer qbt_'+apps.get('qbittorrent').secrets.apiKey,Host:'qbittorrent:8080'},body:new URLSearchParams({hashes:artifact.hash,deleteFiles:'true'}),signal:AbortSignal.timeout(20000)});
      assert(response.ok,'Temporary torrent removal failed');
      assert.equal((await request('qbittorrent','/api/v2/torrents/info?hashes='+artifact.hash)).length,0);
    });
    if(artifact.kind==='player-cache')await attempt(()=>run('docker',['exec',apps.get('jellyfin').container,'rm','--',artifact.path]));
  }
  for(const artifact of artifacts.filter(row=>['library-file','download-file'].includes(row.kind)))await attempt(()=>run('docker',['exec',apps.get(media.manager).container,'test','!','-e',artifact.path]));
  if(artifacts.some(artifact=>artifact.kind==='request'))await attempt(async()=>{
    const player=apps.get('jellyfin');
    const token=player.secrets.apiKey;redactions.push(token);
    const headers={Authorization:`MediaBrowser Client="Arrchive Test", Device="Lab", DeviceId="arrchive-workflow", Version="1", Token="${token}"`};
    const base=`http://${player.ip}:8096`;
    for(const id of new Set(artifacts.filter(row=>row.kind==='player-item').map(row=>row.parentId||row.id))){
      const removed=await fetch(base+'/Items/'+id,{method:'DELETE',headers,signal:AbortSignal.timeout(20000)});
      assert(removed.ok||removed.status===404,'Generated player metadata removal failed');
    }
    assert((await fetch(base+'/Library/Refresh',{method:'POST',headers,signal:AbortSignal.timeout(20000)})).ok);
    await until('Generated film removed from the player library',async()=>{
      const response=await fetch(base+'/Items?Recursive=true&IncludeItemTypes='+(media.type==='tv'?'Series,Episode':media.itemType),{headers,signal:AbortSignal.timeout(20000)});assert(response.ok);
      const items=(await response.json()).Items;
      for(const artifact of artifacts.filter(row=>row.kind==='player-item'))assert(!items.some(row=>row.Id===artifact.id||row.Id===artifact.parentId));
    });
    const info=(await request('seerr','/api/v1/'+media.type+'/'+media.tmdbId)).mediaInfo;
    if(info)await request('seerr','/api/v1/media/'+info.id,{method:'DELETE'});
    assert(!(await request('seerr','/api/v1/'+media.type+'/'+media.tmdbId)).mediaInfo,'Fixture media record remains');
  });
  if(errors.length)throw Error('Fixture cleanup incomplete; retain '+root+': '+errors.join('; '));
  fs.rmSync(root,{recursive:true});
}
async function main(){
  let failure;
  try{
    for(const [id,role]of Object.entries({radarr:'radarr',sonarr:'sonarr',qbittorrent:'downloader',jellyfin:'player',prowlarr:'indexers',seerr:'discovery',...(singlePackage&&process.env.ARRCHIVE_ARCHIVE?{unpackerr:'extractor'}:{})})){
      const packageId=identities[id];assert.match(packageId,/^(?:jellyfin|x-[a-f0-9]{8}-[a-z0-9-]+)$/);
      const container='mos-app-'+packageId+(singlePackage?'-'+id:'');
      const inspected=JSON.parse((await run('docker',['container','inspect',container])).stdout)[0];
      assert.equal(inspected.Config.Labels['mos.package'],packageId);
      const candidates=fs.readdirSync('/var/lib/mos/app-packages').map(instance=>path.join('/var/lib/mos/app-packages',instance,'installed')).filter(dir=>fs.existsSync(path.join(dir,'manifest.json'))).filter(dir=>JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))).id===(singlePackage?'arrchive':id));
      const snapshot=candidates.find(dir=>digestAppPackage(dir)===inspected.Config.Labels['mos.package-digest']);assert(snapshot,'No matching native snapshot for '+id);
      const manifest=JSON.parse(fs.readFileSync(path.join(snapshot,'manifest.json')));
      const env=Object.fromEntries(inspected.Config.Env.map(value=>{const split=value.indexOf('=');return[value.slice(0,split),value.slice(split+1)];}));
      const key=id==='jellyfin'?(singlePackage?JSON.parse((await run('docker',['exec','mos-app-'+packageId+'-arrchive','cat','/app/config/arrchive-jellyfin-key.json'])).stdout).token:(await run('docker',['exec',container,'cat','/config/mos-api-key'])).stdout.trim()):id==='seerr'?env.API_KEY:id==='unpackerr'?env.UN_WEBSERVER_API_KEYS_0_KEY:env.MOS_API_KEY;
      assert(key,'Missing machine key for '+id);
      if(key)redactions.push(key);
      const service=singlePackage?manifest.resources.services[id]:Object.values(manifest.resources.services)[0];
      const ip=inspected.NetworkSettings.Networks['mos-app-'+packageId]?.IPAddress;assert(ip);
      apps.set(id,{role,manifest,container,ip,service,secrets:{apiKey:key},...(singlePackage&&id==='jellyfin'?{apiKey:key,libraryRoot:'/data/media'}:{})});
    }
    const player=apps.get('jellyfin');
    const response=await fetch(`http://${player.ip}:8096/Items?Recursive=true&IncludeItemTypes=${media.type==='tv'?'Series':'Movie'}&Fields=ProviderIds`,{headers:{Authorization:`MediaBrowser Client="Arrchive Test", Device="Lab", DeviceId="arrchive-workflow", Version="1", Token="${player.secrets.apiKey}"`},signal:AbortSignal.timeout(20000)});
    assert(response.ok);
    const existingPlayerItems=(await response.json()).Items;
    assert(!existingPlayerItems.some(row=>String(row.ProviderIds?.Tmdb)===String(media.tmdbId)||(media.tvdbId&&String(row.ProviderIds?.Tvdb)===String(media.tvdbId))),'Refuse to replace an existing player library item');
    assert(!(await request(media.manager,'/api/v3/'+media.collection)).some(row=>matches(row,media)),'Refuse to replace existing library media with this fixture title');
    assert(!(await request('seerr','/api/v1/'+media.type+'/'+media.tmdbId)).mediaInfo,'Refuse to replace an existing media record');
    const existingRequests=await request('seerr','/api/v1/request?take=100&skip=0');
    assert(!existingRequests.results.some(row=>row.media?.tmdbId===media.tmdbId&&row.type===media.type),'Refuse to replace an existing request');
    const previousHashes=new Set((await request('qbittorrent','/api/v2/torrents/info')).map(row=>row.hash));
    let importMode='hardlink';
    if(singlePackage){
      const inspected=JSON.parse((await run('docker',['inspect',apps.get(media.manager).container])).stdout)[0];
      const source=inspected.Mounts.find(mount=>mount.Destination==='/data')?.Source;assert(source);
      const fileSystem=(await run('findmnt',['-n','-o','FSTYPE','--target',source])).stdout.trim();
      if(fileSystem==='exfat')importMode='copy';
    }
    const browserRequired=process.env.ARRCHIVE_BROWSER!=='0';
    const submitRequest=process.env.ARRCHIVE_BROWSER_REQUEST==='1'?async media=>{
      console.log('REQUEST_READY '+JSON.stringify({root,type:media.type,tmdbId:media.tmdbId}));
      return until('Request submitted through the native Seerr browser',async()=>{
        const rows=await request('seerr','/api/v1/request?take=100&skip=0');
        const found=rows.results.find(row=>row.media?.tmdbId===media.tmdbId&&row.type===media.type);
        if(found)return found;
        if(fs.existsSync(path.join(root,'request-browser-failed')))throw Object.assign(Error('Browser request failed'),{terminal:true});
        assert(found);
      },180000);
    }:null;
    const checks=await workflow({apps,root,run,request,until,redactions,importMode,submitRequest,onArtifact:async artifact=>{
      if(artifact.kind==='torrent')assert(!previousHashes.has(artifact.hash),'Refuse to touch an existing torrent');
      await remember(artifact);
    },verifyPlayback:async({itemId})=>{
      if(!browserRequired)return;
      fs.writeFileSync(path.join(root,'browser.json'),JSON.stringify({itemId}),{mode:0o644});
      console.log('BROWSER_READY '+JSON.stringify({root,itemId}));
      await until('Native imported media plays in the browser',async()=>{
        if(fs.existsSync(path.join(root,'browser-failed')))throw Object.assign(Error('Browser verification failed'),{terminal:true});
        assert(fs.existsSync(path.join(root,'browser-passed')));
      },300000);
    }});
    console.log(JSON.stringify({checks:[...checks,...(submitRequest?['native-browser-request']:[]),...(browserRequired?['native-browser-playback']:[])]}));
  }catch(error){failure=error;}
  try{await cleanup();console.log('NATIVE_FIXTURE_CLEANUP_PASSED');}catch(error){failure=error;}
  if(failure){let message=failure.message;for(const secret of redactions)message=message.split(secret).join('[redacted]');throw Error(message);}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
