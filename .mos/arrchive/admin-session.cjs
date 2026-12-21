const {returnPath}=require('./navigation.js');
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
async function queueAdministratorWrite({getSession,authorize,exclusive},write){
  const access=await authorize(getSession());
  if(access!==200)return {status:access};
  return exclusive(async()=>{
    const status=await authorize(getSession());
    return status===200?{status,...await write()}:{status};
  });
}
module.exports={returnPath,authorizeSession,authorizeAdministrator,queueAdministratorWrite};
