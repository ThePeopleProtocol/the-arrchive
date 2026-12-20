// Policy only: Prowlarr remains the authority for source definitions and validation.
const sources=[
  ['selected','showrss','showRSS','https://showrss.info/','TV feeds; availability and rights vary.'],
  ['selected','internetarchive','Internet Archive','https://archive.org/','Archive material includes works with different rights; check each item.'],
  ['selected','SubsPlease','SubsPlease','https://subsplease.org/','Anime publisher feed; no independent safety guarantee.'],
  ['selected','animetosho-xyz','Anime Tosho','https://animetosho.net/','Mirrors anime submissions; moderation cannot guarantee file safety.'],
  ['selected','nyaasi','Nyaa.si','https://nyaa.si/','English anime, using the provider’s Trusted only filter. This is not a safety certification.'],
  ['additional','yts','YTS','https://yts.pw/','Historical user-data disclosure concerns; domain and operator continuity are uncertain.'],
  ['additional','eztv','EZTV','https://eztvx.to/','Historical takeover and trust concerns. Cloudflare may prevent connection.'],
  ['additional','1337x','1337x','https://1337x.to/','Community malware and moderation reports; Cloudflare may prevent connection.']
].map(([preset,id,name,url,note])=>({preset,id,name,url,note}));
function identity(row){return row.fields?.find(field=>field.name==='definitionFile')?.value || row.implementation;}
function candidate(schema,source,profile){
  const row=structuredClone(schema);delete row.id;
  if(!row.fields?.some(field=>field.name==='baseUrl'))throw Error('Definition changed');
  Object.assign(row,{enable:true,priority:25,appProfileId:profile.id,tags:[]});
  const set=(name,value)=>{const field=row.fields.find(item=>item.name===name);if(field)field.value=value;};
  // Never follow upstream mirror lists or carry credentials into a new source.
  set('baseUrl',source.url);set('baseSettings.queryTimeout',15);
  if(source.id==='nyaasi'){set('filter-id',2);set('cat-id',3);}
  if(source.id==='animetosho-xyz'||source.id==='nyaasi'){set('sonarr_compatibility',true);set('radarr_compatibility',true);}
  const secondary={ 'animetosho-xyz':{'api-url':'feed.animetosho.net'}, yts:{apiurl:'movies-api.accel.li'} };
  for(const [name,host]of Object.entries(secondary[source.id]||{})){
    const value=row.fields.find(field=>field.name===name)?.value;
    if(typeof value!=='string'||new URL(value.includes('://')?value:'https://'+value).hostname!==host)throw Error('Definition changed');
  }
  return row;
}
function createSetup({request,authorized,catalog=sources}){
  let job=null;
  const jobs={};
  const snapshot=()=>job?structuredClone(job):null;
  async function status(){
    const configured=await request('prowlarr','/api/v1/indexer').then(rows=>rows.map(identity)).catch(()=>null);
    return {jobs:structuredClone(jobs),job:snapshot(),configured};
  }
  async function check(){if(!await authorized())throw Error('Sign-in ended');}
  function start(preset){
    if(!['selected','additional'].includes(preset))throw Error('Unknown source preset');
    if(job?.running)return snapshot();
    const chosen=catalog.filter(source=>source.preset===preset);
    job={preset,running:true,results:chosen.map(({id,name})=>({id,name,status:'waiting'})),sync:'waiting'};
    const current=job;
    jobs[preset]=current;
    void (async()=>{
      try{
        await check();
        const [schemas,profiles]=await Promise.all([request('prowlarr','/api/v1/indexer/schema'),request('prowlarr','/api/v1/appprofile')]);
        if(!profiles.length)throw Error('No application profile');
        for(const source of chosen){
          const result=current.results.find(item=>item.id===source.id);
          await check();result.status='testing';
          const existing=await request('prowlarr','/api/v1/indexer');
          if(existing.some(row=>identity(row)===source.id)){result.status='already configured';continue;}
          try{
            const schema=schemas.find(row=>identity(row)===source.id);
            if(!schema){result.status='definition unavailable';continue;}
            const row=candidate(schema,source,profiles[0]);
            await request('prowlarr','/api/v1/indexer/test',{method:'POST',data:row});
            await check();
            // Re-read after the network test: manual setup may have added it meanwhile.
            const latest=await request('prowlarr','/api/v1/indexer');
            if(latest.some(item=>identity(item)===source.id)){result.status='already configured';continue;}
            await check();
            await request('prowlarr','/api/v1/indexer',{method:'POST',data:row});
            result.status='added';
          }catch{await check();result.status='unavailable; manage manually for details';}
        }
        await check();
        try{await request('prowlarr','/api/v1/command',{method:'POST',data:{name:'ApplicationIndexerSync',forceSync:true}});current.sync='requested; check movie and series readiness below';}
        catch{current.sync='could not be requested; open Prowlarr to sync applications';}
      }catch{current.sync='stopped; sign in again or check Prowlarr';for(const item of current.results)if(['waiting','testing'].includes(item.status))item.status='not added';}
      finally{current.running=false;}
    })();
    return snapshot();
  }
  return {start,snapshot,status};
}
module.exports={sources,identity,candidate,createSetup};
