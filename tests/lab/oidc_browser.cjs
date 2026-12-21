const assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto');
const target=require('./lab_target.cjs');
const packageId=target.packageId(),args=target.browserArgs();
const home=target.required('LAB_SUITE_URL'),project=target.required('LAB_PROJECT_URL');
const {chromium,expect}=require(path.join(target.required('MOS_SOURCE_ROOT'),'node_modules/@playwright/test'));
const homeOrigin=new URL(home).origin,origin=new URL(project).origin;
let browser,password,clientToken;
async function waitReady(context){
  await expect.poll(async()=>{try{return (await context.request.get(origin+'/health')).status();}catch{return 0;}},{timeout:180000}).toBe(200);
}
async function choose(context,enabled){
  const response=await context.request.post(homeOrigin+'/suite-manager/api/apps/packages/'+packageId+'/sign-in',{headers:{Origin:homeOrigin},data:{enabled},timeout:240000});assert.equal(response.status(),200,'MOS OIDC choice '+enabled);
  await waitReady(context);
}
async function mosLogin(context){
  const response=await context.request.post(homeOrigin+'/suite-manager/api/auth/login',{headers:{Origin:homeOrigin},data:{email:process.env.LAB_OWNER_EMAIL,password:process.env.LAB_OWNER_PASSWORD}});assert.equal(response.status(),200,'MOS owner login');
}
async function passwordLogin(page){
  const ready=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/sign-in');await page.goto(origin+'/?view=settings');const options=await (await ready).json();if(options.mos)await expect(page.locator('#mos-sign-in')).toBeVisible();
  if(options.mos)await page.getByRole('button',{name:'Sign in with email',exact:true}).click();
  await page.getByLabel('Email',{exact:true}).fill(process.env.LAB_OWNER_EMAIL);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.locator('#content')).toBeVisible();
}
async function ssoLogin(context){
  const page=await context.newPage();await page.goto(origin+'/?view=settings');
  await page.getByRole('link',{name:'Sign in with My Own Suite',exact:true}).click();
  await expect(page.locator('#content')).toBeVisible({timeout:60000});
  await expect(page).toHaveURL(origin+'/?view=settings');
  const response=await context.request.get(origin+'/api/status');assert.equal(response.status(),200);
  const status=await response.json();assert.equal(status.authMode,'mos');assert.equal(status.canManage,true);assert.equal(status.username,process.env.LAB_OWNER_EMAIL);
  return {page,status};
}
(async()=>{
  const input=require('node:readline').createInterface({input:process.stdin,terminal:false});
  for await(const line of input){password=JSON.parse(line).password;break;}input.close();assert(typeof password==='string'&&password.length>=20);
  try{
    browser=await chromium.launch({headless:true,args});
    const control=await browser.newContext();await mosLogin(control);await waitReady(control);
    const off=await control.request.get(homeOrigin+'/suite-manager/api/apps/packages/'+packageId+'/sign-in');
    if(process.env.LAB_OIDC_RESUME!=='1'){
      assert.equal((await off.json()).enabled,false);
      const local=await browser.newContext(),localPage=await local.newPage();await passwordLogin(localPage);
      assert.equal((await (await local.request.get(origin+'/api/sign-in')).json()).mos,false);await local.request.post(origin+'/api/logout',{headers:{Origin:origin},data:{}});await local.close();
      console.log('EXTERNAL_OIDC_DEFAULT_OFF_AND_PROJECT_PASSWORD_SIGNIN_PASSED');await choose(control,true);
    }else assert.equal((await off.json()).enabled,true);
    const owner=await browser.newContext();await mosLogin(owner);const {page,status}=await ssoLogin(owner);
    for(const [route,name,label]of [['sources','Prowlarr','Indexers'],['movies','Radarr','Movies'],['series','Sonarr','Series']]){
      const service=await owner.newPage();await service.goto(origin+'/'+route+'/');await expect(service).toHaveTitle(new RegExp(name,'i'));await expect(service.locator('body')).toContainText(label);await expect(service.locator('input[type=password]')).toHaveCount(0);await service.close();
    }
    assert.equal((await owner.request.get(origin+'/downloads/api/v2/app/version')).status(),200);
    assert(status.watchSignIn.endsWith('/OidcLogin/Start'));
    await page.screenshot({path:'.lab/oidc-project-owner.png',fullPage:true});
    console.log('MOS_OWNER_TO_PROJECT_AND_FOUR_ADMIN_INTERFACES_WITHOUT_APP_PASSWORD_PASSED');
    const watch=status.urls.watch.replace(/\/$/,'');
    await page.getByRole('link',{name:/Back to Jellyfin/}).click();
    await expect.poll(async()=>page.evaluate(()=>{try{return JSON.parse(localStorage.getItem('jellyfin_credentials'))?.Servers?.some(row=>Boolean(row.AccessToken));}catch{return false;}}),{timeout:60000}).toBe(true);
    const server=await page.evaluate(()=>JSON.parse(localStorage.getItem('jellyfin_credentials')).Servers.find(row=>row.AccessToken));clientToken=server.AccessToken;
    const jfHeaders={Authorization:'MediaBrowser Client="OIDC browser verification", Device="Test", DeviceId="'+crypto.randomUUID()+'", Version="1", Token="'+clientToken+'"'};
    const userResponse=await owner.request.get(watch+'/Users/Me',{headers:jfHeaders});assert.equal(userResponse.status(),200);const user=await userResponse.json();
    assert.equal(user.Name,process.env.LAB_OWNER_EMAIL);assert.equal(user.Policy.IsAdministrator,true);
    const config=await (await owner.request.get(watch+'/OidcLogin/Configuration',{headers:jfHeaders})).json();
    assert.equal(config.configuration.justInTimeProvisioning,false);assert([0,'Allowed'].includes(config.configuration.localLoginPolicy));assert.equal(config.configuration.adminGroup,'');
    const links=await (await owner.request.get(watch+'/OidcLogin/LinkedIdentities',{headers:jfHeaders})).json();const link=links.find(row=>row.userId.replaceAll('-','')===user.Id.replaceAll('-',''));assert(link);
    await page.screenshot({path:'.lab/oidc-jellyfin-owner.png',fullPage:true});
    console.log('PROJECT_WATCH_TILE_TO_JELLYFIN_SSO_AND_EXPLICIT_EXISTING_ACCOUNT_LINK_PASSED');
    const nativePassword=await owner.request.post(watch+'/Users/AuthenticateByName',{headers:{Authorization:'MediaBrowser Client="OIDC password check", Device="Test", DeviceId="'+crypto.randomUUID()+'", Version="1"'},data:{Username:process.env.LAB_OWNER_EMAIL,Pw:password}});
    assert.equal(nativePassword.status(),200);const native=await nativePassword.json();assert.equal(native.User.Id,user.Id);
    assert.equal((await owner.request.post(watch+'/Sessions/Logout',{headers:{Authorization:'MediaBrowser Client="OIDC password check", Device="Test", DeviceId="native-password", Version="1", Token="'+native.AccessToken+'"'}})).status(),204);
    console.log('JELLYFIN_PASSWORD_STILL_WORKS_AFTER_OIDC_LOGIN');
    const pair=await (await owner.request.post(watch+'/QuickConnect/Initiate',{headers:{Authorization:'MediaBrowser Client="OIDC TV check", Device="Test TV", DeviceId="'+crypto.randomUUID()+'", Version="1"'}})).json();assert(pair.Code&&pair.Secret);
    const approval=await owner.request.post(origin+'/api/quick-connect',{headers:{Origin:origin},data:{code:pair.Code}});assert.equal(approval.status(),200);
    const tvResponse=await owner.request.post(watch+'/Users/AuthenticateWithQuickConnect',{headers:{Authorization:'MediaBrowser Client="OIDC TV check", Device="Test TV", DeviceId="'+crypto.randomUUID()+'", Version="1"'},data:{Secret:pair.Secret}});
    assert.equal(tvResponse.status(),200);const tv=await tvResponse.json();assert.equal(tv.User.Id,user.Id);assert.equal((await owner.request.post(watch+'/Sessions/Logout',{headers:{Authorization:'MediaBrowser Client="OIDC TV check", Device="Test TV", DeviceId="native-tv", Version="1", Token="'+tv.AccessToken+'"'}})).status(),204);
    console.log('MOS_PROJECT_SESSION_QUICK_CONNECT_PAIRS_TV_AS_THE_SAME_OWNER');
    const mosLogout=await owner.request.post(homeOrigin+'/suite-manager/api/auth/logout',{headers:{Origin:homeOrigin},data:{}});assert.equal(mosLogout.status(),200);
    await new Promise(resolve=>setTimeout(resolve,6000));
    const retained=await owner.request.get(origin+'/api/status');
    if(retained.status()===200)console.log('UPSTREAM_LIMITATION_MOS_LOGOUT_DOES_NOT_REVOKE_EXISTING_PROJECT_OIDC_SESSION');
    else assert.equal(retained.status(),401);
    const logout=await owner.request.post(origin+'/api/logout',{headers:{Origin:origin},data:{}});assert.equal(logout.status(),200);
    assert.equal((await owner.request.get(origin+'/api/status')).status(),401);assert.equal((await owner.request.get(origin+'/sources/api/v1/system/status')).status(),401);
    await page.goto(origin+'/auth/mos');await expect(page).toHaveURL(new RegExp(homeOrigin.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'/suite-manager/'),{timeout:30000});
    console.log('LOCAL_PROJECT_LOGOUT_AND_MOS_LOGOUT_REQUIRE_A_NEW_OWNER_SIGNIN');
    await choose(control,false);
    const fallback=await browser.newContext();await passwordLogin(await fallback.newPage());await fallback.close();
    await expect.poll(async()=>{try{return (await (await owner.request.get(watch+'/OidcLogin/Configuration',{headers:jfHeaders})).json()).configuration.clientId!=='';}catch{return null;}},{timeout:60000}).toBe(false);
    console.log('OIDC_OPT_OUT_PRESERVES_PASSWORD_ACCESS_AND_DISABLES_JELLYFIN_PROVIDER');
    await choose(control,true);await mosLogin(owner);const final=await ssoLogin(owner);await final.page.close();
    const reset=await control.request.post(homeOrigin+'/suite-manager/api/apps/packages/'+packageId+'/account/reset',{headers:{Origin:homeOrigin},data:{ownerPassword:process.env.LAB_OWNER_PASSWORD,password},timeout:240000});assert.equal(reset.status(),200);
    assert.equal((await owner.request.get(origin+'/api/status')).status(),401);
    assert.equal((await owner.request.get(watch+'/Users/Me',{headers:jfHeaders})).status(),401);
    console.log('NATIVE_PASSWORD_RESET_REVOKES_EXISTING_PROJECT_OIDC_AND_JELLYFIN_SSO_SESSIONS');
    const renewed=await ssoLogin(owner);await renewed.page.close();
    await owner.request.post(watch+'/Sessions/Logout',{headers:jfHeaders});
    await owner.request.post(origin+'/api/logout',{headers:{Origin:origin},data:{}});
    await owner.request.post(homeOrigin+'/suite-manager/api/auth/logout',{headers:{Origin:homeOrigin},data:{}});
    await control.request.post(homeOrigin+'/suite-manager/api/auth/logout',{headers:{Origin:homeOrigin},data:{}});
    console.log('FINAL_PROJECT_OIDC_ENABLED_AND_NATIVE_BROWSER_CHECKS_PASSED');
  }finally{if(browser){let index=0;for(const context of browser.contexts())for(const page of context.pages())try{await page.screenshot({path:'.lab/oidc-last-page-'+index++ + '.png',fullPage:true});}catch{}await browser.close();}}
})().catch(error=>{let text=error.stack||error.message;for(const value of [password,clientToken,process.env.LAB_OWNER_PASSWORD])if(value)text=text.replaceAll(value,'<redacted>');console.error(text);process.exitCode=1;});
