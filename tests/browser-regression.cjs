const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const { observe, checkViewport } = require('./browser-health.cjs');
const origin = process.env.WP_ORIGIN;
const output = process.env.DV_SCREENSHOTS;
const fixture = process.env.DV_FIXTURE;
const admin = slug => origin + '/wp-admin/admin.php?page=' + slug;
async function login(page, user, password) {
  await page.goto(origin+'/wp-login.php');
  await page.locator('#user_login').fill(user);
  await page.locator('#user_pass').fill(password);
  await Promise.all([page.waitForURL('**/wp-admin/**'),page.locator('#wp-submit').click()]);
}
async function run() {
  const browser = await chromium.launch({headless:true});
  let observer, failed = true;
  try {
    const context = await browser.newContext({viewport:{width:1440,height:960}, acceptDownloads:true});
    const page = await context.newPage();
    observer = await observe(page,output);
    await login(page,'ci-admin','ci-only-local-password');
    await page.goto(admin('diffverity-settings'));
    const batch = page.locator('#diffverity-files_per_batch');
    await batch.fill('40');
    await page.locator('form.diffverity-settings input[type="submit"]').click();
    await page.waitForURL('**/admin.php?page=diffverity-settings&updated=1');
    await page.reload();
    assert.equal(await batch.inputValue(),'40','Settings persisted');
    await page.locator('[name="strict_comparison"]').check();
    await page.locator('form.diffverity-settings input[type="submit"]').click();
    await page.waitForURL('**/admin.php?page=diffverity-settings&updated=1');

    // This private fixture belongs to the disposable test site, never a live plugin.
    await page.goto(admin('diffverity-baselines'));
    await page.locator('[data-diffverity-component]').selectOption('plugin:ci-private-fixture');
    page.once('dialog',dialog=>dialog.accept());
    await Promise.all([page.waitForEvent('load'),page.locator('[data-diffverity-baseline-create]').click()]);
    await page.getByText('Current baseline',{exact:true}).waitFor();
    fs.writeFileSync(path.join(fixture,'sample.txt'),'changed fixture\n');
    const hashBefore = fs.readFileSync(path.join(fixture,'sample.txt'),'utf8');
    await page.goto(admin('diffverity-scan'));
    await page.locator('[data-diffverity-scan-component]').selectOption('plugin:ci-private-fixture');
    const started = Date.now();
    await page.locator('[data-diffverity-start]').click();
    await page.waitForURL('**/admin.php?page=diffverity-changes&scan_id=*',{timeout:60000});
    console.log('Private fixture scan wall time ms: '+(Date.now()-started));
    assert.equal(fs.readFileSync(path.join(fixture,'sample.txt'),'utf8'),hashBefore,'Scan did not change fixture bytes');
    const row = page.locator('.diffverity-table tr').filter({hasText:'sample.txt'});
    await row.getByText('Baseline Changed',{exact:false}).waitFor();
    const details = row.locator('[data-diffverity-details]');
    await details.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    assert.equal(await dialog.locator('button[data-diffverity-close]').evaluate(el=>el===document.activeElement),true,'Dialog receives keyboard focus');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.equal(await details.evaluate(el=>el===document.activeElement),true,'Closing returns focus');
    await page.locator('select[name="status"]').selectOption('Baseline Changed');
    await page.getByRole('button',{name:'Filter',exact:true}).click();
    await row.waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'CSV',exact:true}).click()]);
    await download.saveAs(path.join(output,'report.csv'));
    const csv=fs.readFileSync(path.join(output,'report.csv'),'utf8');
    assert.ok(csv.includes('sample.txt')&&csv.includes('Baseline Changed'),'CSV contains fixture evidence');
    assert.ok(!csv.includes(fixture),'CSV excludes absolute server path');
    assert.ok(csv.includes('"CI private fixture, ""quoted"" C:\\sample"'),'CSV preserves quote and backslash byte format');

    for(const [width,height] of [[1440,960],[1024,768],[768,1024],[390,844],[320,640]]) {
      await page.setViewportSize({width,height});
      for(const slug of ['diffverity','diffverity-scan','diffverity-changes','diffverity-baselines','diffverity-history','diffverity-settings']) {
        await page.goto(admin(slug));
        await checkViewport(page,'.diffverity-wrap',output,slug+'-'+width);
      }
    }
    await page.goto(origin+'/');
    assert.equal(await page.locator('.diffverity-wrap').count(),0);
    const assets = await page.evaluate(()=>Array.from(document.querySelectorAll('script[src],link[rel="stylesheet"]'),s=>s.src||s.href));
    assert.ok(!assets.some(url=>url.includes('/plugins/diffverity-file-integrity-source-diff/')),'No public admin assets');

    const visitor = await browser.newContext();
    try {
      const restricted = await visitor.newPage();
      await login(restricted,'ci-subscriber','ci-only-subscriber-password');
      const forbidden = await visitor.request.get(admin('diffverity-settings'));
      assert.equal(forbidden.status(),403,'Subscriber cannot access admin settings');
      const unauthorized = await visitor.request.post(origin+'/wp-admin/admin-ajax.php',{form:{action:'diffverity_start_scan',nonce:'invalid',component:'plugin:ci-private-fixture'}});
      assert.equal(unauthorized.status(),403,'Subscriber cannot run privileged action');
    } finally { await visitor.close(); }
    const invalid = await context.request.post(origin+'/wp-admin/admin-ajax.php',{form:{action:'diffverity_start_scan',nonce:'invalid',component:'plugin:ci-private-fixture'}});
    assert.equal(invalid.status(),403,'Administrator still needs a valid nonce');
    failed = false;
  } finally {
    try { if(observer) await observer.finish(failed); } finally { await browser.close(); }
  }
}
run().catch(error=>{ console.error(error);process.exitCode=1; });
