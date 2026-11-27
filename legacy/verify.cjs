const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {join}=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{Math.random=()=>0});
  await page.goto(pathToFileURL(join(__dirname,'ship-wish.html')).href);
  if(process.env.SHOTS) await page.screenshot({path:join(process.env.SHOTS,'ship-wish.png')});
  await page.locator('#ten').click(); await page.locator('#skip').click();
  assert.equal(await page.locator('#results .drop').count(),10);
  assert.equal(await page.locator('#results .drop[data-kind="ground"]').count(),1);
  assert.equal(await page.locator('#balance').textContent(),'110');
  if(process.env.SHOTS){
   await page.locator('#results .drop').last().evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
   await page.screenshot({path:join(process.env.SHOTS,'ship-results.png')});
  }
  await page.locator('#done').click(); await page.reload();
  assert.equal(await page.locator('#balance').textContent(),'110');
  await page.locator('#history').click(); assert.equal(await page.locator('#records li').count(),10); await page.keyboard.press('Escape');
  await page.emulateMedia({reducedMotion:'reduce'});
  for(let i=0;i<8;i++) {await page.locator('#ten').click(); await page.locator('#done').click();}
  assert.equal(await page.locator('#pity').textContent(),'0');
  await page.evaluate(()=>{Math.random=()=>.999999});
  await page.locator('#one').click(); assert.match(await page.locator('#results').textContent(),/Idris-P/); await page.locator('#done').click();
  await page.locator('#refill').click(); assert.equal(await page.locator('#balance').textContent(),'120');
  await page.setViewportSize({width:390,height:844}); await page.reload();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  if(process.env.SHOTS) await page.screenshot({path:join(process.env.SHOTS,'ship-mobile.png')});
  await page.locator('#one').click(); assert.equal(await page.locator('#results .drop').count(),1);
  assert.deepEqual(errors,[]);
  console.log('Chromium: 1/10 draws, skip, Buggy, 90 pity, Idris, history, reload, refill, mobile and reduced motion passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
