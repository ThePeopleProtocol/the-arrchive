const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const manifest=require('../.mos/arrchive/manifest.json');
const {publicUrls}=require('../.mos/arrchive/runtime.cjs');
const contracts=path.join(process.env.MOS_SOURCE_ROOT,'suite-manager/backend/src/apps/package-contracts.cjs');
const {effectiveRouteHost,namespacedPackageId}=require(contracts);

test('Arrchive links match MOS-rendered routes for core and external package identities',()=>{
  const previous={host:process.env.PUBLIC_HOST,scheme:process.env.PUBLIC_SCHEME};
  try{
    const external=namespacedPackageId({repository:'https://github.com/ThePeopleProtocol/the-arrchive',path:'.mos/arrchive',kind:'external-git'},'arrchive');
    for(const id of ['arrchive',external]){
      process.env.PUBLIC_HOST=effectiveRouteHost('arrchive',id)+'.suite.example';process.env.PUBLIC_SCHEME='https';
      const links=publicUrls();
      for(const route of manifest.routes.slice(1)){
        const suffix=route.host.slice('arrchive-'.length);
        if(['sources','movies','series','downloads'].includes(suffix)){
          assert.equal(route.service,'gateway','The native manager must not have a public route around authentication');
          assert.equal(links[suffix],'https://'+process.env.PUBLIC_HOST+'/'+suffix+'/');
        }else assert.equal(links[suffix],'https://'+effectiveRouteHost(route.host,id)+'.suite.example/');
      }
    }
  }finally{
    if(previous.host===undefined)delete process.env.PUBLIC_HOST;else process.env.PUBLIC_HOST=previous.host;
    if(previous.scheme===undefined)delete process.env.PUBLIC_SCHEME;else process.env.PUBLIC_SCHEME=previous.scheme;
  }
});
