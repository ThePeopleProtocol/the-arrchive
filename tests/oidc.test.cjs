const {test}=require('node:test');
const assert=require('node:assert/strict');
const oidc=require('../.mos/arrchive/oidc.cjs');
test('MOS sign-in requires every provisioned value and HTTPS',()=>{
  const before={...process.env};
  try{
    for(const key of ['ISSUER','CLIENT_ID','CLIENT_SECRET','SUBJECT'])process.env['MOS_OIDC_'+key]='test';
    process.env.PUBLIC_SCHEME='https';assert.equal(oidc.enabled(),true);
    delete process.env.MOS_OIDC_SUBJECT;assert.equal(oidc.enabled(),false);
    process.env.MOS_OIDC_SUBJECT='test';process.env.PUBLIC_SCHEME='http';assert.equal(oidc.enabled(),false);
  }finally{for(const key of Object.keys(process.env))if(!(key in before))delete process.env[key];Object.assign(process.env,before);}
});
test('only the provisioned stable owner subject and owner group are accepted, never email',()=>{
  const before=process.env.MOS_OIDC_SUBJECT;process.env.MOS_OIDC_SUBJECT='stable-owner';
  try{
    assert.doesNotThrow(()=>oidc.assertOwner({sub:'stable-owner',groups:['mos-owner'],email_verified:false}));
    for(const claims of [null,{sub:'someone-else',groups:['mos-owner'],email:'owner@example.org'},{sub:'stable-owner',groups:[]},{sub:'stable-owner',groups:'mos-owner'}])assert.throws(()=>oidc.assertOwner(claims));
  }finally{if(before===undefined)delete process.env.MOS_OIDC_SUBJECT;else process.env.MOS_OIDC_SUBJECT=before;}
});
test('unsolicited callbacks fail before discovery or code exchange',async()=>{
  await assert.rejects(oidc.complete({headers:{}},new URL('https://project.invalid/auth/mos/callback?code=forged&state=forged')),/expired/);
  assert.match(oidc.clearCookie(),/HttpOnly; Secure; SameSite=Lax/);
  assert.match(oidc.clearCookie(),/Max-Age=0/);
});
test('failed MOS starts retain validated settings intent for password fallback',()=>{
  const request={headers:{}};
  const failed=new URL('https://project.test/auth/mos?view=settings&section=quality&tab=discover&returnTo=//foreign.test');
  assert.equal(oidc.failurePath(request,failed),'/?view=settings&section=quality&tab=discover&signIn=failed');
  const unsolicited=new URL('https://project.test/auth/mos/callback?view=settings&returnTo=%2Fsources%2F');
  assert.equal(oidc.failurePath(request,unsolicited),'/?signIn=failed');
});
