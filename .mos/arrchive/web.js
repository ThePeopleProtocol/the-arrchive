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

async function refreshSources(){
  const state=await api('source-setup'),container=document.querySelector('#source-presets');
  if(!container.children.length){
    for(const [preset,title,description]of [
      ['selected','Add selected public sources','Selected for clearer provenance and fewer identified concerns. These sources may still log activity or contain harmful or copyrighted material. Nothing is guaranteed. Mostly TV and anime; general movie coverage is limited.'],
      ['additional','Add additional public sources','Broader coverage, with historical privacy concerns, less certain moderation or other reputation concerns. Review the sources below before adding.']
    ]){
      const section=document.createElement('section'),heading=document.createElement('h3'),info=document.createElement('p'),list=document.createElement('ul'),button=document.createElement('button');
      heading.textContent=title;info.textContent=description;
      for(const source of state.sources.filter(item=>item.preset===preset)){
        const item=document.createElement('li');item.textContent=source.name+': '+source.note;list.append(item);
      }
      button.textContent=title;button.dataset.sourcePreset=preset;
      button.addEventListener('click',async()=>{
        for(const control of container.querySelectorAll('button'))control.disabled=true;
        try{await api('source-setup','POST',{preset});await refreshSources();}
        catch(error){notice(error.message);for(const control of container.querySelectorAll('button'))control.disabled=false;}
      });
      section.append(heading,info,list,button);container.append(section);
    }
  }
  for(const button of container.querySelectorAll('button'))button.disabled=Boolean(state.job?.running);
  document.querySelector('#source-job').textContent=state.job?
    (state.job.running?'Checking sources. You can leave this page open. ':'Finished. ')+state.job.results.map(item=>item.name+': '+item.status).join('; ')+'. Application sync: '+state.job.sync+'.':'';
}

void api('sign-in').then(options=>{
  document.querySelector('#mos-sign-in').hidden=!options.mos;
  document.querySelector('#mos-sign-in-help').hidden=!options.mos;
  document.querySelector('#password-sign-in').open=!options.mos;
  const target=new URLSearchParams(location.search).get('returnTo');
  if(target)document.querySelector('#mos-sign-in').href='/auth/mos?returnTo='+encodeURIComponent(target);
  if(new URLSearchParams(location.search).get('signIn')==='failed')notice('MOS sign-in could not be completed. Try again, or use your project password.');
}).catch(()=>{});
