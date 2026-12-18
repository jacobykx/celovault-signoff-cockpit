// Optional: node test/browser-check.js [outDir]   (DSF=2 for sharper screenshots)
// Opens cockpit.html in headless Chromium with ALL network blocked, checks layout at 1440x900 and
// 1600x900 (no page scroll, no clipped text, no panel overflow), runs the README click path and
// saves screenshots plus the downloaded audit CSV. Needs Playwright (require('playwright')).
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const file = 'file://' + path.resolve(__dirname, '..', 'cockpit.html');
const out = path.resolve(process.argv[2] || path.join(__dirname, '..', 'screenshots'));
fs.mkdirSync(out, { recursive: true });
const problems = [];

async function layoutCheck(page, label) {
  const r = await page.evaluate(() => {
    const issues = [];
    const de = document.documentElement;
    if (de.scrollHeight > innerHeight + 1 || de.scrollWidth > innerWidth + 1) issues.push('page scrolls: ' + de.scrollWidth + 'x' + de.scrollHeight);
    // panels that must not need scrolling
    document.querySelectorAll('.kpi, #rules, #impact, header').forEach(el => {
      if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) issues.push('overflow in ' + (el.id || el.className) + ' ' + el.scrollWidth + '/' + el.clientWidth + ' x ' + el.scrollHeight + '/' + el.clientHeight);
    });
    document.querySelectorAll('.card').forEach(el => {
      const b = el.getBoundingClientRect();
      if (b.bottom > innerHeight + 1 || b.right > innerWidth + 1) issues.push('card off-screen: ' + el.getAttribute('aria-label'));
    });
    // clipped single-line text
    document.querySelectorAll('.kpi .s, .kpi .v, .ch .meta, .hsub, .itiles .x, .cmp span').forEach(el => {
      if (el.scrollWidth > el.clientWidth + 1) issues.push('clipped text: "' + el.textContent.trim().slice(0, 50) + '"');
    });
    // smallest font in use
    let min = 99;
    document.querySelectorAll('body *').forEach(el => {
      if (!el.offsetParent || !el.childNodes.length) return;
      const hasText = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim());
      if (hasText) min = Math.min(min, parseFloat(getComputedStyle(el).fontSize));
    });
    return { issues, min };
  });
  r.issues.forEach(i => problems.push(label + ': ' + i));
  console.log(label + ': ' + (r.issues.length ? r.issues.length + ' issue(s)' : 'layout OK') + ' · smallest text ' + r.min + 'px');
}

(async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[1440, 900], [1600, 900]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +(process.env.DSF || 1), acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [], requests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith('file:') || u.startsWith('blob:') || u.startsWith('data:')) return route.continue();
      requests.push(u); return route.abort();
    });
    await page.goto(file);
    const tag = w + 'x' + h;
    await layoutCheck(page, tag + ' initial');
    await page.screenshot({ path: path.join(out, tag + '-1-initial.png') });

    if (w === 1440) {
      // 1. click a Tier A case and auto-clear it
      const rowA = page.locator('#qBody tr', { has: page.locator('.tier.t-A') }).first();
      const idA = (await rowA.locator('td.id').innerText()).split('\n')[0];
      await rowA.click();
      await page.screenshot({ path: path.join(out, tag + '-2-tierA-selected.png') });
      const ds0 = await page.evaluate(() => { const d = document.getElementById('detail'); return [d.scrollHeight, d.clientHeight]; });
      if (ds0[0] > ds0[1] + 1) problems.push('detail panel needs scrolling for Tier A case: ' + ds0.join('/'));
      await page.click('button[data-act="clear"]');
      const first = await page.locator('#audit li').first().innerText();
      if (!first.includes(idA) || !first.includes('Auto-cleared') || !first.includes('AC-A1') || !first.includes('Action Flow')) problems.push('audit entry missing after auto-clear: ' + first);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(out, tag + '-3-tierA-cleared.png') });

      // 2. click a case with AML still open: auto-clear must be disabled; escalate
      const rowAml = page.locator('#qBody tr', { has: page.locator('.chip', { hasText: 'AML open' }) }).first();
      const idAml = (await rowAml.locator('td.id').innerText()).split('\n')[0];
      await rowAml.click();
      if (!(await page.locator('button[data-act="clear"]').isDisabled())) problems.push('auto-clear enabled for AML-open case');
      const dtxt = await page.locator('#detail').innerText();
      if (!/blocked by R2/i.test(dtxt)) problems.push('AML block reason not shown');
      const ds = await page.evaluate(() => { const d = document.getElementById('detail'); return [d.scrollHeight, d.clientHeight]; });
      if (ds[0] > ds[1] + 1) problems.push('detail panel needs scrolling for AML-open case: ' + ds.join('/'));
      await layoutCheck(page, tag + ' AML-open detail');
      await page.screenshot({ path: path.join(out, tag + '-4-aml-open-blocked.png') });
      // explainability: click the R2 row in the case detail -> drawer opens focused on R2 with this case's result
      await page.click('#detail li[data-rule="R2"]');
      await page.waitForTimeout(300);
      if (!(await page.locator('#explain').evaluate(el => el.classList.contains('open')))) problems.push('Explain drawer did not open');
      if ((await page.locator('#exTh .ex[id^="exp-R"]').count()) !== 6) problems.push('Explain drawer should list 6 rules');
      if (!(await page.locator('#exp-R2').evaluate(el => el.classList.contains('focus')))) problems.push('R2 not focused in Explain');
      const r2 = await page.locator('#exp-R2').innerText();
      if (!r2.includes(idAml) || !/fails/.test(r2) || !r2.includes('13.4%')) problems.push('R2 explanation missing case result or data: ' + r2.slice(0, 120));
      const r2vis = await page.evaluate(() => { const th = document.getElementById('exTh'), el = document.getElementById('exp-R2'); const a = th.getBoundingClientRect(), b = el.getBoundingClientRect(); return b.top >= a.top - 1 && b.top < a.bottom - 40; });
      if (!r2vis) problems.push('R2 explanation not scrolled into view');
      await page.screenshot({ path: path.join(out, tag + '-4b-explain-R2.png') });
      await page.click('#btnExClose');
      await page.waitForTimeout(250);
      await page.click('button[data-act="escalate"]');
      const esc = await page.locator('#audit li').first().innerText();
      if (!esc.includes(idAml) || !esc.includes('Escalated to MLRO') || !esc.includes('ES-C3')) problems.push('escalation audit entry wrong: ' + esc);

      // 3. change deposit threshold to $5,000: Tier A share and value move
      const before = await page.locator('.vtot .x').innerText();
      const shareBefore = await page.locator('#kShare').innerText();
      await page.click('#presets button[data-v="5000"]');
      const after = await page.locator('.vtot .x').innerText();
      const shareAfter = await page.locator('#kShare').innerText();
      console.log('threshold $10K -> $5K: Tier A ' + shareBefore + ' -> ' + shareAfter + ', value ' + before + ' -> ' + after + ', on-time ' + (await page.locator('#kOnTime').innerText()).replace(/\n/g, ''));
      if (before === after || shareBefore === shareAfter) problems.push('threshold change did not move share/value');
      // slider drag path also works
      await page.locator('#dep').fill('3000');
      console.log('slider to $3K: Tier A ' + (await page.locator('#kShare').innerText()) + ', value ' + (await page.locator('.vtot .x').innerText()));
      await page.click('#presets button[data-v="5000"]');
      await layoutCheck(page, tag + ' after rule change');
      await page.screenshot({ path: path.join(out, tag + '-5-threshold-5k.png') });

      // Low / Base / High at default rules
      await page.click('#presets button[data-v="10000"]');
      for (const s of ['low', 'base', 'high']) { await page.click('#scen button[data-s="' + s + '"]'); console.log('  ' + s + ' at live 70%: ' + (await page.locator('.vtot .x').innerText())); }
      await page.click('#scen button[data-s="base"]');
      const ref = await page.locator('.cmp').innerText();
      if (!/149K[\s\S]*313K[\s\S]*525K/.test(ref)) problems.push('deck reference values wrong: ' + ref);

      // AML rule off shows warning
      await page.click('#row-blockAmlOpen .sw');
      console.log('R2 off: Tier A ' + (await page.locator('#kShare').innerText()) + ' · ' + (await page.locator('#rc-blockAmlOpen').innerText()));
      await page.screenshot({ path: path.join(out, tag + '-6-aml-rule-off.png') });
      await page.click('#row-blockAmlOpen .sw');

      // 4. download CSV
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btnCsv')]);
      const csvPath = path.join(out, 'celovault_signoff_audit_log_PROTOTYPE.csv');
      await dl.saveAs(csvPath);
      const csv = fs.readFileSync(csvPath, 'utf8');
      console.log('CSV: ' + (csv.trim().split('\n').length - 2) + ' rows');
      if (!csv.includes('AC-A1') || !csv.includes('ES-C3') || !csv.includes('RC-01')) problems.push('CSV missing expected rows');

      // Explain from the rules panel (R6) and header button
      await page.click('#rules button[data-explain="R6"]');
      await page.waitForTimeout(250);
      if (!(await page.locator('#exp-R6').evaluate(el => el.classList.contains('focus')))) problems.push('R6 not focused from rules panel');
      await page.click('#btnExplain');
      await page.waitForTimeout(250);
      // Apollo
      await page.click('#btnApollo');
      await page.waitForTimeout(300);
      for (let i = 0; i < 3; i++) {
        await page.click('button[data-q="' + i + '"]');
        await page.screenshot({ path: path.join(out, tag + '-7-apollo-q' + (i + 1) + '.png') });
      }
      await page.click('button[data-q="1"]');
      await page.click('button[data-show="A"]');
      if ((await page.locator('#qBody .tier').allInnerTexts()).some(t => t !== 'A')) problems.push('Show Tier A filter wrong');

      // batch + reset
      await page.click('#filters button[data-f="all"]');
      await page.click('#btnBatch');
      console.log('after batch: held ' + (await page.locator('#kHeld').innerText()) + ', audit ' + (await page.locator('#aMeta').innerText()));
      await page.screenshot({ path: path.join(out, tag + '-8-after-batch.png') });
      await page.click('#btnReset');
      await page.waitForTimeout(300);
      const held = await page.locator('#kHeld').innerText();
      const entries = await page.locator('#audit li').count();
      if (held !== '60' || entries !== 1) problems.push('reset did not restore state: held ' + held + ', entries ' + entries);
      await page.screenshot({ path: path.join(out, tag + '-9-after-reset.png') });
    }

    // small window (shared screen with browser chrome): must scale, not scroll
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(100);
    await layoutCheck(page, '1366x768 (scaled) from ' + tag);
    if (w === 1440) await page.screenshot({ path: path.join(out, '1366x768-scaled.png') });

    if (errors.length) problems.push(tag + ' JS errors: ' + errors.join(' | '));
    if (requests.length) problems.push(tag + ' network requests attempted: ' + requests.join(', '));
    await ctx.close();
  }
  await browser.close();
  console.log(problems.length ? '\nPROBLEMS:\n- ' + problems.join('\n- ') : '\nAll browser checks passed. Screenshots in ' + out);
  process.exit(problems.length ? 1 : 0);
})();
