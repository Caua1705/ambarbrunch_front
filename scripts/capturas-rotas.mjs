// Capturas de revisão por ROTA (2026-12-12, V3): 1ª tela, página inteira e fatias de rolagem (uma por altura de tela,
// com cabeçalho e botão fixo onde realmente ficam) — para avaliar a página renderizada, não o CSS.
//   node scripts/capturas-rotas.mjs --base http://127.0.0.1:4400 --out ../capturas
//        [--rotas /,/bio/,/reservar/,/eventos/,/cardapio/,/delivery/] [--sizes 360x800,390x844,430x932,1440x900]
//        [--browser chromium|webkit] [--motion no-preference|reduce] [--fatias 1] [--espera 2500]
//        [--seletor '.capa'] (uma captura da tela com cada elemento encostado no cabeçalho: -e01.png…) [--so-seletor 1]
// Arquivos: <rota>-<navegador>-<largura>-1.png (1ª tela) · -full.png (inteira) · -s02.png… (fatias).
// Só leitura: nenhuma ação é disparada (nada de clique em reserva, WhatsApp ou pedido).
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4400').replace(/\/$/, '');
const OUT = path.resolve(arg('out', 'reports/capturas'));
const ROTAS = arg('rotas', '/,/bio/,/reservar/,/eventos/,/cardapio/,/delivery/').split(',');
const SIZES = arg('sizes', '360x800,390x844,430x932,1440x900').split(',').map((s) => s.split('x').map(Number));
const BROWSER = arg('browser', 'chromium');
const MOTION = arg('motion', 'no-preference');
const FATIAS = arg('fatias', '0') === '1';
const ESPERA = Number(arg('espera', '2500'));
const SELETOR = arg('seletor', '');
const SO_SELETOR = arg('so-seletor', '0') === '1';
const nomeRota = (r) => (r === '/' ? 'home' : r.replace(/^\/|\/$/g, '').replace(/\//g, '_'));

fs.mkdirSync(OUT, { recursive: true });
const engine = BROWSER === 'webkit' ? webkit : chromium;
const browser = await engine.launch();
const resumo = [];
try {
  for (const [w, h] of SIZES) {
    const celular = w < 900;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: celular ? 2 : 1, isMobile: celular, hasTouch: celular, reducedMotion: MOTION, locale: 'pt-BR' });
    // nada sai da máquina: a captura não pode bater na API real nem em medição (o cardápio já vem pronto no HTML)
    await ctx.route((u) => !u.toString().startsWith(BASE) && !/^(data|blob|about):/.test(u.toString()), (r) => r.abort());
    for (const rota of ROTAS) {
      const page = await ctx.newPage();
      const erros = [];
      page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text().slice(0, 200)); });
      page.on('pageerror', (e) => erros.push(String(e).slice(0, 200)));
      page.on('response', (r) => { if (r.status() >= 400) erros.push(`${r.status()} ${r.url()}`); });
      const prefixo = path.join(OUT, `${nomeRota(rota)}-${BROWSER}-${w}`);
      try {
        await page.goto(BASE + rota, { waitUntil: 'load', timeout: 45_000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(ESPERA);
        if (!SO_SELETOR) await page.screenshot({ path: `${prefixo}-1.png` });
        if (SELETOR) {
          const tops = await page.evaluate((sel) => { const cab = document.querySelector('[data-cabecalho]'); const hc = cab ? cab.getBoundingClientRect().height : 0; return [...document.querySelectorAll(sel)].map((el) => Math.max(0, Math.round(el.getBoundingClientRect().top + scrollY - hc))); }, SELETOR);
          for (let i = 0; i < tops.length; i++) {
            await page.evaluate((yy) => scrollTo(0, yy), tops[i]);
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${prefixo}-e${String(i + 1).padStart(2, '0')}.png` });
          }
          await page.evaluate(() => scrollTo(0, 0));
        }
        // percorre a página (imagens lazy, revelações), medindo o que só se vê rolando
        const total = await page.evaluate(() => document.documentElement.scrollHeight);
        let n = 1;
        for (let y = h; y < total; y += h) {
          await page.evaluate((yy) => scrollTo(0, yy), y);
          await page.waitForTimeout(450);
          n += 1;
          if (FATIAS) await page.screenshot({ path: `${prefixo}-s${String(n).padStart(2, '0')}.png` });
        }
        const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(350);
        if (!SO_SELETOR) await page.screenshot({ path: `${prefixo}-full.png`, fullPage: true });
        resumo.push({ rota, navegador: BROWSER, largura: w, altura_pagina: total, telas: +(total / h).toFixed(1), overflow_x: sobra, erros });
        console.log(`${BROWSER} ${w}×${h} ${rota}: ${total}px (${(total / h).toFixed(1)} telas) · overflow-x ${sobra}px · erros ${erros.length}${erros.length ? '\n   ' + [...new Set(erros)].join('\n   ') : ''}`);
      } catch (e) {
        resumo.push({ rota, navegador: BROWSER, largura: w, falha: String(e).slice(0, 300) });
        console.log(`${BROWSER} ${w}×${h} ${rota}: FALHOU ${String(e).slice(0, 200)}`);
      }
      await page.close();
    }
    await ctx.close();
  }
} finally { await browser.close(); }
fs.writeFileSync(path.join(OUT, `resumo-${BROWSER}.json`), JSON.stringify(resumo, null, 2));
