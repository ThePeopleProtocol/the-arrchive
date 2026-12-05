const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,expect}=require(path.join(process.env.MOS_SOURCE_ROOT,'node_modules/@playwright/test'));
const base=process.env.MOS_LAB_URL;
if(!base || !process.env.LAB_OWNER_EMAIL || !process.env.LAB_OWNER_PASSWORD)throw Error('Provide the lab URL and owner credentials through the environment.');

(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.MOS_BROWSER_CHANNEL || 'chrome'});
  try{
    const context=await browser.newContext({viewport:{width:1440,height:1000}});
    const login=await context.request.post(base+'/suite-manager/api/auth/login',{data:{email:process.env.LAB_OWNER_EMAIL,password:process.env.LAB_OWNER_PASSWORD}});
    assert(login.ok(),'Owner login failed');
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    let installAttempts=0;
    await page.route('**/apps/packs/install-job',route=>{installAttempts++;return route.abort();});
    await page.goto(base+'/suite-manager/apps');
    const source=page.locator('section.mos-panel').filter({has:page.getByRole('heading',{name:'ThePeopleProtocol/the-arrchive',exact:true})});
    const card=source.getByRole('button').filter({has:page.getByText('The Arrchive',{exact:true})});
    await expect(card).toHaveCount(1,{timeout:30000});
    for(const app of ['Radarr','Sonarr','Seerr','Prowlarr','qBittorrent'])await expect(source.getByRole('button').filter({has:page.getByText(app,{exact:true})})).toHaveCount(1);
    assert.equal(await page.locator('section.suite-app-catalog-section').filter({has:page.getByRole('heading',{name:'MOS catalog',exact:true})}).getByText('The Arrchive',{exact:true}).count(),0);
    await card.click();
    const drawer=page.getByRole('dialog',{name:'The Arrchive details',exact:true});
    await expect(drawer).toHaveClass('suite-app-detail');
    assert.equal(await drawer.evaluate(element=>Boolean(element.closest('.mos-panel'))),false,'The drawer must escape source-panel clipping');
    const edit=drawer.getByRole('button',{name:'Edit setup',exact:true});
    if(await edit.isVisible())await edit.click();
    const quality=drawer.getByRole('combobox',{name:'Quality for new requests',exact:true});
    await expect(quality).toHaveClass(/mos-dropdown/);
    await expect(quality).toHaveClass(/mos-row-input/);
    await expect(drawer.getByRole('combobox',{name:'Download method',exact:true})).toHaveCount(0);
    await expect(drawer.getByRole('checkbox')).toBeVisible({timeout:30000});
    const name=drawer.getByLabel('App sign-in name',{exact:true});
    const originalName=await name.inputValue();
    await drawer.getByRole('checkbox').check();
    await quality.selectOption('saver');
    await expect(drawer.getByRole('button',{name:'Install and connect',exact:true})).toBeDisabled();
    await expect(drawer.getByRole('checkbox')).not.toBeChecked({timeout:30000});
    await expect(name).toHaveValue(originalName);
    await quality.selectOption('balanced');
    await expect(drawer.getByRole('checkbox')).toBeVisible({timeout:30000});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.equal(await drawer.evaluate(element=>element.scrollWidth>element.clientWidth+1),false);
    if(process.env.MOS_UI_SCREENSHOT)await page.screenshot({path:process.env.MOS_UI_SCREENSHOT});
    await drawer.getByRole('button',{name:'Close app details',exact:true}).click();
    await expect(drawer).toHaveCount(0);

    // Simulate fresh accounts in the browser response; the real server remains installed.
    await page.route('**/apps/packs',async route=>{
      const response=await route.fetch();const data=await response.json();
      for(const record of data.packs)for(const app of record.applications){app.installed=false;app.runtimeState='missing';}
      await route.fulfill({response,json:data});
    });
    await page.route('**/apps/packs/prepare',async route=>{
      assert.equal(Object.hasOwn(route.request().postDataJSON(),'password'),false);
      const response=await route.fetch();const data=await response.json();
      assert(data.plan,'Native prepare failed');
      data.plan.needsPassword=true;
      for(const app of data.plan.applications)app.existing=false;
      await route.fulfill({response,json:data});
    });
    await page.reload();
    await card.click();
    const password=drawer.getByLabel('App sign-in password',{exact:true});
    await expect(password).toBeVisible({timeout:30000});
    await expect(quality).toBeVisible();
    await expect(name).toBeVisible();
    await expect(drawer.getByRole('checkbox')).toBeVisible({timeout:30000});
    await password.fill('Generated-browser-only-fixture-password');
    await drawer.getByRole('checkbox').check();
    await expect(drawer.getByRole('button',{name:'Install and connect',exact:true})).toBeEnabled();
    await quality.selectOption('saver');
    await expect(drawer.getByRole('checkbox')).not.toBeChecked({timeout:30000});
    await expect(password).toHaveValue('Generated-browser-only-fixture-password');
    await expect(quality).toBeVisible();
    await drawer.getByRole('button',{name:'Close app details',exact:true}).click();
    assert.equal(installAttempts,0);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({sourceScopedCard:'passed',existingSetup:'passed',simulatedFreshForm:'passed',changedChoiceConsent:'invalidated',mobileOverflow:false,installAttempts}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
