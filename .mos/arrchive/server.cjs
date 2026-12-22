const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const runtime=require('./runtime.cjs');
const oidc=require('./oidc.cjs');
const {returnPath,authorizeSession,authorizeAdministrator,queueAdministratorWrite}=require('./admin-session.cjs');
const {sources,createSetup}=require('./source-setup.cjs');
let sourceOwner=null;
const sourceSetup=createSetup({request:runtime.request,authorized:async()=>{
  if(!sourceOwner||session(sourceOwner.request)!==sourceOwner.session)return false;
  const user=await verifyIdentity(sourceOwner.session);
  return session(sourceOwner.request)===sourceOwner.session&&user.Policy?.IsAdministrator===true&&!user.Policy?.IsDisabled;
}});
const sessions=new Map(),attempts=new Map();
const probes={jellyfin:'/System/Info/Public',seerr:'/api/v1/status',radarr:'/ping',sonarr:'/ping',prowlarr:'/ping',qbittorrent:'/api/v2/app/version',unpackerr:'/api/stats'};
let work=Promise.resolve();
function exclusive(fn){const next=work.then(fn);work=next.catch(()=>{});return next;}
function send(response,status,data){response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});response.end(JSON.stringify(data));}
async function body(request){let text='';for await(const chunk of request){text+=chunk;if(Buffer.byteLength(text)>4096)throw Error('Request too large');}return JSON.parse(text);}
function cookieName(){return process.env.PUBLIC_SCHEME==='https'?'__Host-arrchive_session':'arrchive_session';}
function sessionToken(request){return request.headers.cookie?.split(';').map(value=>value.trim()).find(value=>value.startsWith(cookieName()+'='))?.slice(cookieName().length+1);}
function authState(){return runtime.read('arrchive-auth-state.json',{epoch:'legacy',resetPending:false});}
function session(request){
  const found=sessions.get(sessionToken(request)),state=authState();
  if(found&&(state.resetPending||found.epoch!==state.epoch))found.expires=0;
  return found?.expires>Date.now()?found:null;
}
function cookie(token,expired=false){return cookieName()+'='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(expired?0:43200)+(process.env.PUBLIC_SCHEME==='https'?'; Secure':'');}
async function verifyIdentity(current){
  if(current.auth==='oidc'){
    await oidc.verify(current.oidcAccessToken);
    const user=await runtime.oidcOwner();
    if(user.Id!==current.userId)throw new runtime.SetupError('failed','Sign in again.',401);
    return user;
  }
  return runtime.request('jellyfin','/Users/Me',{token:current.playerToken}).then(user=>{
    if(user.Id!==current.userId)throw new runtime.SetupError('failed','Sign in again.',401);
    return user;
  });
}
function administrator(signedIn){return authorizeAdministrator(signedIn,verifyIdentity);}
async function revoke(signedIn){
  signedIn.expires=0;
  if(signedIn.auth==='oidc')return;
  try{await runtime.request('jellyfin','/Sessions/Logout',{method:'POST',token:signedIn.playerToken});}catch{}
}
async function runtimeHealth(){
  const states=await Promise.all(Object.entries(probes).map(async([name,route])=>{
    try{const response=await fetch(runtime.endpoints[name]+route,{headers:name==='qbittorrent'?{Authorization:'Bearer qbt_'+process.env.QBITTORRENT_KEY}:name==='unpackerr'?{'X-Api-Key':process.env.UNPACKERR_KEY}:{},signal:AbortSignal.timeout(2000)});return [name,response.ok];}catch{return [name,false];}
  }));
  const storage=fs.existsSync('/data');
  return {ready:storage && states.every(([,ready])=>ready),services:Object.fromEntries(states),storage};
}
const server=http.createServer(async(request,response)=>{
  response.setHeader('X-Content-Type-Options','nosniff');
  response.setHeader('Referrer-Policy','same-origin');
  response.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
  try{
    const url=new URL(request.url,'http://localhost');
    if(request.method==='GET'&&url.pathname==='/api/sign-in'){send(response,200,{mos:oidc.enabled()});return;}
    if(request.method==='GET'&&['/auth/mos','/auth/mos/callback'].includes(url.pathname)){
      const failurePath=oidc.failurePath(request,url);
      try{
        const state=authState();if(state.resetPending)throw Error('Account reset pending');
        if(url.pathname==='/auth/mos'){
          const next=await oidc.begin(request,url,state.epoch);
          response.writeHead(302,{Location:next.location,'Set-Cookie':next.cookie,'Cache-Control':'no-store'});response.end();return;
        }
        const result=await oidc.complete(request,url),user=await runtime.oidcOwner();
        await runtime.configureOidc();
        const after=authState();
        if(after.resetPending||after.epoch!==result.epoch)throw Error('Account changed');
        const previous=session(request);if(previous){sessions.delete(sessionToken(request));void revoke(previous);}
        for(const [id,value]of sessions)if(value.expires<Date.now())sessions.delete(id);
        if(sessions.size>=500)throw Error('Too many sessions');
        const token=crypto.randomBytes(32).toString('hex');
        sessions.set(token,{auth:'oidc',epoch:after.epoch,expires:result.expires,administrator:true,username:user.Name,userId:user.Id,oidcAccessToken:result.accessToken});
        response.writeHead(302,{Location:result.returnTo,'Set-Cookie':[cookie(token),oidc.clearCookie()],'Cache-Control':'no-store'});response.end();return;
      }catch{response.writeHead(302,{Location:failurePath,'Set-Cookie':oidc.clearCookie(),'Cache-Control':'no-store'});response.end();return;}
    }
    if(request.method==='GET' && url.pathname==='/api/admin-session'){
      const target=returnPath(request.headers['x-project-uri']);
      const method=request.headers['x-project-method'];
      const expected=(process.env.PUBLIC_SCHEME || 'http')+'://'+process.env.PUBLIC_HOST;
      const websocket=request.headers['x-project-upgrade']?.toLowerCase()==='websocket';
      if(!target||!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(method)){send(response,403,{error:'Use the project links to open its services.'});return;}
      if((request.headers.origin&&request.headers.origin!==expected)||((websocket||!['GET','HEAD','OPTIONS'].includes(method))&&request.headers.origin!==expected)){send(response,403,{error:'Use the project page to change settings.'});return;}
      const signedIn=session(request);
      const status=await administrator(signedIn);
      if(status===401 && method==='GET' && request.headers.accept?.includes('text/html')&&!/\/(?:api|signalr)(?:\/|\?)/i.test(target)){
        response.writeHead(302,{Location:'/?returnTo='+encodeURIComponent(target),'Cache-Control':'no-store'});response.end();return;
      }
      if(status!==200 && request.headers.accept?.includes('text/html')){
        response.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
        response.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Arrchive sign-in</title><link rel="stylesheet" href="/web.css"><main><h1>'+ (status===403?'Administrator access required':'Sign-in temporarily unavailable')+'</h1><p>'+(status===403?'Use the Arrchive administrator account to manage sources and service settings.':'Please return to Arrchive and try again shortly.')+'</p><a class="button" href="/">Back to Arrchive</a></main></html>');return;
      }
      send(response,status,status===200?{authorized:true}:{error:status===403?'Only the Arrchive administrator can open this service.':status===503?'Sign-in could not be checked. Try again shortly.':'Sign in with your Arrchive account.'});return;
    }
    if(request.method==='GET' && url.pathname==='/health'){const status=await runtimeHealth();send(response,status.ready?200:503,status);return;}
    if(request.method==='GET' && url.pathname==='/api/entrypoints'){const urls=runtime.publicUrls();send(response,200,{watch:urls.watch,requests:urls.requests});return;}
    if(request.method==='GET' && (/^\/brand\/(jellyfin|seerr|radarr|sonarr|prowlarr|qbittorrent)\.svg$/.test(url.pathname)||['/icon.svg','/brand/dusk.webp'].includes(url.pathname))){
      response.writeHead(200,{'Content-Type':url.pathname.endsWith('.webp')?'image/webp':'image/svg+xml','Cache-Control':'public, max-age=3600'});response.end(fs.readFileSync(path.join(__dirname,url.pathname)));return;
    }
    if(request.method==='GET' && ['/', '/web.js','/web.css','/navigation.js'].includes(url.pathname)){
      const file=url.pathname==='/'?'web.html':url.pathname.slice(1);
      response.writeHead(200,{'Content-Type':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8','Cache-Control':'no-store'});
      let content=fs.readFileSync(path.join(__dirname,file));
      if(file==='web.html'){
        const urls=runtime.publicUrls();
        content=content.toString()
          .replace('<a id="watch" ','<a id="watch" href="'+urls.watch+'" ')
          .replace('<a id="requests" ','<a id="requests" href="'+urls.requests+'" ');
      }
      response.end(content);return;
    }
    if(!['GET','POST','PUT'].includes(request.method)){send(response,405,{error:'Method not allowed'});return;}
    if(request.method!=='GET'){
      const expected=(process.env.PUBLIC_SCHEME || 'http')+'://'+(process.env.PUBLIC_HOST || 'arrchive.localhost');
      if(request.headers.origin!==expected || (url.pathname!=='/downloads/api/v2/auth/logout'&&request.headers['content-type']!=='application/json')){send(response,403,{error:'Use the Arrchive page to change settings.'});return;}
    }
    if(request.method==='POST' && url.pathname==='/api/login'){
      const state=authState();
      if(state.resetPending){send(response,503,{error:'Account setup has not finished. Retry the password change in MOS.'});return;}
      const input=await body(request);
      if(typeof input.username!=='string' || typeof input.password!=='string'){send(response,400,{error:'Enter your app sign-in.'});return;}
      const fingerprint=crypto.createHash('sha256').update(request.socket.remoteAddress+'\n'+input.username).digest('hex');
      for(const [id,value]of attempts)if(value.until<Date.now())attempts.delete(id);
      const count=attempts.get(fingerprint)||{count:0,until:Date.now()+5*60000};
      if(count.count>=10){send(response,429,{error:'Too many sign-in attempts. Try again in five minutes.'});return;}
      attempts.set(fingerprint,{...count,count:count.count+1});
      let authenticated;
      try{authenticated=await runtime.login(input.username,input.password,{administrator:false});}finally{input.password=null;}
      attempts.delete(fingerprint);
      for(const [id,value]of sessions)if(value.expires<Date.now()){sessions.delete(id);void revoke(value);}
      if(sessions.size>=500){const oldest=sessions.keys().next().value;void revoke(sessions.get(oldest));sessions.delete(oldest);}
      if(!authenticated.AccessToken||!authenticated.User?.Id)throw new runtime.SetupError('not-ready','The player did not confirm the sign-in.');
      const after=authState();
      if(after.resetPending||after.epoch!==state.epoch){await revoke({playerToken:authenticated.AccessToken});send(response,401,{error:'The account changed during sign-in. Please sign in again.'});return;}
      const previous=session(request);if(previous){sessions.delete(sessionToken(request));void revoke(previous);}
      const token=crypto.randomBytes(32).toString('hex');sessions.set(token,{epoch:state.epoch,expires:Date.now()+43200000,administrator:Boolean(authenticated.User.Policy.IsAdministrator),username:authenticated.User.Name,userId:authenticated.User.Id,playerToken:authenticated.AccessToken});
      response.setHeader('Set-Cookie',cookie(token));send(response,200,{signedIn:true});return;
    }
    const signedIn=session(request);
    if(request.method==='POST' && ['/api/logout','/downloads/api/v2/auth/logout'].includes(url.pathname)){
      if(signedIn){signedIn.expires=0;sessions.delete(sessionToken(request));await revoke(signedIn);}
      response.setHeader('Set-Cookie',cookie('',true));send(response,200,{signedIn:false});return;
    }
    if(!signedIn){send(response,401,{error:'Sign in with your Arrchive account.'});return;}
    if(request.method==='POST' && url.pathname==='/api/quick-connect'){
      const access=await authorizeSession(signedIn,verifyIdentity);
      if(access!==200){send(response,access,{error:'Sign in again before connecting a device.'});return;}
      const input=await body(request);
      if(typeof input.code!=='string'||!/^\d{6}$/.test(input.code)){send(response,400,{error:'Enter the six-digit code shown on your device.'});return;}
      if(!signedIn.pairAttempts||signedIn.pairAttempts.until<Date.now())signedIn.pairAttempts={count:0,until:Date.now()+300000};
      if(signedIn.pairAttempts.count++>=10){send(response,429,{error:'Too many code attempts. Try again in five minutes.'});return;}
      try{
        const approved=await runtime.request('jellyfin','/QuickConnect/Authorize?code='+input.code+(signedIn.auth==='oidc'?'&userId='+encodeURIComponent(signedIn.userId):''),{method:'POST',token:signedIn.playerToken});
        send(response,approved?200:400,approved?{approved:true}:{error:'That code is invalid or expired. Check your device and try again.'});
      }catch{send(response,409,{error:'The device could not be connected. Check its code and that Quick Connect is enabled in Jellyfin.'});}
      return;
    }
    if(request.method==='GET' && url.pathname==='/api/status'){
      const access=await authorizeSession(signedIn,verifyIdentity);if(access!==200){send(response,access,{error:access===503?'Your sign-in is temporarily unavailable. Try again shortly.':'Your sign-in has ended. Please sign in again.'});return;}
      const status=await runtimeHealth(),storage=runtime.mediaStorageAvailable();let sources=null,searchable=null;
      if(signedIn.administrator){
        const [indexers,movies,series]=await Promise.all([
          runtime.request('prowlarr','/api/v1/indexer').catch(()=>null),
          runtime.request('radarr','/api/v3/indexer').catch(()=>null),
          runtime.request('sonarr','/api/v3/indexer').catch(()=>null)
        ]);
        if(Array.isArray(indexers))sources=indexers.length;
        const enabled=rows=>Array.isArray(rows)?rows.filter(row=>row.enableAutomaticSearch||row.enableRss).length:null;
        searchable={movies:enabled(movies),series:enabled(series)};
      }
      const urls=runtime.publicUrls();
      const onboarding={};
      if(signedIn.administrator){
        try{onboarding.onboarding=runtime.onboarding.state();}
        catch(error){onboarding.onboardingError=error.message;}
        onboarding.themeEnabled=runtime.settings().themeEnabled!==false;
      }
      send(response,200,{...status,storage,ready:status.ready&&storage,canManage:signedIn.administrator,username:signedIn.username,quality:runtime.settings().quality,urls,watchSignIn:signedIn.auth==='oidc'&&oidc.enabled()?urls.watch+'OidcLogin/Start':null,authMode:signedIn.auth==='oidc'?'mos':'password',sources,searchable,configured:Boolean(runtime.read('arrchive-account.json',null)),...onboarding});return;
    }
    if(request.method==='PUT' && url.pathname==='/api/onboarding'){
      const input=await body(request);
      const result=await queueAdministratorWrite({getSession:()=>session(request),authorize:administrator,exclusive},
        ()=>({step:runtime.onboarding.change(input.from,input.step)}));
      send(response,result.status,result.status===200?{step:result.step}:{error:'Setup progress could not be saved. Check your sign-in and retry.'});return;
    }
    if(url.pathname==='/api/source-setup'){
      const access=await administrator(signedIn);
      if(access!==200){send(response,access,{error:'Only the Arrchive administrator can manage sources.'});return;}
      if(request.method==='GET'){send(response,200,{sources,...await sourceSetup.status()});return;}
      if(request.method==='POST'){
        const input=await body(request);
        if(!['selected','additional'].includes(input.preset)){send(response,400,{error:'Choose a listed source preset.'});return;}
        const active=sourceSetup.snapshot();
        if(active?.running && active.preset!==input.preset){send(response,409,{error:'Another source group is being checked. Wait for it to finish and retry.'});return;}
        if(!active?.running)sourceOwner={request,session:signedIn};
        send(response,202,{job:sourceSetup.start(input.preset)});return;
      }
    }
    if(request.method==='PUT' && url.pathname==='/api/quality'){
      const access=await administrator(signedIn);
      if(access!==200){send(response,access,{error:'Only the Arrchive administrator can change request quality.'});return;}
      const input=await body(request);
      const result=await exclusive(async()=>{
        const current=await administrator(session(request));
        if(current!==200)return current;
        if(input.onboardingStep!==undefined && (input.onboardingStep!=='quality'||runtime.onboarding.state()!=='quality')){
          throw new runtime.SetupError('failed','Setup progress changed. Reload to continue from the saved step.',409);
        }
        await runtime.changeQuality(input.quality);
        return 200;
      });
      send(response,result,result===200?{quality:runtime.settings().quality}:{error:'Your sign-in ended before the change could be applied. Sign in again.'});return;
    }
    if(request.method==='PUT' && url.pathname==='/api/jellyfin-theme'){
      const access=await administrator(signedIn);
      if(access!==200){send(response,access,{error:'Only an Arrchive administrator can change the Jellyfin theme.'});return;}
      const input=await body(request);
      const result=await exclusive(async()=>{
        const status=await administrator(session(request));
        return status===200?{status,...await runtime.changeTheme(input.enabled)}:{status};
      });
      send(response,result.status,result.status===200?{enabled:result.enabled,warning:result.warning}:{error:'Sign in again before changing Jellyfin appearance.'});return;
    }
    send(response,404,{error:'Not found'});
  }catch(error){send(response,error instanceof runtime.SetupError?([400,503].includes(error.statusCode)?error.statusCode:409):400,{error:error instanceof runtime.SetupError?error.message:'The request could not be completed.'});}
});
const timer=setInterval(()=>void exclusive(()=>runtime.reconcile()).catch(()=>{}),15000);
server.listen(8088,'0.0.0.0');
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{clearInterval(timer);server.close(()=>process.exit(0));});
