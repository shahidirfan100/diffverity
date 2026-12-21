const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const origin = process.env.WP_ORIGIN;

(async () => {
  fs.mkdirSync('screenshots', { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const visit = async suffix => {
    await page.goto(origin + '/wp-admin/admin.php?page=diffverity' + suffix);
    await page.locator('.diffverity-wrap').waitFor();
  };
  const shot = async name => {
    await page.waitForLoadState('load');
    await page.evaluate(async () => {
      await document.fonts.ready;
      await document.activeViewTransition?.finished;
    });
    await page.waitForTimeout(450);
    await page.screenshot({ path: 'screenshots/' + name + '.png', animations: 'disabled' });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  };
  try {
    await page.goto(origin + '/wp-login.php');
    await page.fill('#user_login', 'ci-admin');
    await page.fill('#user_pass', 'ci-only-local-password');
    await page.click('#wp-submit');
    await visit('-scan');
    await page.selectOption('[data-diffverity-scan-component]', 'plugin:reading-list');
    await page.click('[data-diffverity-start]');
    await page.waitForURL('**/admin.php?page=diffverity-changes&scan_id=*');
    const changes = page.url();
    await page.locator('[data-diffverity-diff]').first().waitFor();
    await shot('screenshot-1');
    const diff = page.locator('[data-diffverity-diff]').first();
    await diff.press('Enter');
    await page.locator('.diffverity-code-diff table').waitFor();
    assert.match(await page.locator('.diffverity-record').innerText(), /layout.css/);
    await shot('screenshot-4');
    assert(await page.locator('.diffverity-modal__dialog').evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.left + 8, rect.top + 24));
    }), 'WordPress navigation covers dialog');
    await page.keyboard.press('Escape');
    assert(await diff.evaluate(el => el === document.activeElement));
    for (const ext of ['csv', 'json', 'txt']) {
      const href = await page.locator('.diffverity-export a', {hasText: ext.toUpperCase()}).getAttribute('href');
      const response = await page.request.get(href);
      const body = await response.text();
      assert(response.ok() && body.includes('2.4.1') && !body.includes('12px') && !body.includes('/wp-content/plugins/'));
      if (ext === 'csv') {
        const lines = body.trim().split('\n');
        assert.equal(lines.length, 106);
        assert(lines.slice(1).every(line => line.includes('2.4.1') && line.includes('Officially Verified')));
        fs.writeFileSync('report.csv', body);
      }
      if (ext === 'json') assert.equal(JSON.parse(body).results[100].source_version, '2.4.1');
    }
    const start = Date.now();
    await page.locator('.tablenav-pages a.next').click();
    await page.waitForURL(/paged=2/);
    await page.locator('[data-diffverity-details]').nth(4).waitFor();
    assert.equal(await page.locator('[data-diffverity-details]').count(), 5);
    console.log('Page 2 (ms)', Date.now() - start);
    await page.selectOption('select[name=status]', 'Modified');
    await page.click('.diffverity-filters button');
    await page.waitForURL(/status=Modified/);
    await page.locator('[data-diffverity-diff]').first().waitFor();
    assert.equal(await page.locator('[data-diffverity-details]').count(), 1);
    await visit('');
    await shot('screenshot-2');
    await page.locator('.diffverity-review a', {hasText: 'Missing (1)'}).click();
    await page.waitForURL(/status=Missing/);
    await page.getByText('notes.txt', { exact: true }).first().waitFor();
    assert.equal(await page.locator('[data-diffverity-details]').count(), 1);
    await visit('-settings');
    await shot('screenshot-3');
    await visit('-history');
    await visit('-baselines');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(changes);
    await shot('mobile-changes');
    await page.locator('[data-diffverity-details]').first().click();
    await shot('mobile-evidence');
    await page.keyboard.press('Escape');
    await diff.click();
    await page.locator('.diffverity-code-diff table').waitFor();
    await shot('mobile-diff');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.reload();
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/admin-ajax.php', async route => {
      if (route.request().postData()?.includes('diffverity_view_diff')) await gate;
      await route.continue();
    });
    await diff.click();
    await page.keyboard.press('Escape');
    await page.locator('[data-diffverity-details]').nth(1).click();
    const response = page.waitForResponse(r => r.request().postData()?.includes('diffverity_view_diff'));
    release();
    await (await response).finished();
    await page.locator('.diffverity-record').getByText('notes.txt').waitFor();
    assert.equal(await page.locator('.diffverity-code-diff').count(), 0);
    const reader = await browser.newPage();
    await reader.goto(origin + '/wp-login.php');
    await reader.fill('#user_login', 'ci-reader');
    await reader.fill('#user_pass', 'ci-reader-local-only');
    await reader.click('#wp-submit');
    await reader.waitForURL(/wp-admin/);
    const denied = await reader.goto(changes);
    assert.equal(denied.status(), 403);
    assert.equal(await reader.locator('[data-diffverity-details]').count(), 0);
    await page.unrouteAll({ behavior: 'wait' });
    await visit('-settings');
    await page.fill('[name=files_per_batch]', '25');
    await page.fill('[name=excluded_extensions]', 'txt');
    await page.fill('[name=excluded_paths]', 'layout.css');
    await page.click('.diffverity-settings [type=submit]');
    await page.waitForURL(/updated=1/);
    assert.equal(await page.inputValue('[name=files_per_batch]'), '25');
    const startScan = async () => {
      await visit('-scan');
      await page.selectOption('[data-diffverity-scan-component]', 'plugin:reading-list');
      await page.click('[data-diffverity-start]');
    };
    await startScan();
    await page.waitForURL(/diffverity-changes&scan_id=/);
    await page.locator('[data-diffverity-details]').first().waitFor();
    assert.equal(await page.locator('[data-diffverity-details]').count(), 2);
    await visit('-settings');
    await page.fill('[name=excluded_extensions]', '');
    await page.fill('[name=excluded_paths]', '');
    await page.click('.diffverity-settings [type=submit]');
    await page.waitForURL(/updated=1/);
    console.log('Settings saved and exclusions confirmed in browser');
    let batches = 0;
    await page.route('**/admin-ajax.php', async route => {
      if (route.request().postData()?.includes('diffverity_scan_step') && ++batches === 2) {
        await route.abort();
      } else await route.continue();
    });
    await startScan();
    await page.locator('[data-diffverity-start]:enabled').waitFor();
    assert.equal(batches, 2);
    await page.getByRole('button', {name: 'Resume scan'}).click();
    await page.waitForURL(/diffverity-changes&scan_id=/);
    await page.locator('[data-diffverity-details]').nth(99).waitFor();
    assert.match(await page.locator('.displaying-num').first().innerText(), /105/);
    console.log('Interrupted AJAX scan resumed by button, 105 results');
    await page.unrouteAll({ behavior: 'wait' });
    await visit('-baselines');
    const deletes = page.locator('[data-diffverity-baseline-delete]');
    const before = await deletes.count();
    await page.selectOption('[data-diffverity-component]', 'plugin:reading-list');
    page.once('dialog', dialog => dialog.accept());
    await Promise.all([page.waitForEvent('load'), page.click('[data-diffverity-baseline-create]')]);
    assert.equal(await deletes.count(), before + 1);
    page.once('dialog', dialog => dialog.dismiss());
    await deletes.first().click();
    assert.equal(await deletes.count(), before + 1);
    console.log('Baseline created and delete dismissed');
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(page.url(), await page.locator('body').innerText().then(s => s.slice(-700)), errors);
    await page.screenshot({ path: 'screenshots/failure.png' });
    throw e;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
