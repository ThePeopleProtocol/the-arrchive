const crypto=require('node:crypto');
const {intent,localPath}=require('./navigation.js');
const pending=new Map();
let discovered;
const transactionCookie='__Host-project_oidc';
function enabled(){return ['MOS_OIDC_ISSUER','MOS_OIDC_CLIENT_ID','MOS_OIDC_CLIENT_SECRET','MOS_OIDC_SUBJECT'].every(name=>Boolean(process.env[name]))&&process.env.PUBLIC_SCHEME==='https';}
function origin(){return 'https://'+process.env.PUBLIC_HOST;}
function transaction(request){return request.headers.cookie?.split(';').map(value=>value.trim()).find(value=>value.startsWith(transactionCookie+'='))?.slice(transactionCookie.length+1);}
function cookie(value,expired=false){return transactionCookie+'='+value+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age='+(expired?0:300);}
async function configuration(){
  if(!enabled())throw Error('MOS sign-in is disabled');
  const client=await import('openid-client');
  discovered??=client.discovery(new URL(process.env.MOS_OIDC_ISSUER),process.env.MOS_OIDC_CLIENT_ID,{id_token_signed_response_alg:'RS256'},client.ClientSecretBasic(process.env.MOS_OIDC_CLIENT_SECRET),{timeout:10,execute:[client.enableNonRepudiationChecks]}).catch(error=>{discovered=null;throw error;});
  const config=await discovered;
  return {client,config};
}
function assertOwner(claims){
  if(claims?.sub!==process.env.MOS_OIDC_SUBJECT||!Array.isArray(claims.groups)||!claims.groups.includes('mos-owner'))throw Error('Unknown MOS identity');
}
async function begin(request,url,epoch){
  for(const [id,value]of pending)if(value.expires<Date.now())pending.delete(id);
  if(pending.size>=100)throw Error('Too many sign-in requests');
  const {client,config}=await configuration(),id=crypto.randomBytes(32).toString('base64url');
  const verifier=client.randomPKCECodeVerifier(),state=client.randomState(),nonce=client.randomNonce();
  pending.set(id,{verifier,state,nonce,epoch,expires:Date.now()+300000,target:intent(url.searchParams)});
  return {cookie:cookie(id),location:client.buildAuthorizationUrl(config,{redirect_uri:origin()+'/auth/mos/callback',scope:'openid profile email groups',state,nonce,code_challenge:await client.calculatePKCECodeChallenge(verifier),code_challenge_method:'S256'}).href};
}
async function complete(request,url){
  const id=transaction(request),saved=pending.get(id);pending.delete(id);
  if(!saved||saved.expires<Date.now())throw Error('Sign-in expired');
  const {client,config}=await configuration();
  const tokens=await client.authorizationCodeGrant(config,new URL(url.pathname+url.search,origin()),{pkceCodeVerifier:saved.verifier,expectedState:saved.state,expectedNonce:saved.nonce,idTokenExpected:true});
  const claims=tokens.claims();assertOwner(claims);
  return {accessToken:tokens.access_token,expires:Math.min(claims.exp*1000,Date.now()+900000),epoch:saved.epoch,returnTo:localPath(saved.target)};
}
async function verify(accessToken){
  const {client,config}=await configuration();
  assertOwner(await client.fetchUserInfo(config,accessToken,process.env.MOS_OIDC_SUBJECT));
}
function failurePath(request,url){
  const saved=pending.get(transaction(request));
  const target=url.pathname==='/auth/mos'?intent(url.searchParams):saved?.target||{};
  return localPath(target,'failed');
}
module.exports={enabled,begin,complete,verify,assertOwner,failurePath,clearCookie:()=>cookie('',true)};
