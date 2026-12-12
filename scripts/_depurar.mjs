// utilitário temporário de depuração (não versionar)
import { chromium, webkit } from '@playwright/test';
const [,, url, expr, w = '390', h = '844', motor = 'chromium', espera = '1500'] = process.argv;
const b = await (motor === 'webkit' ? webkit : chromium).launch();
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2, isMobile: +w < 900 && motor !== 'webkit', hasTouch: +w < 900 });
// nada sai do servidor local (API, loja, WhatsApp, mapas)
await ctx.route((u) => { const s = u.toString(); return !s.startsWith(new URL(url).origin) && !/^(data|blob|about):/.test(s); }, (r) => r.abort());
const p = await ctx.newPage();
p.on('console', (m) => { if (m.type() === 'error') console.log('console.error:', m.text().slice(0, 300)); });
p.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 300)));
await p.goto(url, { waitUntil: 'load' });
await p.waitForTimeout(+espera);
console.log(JSON.stringify(await p.evaluate(expr), null, 1));
await b.close();
