function returnPath(value){
  if(typeof value!=='string'||value.length>4096||!value.startsWith('/')||value.startsWith('//')||/[\\\r\n]/.test(value))return null;
  const parsed=new URL(value,'http://project.invalid');
  if(!/^\/(sources|movies|series)(?:\/|$)/.test(parsed.pathname))return null;
  if(/%(?:2f|5c|00)/i.test(parsed.pathname))return null;
  return parsed.pathname+parsed.search;
}
async function authorizeAdministrator(signedIn,verify,now=Date.now()){
  if(!signedIn||signedIn.expires<=now)return 401;
  if(!signedIn.administrator)return 403;
  if(!signedIn.verifiedUntil||signedIn.verifiedUntil<=now){
    signedIn.verifying??=Promise.resolve().then(()=>verify(signedIn)).then(user=>{
      signedIn.administrator=Boolean(user.Policy?.IsAdministrator&&!user.Policy?.IsDisabled);
      signedIn.verifiedUntil=Date.now()+5000;
    }).finally(()=>{signedIn.verifying=null;});
    try{await signedIn.verifying;}catch(error){return [401,403].includes(error.statusCode)?401:503;}
  }
  return signedIn.expires<=Date.now()?401:signedIn.administrator?200:403;
}
module.exports={returnPath,authorizeAdministrator};
