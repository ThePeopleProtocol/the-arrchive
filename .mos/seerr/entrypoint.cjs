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
    if(process.env.MOS_JELLYFIN_EXTERNAL_URL) {
      const current=await request(local,'/settings/jellyfin');
      if(current.externalHostname!==process.env.MOS_JELLYFIN_EXTERNAL_URL) await request(local,'/settings/jellyfin',{data:{externalHostname:process.env.MOS_JELLYFIN_EXTERNAL_URL}});
    }
  } catch { /* Missing connections are retried when the app or its provider returns. */ }
  finally {reconciling=false;}
}
const timer=setInterval(()=>void reconcile(),15000);
void reconcile();
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{clearInterval(timer);server.kill(signal);});
server.on('error',()=>{clearInterval(timer);console.error('The discovery service could not start.');process.exitCode=1;});
server.on('exit',code=>{clearInterval(timer);process.exit(code ?? 1);});
