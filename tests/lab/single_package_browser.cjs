const path=require('node:path');
const crypto=require('node:crypto');
const {spawn,execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {chromium,expect}=require(path.join(process.env.MOS_SOURCE_ROOT,'node_modules/@playwright/test'));
const execute=promisify(execFile);
const ssh=process.env.MOS_LAB_SSH || 'C:/Windows/System32/OpenSSH/ssh.exe';
const host=process.env.MOS_LAB_ADDRESS;
const key=process.env.MOS_LAB_SSH_KEY,knownHosts=process.env.MOS_LAB_KNOWN_HOSTS;
if(!/^192\.168\.\d+\.\d+$/.test(host || '') || !key || !knownHosts)throw Error('Provide the disposable lab address, SSH key and known-hosts file.');
const args=['-i',key,'-o','IdentitiesOnly=yes','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+knownHosts,'mos@'+host];
const account={username:'arrchive-browser@example.test',email:'arrchive-browser@example.test',password:crypto.randomBytes(24).toString('base64url')};
async function qualify(event){
  if(!/^\/tmp\/arrchive-single-package-[A-Za-z0-9_-]+$/.test(event.root))throw Error('Unexpected fixture root');
  let browser,passed=false;
  try{
    browser=await chromium.launch({headless:true,...(process.env.MOS_BROWSER_CHANNEL?{channel:process.env.MOS_BROWSER_CHANNEL}:{})});
    const context=await browser.newContext({viewport:{width:1440,height:1000}});
    const errors=[];
    await context.route('http://arrchive.fixture.test/**',async route=>{
      const request=route.request(),url=new URL(request.url());
      const response=await context.request.fetch('http://'+host+':'+event.hubPort+url.pathname+url.search,{method:request.method(),headers:request.headers(),...(request.postDataBuffer()?{data:request.postDataBuffer()}:{}),maxRedirects:0});
      await route.fulfill({response});
    });
    const hub=await context.newPage();hub.on('pageerror',error=>errors.push(error.message));
    await hub.goto('http://arrchive.fixture.test/');
    await expect(hub.getByRole('heading',{name:'Watch',exact:true})).toBeVisible();
    await expect(hub.locator('#watch')).toHaveAttribute('href','http://arrchive-watch.fixture.test/');
    await hub.getByLabel('Email',{exact:true}).fill(account.username);await hub.getByLabel('Password',{exact:true}).fill(account.password);await hub.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(hub.getByRole('heading',{name:'Quality for new requests',exact:true})).toBeVisible({timeout:30000});
    await hub.getByLabel('Request quality',{exact:true}).selectOption('saver');await hub.getByRole('button',{name:'Save quality',exact:true}).click();await expect(hub.getByRole('status')).toHaveText('Quality saved for new requests.');
    await hub.getByLabel('Request quality',{exact:true}).selectOption('balanced');await hub.getByRole('button',{name:'Save quality',exact:true}).click();await expect(hub.getByRole('status')).toHaveText('Quality saved for new requests.');
    await hub.setViewportSize({width:390,height:844});
    if(await hub.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Arrchive overflows the mobile viewport');
    await hub.screenshot({path:'.lab/single-app-mobile.png',fullPage:true});
    const player=await context.newPage();const playerBase='http://'+host+':'+event.playerPort;
    await player.goto(playerBase+'/web/');
    const manual=player.getByRole('button',{name:/Manual Login/i});
    await expect(player.locator('body')).toContainText(/Sign In|Please sign in|Manual Login/i,{timeout:60000});
    if(await manual.isVisible().catch(()=>false))await manual.click({timeout:3000}).catch(async()=>await expect(player.locator('#txtManualName')).toBeVisible());
    await player.locator('#txtManualName').fill(account.username);await player.locator('#txtManualPassword').fill(account.password);await player.getByRole('button',{name:'Sign In',exact:true}).click();
    await expect(player.locator('body')).toContainText(/My Media|Movies/i,{timeout:60000});
    await player.goto(playerBase+'/web/#/details?id='+event.itemId);await player.getByRole('button',{name:/^Play$/i}).first().click();
    await expect.poll(()=>player.evaluate(()=>document.querySelector('video')?.currentTime || 0),{timeout:60000}).toBeGreaterThan(2);
    await player.screenshot({path:'.lab/single-app-playing.png'});
    if(errors.length)throw Error('Arrchive browser errors occurred');
    passed=true;console.log('SINGLE_PACKAGE_BROWSER_AND_PLAYBACK_PASSED');
  }finally{if(browser)await browser.close();await execute(ssh,[...args,'sudo touch '+event.root+'/'+(passed?'browser-passed':'browser-failed')]);}
}
(async()=>{
  const probe=await chromium.launch({headless:true,...(process.env.MOS_BROWSER_CHANNEL?{channel:process.env.MOS_BROWSER_CHANNEL}:{})});await probe.close();
  const media=process.env.ARRCHIVE_MEDIA || 'movie';if(!['movie','tv'].includes(media))throw Error('Choose movie or tv');
  const command='sudo env ARRCHIVE_SOURCE_ROOT=/home/mos/arrchive-single-source ARRCHIVE_WORKFLOW=1 ARRCHIVE_INDEXER=1 ARRCHIVE_BROWSER=1 ARRCHIVE_MEDIA='+media+' FIXTURE_BIND_ADDRESS='+host+' node /home/mos/arrchive-single-source/tests/lab/single_package.cjs';
  const child=spawn(ssh,[...args,command],{stdio:['pipe','pipe','pipe']});
  let pending='',browserWork=null;
  child.stdout.on('data',data=>{pending+=data;let end;while((end=pending.indexOf('\n'))>=0){const line=pending.slice(0,end).trim();pending=pending.slice(end+1);if(line.startsWith('BROWSER_READY ')){browserWork=qualify(JSON.parse(line.slice(14))).catch(error=>{console.error(error.message);process.exitCode=1;});}else console.log(line);}});
  child.stderr.on('data',data=>process.stderr.write(data));child.stdin.end(JSON.stringify(account)+'\n');
  const code=await new Promise((resolve,reject)=>{child.on('close',resolve);child.on('error',reject);});
  if(browserWork)await browserWork;if(code!==0)throw Error('Single-package lab workflow failed');
  account.password=null;
})().catch(error=>{console.error(error.message);process.exitCode=1;});
