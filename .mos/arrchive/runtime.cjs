const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const dns=require('node:dns/promises');

const configRoot=process.env.ARRCHIVE_CONFIG_DIR || '/app/config';
const endpoints={jellyfin:'http://jellyfin:8096',seerr:'http://seerr:5055',radarr:'http://radarr:7878/movies',sonarr:'http://sonarr:8989/series',prowlarr:'http://prowlarr:9696/sources',qbittorrent:'http://qbittorrent:8080',unpackerr:'http://unpackerr:5656'};
const presets={saver:'Arrchive Storage Saver',balanced:'Arrchive Balanced',bluray:'Arrchive Blu-ray'};
class SetupError extends Error{constructor(kind,message,statusCode=null){super(message);this.kind=kind;this.statusCode=statusCode;}}
function read(name,fallback){try{return JSON.parse(fs.readFileSync(path.join(configRoot,name),'utf8'));}catch(error){if(error.code==='ENOENT')return fallback;throw error;}}
function write(name,value){fs.mkdirSync(configRoot,{recursive:true});const target=path.join(configRoot,name);fs.writeFileSync(target+'.tmp',JSON.stringify(value)+'\n',{mode:0o600});fs.renameSync(target+'.tmp',target);}
function settings(){return read('arrchive-settings.json',{quality:'balanced'});}
const onboarding=require('./onboarding.cjs').createOnboarding({read,write,SetupError});
const {syncBranding}=require('./jellyfin-theme.cjs');
let brandingWarning;
async function configureBranding(){
  let warning;
  try{
    const enabled=settings().themeEnabled!==false;
    const theme=fs.readFileSync(path.join(__dirname,'jellyfin-theme.css'),'utf8');
    ({warning}=await syncBranding({request,theme,enabled,discoveryCss:key('seerr')?discoveryNavCss:null}));
  }catch{warning='Jellyfin appearance could not be applied. Arrchive will retry.';}
  if(warning&&warning!==brandingWarning)console.warn(warning);
  brandingWarning=warning;
  return warning;
}
async function changeTheme(enabled){
  if(typeof enabled!=='boolean')throw new SetupError('failed','Choose whether to enable the Jellyfin theme.',400);
  requireWritableConfiguration();
  write('arrchive-settings.json',{...settings(),themeEnabled:enabled});
  return {enabled,warning:await configureBranding()};
}
function key(service){return process.env[service.toUpperCase()+'_KEY'];}
function mediaStorageAvailable(){
  try{fs.accessSync('/data',fs.constants.R_OK|fs.constants.X_OK);fs.readdirSync('/data');return true;}catch{return false;}
}
function requireWritableConfiguration(){
  try{fs.accessSync(configRoot,fs.constants.R_OK|fs.constants.W_OK|fs.constants.X_OK);}
  catch{throw new SetupError('failed','The app cannot save its settings. Check its installation or restore in MOS before retrying.');}
}
async function request(service,route,{method='GET',data,token,deviceId='arrchive-package',headers={}}={}){
  if(service==='jellyfin'){
    token=token || read('arrchive-jellyfin-key.json',null)?.token;
    headers={...headers,Authorization:'MediaBrowser Client="Arrchive", Device="Arrchive", DeviceId="'+deviceId+'", Version="0.3.3"'+(token?', Token="'+token+'"':'')};
  }else if(service==='qbittorrent')headers={...headers,Authorization:'Bearer qbt_'+key(service)};
  else headers={...headers,'X-Api-Key':key(service)};
  const response=await fetch(endpoints[service]+route,{method,headers:{'Content-Type':'application/json',...headers},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new SetupError('not-ready',service+' could not complete '+route.split('?')[0]+' (HTTP '+response.status+').',response.status);
  const text=await response.text();try{return JSON.parse(text);}catch{return text;}
}
async function waitReady(){
  const probes={jellyfin:'/System/Info/Public',seerr:'/api/v1/status',radarr:'/ping',sonarr:'/ping',prowlarr:'/ping',qbittorrent:'/api/v2/app/version',unpackerr:'/api/stats'};
  await Promise.all(Object.entries(probes).map(async([service,route])=>{
    for(let attempt=0;;attempt++){
      try{await request(service,route);return;}catch(error){if(attempt>=40)throw error;await new Promise(resolve=>setTimeout(resolve,2000));}
    }
  }));
}
async function login(username,password,{administrator=true}={}){
  try{
    const result=await request('jellyfin','/Users/AuthenticateByName',{method:'POST',deviceId:'project-'+crypto.randomUUID(),data:{Username:username,Pw:password}});
    if(administrator && !result.User?.Policy?.IsAdministrator)throw new SetupError('username-rejected','Use the Arrchive administrator account.');
    return result;
  }catch(error){if(error.kind==='username-rejected')throw error;throw new SetupError('password-rejected','Jellyfin did not accept this sign-in.');}
}
async function jellyfinAccount(account){
  const info=await request('jellyfin','/System/Info/Public');
  if(!info.StartupWizardCompleted){
    await request('jellyfin','/Startup/Configuration',{method:'POST',data:{UICulture:'en-US',MetadataCountryCode:'US',PreferredMetadataLanguage:'en'}});
    await request('jellyfin','/Startup/User');
    await request('jellyfin','/Startup/User',{method:'POST',data:{Name:account.username,Password:account.password}});
    await request('jellyfin','/Startup/RemoteAccess',{method:'POST',data:{EnableRemoteAccess:true,EnableAutomaticPortMapping:false}});
    await request('jellyfin','/Startup/Complete',{method:'POST'});
  }else if(read('arrchive-jellyfin-key.json',null)){
    const users=await request('jellyfin','/Users');
    const user=users.find(user=>user.Name===account.username && user.Policy?.IsAdministrator);
    if(!user)throw new SetupError('username-rejected','The existing Arrchive administrator name must be kept.');
    await request('jellyfin','/Users/Password?userId='+encodeURIComponent(user.Id),{method:'POST',data:{NewPw:account.password}});
  }
  const session=await login(account.username,account.password);
  const keys=()=>request('jellyfin','/Auth/Keys',{token:session.AccessToken});
  let list=await keys();list=Array.isArray(list)?list:list.Items;
  let issued=list.find(item=>item.AppName==='Arrchive');
  if(!issued){await request('jellyfin','/Auth/Keys?app=Arrchive',{method:'POST',token:session.AccessToken});list=await keys();issued=(Array.isArray(list)?list:list.Items).find(item=>item.AppName==='Arrchive');}
  if(!issued?.AccessToken)throw new SetupError('not-ready','The player did not issue an integration key.');
  write('arrchive-jellyfin-key.json',{token:issued.AccessToken});
  await request('jellyfin','/Sessions/Logout',{method:'POST',token:session.AccessToken});
  return session.User.Id;
}
async function oidcOwner(){
  const account=read('arrchive-account.json',null),subject=process.env.MOS_OIDC_SUBJECT;
  if(!account||!subject||read('arrchive-auth-state.json',{}).resetPending)throw new SetupError('not-ready','Account setup has not finished.');
  if(account.oidcSubject&&account.oidcSubject!==subject)throw new SetupError('failed','MOS identity changed. Use password sign-in and review this installation.');
  let user;
  if(account.userId)user=await request('jellyfin','/Users/'+encodeURIComponent(account.userId));
  else user=(await request('jellyfin','/Users')).find(row=>row.Name===account.username&&row.Policy?.IsAdministrator);
  if(!user?.Policy?.IsAdministrator||user.Policy.IsDisabled)throw new SetupError('failed','The linked Arrchive administrator is unavailable.');
  if(!account.userId||!account.oidcSubject)write('arrchive-account.json',{...account,userId:user.Id,oidcSubject:subject});
  return user;
}
async function managerAccounts(account){
  for(const [service,version]of [['radarr',3],['sonarr',3],['prowlarr',1]]){
    const host=await request(service,'/api/v'+version+'/config/host');
    if(host.authenticationMethod.toLowerCase()!=='external')throw new SetupError('failed',service+' must start behind the Arrchive sign-in before accounts can be prepared.');
  }
  const form=new URLSearchParams({json:JSON.stringify({web_ui_username:account.username,web_ui_password:account.password,bypass_local_auth:false,bypass_auth_subnet_whitelist_enabled:false,upnp:false,web_ui_upnp:false})});
  const result=await fetch(endpoints.qbittorrent+'/api/v2/app/setPreferences',{method:'POST',headers:{Authorization:'Bearer qbt_'+key('qbittorrent'),'Content-Type':'application/x-www-form-urlencoded'},body:form,signal:AbortSignal.timeout(15000)});
  if(!result.ok)throw new SetupError('not-ready','The downloader did not save its account.');
  const check=await fetch(endpoints.qbittorrent+'/api/v2/auth/login',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:account.username,password:account.password}),signal:AbortSignal.timeout(15000)});
  if(!check.ok || !check.headers.get('set-cookie'))throw new SetupError('not-ready','The downloader did not confirm its sign-in.');
  await downloaderProxy();
}
async function downloaderProxy(){
  let address;
  try{({address}=await dns.lookup('gateway',{family:4}));}catch{}
  const privateAddress=address&&/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address);
  const current=await request('qbittorrent','/api/v2/app/preferences');
  const domains=[...new Set((current.web_ui_domain_list||'').split(';').filter(Boolean).concat(process.env.PUBLIC_HOST||'arrchive.localhost','qbittorrent','localhost','127.0.0.1'))].sort().join(';');
  const desired={bypass_local_auth:false,bypass_auth_subnet_whitelist_enabled:Boolean(privateAddress),bypass_auth_subnet_whitelist:privateAddress?address+'/32':'',web_ui_reverse_proxy_enabled:false,web_ui_domain_list:domains};
  if(Object.keys(desired).every(key=>current[key]===desired[key]))return;
  const response=await fetch(endpoints.qbittorrent+'/api/v2/app/setPreferences',{method:'POST',headers:{Authorization:'Bearer qbt_'+key('qbittorrent'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({json:JSON.stringify(desired)}),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new SetupError('not-ready','The downloader could not prepare its protected gateway.');
}
async function libraries(){
  let current=await request('jellyfin','/Library/VirtualFolders');
  let changed=false;
  for(const [name,type,folder]of [['Movies','movies','/data/media/movies'],['Series','tvshows','/data/media/tv']]){
    if(current.some(library=>library.Locations?.includes(folder)))continue;
    if(current.some(library=>library.Name===name))await request('jellyfin','/Library/VirtualFolders/Paths?refreshLibrary=false',{method:'POST',data:{Name:name,PathInfo:{Path:folder}}});
    else await request('jellyfin','/Library/VirtualFolders?'+new URLSearchParams({name,collectionType:type,refreshLibrary:'false'}),{method:'POST',data:{LibraryOptions:{EnableRealtimeMonitor:true,SaveLocalMetadata:false,SaveSubtitlesWithMedia:false,SaveLyricsWithMedia:false,SaveTrickplayWithMedia:false,PathInfos:[{Path:folder}]}}});
    changed=true;
    current=await request('jellyfin','/Library/VirtualFolders');
  }
  if(changed)await request('jellyfin','/Library/Refresh',{method:'POST'});
}
let importNotificationsConfigured=false;
async function configureImportNotifications(){
  if(importNotificationsConfigured)return;
  const token=read('arrchive-jellyfin-key.json',null)?.token;
  if(!token)throw new SetupError('not-ready','The player integration key is not available.');
  const task=(await request('jellyfin','/ScheduledTasks')).find(task=>task.Key==='RefreshLibrary');
  if(!task)throw new SetupError('not-ready','The player library scan task is not available.');
  const url=endpoints.jellyfin+'/ScheduledTasks/Running/'+encodeURIComponent(task.Id);
  const route='/api/v3/notification';
  const name='Arrchive Jellyfin library updates';
  for(const service of ['radarr','sonarr']){
    const current=(await request(service,route)).find(connection=>connection.name===name);
    if(current && current.implementation!=='MediaBrowser')continue;
    const schema=(await request(service,route+'/schema')).find(connection=>connection.implementation==='Webhook');
    if(!schema)throw new SetupError('not-ready',service+' could not prepare Jellyfin library updates.');
    const values={url,headers:[{key:'Authorization',value:'MediaBrowser Token="'+token+'"'}]};
    const fields=schema.fields.map(field=>Object.hasOwn(values,field.name)?{...field,value:values[field.name]}:field);
    const data={...schema,name,fields,onDownload:true,onUpgrade:true};
    if(current)await request(service,route+'/'+current.id,{method:'PUT',data:{...data,id:current.id}});
    else await request(service,route,{method:'POST',data});
  }
  importNotificationsConfigured=true;
}
async function managerConnections(quality=settings().quality){
  const profileName=presets[quality];
  if(!profileName)throw new SetupError('failed','Choose one of the three quality presets.');
  for(const service of ['radarr','sonarr']){
    const profiles=await request(service,'/api/v3/qualityprofile');
    const profile=profiles.find(item=>item.name===profileName);
    const folder=service==='radarr'?'/data/media/movies':'/data/media/tv';
    const roots=await request(service,'/api/v3/rootfolder');
    if(!profile || !roots.some(item=>item.path===folder))throw new SetupError('not-ready','The media folders and quality profiles are still being prepared.');
    const servers=await request('seerr','/api/v1/settings/'+service);
    const current=servers.find(server=>server.name==='Arrchive '+service);
    const endpoint=new URL(endpoints[service]);
    const data={tags:[],is4k:false,isDefault:true,syncEnabled:true,preventSearch:false,tagRequests:false,overrideRule:[],...(service==='radarr'?{minimumAvailability:'released'}:{seriesType:'standard',animeSeriesType:'anime',enableSeasonFolders:true}),...current,name:'Arrchive '+service,hostname:endpoint.hostname,port:Number(endpoint.port),useSsl:false,baseUrl:endpoint.pathname,apiKey:key(service),activeProfileId:profile.id,activeProfileName:profile.name,activeDirectory:folder};
    delete data.id;
    if(!current)await request('seerr','/api/v1/settings/'+service,{method:'POST',data});
    else if(Object.keys(data).some(field=>JSON.stringify(current[field])!==JSON.stringify(data[field])))await request('seerr','/api/v1/settings/'+service+'/'+current.id,{method:'PUT',data});
  }
}
async function discoveryAccount(account){
  const endpoint=new URL(endpoints.jellyfin);
  const configured=await request('seerr','/api/v1/settings/jellyfin').catch(()=>null);
  await request('seerr','/api/v1/auth/jellyfin',{method:'POST',data:{username:account.username,password:account.password,email:account.email || account.username,serverType:2,...(!configured?.ip?{hostname:endpoint.hostname,port:Number(endpoint.port),useSsl:false,urlBase:''}:{})}});
  await request('seerr','/api/v1/settings/jellyfin',{method:'POST',data:{ip:endpoint.hostname,port:Number(endpoint.port),useSsl:false,urlBase:'',externalHostname:publicUrls().watch}});
  const synced=await request('seerr','/api/v1/settings/jellyfin/library/sync',{method:'POST',data:{}});
  for(const library of synced.filter(item=>['Movies','Series'].includes(item.name)))await request('seerr','/api/v1/settings/jellyfin/library/'+encodeURIComponent(library.id),{method:'PUT',data:{enabled:true}});
  await managerConnections();
  await request('seerr','/api/v1/settings/initialize',{method:'POST',data:{}});
}
function publicUrls(){
  const host=process.env.PUBLIC_HOST || 'arrchive.localhost';
  const scheme=process.env.PUBLIC_SCHEME || 'http';
  if(!/^[a-z0-9.-]+$/i.test(host) || !['http','https'].includes(scheme))throw new SetupError('failed','The app address is invalid.');
  const dot=host.indexOf('.');
  const first=dot<0?host:host.slice(0,dot),domain=dot<0?'':host.slice(dot);
  return Object.fromEntries(['watch','requests','sources','movies','series','downloads'].map(suffix=>[suffix,['sources','movies','series','downloads'].includes(suffix)?scheme+'://'+host+'/'+suffix+'/':scheme+'://'+first+'-'+suffix+domain+'/']));
}
let oidcWork;
function configureOidc(){
  return oidcWork??=require('./jellyfin-oidc.cjs').configure({request,owner:oidcOwner,watchUrl:publicUrls().watch,readState:()=>read('arrchive-jellyfin-oidc.json',{}),saveState:value=>write('arrchive-jellyfin-oidc.json',value)}).finally(()=>{oidcWork=null;});
}
const enhancedConfigRoute='/Plugins/f69e946a-4b3c-4e9a-8f0a-8d7c1b2c4d9b/Configuration';
const discoveryNavCss=`/* Arrchive discovery navigation */
@media (min-width: 62rem) {
  #je-native-tab-link-recommendations { width: auto; padding-inline: .75em; gap: .35em; }
  #je-native-tab-link-recommendations::after { content: "Discover"; }
}`;
let enhancedConfigurationWarning=false;
async function configureJellyfinDiscovery(){
  const seerrKey=key('seerr');
  if(!seerrKey)return;
  const urls=publicUrls();
  const mapping=urls.watch+'|'+urls.requests;
  try{
    const current=await request('jellyfin',enhancedConfigRoute);
    if(typeof current?.JellyseerrEnabled!=='boolean')throw Error('Missing Jellyfin Enhanced settings');

    // Seed the preview when first connecting Seerr. Keep later UI choices.
    const defaults=current.JellyseerrApiKey?{}:{
      JellyseerrEnabled:true,
      JellyseerrShowSearchResults:true,
      JellyseerrUseMoreInfoModal:true,
      JellyseerrAutoImportUsers:true,
      RecommendationsPageEnabled:true,
      RecommendationsUseNativeTab:true,
      DownloadsPageEnabled:true,
      DownloadsUseNativeTab:true
    };
    const mappings=(current.JellyseerrUrlMappings || '').split('\n').map(line=>line.trim()).filter(Boolean);
    const otherMappings=mappings.filter(line=>line.split('|')[0].trim().replace(/\/$/,'').toLowerCase()!==urls.watch.slice(0,-1).toLowerCase());
    const configuredScan=read('arrchive-seerr-scan.json',false);
    const desired={
      ...defaults,
      ...(!configuredScan?{TriggerSeerrScanOnItemAdded:true}:{}),
      JellyseerrUrls:endpoints.seerr,
      JellyseerrApiKey:seerrKey,
      JellyseerrUrlMappings:[mapping,...otherMappings].join('\n')
    };
    if(Object.entries(desired).some(([field,value])=>current[field]!==value)){
      await request('jellyfin',enhancedConfigRoute,{method:'POST',data:{...current,...desired}});
    }
    if(!configuredScan)write('arrchive-seerr-scan.json',true);
    enhancedConfigurationWarning=false;
  }catch{
    if(!enhancedConfigurationWarning)console.warn('Jellyfin discovery configuration is pending. Arrchive will retry.');
    enhancedConfigurationWarning=true;
  }
}
async function reconcile(){
  if(!read('arrchive-account.json',null))return;
  await configureJellyfinDiscovery();
  await configureBranding();
  await configureImportNotifications();
  if(process.env.MOS_OIDC_SUBJECT)await oidcOwner();
  await configureOidc();
  await downloaderProxy();await libraries();await managerConnections();
}
async function provision(account){
  if(typeof account?.username!=='string' || typeof account.password!=='string' || account.password.length<8 || !/^[^\s@:]+@[^\s@]+\.[^\s@]+$/.test(account.username))throw new SetupError('password-rejected','Choose an email sign-in and a password of at least eight characters.');
  if(!mediaStorageAvailable())throw new SetupError('failed','The selected media folder cannot be read. Check the drive and its permissions in MOS before retrying setup.');
  requireWritableConfiguration();
  await waitReady();
  onboarding.initialize();
  // The account helper runs in a separate process. Persist revocation before
  // changing any credential, including when a later integration step fails.
  const authState={epoch:crypto.randomBytes(32).toString('hex'),resetPending:true};
  write('arrchive-auth-state.json',authState);
  const userId=await jellyfinAccount(account);
  await managerAccounts(account);
  for(let attempt=0;;attempt++){
    try{await libraries();await configureImportNotifications();await discoveryAccount(account);break;}
    catch(error){if(attempt>=30)throw error;await new Promise(resolve=>setTimeout(resolve,2000));}
  }
  await configureJellyfinDiscovery();
  await configureBranding();
  write('arrchive-account.json',{...read('arrchive-account.json',{}),username:account.username,userId});
  write('arrchive-auth-state.json',{...authState,resetPending:false});
  await configureOidc();
}
async function changeQuality(quality){
  if(!Object.hasOwn(presets,quality))throw new SetupError('failed','Choose one of the three quality presets.');
  requireWritableConfiguration();
  const before=settings();
  try{await managerConnections(quality);write('arrchive-settings.json',{...before,quality});}
  catch(error){try{await managerConnections(before.quality);}catch{throw new SetupError('not-ready','Quality could not be saved or restored. Check the manager connections before requesting media.');}throw error;}
}
module.exports={SetupError,endpoints,settings,read,request,waitReady,provision,reconcile,login,publicUrls,changeQuality,changeTheme,presets,mediaStorageAvailable,oidcOwner,configureOidc,onboarding};
