function returnPath(value){
  if(typeof value!=='string'||value.length>4096||!value.startsWith('/')||value.startsWith('//')||/[\\\r\n]/.test(value))return null;
  const parsed=new URL(value,'http://project.invalid');
  if(!/^\/(sources|movies|series|downloads)(?:\/|$)/.test(parsed.pathname))return null;
  if(/%(?:2f|5c|00)/i.test(parsed.pathname))return null;
  return parsed.pathname+parsed.search;
}
async function authorizeSession(signedIn,verify,now=Date.now()){
  if(!signedIn||signedIn.expires<=now)return 401;
  if(!signedIn.verifiedUntil||signedIn.verifiedUntil<=now){
    signedIn.verifying??=Promise.resolve().then(()=>verify(signedIn)).then(user=>{
      signedIn.administrator=Boolean(user.Policy?.IsAdministrator&&!user.Policy?.IsDisabled);
      if(user.Policy?.IsDisabled)signedIn.expires=0;
      signedIn.verifiedUntil=Date.now()+5000;
    }).finally(()=>{signedIn.verifying=null;});
    try{await signedIn.verifying;}catch(error){if([401,403,404].includes(error.statusCode)){signedIn.expires=0;return 401;}return 503;}
  }
  return signedIn.expires<=Date.now()?401:200;
}
async function authorizeAdministrator(signedIn,verify,now=Date.now()){
  if(!signedIn||signedIn.expires<=now)return 401;
  if(!signedIn.administrator)return 403;
  const status=await authorizeSession(signedIn,verify,now);
  return status===200&&!signedIn.administrator?403:status;
}
module.exports={returnPath,authorizeSession,authorizeAdministrator};
