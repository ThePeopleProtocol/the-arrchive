const crypto=require('node:crypto');
const configRoute='/OidcLogin/Configuration',linksRoute='/OidcLogin/LinkedIdentities';
const id=value=>String(value).replaceAll('-','').toLowerCase();
async function configure({request,owner,watchUrl,env=process.env,readState=()=>({}),saveState=()=>{}}){
  const response=await request('jellyfin',configRoute),current=response.configuration;
  const known=readState()||{};
  const localLoginAllowed=typeof current.localLoginPolicy==='string'?'Allowed':0;
  const enabled=['MOS_OIDC_ISSUER','MOS_OIDC_CLIENT_ID','MOS_OIDC_CLIENT_SECRET','MOS_OIDC_SUBJECT'].every(name=>Boolean(env[name]));
  if(!enabled){
    if(current.clientId||current.showSignInButton){
      await request('jellyfin',configRoute,{method:'POST',data:{configuration:{...current,clientId:'',showSignInButton:false,localLoginPolicy:localLoginAllowed}}});
      saveState({...known,enabled:false});
    }
    return;
  }
  const user=await owner(),links=await request('jellyfin',linksRoute);
  const matching=links.find(row=>row.issuer===env.MOS_OIDC_ISSUER&&row.subject===env.MOS_OIDC_SUBJECT);
  if(matching&&id(matching.userId)!==id(user.Id))throw Error('Conflicting Jellyfin identity link');
  const previous=links.find(row=>id(row.userId)===id(user.Id)&&row!==matching);
  const addressMoved=previous&&known.issuer===previous.issuer&&known.subject===previous.subject&&known.subject===env.MOS_OIDC_SUBJECT&&id(known.userId)===id(user.Id);
  if(previous&&!addressMoved)throw Error('Conflicting Jellyfin identity link');
  const desired={...current,publicJellyfinUrl:watchUrl.replace(/\/$/,''),issuerUrl:env.MOS_OIDC_ISSUER,clientId:env.MOS_OIDC_CLIENT_ID,scopes:'openid profile email groups',justInTimeProvisioning:false,requiredGroup:'mos-owner',adminGroup:'',requiredAmr:'',showSignInButton:false,localLoginPolicy:localLoginAllowed};
  const secretHash=crypto.createHash('sha256').update(env.MOS_OIDC_CLIENT_SECRET).digest('hex');
  if(JSON.stringify(desired)!==JSON.stringify(current)||!response.clientSecretSet||known.secretHash!==secretHash){
    await request('jellyfin',configRoute,{method:'POST',data:{configuration:desired,clientSecret:env.MOS_OIDC_CLIENT_SECRET}});
  }
  if(addressMoved)await request('jellyfin',linksRoute+'/'+encodeURIComponent(previous.userId),{method:'DELETE'});
  if(!matching){
    try{await request('jellyfin',linksRoute,{method:'POST',data:{userId:user.Id,subject:env.MOS_OIDC_SUBJECT}});}
    catch(error){
      if(error.statusCode!==400)throw error;
      const latest=await request('jellyfin',linksRoute);
      if(!latest.some(row=>row.issuer===env.MOS_OIDC_ISSUER&&row.subject===env.MOS_OIDC_SUBJECT&&id(row.userId)===id(user.Id)))throw error;
    }
  }
  const next={enabled:true,issuer:env.MOS_OIDC_ISSUER,subject:env.MOS_OIDC_SUBJECT,userId:user.Id,secretHash};
  if(JSON.stringify(next)!==JSON.stringify(known))saveState(next);
}
module.exports={configure};