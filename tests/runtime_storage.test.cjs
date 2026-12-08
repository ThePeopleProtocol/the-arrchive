const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const runtime=require('../.mos/arrchive/runtime.cjs');

test('unreadable media stops account setup before network calls or account changes',async()=>{
  const access=fs.accessSync,fetch=global.fetch;
  let requests=0;
  fs.accessSync=(target,...args)=>{if(target==='/data')throw Object.assign(new Error('permission denied'),{code:'EACCES'});return access(target,...args);};
  global.fetch=async()=>{requests++;throw Error('Network must not be used');};
  try{
    assert.equal(runtime.mediaStorageAvailable(),false);
    await assert.rejects(runtime.provision({username:'owner@example.test',password:'generated-test-password'}),error=>error.kind==='failed' && error.message.includes('Check the drive and its permissions in MOS'));
    assert.equal(requests,0);
  }finally{fs.accessSync=access;global.fetch=fetch;}
});

test('unwritable settings prevent partial account or quality changes',async()=>{
  const access=fs.accessSync,readdir=fs.readdirSync,fetch=global.fetch;
  let requests=0;
  fs.accessSync=(target,...args)=>{if(target==='/data')return;if(target==='/app/config')throw Object.assign(new Error('permission denied'),{code:'EACCES'});return access(target,...args);};
  fs.readdirSync=(target,...args)=>target==='/data'?[]:readdir(target,...args);
  global.fetch=async()=>{requests++;throw Error('Network must not be used');};
  const refused=error=>error.kind==='failed' && error.message.includes('cannot save its settings');
  try{
    await assert.rejects(runtime.provision({username:'owner@example.test',password:'generated-test-password'}),refused);
    await assert.rejects(runtime.changeQuality('saver'),refused);
    assert.equal(requests,0);
  }finally{fs.accessSync=access;fs.readdirSync=readdir;global.fetch=fetch;}
});
