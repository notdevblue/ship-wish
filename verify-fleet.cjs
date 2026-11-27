const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('ship-wish/v2',JSON.stringify({balance:120,pity:{'flight-ready':7,'in-concept':12},history:[]})));
  await page.goto(process.argv[2]||'http://127.0.0.1:8897/ship-wish/');
  assert.match(await page.locator('.nameplate').textContent(),/Idris-P/);
  assert.equal(await page.locator('#pity').textContent(),'12');
  assert.equal(await page.locator('#pickup option').count(),6);
  await page.locator('#fleet-open').click();
  assert.equal(await page.locator('#fleet-list li').count(),267);
  await page.locator('#fleet-filter').fill('Idris-P');
  assert.match(await page.locator('#fleet-list').textContent(),/1,900/);
  await page.locator('#fleet-close').click();
  await page.evaluate(()=>{const q=[.95,0,0];Math.random=()=>q.shift()??0});
  await page.locator('#one').click();
  assert.equal(await page.locator('#results [data-status="flight-ready"]').count(),1);
  await page.locator('#done').click();
  await page.evaluate(()=>{const q=[.95,.65,.235];Math.random=()=>q.shift()??0});
  await page.locator('#one').click();
  assert.equal(await page.locator('#results [data-status="in-concept"]').count(),1);
  await page.locator('#done').click();
  await page.evaluate(()=>{Math.random=()=>0});
  await page.locator('#ten').click();
  assert.equal(await page.locator('#results .drop').count(),10);
  assert.equal(await page.locator('#results [data-kind="ground"]').count(),1);
  await page.locator('#done').click();
  await page.locator('#pickup').selectOption('ship-170');
  assert.equal(await page.locator('#shipname').textContent(),'Kraken');
  assert.equal(await page.locator('#pity').textContent(),'10');
  await page.evaluate(()=>{const q=[.95,.9,.1];Math.random=()=>q.shift()??0});
  await page.locator('#one').click();
  assert.equal(await page.locator('#results [data-limited="true"] b').textContent(),'Kraken');
  await page.locator('#done').click();
  await page.evaluate(()=>{const q=[.95,.9,.6,.1];Math.random=()=>q.shift()??0});
  await page.locator('#one').click();
  assert.equal(await page.locator('#results [data-limited="true"]').count(),0);
  await page.locator('#done').click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  const hero=page.locator('#hero'); await hero.evaluate(el=>el.decode());
  if(process.env.SHOTS){await page.screenshot({path:process.env.SHOTS+'/ship-wish-v2-mobile.png'});await page.setViewportSize({width:1280,height:820});await page.screenshot({path:process.env.SHOTS+'/ship-wish-v2.png'});}
  assert.deepEqual(errors,[]);console.log('Fleet: 267 records, MSRP, banner pools, ten guarantee, art, mobile, no page errors');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
