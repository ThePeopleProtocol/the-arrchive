const test=require('node:test');
const assert=require('node:assert/strict');
const {returnPath,authorizeAdministrator}=require('../.mos/arrchive/admin-session.cjs');

test('a sign-in return destination stays inside the three administrator interfaces',()=>{
  assert.equal(returnPath('/sources/settings/indexers?tab=all'),'/sources/settings/indexers?tab=all');
  for(const path of ['//evil.example/sources','https://evil.example/sources','/sources/../../api/quality','/sources\\evil','/sources/%2f..','/movies%2fapi','/series\r\nLocation: https://evil.example','/sources-other/','/watch/'])assert.equal(returnPath(path),null,path);
});

test('missing, expired and viewer sessions never reach the identity service or authorize access',async()=>{
  const verify=()=>{throw Error('Must not be used');};
  assert.equal(await authorizeAdministrator(null,verify),401);
  assert.equal(await authorizeAdministrator({expires:0,administrator:true},verify),401);
  assert.equal(await authorizeAdministrator({expires:Date.now()+60000,administrator:false},verify),403);
});

test('administrator checks fail closed, deduplicate concurrent verification and notice revoked roles',async()=>{
  const session={expires:Date.now()+60000,administrator:true};let checks=0;
  const verify=async()=>{checks++;return {Policy:{IsAdministrator:true}};};
  assert.deepEqual(await Promise.all([authorizeAdministrator(session,verify),authorizeAdministrator(session,verify)]),[200,200]);
  assert.equal(checks,1);
  session.verifiedUntil=0;
  assert.equal(await authorizeAdministrator(session,async()=>({Policy:{IsAdministrator:false}})),403);
  const disabled={expires:Date.now()+60000,administrator:true};
  assert.equal(await authorizeAdministrator(disabled,async()=>({Policy:{IsAdministrator:true,IsDisabled:true}})),403);
  for(const [statusCode,expected]of [[401,401],[403,401],[503,503]]){
    assert.equal(await authorizeAdministrator({expires:Date.now()+60000,administrator:true},async()=>{throw {statusCode};}),expected);
  }
});

test('logout while identity verification is in flight prevents access',async()=>{
  const session={expires:Date.now()+60000,administrator:true};let release;
  const authorization=authorizeAdministrator(session,()=>new Promise(resolve=>{release=resolve;}));
  await new Promise(resolve=>setImmediate(resolve));session.expires=0;release({Policy:{IsAdministrator:true}});
  assert.equal(await authorization,401);
});
