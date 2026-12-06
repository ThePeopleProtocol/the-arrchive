const message=document.querySelector('#message');
function notice(text){message.textContent=text;message.hidden=!text;}
async function api(route,method='GET',data){
  const response=await fetch('/api/'+route,{method,headers:{'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});
  const result=await response.json();if(!response.ok)throw Error(result.error || 'Please try again.');return result;
}
async function refresh(){
  const status=await api('status');
  document.querySelector('#sign-in').hidden=true;document.querySelector('#content').hidden=false;
  for(const element of document.querySelectorAll('[data-admin]'))element.hidden=!status.canManage;
  for(const [name,url]of Object.entries(status.urls))document.getElementById(name).href=url;
  document.querySelector('#quality').value=status.quality;
  document.querySelector('#sources-status').textContent=status.sources===null?'Sources could not be checked. Open Prowlarr for details.':status.sources===0?'Add a source to enable automatic downloads.':status.sources+' source'+(status.sources===1?' is':'s are')+' configured. Check Prowlarr for source health.';
  document.querySelector('#services-status').textContent=status.ready?'All services are reachable.':!status.storage?'Media storage is unavailable. Check your selected drive in MOS.':'Some services are still starting or unavailable. Check the app in MOS.';
}
document.querySelector('#login').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button');button.disabled=true;notice('');
  try{await api('login','POST',{username:form.elements.username.value,password:form.elements.password.value});form.elements.password.value='';await refresh();}
  catch(error){notice(error.message);}finally{button.disabled=false;}
});
document.querySelector('#quality-form').addEventListener('submit',async event=>{
  event.preventDefault();const button=event.currentTarget.querySelector('button');button.disabled=true;notice('');
  try{await api('quality','PUT',{quality:document.querySelector('#quality').value});notice('Quality saved for new requests.');}
  catch(error){notice(error.message);}finally{button.disabled=false;}
});
document.querySelector('#logout').addEventListener('click',async()=>{try{await api('logout','POST',{});location.reload();}catch(error){notice(error.message);}});
void refresh().catch(()=>{});
void api('entrypoints').then(urls=>{for(const [name,url]of Object.entries(urls))document.getElementById(name).href=url;}).catch(()=>notice('The app links could not be loaded. Please reload.'));
