// Unsaved native tests only. Never creates indexers or triggers application sync.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {sources,createSetup}=require('../../.mos/arrchive/source-setup.cjs');
const {packageId}=require('./lab_target.cjs');
const container='mos-app-'+packageId()+'-prowlarr';
const info=JSON.parse(execFileSync('docker',['inspect',container]))[0];
const env=Object.fromEntries(info.Config.Env.map(value=>{const p=value.indexOf('=');return [value.slice(0,p),value.slice(p+1)];}));
const ip=Object.values(info.NetworkSettings.Networks)[0].IPAddress;
const root='http://'+ip+':9696'+(env.MOS_URL_BASE||'');
async function native(route,options={}){
  const response=await fetch(root+route,{method:options.method||'GET',headers:{'X-Api-Key':env.MOS_API_KEY,'Content-Type':'application/json'},...(options.data?{body:JSON.stringify(options.data)}:{}),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Native test failed');return response.status===204?null:response.json();
}
(async()=>{
  const before=await native('/api/v1/indexer'),staged=[];
  const setup=createSetup({authorized:async()=>true,request:async(service,route,options={})=>{
    assert.equal(service,'prowlarr');
    if(route==='/api/v1/indexer'&&options.method==='POST'){staged.push(options.data);return options.data;}
    if(route==='/api/v1/command')return {};
    return native(route,options);
  }});
  for(const preset of ['selected','additional']){
    setup.start(preset);
    while(setup.snapshot().running)await new Promise(resolve=>setTimeout(resolve,250));
    console.log(JSON.stringify(setup.snapshot()));
  }
  assert.deepEqual(await native('/api/v1/indexer'),before,'Preflight changed configured sources');
  console.log('UNSAVED_NATIVE_PREFLIGHT_PASSED: '+staged.length+'/'+sources.length+' passed; existing sources unchanged; no sync or downloads requested');
})().catch(()=>{console.error('Source preflight failed');process.exitCode=1;});
