const {test}=require('node:test'),assert=require('node:assert/strict');
const {configure}=require('../.mos/arrchive/jellyfin-oidc.cjs');
const env={MOS_OIDC_ISSUER:'https://suite.example/oidc',MOS_OIDC_CLIENT_ID:'project',MOS_OIDC_CLIENT_SECRET:'never-persist-this',MOS_OIDC_SUBJECT:'stable-owner'};
function fixture(initial={Providers:[],Links:[],PreserveAdminPermissions:true}){
  let state=structuredClone(initial);const writes=[];
  const options={env,owner:async()=>({Id:'0123456789abcdef0123456789abcdef'}),watchUrl:'https://watch.example/',request:async(service,route,options={})=>{
    assert.equal(service,'jellyfin');
    if(options.method==='POST'){writes.push({route,data:options.data});if(route.endsWith('/links'))state.Links.push(options.data);else state=structuredClone(options.data);return {};}
    return structuredClone(state);
  }};
  return {options,writes,state:()=>state};
}
test('Jellyfin uses explicit subject links, preserves local policies and never persists the client secret',async()=>{
  const f=fixture();await configure(f.options);
  const provider=f.state().Providers[0];assert.equal(provider.CreateAccounts,false);assert.equal(provider.ManagePermissions,false);assert.equal(provider.ConfidentialSecretRef,'env:MOS_OIDC_CLIENT_SECRET');
  assert.equal(f.state().Links[0].Sub,env.MOS_OIDC_SUBJECT);assert.equal(f.state().AllowSelfServiceLinking,false);
  assert(!JSON.stringify(f.writes).includes(env.MOS_OIDC_CLIENT_SECRET));
  const count=f.writes.length;await configure(f.options);assert.equal(f.writes.length,count);
});
test('conflicting account links are rejected before any configuration writes',async()=>{
  const f=fixture({Providers:[],Links:[{ProviderId:'mos',Sub:'stable-owner',JellyfinUserId:'ffffffffffffffffffffffffffffffff'}]});
  await assert.rejects(configure(f.options),/Conflicting/);assert.equal(f.writes.length,0);
});
test('OIDC opt-out disables only the managed provider and keeps links and other providers',async()=>{
  const f=fixture({Providers:[{Id:'other',Enabled:true},{Id:'mos',Enabled:true}],Links:[{ProviderId:'mos',Sub:'stable-owner',JellyfinUserId:'0123456789abcdef0123456789abcdef'}]});
  await configure({...f.options,env:{},owner:()=>{throw Error('Owner should not be read');}});
  assert.equal(f.state().Providers[0].Enabled,true);assert.equal(f.state().Providers[1].Enabled,false);assert.equal(f.state().Links.length,1);
});
test('a concurrent matching link is accepted, but a conflicting one is never adopted',async()=>{
  for(const conflict of [false,true]){
    const f=fixture(),original=f.options.request;
    f.options.request=async(service,route,options={})=>{
      if(route.endsWith('/links')&&options.method==='POST'){
        await original(service,route,{...options,data:{...options.data,...(conflict?{JellyfinUserId:'ffffffffffffffffffffffffffffffff'}:{})}});
        throw Object.assign(Error('Link already created'),{statusCode:409});
      }
      return original(service,route,options);
    };
    if(conflict)await assert.rejects(configure(f.options));else await assert.doesNotReject(configure(f.options));
    assert.equal(f.state().Links.length,1);
  }
});
test('Jellyfin string enum responses do not cause repeated configuration writes',async()=>{
  const f=fixture();await configure(f.options);f.state().Providers[0].ClientType='Confidential';
  const count=f.writes.length;await configure(f.options);assert.equal(f.writes.length,count);
});
