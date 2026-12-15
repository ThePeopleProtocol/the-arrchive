const message=document.querySelector('#message');
let signedIn=false,refreshing=false;
function continueToService(){
  const value=new URLSearchParams(location.search).get('returnTo');
  if(!value||!value.startsWith('/')||value.startsWith('//')||/[\\\r\n]/.test(value))return;
  const target=new URL(value,location.origin);
  if(target.origin===location.origin&&/^\/(sources|movies|series|downloads)(?:\/|$)/.test(target.pathname))location.replace(target.pathname+target.search);
}
function notice(text){message.textContent=text;message.hidden=!text;}
function showSignIn(){signedIn=false;document.querySelector('#sign-in').hidden=false;document.querySelector('#content').hidden=true;}
async function api(route,method='GET',data){
  let response;
  try{response=await fetch('/api/'+route,{method,headers:{'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});}
  catch{throw Error('The app could not be reached. Check the connection and try again.');}
  if(response.status===401 && route!=='login')showSignIn();
  let result;try{result=await response.json();}catch{throw Error('The app did not respond as expected. Please try again.');}
  if(!response.ok)throw Error(result.error || 'Please try again.');return result;
}
async function refresh({updateQuality=true}={}){
  const status=await api('status');
  signedIn=true;
  document.querySelector('#sign-in').hidden=true;document.querySelector('#content').hidden=false;
  for(const element of document.querySelectorAll('[data-admin]'))element.hidden=!status.canManage;
  for(const [name,url]of Object.entries(status.urls))document.getElementById(name).href=url;
  if(status.watchSignIn)document.querySelector('#watch').href=status.watchSignIn;
  document.querySelector('#watch small').textContent=status.watchSignIn?'Continue with My Own Suite. Jellyfin has its own session.':'Same project email and password. Jellyfin has its own session.';
  document.querySelector('#watch-address').value=status.urls.watch;
  document.querySelector('#requests-address').value=status.urls.requests;
  document.querySelector('#device-username').value=status.username;
  if(updateQuality)document.querySelector('#quality').value=status.quality;
  document.querySelector('#sources-status').textContent=status.sources===null?'Sources could not be checked. Open Prowlarr for details.':status.sources===0?'Add a source to enable automatic downloads.':status.sources+' source'+(status.sources===1?' is':'s are')+' configured. Check Prowlarr for source health.';
  if(status.sources>0&&status.searchable){
    const missing=[status.searchable.movies===0?'movies':null,status.searchable.series===0?'series':null].filter(Boolean);
    if(missing.length)document.querySelector('#sources-status').textContent=status.sources+' source'+(status.sources===1?' is':'s are')+' configured, but automatic search is not enabled for '+missing.join(' and ')+'. Open Prowlarr to check source categories, availability and application sync.';
  }
  if(status.canManage)await refreshSources();
  document.querySelector('#services-status').textContent=status.ready?'All services are reachable.':!status.storage?'Media storage is unavailable. Check your selected drive in MOS.':'Some services are still starting or unavailable. Check the app in MOS.';
}
document.querySelector('#login').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button');button.disabled=true;button.textContent='Signing in…';notice('');
  try{await api('login','POST',{username:form.elements.username.value,password:form.elements.password.value});form.elements.password.value='';await refresh();continueToService();}
  catch(error){notice(error.message);}finally{button.disabled=false;button.textContent='Sign in';}
});
document.querySelector('#quality-form').addEventListener('submit',async event=>{
  event.preventDefault();const button=event.currentTarget.querySelector('button'),quality=document.querySelector('#quality');button.disabled=true;quality.disabled=true;button.textContent='Saving…';notice('');
  try{await api('quality','PUT',{quality:document.querySelector('#quality').value});notice('Quality saved for new requests.');}
  catch(error){notice(error.message);}finally{button.disabled=false;quality.disabled=false;button.textContent='Save quality';}
});
document.querySelector('#logout').addEventListener('click',async()=>{try{await api('logout','POST',{});location.reload();}catch(error){notice(error.message);}});
document.querySelector('#pair-device').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button');button.disabled=true;notice('');
  try{await api('quick-connect','POST',{code:form.elements.code.value.trim()});form.reset();notice('Device approved. It can now sign in as your current project account.');}
  catch(error){notice(error.message);}finally{button.disabled=false;}
});
for(const button of document.querySelectorAll('[data-copy]'))button.addEventListener('click',async()=>{
  const field=document.getElementById(button.dataset.copy);
  try{await navigator.clipboard.writeText(field.value);notice('Copied.');}
  catch{field.focus();field.select();notice('Select and copy the highlighted value.');}
});
void refresh().then(continueToService).catch(()=>{});
async function updateStatus(){
  if(!signedIn || refreshing || document.hidden)return;
  refreshing=true;
  try{await refresh({updateQuality:false});}
  catch{if(signedIn)document.querySelector('#services-status').textContent='The app could not be reached. Check its status in MOS.';else notice('Your settings session has ended. Sign in again to manage settings.');}
  finally{refreshing=false;}
}
setInterval(()=>void updateStatus(),15000);
window.addEventListener('focus',()=>void updateStatus());
document.addEventListener('visibilitychange',()=>void updateStatus());

let sourceRefresh=null,sourcePoll=null,lastSourceJob;
async function refreshSources(){
  if(sourceRefresh)return sourceRefresh;
  sourceRefresh=renderSources().finally(()=>{sourceRefresh=null;});
  return sourceRefresh;
}
async function renderSources(){
  const state=await api('source-setup'),container=document.querySelector('#source-presets');
  clearTimeout(sourcePoll);
  if(!container.children.length){
    for(const [preset,title,description]of [
      ['selected','Add selected public sources','Selected for clearer provenance and fewer identified concerns. These sources may still log activity or contain harmful or copyrighted material. Nothing is guaranteed. Mostly TV and anime; general movie coverage is limited.'],
      ['additional','Add additional public sources','Broader coverage, with historical privacy concerns, less certain moderation or other reputation concerns. Review the sources below before adding.']
    ]){
      const section=document.createElement('details'),heading=document.createElement('summary'),label=document.createElement('span'),subtitle=document.createElement('small'),badge=document.createElement('span'),info=document.createElement('p'),list=document.createElement('ul'),button=document.createElement('button');
      section.className='source-group';section.dataset.preset=preset;
      label.className='source-group-label';label.append(preset==='selected'?'Selected public sources':'Additional public sources');
      subtitle.textContent=state.sources.filter(item=>item.preset===preset).length+' trackers · '+(preset==='selected'?'Clearer provenance, fewer identified concerns':'More coverage, additional concerns');
      label.append(subtitle);badge.className='source-badge';badge.dataset.groupStatus=preset;badge.textContent='Not checked';heading.append(label,badge);
      info.textContent=description;info.className='source-description';list.className='source-list';
      for(const source of state.sources.filter(item=>item.preset===preset)){
        const item=document.createElement('li'),identity=document.createElement('span'),name=document.createElement('strong'),status=document.createElement('span'),address=document.createElement('small'),note=document.createElement('small'),reason=document.createElement('small');
        item.dataset.source=source.id;name.textContent=source.name;status.className='source-badge';status.dataset.status='waiting';status.textContent='Not checked';
        address.textContent=new URL(source.url).hostname;address.className='source-address';note.textContent=source.note;reason.className='source-reason';reason.hidden=true;
        identity.className='source-identity';identity.append(name,address);item.append(identity,status,note,reason);list.append(item);
      }
      button.textContent=title;button.dataset.sourcePreset=preset;
      button.addEventListener('click',async()=>{
        for(const control of container.querySelectorAll('button'))control.disabled=true;
        try{await api('source-setup','POST',{preset});await sourceRefresh;await refreshSources();}
        catch(error){notice(error.message);for(const control of container.querySelectorAll('button'))control.disabled=false;}
      });
      const policy=document.createElement('small');policy.className='source-address-policy';policy.textContent='Tests one reviewed address per tracker. Alternate URLs and mirrors are not tried automatically. Existing sources are kept.';
      const outcome=document.createElement('p');outcome.className='source-outcome';outcome.hidden=true;outcome.setAttribute('aria-live','polite');
      badge.setAttribute('role','status');
      section.append(heading,info,list,outcome,policy,button);container.append(section);
    }
  }
  for(const button of container.querySelectorAll('button'))button.disabled=Boolean(state.job?.running);
  const job=state.job,encoded=JSON.stringify(job);
  if(encoded!==lastSourceJob){
    lastSourceJob=encoded;
    if(job){
      const outcome=container.querySelector('[data-preset="'+job.preset+'"] .source-outcome');
      const completed=job.results.filter(item=>!['waiting','testing'].includes(item.status)).length;
      const added=job.results.filter(item=>item.status==='added').length,existing=job.results.filter(item=>item.status==='already configured').length;
      const unavailable=completed-added-existing;
      outcome.hidden=job.sync==='waiting';
      outcome.textContent=job.sync.startsWith('requested')?'Sync requested for Radarr and Sonarr. Completion is not verified here.':job.sync==='requesting'?'Requesting movie and series sync…':'Application sync: '+job.sync+'.';
      for(const result of job.results){
        const row=Array.from(container.querySelectorAll('[data-source]')).find(item=>item.dataset.source===result.id);if(!row)continue;
        const badge=row.querySelector('.source-badge'),reason=row.querySelector('.source-reason');
        const kind=result.status==='added'?'added':result.status==='already configured'?'existing':['waiting','testing'].includes(result.status)?result.status:'unavailable';
        badge.dataset.status=kind;badge.textContent={added:'Added',existing:'Already configured',waiting:'Waiting',testing:'Testing',unavailable:'Not added'}[kind];
        reason.hidden=kind!=='unavailable';reason.textContent=result.status==='definition unavailable'?'This tracker is missing from Prowlarr\u2019s current definitions.':result.status==='not added'?'Checks stopped before this tracker could be added.':'Connection or validation failed. Open Prowlarr for details; the source was not added.';
      }
      const badge=container.querySelector('[data-group-status="'+job.preset+'"]');
      if(badge){badge.textContent=job.running?completed+'/'+job.results.length+' checked':(added+existing)+' configured · '+unavailable+' not added';badge.dataset.status=job.running?'testing':unavailable?'unavailable':'added';}
      if(!job.running)setTimeout(()=>void updateStatus(),0);
    }
  }
  if(job?.running)sourcePoll=setTimeout(()=>void refreshSources().catch(error=>notice(error.message)),1000);
}

void api('sign-in').then(options=>{
  document.querySelector('#mos-sign-in').hidden=!options.mos;
  document.querySelector('#mos-sign-in-help').hidden=!options.mos;
  document.querySelector('#password-sign-in').open=!options.mos;
  const target=new URLSearchParams(location.search).get('returnTo');
  if(target)document.querySelector('#mos-sign-in').href='/auth/mos?returnTo='+encodeURIComponent(target);
  if(new URLSearchParams(location.search).get('signIn')==='failed')notice('MOS sign-in could not be completed. Try again, or use your project password.');
}).catch(()=>{});
