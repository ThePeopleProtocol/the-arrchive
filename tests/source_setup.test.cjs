const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sources,candidate,createSetup,identity}=require('../.mos/arrchive/source-setup.cjs');
const schema=source=>({implementation:source.id==='SubsPlease'?'SubsPlease':'Cardigann',fields:[{name:'definitionFile',value:source.id},{name:'baseUrl',value:null},{name:'filter-id',value:0},{name:'cat-id',value:0},{name:'api-url',value:'feed.animetosho.net'},{name:'apiurl',value:'movies-api.accel.li'}]});
async function finished(setup){for(let n=0;n<100;n++){if(!setup.snapshot().running)return setup.snapshot();await new Promise(resolve=>setTimeout(resolve,1));}throw Error('Job stalled');}
function fixture({revokeOnTest=false,fail=null}={}){
  let allowed=true;const rows=[],calls=[];
  const setup=createSetup({authorized:async()=>allowed,request:async(service,route,options={})=>{
    calls.push([route,options.method]);
    if(route.endsWith('/schema'))return sources.map(schema);
    if(route.endsWith('/appprofile'))return [{id:1}];
    if(route.endsWith('/test')){if(revokeOnTest)allowed=false;if(identity(options.data)===fail)throw Error('secret upstream HTML');return {};}
    if(route.endsWith('/indexer')){if(options.method==='POST'){rows.push(options.data);return options.data;}return structuredClone(rows);}
    return {};
  }});
  return {setup,rows,calls};
}
test('presets add passing sources, preserve existing records and retry without duplicates',async()=>{
  const {setup,rows}=fixture({fail:'internetarchive'});
  setup.start('selected');const result=await finished(setup);
  assert.equal(rows.length,4);assert.equal(result.results.find(row=>row.id==='internetarchive').status,'unavailable; manage manually for details');
  assert.ok(!JSON.stringify(result).includes('secret'));
  const before=JSON.stringify(rows);setup.start('selected');await finished(setup);assert.equal(JSON.stringify(rows),before);
  setup.start('additional');await finished(setup);assert.equal(rows.length,7);
  const state=await setup.status();
  assert.equal(state.jobs.selected.results.find(row=>row.id==='internetarchive').status,'unavailable; manage manually for details');
  assert.ok(state.jobs.additional.results.every(row=>row.status==='added'));
  assert.deepEqual(state.configured,rows.map(identity));
});
test('revoked authorization during a test prevents saving and sync',async()=>{
  const {setup,rows,calls}=fixture({revokeOnTest:true});setup.start('selected');const result=await finished(setup);
  assert.equal(rows.length,0);assert.ok(result.sync.startsWith('stopped'));assert.ok(!calls.some(([route])=>route.endsWith('/command')));
});
test('one job at a time; invalid presets rejected',async()=>{
  const {setup}=fixture();assert.throws(()=>setup.start('arbitrary'));
  setup.start('selected');assert.equal(setup.start('additional').preset,'selected');await finished(setup);
});
test('candidate limits Nyaa category, never uses mirrors, and rejects changed secondary host',()=>{
  const nyaa=sources.find(row=>row.id==='nyaasi'),original=schema(nyaa);original.indexerUrls=['https://unreviewed.invalid/'];
  const row=candidate(original,nyaa,{id:5});
  assert.equal(row.fields.find(field=>field.name==='baseUrl').value,'https://nyaa.si/');
  assert.equal(row.fields.find(field=>field.name==='filter-id').value,2);
  assert.equal(row.fields.find(field=>field.name==='cat-id').value,3);
  assert.equal(original.fields.find(field=>field.name==='cat-id').value,0);
  const yts=sources.find(row=>row.id==='yts'),changed=schema(yts);changed.fields.find(field=>field.name==='apiurl').value='evil.invalid';
  assert.throws(()=>candidate(changed,yts,{id:5}));
});
