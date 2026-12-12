// utilitário temporário (não versionar): conta, por endereço, os pedidos que uma página faz para fora do servidor
// local quando eles são barrados. Só leitura; nada sai da máquina.
//   node scripts/_barrados.mjs --base http://127.0.0.1:4422 [--rota /cardapio/] [--espera 10000]
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4422').replace(/\/$/, '');
const ROTA = arg('rota', '/cardapio/');
const ESPERA = Number(arg('espera', '10000'));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' });
const barrados = new Map(); let consoleErros = 0; const amostras = new Set();
await ctx.route((u) => !u.toString().startsWith(BASE) && !/^(data|blob|about):/.test(u.toString()), (r) => {
  const u = new URL(r.request().url());
  const arquivo = u.pathname.replace(/[^/]+$/, (f) => (/\.(webp|jpg|jpeg|png|avif)$/i.test(f) ? `*.${f.split('.').pop()}` : f));
  const k = `${r.request().resourceType()} ${u.origin}${arquivo}`;
  barrados.set(k, (barrados.get(k) || 0) + 1); r.abort();
});
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') { consoleErros++; if (amostras.size < 4) amostras.add(m.text().slice(0, 160)); } });
const t0 = Date.now();
await page.goto(BASE + ROTA, { waitUntil: 'load' });
const marcas = [];
for (let i = 1; i <= ESPERA / 2000; i++) {
  await page.waitForTimeout(2000);
  marcas.push(`${((Date.now() - t0) / 1000).toFixed(0)} s: ${[...barrados.values()].reduce((a, b) => a + b, 0)} barrados, ${consoleErros} erros no console`);
}
console.log(marcas.join('\n'));
console.log('\npor endereço:');
for (const [k, n] of [...barrados].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`  ${String(n).padStart(6)}  ${k}`);
console.log('\namostras do console:');
for (const a of amostras) console.log(`  ${a}`);
await browser.close();
