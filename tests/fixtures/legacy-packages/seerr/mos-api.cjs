const local = 'http://127.0.0.1:5055/api/v1';
class SetupError extends Error { constructor(kind, detail) { super(detail); this.kind = kind; } }
async function request(base, route, {data, key = process.env.API_KEY} = {}) {
  let response;
  try { response = await fetch(base + route, {
    method: data === undefined ? 'GET' : 'POST',
    headers: {'Content-Type': 'application/json', ...(key ? {'X-Api-Key': key} : {})},
    ...(data === undefined ? {} : {body: JSON.stringify(data)}),
    signal: AbortSignal.timeout(12000),
  }); } catch { throw new SetupError('not-ready', 'A media service cannot be reached yet. Check its connection in MOS and retry.'); }
  if (!response.ok) {
    if(route==='/auth/jellyfin') {
      const failure=await response.json().catch(()=>null);
      if(failure?.message==='INVALID_CREDENTIALS')throw new SetupError('password-rejected','Jellyfin did not accept this sign-in. Use the current Jellyfin administrator name and password.');
      if(failure?.message==='NOT_ADMIN')throw new SetupError('username-rejected','Use a Jellyfin administrator account to connect discovery.');
    }
    const message = route === '/settings/jellyfin' ? 'The media server connection could not be verified yet.' : route === '/settings/jellyfin/library/sync' ? 'The media libraries are not visible to discovery yet.' : route === '/settings/initialize' ? 'Discovery could not save its completed setup.' : 'A media service is not ready to complete its connection.';
    throw new SetupError('not-ready', message + ' Retry setup in MOS.');
  }
  return response.status === 204 ? null : response.json();
}
async function put(route, data) {
  const {id,...writable}=data;
  const response = await fetch(local + route, {method: 'PUT', headers: {'Content-Type':'application/json','X-Api-Key':process.env.API_KEY},body:JSON.stringify(writable),signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw new SetupError('not-ready', 'A media service did not save its connection. Retry setup in MOS.');
}
async function configureManager(kind) {
  const prefix = 'MOS_' + kind.toUpperCase();
  const key = process.env[prefix + '_API_KEY'];
  const endpoint = process.env[prefix + '_URL'];
  if (!endpoint || !key) throw new SetupError('not-ready', 'Connect the movie and television managers in MOS before completing discovery setup.');
  const url = new URL(endpoint);
  const profiles = await request(endpoint, '/api/v3/qualityprofile', {key});
  const presets={saver:'Arrchive Storage Saver',balanced:'Arrchive Balanced',bluray:'Arrchive Blu-ray'};
  const selected=presets[process.env.MOS_MEDIA_PRESET || 'balanced'];
  if(!selected)throw new SetupError('not-ready','Choose a supported request quality preset in MOS.');
  const profile = profiles.find(item => item.name === selected);
  const folder = kind === 'radarr' ? '/data/media/movies' : '/data/media/tv';
  const folders = await request(endpoint, '/api/v3/rootfolder', {key});
  if (!profile || !folders.some(item => item.path === folder)) throw new SetupError('not-ready', 'The shared library or its quality preset is still being prepared. Retry setup in MOS.');
  const existing = await request(local, '/settings/' + kind);
  const current = existing.find(item => item.name === 'Arrchive ' + kind);
  const desired = {tags:[],is4k:false,isDefault:true,syncEnabled:true,preventSearch:false,tagRequests:false,overrideRule:[],...(kind==='radarr' ? {minimumAvailability:'released'} : {seriesType:'standard',animeSeriesType:'anime',enableSeasonFolders:true}),...current,name:'Arrchive ' + kind,hostname:url.hostname,port:Number(url.port || (url.protocol==='https:' ? 443 : 80)),useSsl:url.protocol==='https:',baseUrl:url.pathname.replace(/\/$/,''),apiKey:key,activeProfileId:profile.id,activeProfileName:profile.name,activeDirectory:folder};
  if (current && Object.keys(desired).some(field=>JSON.stringify(current[field])!==JSON.stringify(desired[field]))) await put('/settings/' + kind + '/' + current.id, desired);
  else if(current) return;
  else await request(local, '/settings/' + kind, {data:desired});
}

module.exports={local,SetupError,request,put,configureManager};
