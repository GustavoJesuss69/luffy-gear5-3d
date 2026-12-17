import puppeteer from 'puppeteer-core';
import fs from 'fs';
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf('='); return [a.slice(0, i), a.slice(i + 1)]; }));
const W = +(args.w || 1920), H = +(args.h || 1080), FPS = 60;
const url = 'http://127.0.0.1:' + (args.port || 5298) + '/?record=1&w=' + W + '&h=' + H;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--window-size=' + W + ',' + H, '--hide-scrollbars', '--force-device-scale-factor=1', '--font-render-hinting=none'],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 }, protocolTimeout: 900000 });
const page = await browser.newPage();
const errs = [];
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warning') { errs.push(t); if (!/GPU stall|swiftshader|SwiftShader/i.test(t)) console.log('[page ' + m.type() + ']', t.slice(0, 300)); } });
page.on('pageerror', (e) => { errs.push(e.message); console.log('[pageerror]', e.message); });
await page.goto(url, { waitUntil: 'networkidle0', timeout: 180000 });
await page.waitForFunction('window.__ready === true', { timeout: 180000 });
await page.evaluate(() => document.fonts.ready);
const shot = async (file, q = 96) => { const png = file.endsWith('.png'); const buf = await page.screenshot({ type: png ? 'png' : 'jpeg', quality: png ? undefined : q }); fs.writeFileSync(file, buf); };
if (args.views) {
  const views = JSON.parse(fs.readFileSync(args.views, 'utf8'));
  for (let i = 0; i < views.length; i++) { await page.evaluate((v) => window.__renderView(v), views[i]); await shot((args.out || '/tmp/v') + '_' + i + '.jpg'); }
} else if (args.times) {
  for (const t of args.times.split(',').map(Number)) { const t0 = Date.now(); await page.evaluate((t) => window.__recordFrame(t), t); await shot((args.out || '/tmp/t') + '_' + t.toFixed(3) + '.' + (args.ext || 'jpg')); console.log('t', t, Date.now() - t0, 'ms'); }
} else {
  const f0 = +(args.from || 0), f1 = +(args.to || 1170); const dir = args.dir; fs.mkdirSync(dir, { recursive: true }); const T = Date.now();
  for (let f = f0; f < f1; f++) {
    const file = dir + '/f' + String(f).padStart(5, '0') + '.png';
    if (fs.existsSync(file)) continue;
    await page.evaluate((t) => window.__recordFrame(t), f / FPS);
    await shot(file);
    if (f % 30 === 0) console.log('frame', f, ((Date.now() - T) / (f - f0 + 1)).toFixed(0), 'ms/f');
  }
}
console.log('errors:', errs.filter((t) => !/GPU stall|swiftshader|SwiftShader|ReadPixels/i.test(t)).length);
await browser.close();
