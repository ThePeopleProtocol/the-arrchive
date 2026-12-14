const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),mos=process.env.MOS_SOURCE_ROOT;
assert(mos&&process.env.OIDC_TEST_CERT&&process.env.OIDC_TEST_KEY&&process.env.OIDC_TEST_MODULE_ROOT);
const {OidcProviderService}=require(path.join(mos,'suite-manager/backend/src/oidc/oidc-provider-service.cjs'));
const {loadOidcState}=require(path.join(mos,'suite-manager/backend/src/oidc/oidc-state.cjs'));
const oidc=require(path.join(process.env.OIDC_TEST_MODULE_ROOT,'oidc.cjs'));
const state=loadOidcState(path.join(root,'.lab/oidc-protocol-state'));
const clientId='project-protocol-test',secret=crypto.randomBytes(32).toString('hex'),ownerCookie=crypto.randomBytes(32).toString('hex');
let issuer,server,available=true,corruptToken=false,signatureAltered=false;
const app='https://localhost:33333';
const service=new OidcProviderService({
  clients:{issuer:()=>issuer,requiresPkce:()=>true,find:id=>available&&id===clientId?{client_id:clientId,client_secret:secret,grant_types:['authorization_code'],redirect_uris:[app+'/auth/mos/callback'],response_types:['code'],token_endpoint_auth_method:'client_secret_basic'}:undefined},
  state,owner:()=>({email:'owner@example.test',name:'Protocol owner'}),
  setup:{status:token=>({status:token===ownerCookie?'signed-in':'signed-out'})}
});
async function callback(start,{changeNonce=false,changePkce=false}={}){
  const cookies=new Map([['mos_session',ownerCookie]]),url=new URL(start.location);
  if(changeNonce)url.searchParams.set('nonce','different-nonce');
  if(changePkce)url.searchParams.set('code_challenge','a'.repeat(43));
  let next=url.href;
  for(let n=0;n<12;n++){
    const response=await fetch(next,{redirect:'manual',headers:{Cookie:[...cookies].map(([key,value])=>key+'='+value).join('; ')},signal:AbortSignal.timeout(10000)});
    for(const entry of response.headers.getSetCookie()){const pair=entry.split(';')[0],at=pair.indexOf('=');cookies.set(pair.slice(0,at),pair.slice(at+1));}
    const location=response.headers.get('location');assert(location,'Expected authorization redirect');
    next=new URL(location,next).href;
    if(next.startsWith(app+'/auth/mos/callback'))return new URL(next);
  }
  throw Error('Too many authorization redirects');
}
async function begin(){return oidc.begin({headers:{}},new URL(app+'/auth/mos?returnTo=%2Fsources%2F'), 'test-epoch');}
const request=start=>({headers:{cookie:start.cookie.split(';')[0]}});
(async()=>{
  try{
    server=https.createServer({key:fs.readFileSync(process.env.OIDC_TEST_KEY),cert:fs.readFileSync(process.env.OIDC_TEST_CERT)},(req,res)=>{
      req.headers['x-forwarded-proto']='https';
      if(req.url==='/oidc/token'&&corruptToken){
        const end=res.end.bind(res);
        res.end=(body,...args)=>{
          const value=JSON.parse(body.toString()),parts=value.id_token.split('.');
          parts[2]=(parts[2][0]==='a'?'b':'a')+parts[2].slice(1);value.id_token=parts.join('.');signatureAltered=true;
          return end(JSON.stringify(value),...args);
        };
      }
      void service.handle(req,res).catch(()=>{res.writeHead(500);res.end();});
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));issuer='https://localhost:'+server.address().port+'/oidc';
    Object.assign(process.env,{PUBLIC_SCHEME:'https',PUBLIC_HOST:'localhost:33333',MOS_OIDC_ISSUER:issuer,MOS_OIDC_CLIENT_ID:clientId,MOS_OIDC_CLIENT_SECRET:secret,MOS_OIDC_SUBJECT:state.subject});
    const start=await begin(),url=await callback(start),result=await oidc.complete(request(start),url);
    assert.equal(result.epoch,'test-epoch');assert.equal(result.returnTo,'/sources/');assert(result.expires<=Date.now()+900000);
    await oidc.verify(result.accessToken);
    await assert.rejects(oidc.complete(request(start),url),/expired/);
    console.log('REAL_MOS_PROVIDER_PKCE_NONCE_SIGNATURE_USERINFO_AND_REPLAY_CHECK_PASSED');
    for(const change of [{changeNonce:true},{changePkce:true}]){const next=await begin();await assert.rejects(oidc.complete(request(next),await callback(next,change)));}
    const changed=await begin(),changedUrl=await callback(changed);changedUrl.searchParams.set('state','forged');await assert.rejects(oidc.complete(request(changed),changedUrl));
    const browser=await begin();await assert.rejects(oidc.complete({headers:{}},await callback(browser)),/expired/);
    console.log('NONCE_PKCE_STATE_AND_BROWSER_BINDING_TAMPERING_REJECTED');
    corruptToken=true;const signed=await begin();await assert.rejects(oidc.complete(request(signed),await callback(signed)));assert(signatureAltered);corruptToken=false;
    console.log('ALTERED_ID_TOKEN_SIGNATURE_REJECTED');
    available=false;service.forgetClient(clientId);await assert.rejects(oidc.verify(result.accessToken));
    console.log('PROVIDER_CLIENT_REVOCATION_REJECTED');
  }finally{if(server)await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error.code||error.cause?.code||error.message);process.exitCode=1;});
