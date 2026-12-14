const providerId='mos';
async function configure({request,owner,watchUrl,env=process.env}){
  const config=await request('jellyfin','/sso/admin/config');
  const current=config.Providers.find(row=>row.Id===providerId);
  const enabled=['MOS_OIDC_ISSUER','MOS_OIDC_CLIENT_ID','MOS_OIDC_CLIENT_SECRET','MOS_OIDC_SUBJECT'].every(name=>Boolean(env[name]));
  if(!enabled&&!current)return;
  const provider={...(current||{}),Id:providerId,Name:'My Own Suite',Enabled:enabled,Authority:env.MOS_OIDC_ISSUER||current?.Authority||'',ClientId:env.MOS_OIDC_CLIENT_ID||current?.ClientId||'',ClientType:typeof current?.ClientType==='string'?'Confidential':1,ConfidentialSecretRef:'env:MOS_OIDC_CLIENT_SECRET',Scopes:['openid','profile','email','groups'],GroupsClaim:'groups',CreateAccounts:false,ManagePermissions:false,AcceptBackChannelLogout:false,SigningAlgorithms:['RS256'],EndpointHosts:[]};
  if(enabled){
    const user=await owner();
    const links=(config.Links||[]).filter(row=>row.ProviderId===providerId);
    if(links.some(row=>(row.Sub===env.MOS_OIDC_SUBJECT&&row.JellyfinUserId.replaceAll('-','')!==user.Id.replaceAll('-',''))||(row.Sub!==env.MOS_OIDC_SUBJECT&&row.JellyfinUserId.replaceAll('-','')===user.Id.replaceAll('-',''))))throw Error('Conflicting Jellyfin identity link');
    const next={...config,PublicAddress:watchUrl.replace(/\/$/,''),AllowSelfServiceLinking:false,SyncProfilePictures:false,UseProviderLogos:false,SignOutOfIdentityProvider:false,InjectLoginButtonIntoForm:false,AddLoginButtonToBranding:true,Providers:[...config.Providers.filter(row=>row.Id!==providerId),provider]};
    if(JSON.stringify(next)!==JSON.stringify(config))await request('jellyfin','/sso/admin/config',{method:'POST',data:next});
    if(!links.some(row=>row.Sub===env.MOS_OIDC_SUBJECT)){
      try{await request('jellyfin','/sso/admin/links',{method:'POST',data:{ProviderId:providerId,Sub:env.MOS_OIDC_SUBJECT,JellyfinUserId:user.Id}});}
      catch(error){
        if(error.statusCode!==409)throw error;
        const latest=await request('jellyfin','/sso/admin/config');
        if(!latest.Links.some(row=>row.ProviderId===providerId&&row.Sub===env.MOS_OIDC_SUBJECT&&row.JellyfinUserId.replaceAll('-','')===user.Id.replaceAll('-','')))throw error;
      }
    }
  }else if(current.Enabled){
    await request('jellyfin','/sso/admin/config',{method:'POST',data:{...config,Providers:config.Providers.map(row=>row.Id===providerId?{...row,Enabled:false}:row)}});
  }
}
module.exports={configure};
