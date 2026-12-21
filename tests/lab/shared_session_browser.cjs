const assert=require('node:assert/strict'),path=require('node:path');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const target=require('./lab_target.cjs');
const packageId=target.packageId(),browserArgs=target.browserArgs();
const {source,ssh,args:sshArgs}=target.sshTarget();
const base=target.required('LAB_PROJECT_URL'),origin=new URL(base).origin;
const {chromium,expect}=require(path.join(target.required('MOS_SOURCE_ROOT'),'node_modules/@playwright/test'));
const run=promisify(execFile);
const helper=path.posix.join(source,'tests/lab/session_identities.cjs');
const hubContainer='mos-app-'+packageId+'-arrchive';
let identities,browser;
function remote(action,payload){
  return new Promise((resolve,reject)=>{
    const command=target.remoteCommand('sudo','env','ARRCHIVE_NATIVE_SINGLE_PACKAGE='+packageId,'node',helper,action);
    const child=require('node:child_process').spawn(ssh,[...sshArgs,command],{stdio:['pipe','pipe','pipe']});let stdout='';
    child.stdout.on('data',data=>{stdout+=data;});child.stderr.resume();child.on('error',reject);child.on('close',code=>code===0?resolve(stdout):reject(Error('Temporary identity action failed')));child.stdin.end(payload?JSON.stringify(payload):'');
  });
}
async function signIn(context,who,start=origin+'/'){
  const page=await context.newPage();const ready=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/sign-in');await page.goto(start);const options=await (await ready).json();if(options.mos)await expect(page.locator('#mos-sign-in')).toBeVisible();
  if(options.mos)await page.getByRole('button',{name:'Sign in with email',exact:true}).click();
  await page.getByLabel('Email',{exact:true}).fill(who.username);await page.getByLabel('Password',{exact:true}).fill(who.password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.locator('#content')).toBeVisible();return page;
}
const paths=[['sources','prowlarr',1],['movies','radarr',3],['series','sonarr',3]];
(async()=>{
  try{
    identities=JSON.parse(await remote('create'));
    browser=await chromium.launch({headless:true,args:browserArgs});
    const anonymous=await browser.newContext();
    for(const [prefix,id,version]of paths){
      const page=await anonymous.request.get(origin+'/'+prefix+'/',{maxRedirects:0,headers:{Accept:'text/html'}});assert.equal(page.status(),302);
      assert(page.headers().location.startsWith('/?returnTo='));
      const forged=await anonymous.request.get(origin+'/'+prefix+'/api/v'+version+'/system/status',{headers:{'X-Api-Key':identities.keys[id],Cookie:'__Host-arrchive_session=forged','X-Forwarded-User':'administrator','X-Project-Method':'GET','X-Project-URI':'/sources/'}});assert.equal(forged.status(),401);
      const url=new URL(origin);url.hostname=url.hostname.replace(/^([^.]+)\./,'$1-'+prefix+'.');
      const legacy=await anonymous.request.get(url.href,{maxRedirects:0});assert.equal(legacy.status(),302);assert.equal(legacy.headers().location,origin+'/'+prefix+'/');
    }
    await anonymous.close();console.log('ANONYMOUS_API_KEY_FORGERY_AND_LEGACY_ROUTE_CHECKS_PASSED');
    const viewer=await browser.newContext();const viewerPage=await signIn(viewer,identities.viewer);
    await expect(viewerPage.locator('#content')).toBeVisible();await expect(viewerPage.locator('#sources')).toBeHidden();
    assert.equal((await viewer.request.get(origin+'/api/source-setup')).status(),403);
    assert.equal((await viewer.request.post(origin+'/api/source-setup',{headers:{Origin:origin},data:{preset:'selected'}})).status(),403);
    for(const [prefix,id,version]of paths)assert.equal((await viewer.request.get(origin+'/'+prefix+'/api/v'+version+'/system/status',{headers:{'X-Api-Key':identities.keys[id]}})).status(),403);
    assert.equal((await viewer.request.get(origin+'/downloads/api/v2/app/version')).status(),403);
    await viewerPage.getByRole('button',{name:'Connect a device',exact:true}).click();
    await expect(viewerPage.locator('#device-username')).toHaveValue(identities.viewer.username);
    await expect(viewerPage.locator('#watch-address')).toHaveValue(new URL(base).origin.replace(/^https:\/\/([^.]+)\./,'https://$1-watch.')+'/');
    const quick=JSON.parse(await remote('pair-create',{root:identities.root}));
    await viewerPage.getByLabel('Quick Connect code',{exact:true}).fill(quick.Code);await viewerPage.getByRole('button',{name:'Approve device',exact:true}).click();
    await expect(viewerPage.locator('#message')).toContainText('Device approved');
    const paired=JSON.parse(await remote('pair-authenticate',{root:identities.root,secret:quick.Secret}));assert.equal(paired.username,identities.viewer.username);assert.equal(paired.administrator,false);
    const nextPassword=require('node:crypto').randomBytes(24).toString('base64url');
    await remote('reset-viewer',{root:identities.root,password:nextPassword});
    await expect.poll(async()=>(await viewer.request.get(origin+'/api/status')).status(),{timeout:12000}).toBe(401);
    const rejected=await viewer.request.post(origin+'/api/login',{headers:{Origin:origin},data:identities.viewer});assert.notEqual(rejected.status(),200);
    identities.viewer.oldPassword=identities.viewer.password;identities.viewer.password=nextPassword;await signIn(viewer,identities.viewer);await viewerPage.close();
    console.log('TV_PAIRING_VIEWER_IDENTITY_AND_PASSWORD_REVOCATION_PASSED');
    await viewer.close();console.log('VIEWER_ADMINISTRATIVE_ACCESS_REJECTED');
    const admin=await browser.newContext(),errors=[],live={},connections={};admin.setDefaultTimeout(20000);
    const register=page=>{page.on('pageerror',error=>errors.push(error.message));page.on('websocket',socket=>{const prefix=new URL(socket.url()).pathname.split('/')[1];connections[prefix]=(connections[prefix]||0)+1;socket.on('framereceived',()=>{live[prefix]=true;});});};
    const first=await admin.newPage();register(first);const signInReady=first.waitForResponse(response=>new URL(response.url()).pathname==='/api/sign-in');await first.goto(origin+'/sources/settings/indexers');const signInOptions=await (await signInReady).json();if(signInOptions.mos)await expect(first.locator('#mos-sign-in')).toBeVisible();
    if(signInOptions.mos)await first.getByRole('button',{name:'Sign in with email',exact:true}).click();
    await first.getByLabel('Email',{exact:true}).fill(identities.admin.username);await first.getByLabel('Password',{exact:true}).fill(identities.admin.password);await first.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(first).toHaveURL(origin+'/sources/settings/indexers');await expect(first.locator('body')).toContainText('Indexers');
    const sourceHome=await admin.newPage();await sourceHome.goto(origin+'/?view=settings&section=sources');
    await sourceHome.locator('[data-preset=selected] summary').click();
    await sourceHome.locator('[data-preset=additional] summary').click();
    await expect(sourceHome.getByRole('checkbox',{name:/Selected public sources/})).not.toBeChecked();
    await expect(sourceHome.getByRole('checkbox',{name:/Additional public sources/})).not.toBeChecked();
    await expect(sourceHome.getByRole('button',{name:'Check selected sources',exact:true})).toBeDisabled();
    await expect(sourceHome.locator('#source-presets')).toContainText('Historical user-data disclosure concerns');
    const policy=await admin.request.get(origin+'/api/source-setup');assert.equal(policy.status(),200);assert.equal((await policy.json()).sources.length,8);
    assert.equal((await admin.request.post(origin+'/api/source-setup',{headers:{Origin:origin},data:{preset:'unlisted'}})).status(),400);
    assert.equal((await admin.request.post(origin+'/api/source-setup',{headers:{Origin:'https://foreign.example'},data:{preset:'selected'}})).status(),403);
    await sourceHome.close();console.log('SOURCE_PRESET_UI_AND_ACCESS_CHECKS_PASSED_WITHOUT_ADDING_SOURCES');
    for(const [prefix,id,version]of paths){
      const page=await admin.newPage();register(page);await page.goto(origin+'/'+prefix+'/');await expect(page).toHaveTitle(new RegExp(id,'i'));
      const response=await admin.request.get(origin+'/'+prefix+'/api/v'+version+'/system/status',{headers:{'X-Api-Key':identities.keys[id]}});assert.equal(response.status(),200);
      assert.equal((await response.json()).appName.toLowerCase(),id);
    }
    await expect.poll(()=>paths.every(([prefix])=>live[prefix]),{timeout:30000}).toBe(true);
    console.log('ONE_SIGNIN_DEEP_LINK_AND_THREE_LIVE_NATIVE_INTERFACES_PASSED');
    const downloads=await admin.newPage();register(downloads);await downloads.goto(origin+'/downloads/');await expect(downloads).toHaveTitle(/qbittorrent/i);
    assert.equal((await admin.request.get(origin+'/downloads/api/v2/app/version')).status(),200);
    assert.equal((await admin.request.get(origin+'/downloads/api/v2/app/version',{headers:{Origin:'https://foreign.example','X-Forwarded-For':'127.0.0.1'}})).status(),403);
    assert.equal((await anonymousDownload()).status(),401);
    async function anonymousDownload(){const context=await browser.newContext();try{return await context.request.get(origin+'/downloads/api/v2/app/version',{headers:{'X-Forwarded-For':'127.0.0.1'}});}finally{await context.close();}}
    console.log('ONE_SIGNIN_NATIVE_DOWNLOADER_AND_FORGED_HEADER_REJECTION_PASSED');
    const preview=await admin.newPage();await preview.goto(origin+'/?view=settings');await expect(preview.locator('#content')).toBeVisible();
    await expect.poll(()=>preview.locator('img').evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth>0))).toBe(true);
    await preview.screenshot({path:'.lab/auth-cycle-desktop.png',fullPage:true});
    await preview.setViewportSize({width:390,height:844});await preview.getByRole('link',{name:/Devices/}).click();
    assert.equal(await preview.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Mobile horizontal overflow');
    await preview.screenshot({path:'.lab/auth-cycle-mobile.png',fullPage:true});await preview.close();
    const established={...connections};
    await expect.poll(()=>paths.every(([prefix])=>connections[prefix]>established[prefix]),{timeout:90000}).toBe(true);
    console.log('BOUNDED_LIVE_CONNECTIONS_RECONNECT_WITHOUT_ANOTHER_SIGNIN');
    const endpoint=origin+'/sources/api/v1/tag',headers={'X-Api-Key':identities.keys.prowlarr,Origin:origin};
    assert.equal((await admin.request.post(endpoint,{headers:{...headers,Origin:'https://foreign.example'},data:{label:'must-not-exist'}})).status(),403);
    const missingOrigin=await admin.request.post(endpoint,{headers:{'X-Api-Key':identities.keys.prowlarr},data:{label:'project-session-missing-origin-'+Date.now()}});
    if(missingOrigin.status()===201){const created=await missingOrigin.json();await admin.request.delete(endpoint+'/'+created.id,{headers});}
    assert.equal(missingOrigin.status(),403,'A write without Origin must fail closed');
    const label='project-session-fixture-'+Date.now();let tag;
    try{const response=await admin.request.post(endpoint,{headers,data:{label}});assert.equal(response.status(),201);tag=await response.json();assert.equal(tag.label,label);}
    finally{if(tag)assert.equal((await admin.request.delete(endpoint+'/'+tag.id,{headers})).status(),200);}
    console.log('PROTECTED_API_WRITES_AND_CROSS_ORIGIN_REJECTION_PASSED');
    await remote('demote',{root:identities.root});
    await expect.poll(async()=>(await admin.request.put(origin+'/api/quality',{headers:{Origin:origin},data:{quality:'must-not-be-saved'}})).status(),{timeout:12000}).toBe(403);
    await expect.poll(async()=>(await admin.request.get(origin+'/sources/api/v1/system/status',{headers})).status(),{timeout:12000}).toBe(403);
    await remote('promote',{root:identities.root});await admin.close();
    const renewed=await browser.newContext();const home=await signIn(renewed,identities.admin,origin+'/?view=settings');await expect(home.locator('#content')).toBeVisible();
    await home.getByRole('button',{name:'Sign out of Arrchive',exact:true}).click();await expect(home.locator('#sign-in')).toBeVisible();
    assert.equal((await renewed.request.get(origin+'/downloads/api/v2/app/version')).status(),401);
    for(const [prefix,id,version]of paths)assert.equal((await renewed.request.get(origin+'/'+prefix+'/api/v'+version+'/system/status',{headers:{'X-Api-Key':identities.keys[id]}})).status(),401);
    await renewed.close();console.log('ROLE_REVOCATION_AND_SHARED_LOGOUT_PASSED');
    assert.deepEqual(errors,[],'Native interface JavaScript errors');
    const final=await browser.newContext();await signIn(final,identities.admin,origin+'/?view=settings');assert.equal((await final.request.get(origin+'/sources/api/v1/system/status',{headers})).status(),200);
    await run(ssh,[...sshArgs,target.remoteCommand('sudo','docker','stop',hubContainer)]);
    try{assert.notEqual((await final.request.get(origin+'/sources/api/v1/system/status',{headers,timeout:20000})).status(),200);}
    finally{await run(ssh,[...sshArgs,target.remoteCommand('sudo','docker','start',hubContainer)]);}
    await expect.poll(async()=>(await final.request.get(origin+'/sources/api/v1/system/status',{headers})).status(),{timeout:30000}).toBe(401);
    await final.close();console.log('AUTHENTICATION_SERVICE_OUTAGE_AND_RESTART_FAIL_CLOSED');
    for(const who of [identities.admin,identities.viewer,{password:identities.viewer.oldPassword}]){
      await new Promise((resolve,reject)=>{
        const command=target.remoteCommand('sudo','python3',path.posix.join(source,'tests/lab/native_credentials.py'));
        const child=require('node:child_process').spawn(ssh,[...sshArgs,command],{stdio:['pipe','pipe','pipe']});let stdout='';
        child.stdout.on('data',data=>{stdout+=data;});child.stderr.resume();child.on('error',reject);child.on('close',code=>{if(code)reject(Error('Native credential scan failed'));else{console.log('CREDENTIAL_SCAN '+stdout.trim());resolve();}});
        child.stdin.end(JSON.stringify({password:who.password,singlePackage:packageId}));
      });
    }
  }finally{
    if(browser)await browser.close();
    if(identities)await remote('cleanup',{root:identities.root});
  }
})().catch(error=>{
  let text=error.message;for(const value of [identities?.admin.password,identities?.viewer.password,identities?.viewer.oldPassword,...Object.values(identities?.keys||{})])if(value)text=text.replaceAll(value,'<redacted>');console.error(text);process.exitCode=1;
});
