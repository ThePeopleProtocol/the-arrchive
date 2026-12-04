const {spawn}=require('node:child_process');
const {local,request,configureManager}=require('/app/mos-api.cjs');
const server=spawn(process.execPath,['/app/dist/index.js'],{stdio:'inherit'});
let reconciling=false;
async function reconcile() {
  if(reconciling)return;
  reconciling=true;
  try {
    await request(local,'/auth/me');
    await configureManager('radarr');
    await configureManager('sonarr');
    if(process.env.MOS_JELLYFIN_URL) {
      const endpoint=new URL(process.env.MOS_JELLYFIN_URL);
      const current=await request(local,'/settings/jellyfin');
      const desired={ip:endpoint.hostname,port:Number(endpoint.port||8096),useSsl:endpoint.protocol==='https:',urlBase:endpoint.pathname.replace(/\/$/,''),...(process.env.MOS_JELLYFIN_EXTERNAL_URL?{externalHostname:process.env.MOS_JELLYFIN_EXTERNAL_URL}:{})};
      if(Object.keys(desired).some(field=>current[field]!==desired[field]))await request(local,'/settings/jellyfin',{data:desired});
    }
  } catch { /* Missing connections are retried when the app or its provider returns. */ }
  finally {reconciling=false;}
}
const timer=setInterval(()=>void reconcile(),15000);
void reconcile();
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{clearInterval(timer);server.kill(signal);});
server.on('error',()=>{clearInterval(timer);console.error('The discovery service could not start.');process.exitCode=1;});
server.on('exit',code=>{clearInterval(timer);process.exit(code ?? 1);});
