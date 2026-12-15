const {test}=require('node:test'),assert=require('node:assert/strict');
const {configure}=require('../.mos/arrchive/jellyfin-oidc.cjs');
const env={MOS_OIDC_ISSUER:'https://suite.example/oidc',MOS_OIDC_CLIENT_ID:'project',MOS_OIDC_CLIENT_SECRET:'never-persist-this',MOS_OIDC_SUBJECT:'stable-owner'};
const ownerId='0123456789abcdef0123456789abcdef';
function fixture(){
  let state={configuration:{publicJellyfinUrl:'',issuerUrl:'',clientId:'',scopes:'openid profile groups',justInTimeProvisioning:true,requiredGroup:'',adminGroup:'',requiredAmr:'',showSignInButton:false,localLoginPolicy:0},clientSecretSet:false},known={},links=[];const writes=[];
  const options={env:{...env},owner:async()=>({Id:ownerId}),watchUrl:'https://watch.example/',readState:()=>known,saveState:value=>{known=value;},request:async(service,route,options={})=>{
    assert.equal(service,'jellyfin');
    if(options.method==='POST'){
      writes.push({route,data:options.data});
      if(route.endsWith('/LinkedIdentities'))links.push({issuer:state.configuration.issuerUrl,subject:options.data.subject,userId:options.data.userId});
      else{state.configuration=structuredClone(options.data.configuration);state.clientSecretSet ||= Boolean(options.data.clientSecret);}
      return {};
    }
    if(options.method==='DELETE'){writes.push({route});links=links.filter(row=>row.userId!==route.split('/').pop());return {};}
    return structuredClone(route.endsWith('/Configuration')?state:links);
  }};
  return {options,writes,state:()=>state,known:()=>known,links:()=>links};
}
test('Jellyfin explicitly links the owner, leaves passwords allowed and keeps secrets out of public configuration and metadata',async()=>{
  const f=fixture();await configure(f.options);
  const config=f.state().configuration;assert.equal(config.justInTimeProvisioning,false);assert.equal(config.localLoginPolicy,0);assert.equal(config.adminGroup,'');assert.equal(config.requiredGroup,'mos-owner');assert.equal(config.clientSecret,undefined);
  assert.equal(f.links()[0].subject,env.MOS_OIDC_SUBJECT);assert.equal(f.links()[0].userId,ownerId);assert(!JSON.stringify(f.known()).includes(env.MOS_OIDC_CLIENT_SECRET));
  const count=f.writes.length;await configure(f.options);assert.equal(f.writes.length,count);
});
test('conflicting subject or user links are rejected before writes',async()=>{
  for(const link of [{issuer:env.MOS_OIDC_ISSUER,subject:'stable-owner',userId:'ffffffffffffffffffffffffffffffff'},{issuer:env.MOS_OIDC_ISSUER,subject:'someone-else',userId:ownerId}]){
    const f=fixture();f.links().push(link);await assert.rejects(configure(f.options),/Conflicting/);assert.equal(f.writes.length,0);
  }
});
test('OIDC opt-out keeps local passwords and identity links and refuses new OIDC login by clearing the client ID',async()=>{
  const f=fixture();await configure(f.options);await configure({...f.options,env:{},owner:()=>{throw Error('Owner should not be read');}});
  assert.equal(f.state().configuration.clientId,'');assert.equal(f.state().configuration.localLoginPolicy,0);assert.equal(f.links().length,1);
});
test('client secret rotation updates the private setting without creating another account link',async()=>{
  const f=fixture();await configure(f.options);const before=f.known().secretHash;f.options.env.MOS_OIDC_CLIENT_SECRET='replacement-private-secret';await configure(f.options);
  assert.notEqual(f.known().secretHash,before);assert.equal(f.links().length,1);assert.equal(f.writes.at(-1).data.clientSecret,'replacement-private-secret');
});
test('a suite address change relinks only the previously recorded owner identity',async()=>{
  const f=fixture();await configure(f.options);f.options.env.MOS_OIDC_ISSUER='https://new-suite.example/oidc';await configure(f.options);
  assert.equal(f.links().length,1);assert.equal(f.links()[0].issuer,f.options.env.MOS_OIDC_ISSUER);assert.equal(f.links()[0].subject,'stable-owner');assert.equal(f.links()[0].userId,ownerId);
});
test('a concurrent matching link is accepted, but a conflicting one is never adopted',async()=>{
  for(const conflict of [false,true]){
    const f=fixture(),original=f.options.request;
    f.options.request=async(service,route,options={})=>{
      if(route.endsWith('/LinkedIdentities')&&options.method==='POST'){
        await original(service,route,{...options,data:{...options.data,...(conflict?{userId:'ffffffffffffffffffffffffffffffff'}:{})}});throw Object.assign(Error('Link already created'),{statusCode:400});
      }
      return original(service,route,options);
    };
    if(conflict)await assert.rejects(configure(f.options));else await assert.doesNotReject(configure(f.options));assert.equal(f.links().length,1);
  }
});
test('string enum responses remain idempotent and preserve local password access',async()=>{
 const f=fixture();f.state().configuration.localLoginPolicy='Allowed';await configure(f.options);assert.equal(f.state().configuration.localLoginPolicy,'Allowed');const before=f.writes.length;await configure(f.options);assert.equal(f.writes.length,before);await configure({...f.options,env:{}});assert.equal(f.state().configuration.localLoginPolicy,'Allowed');
});
