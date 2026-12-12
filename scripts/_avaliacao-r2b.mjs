// AVALIAÇÃO INDEPENDENTE (papel D) — rodada 2, conferências pontuais: destinos dos botões, vídeos tocando na entrada,
// resolução real das fotos novas, textos repetidos de chamada e cartão de revisão sob o cabeçalho. Só leitura.
//   node scripts/_avaliacao-r2b.mjs --base http://127.0.0.1:4421
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4421').replace(/\/$/, '');
const OUT = path.resolve(arg('out', 'C:/Users/Arenapc/Desktop/AMBAR_V3_12-12/capturas/v3-r3-avaliacao'));
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const novo = async (w, h, celular) => { const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: celular ? 2 : 1, isMobile: celular, hasTouch: celular, locale: 'pt-BR' }); await ctx.route((u) => !u.toString().startsWith(BASE) && !/^(data|blob|about):/.test(u.toString()), (r) => r.abort()); return ctx; };
const pronto = async (page, url, espera = 2500) => { await page.goto(BASE + url, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(espera); };
try {
  for (const [w, h, cel] of [[390, 844, true], [1440, 900, false]]) {
    const ctx = await novo(w, h, cel); const page = await ctx.newPage();
    // 1 · destinos dos botões por rota
    for (const rota of ['/', '/delivery/', '/eventos/']) {
      await pronto(page, rota);
      const r = await page.evaluate(() => {
        const links = [...document.querySelectorAll('main a[href], header a[href]')].filter((a) => a.getBoundingClientRect().width > 0 || a.closest('header')).map((a) => `${(a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 24)} → ${a.getAttribute('href').replace(/\?.*$/, (q) => (q.length > 40 ? q.slice(0, 40) + '…' : q))}`);
        const videos = [...document.querySelectorAll('video')].map((v) => `${(v.currentSrc || v.dataset.src || '').split('/').pop()}:${v.paused ? 'pausado' : 'TOCANDO'}@y${Math.round(v.getBoundingClientRect().top)}`);
        return { links, videos, tocando: videos.filter((v) => v.includes('TOCANDO')).length, texto: document.querySelector('main').innerText.replace(/\s+/g, ' ').length, palavras: document.querySelector('main').innerText.trim().split(/\s+/).length };
      });
      console.log(`\n=== ${rota} @${w} — vídeos na entrada: ${r.tocando} tocando · ${r.videos.join(' | ')}`);
      console.log(`  palavras no <main>: ${r.palavras}`);
      if (w === 390) console.log('  links:', r.links.join(' · '));
    }
    // 2 · resolução real das fotos novas (arquivo servido, sem correção de densidade)
    for (const rota of ['/eventos/', '/']) {
      await pronto(page, rota, 1500);
      await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); } });
      const fotos = await page.evaluate(async () => { const out = []; for (const im of [...document.querySelectorAll('main img')].filter((i) => !i.closest('.capa') && i.getBoundingClientRect().width > 250)) { const src = im.currentSrc || im.src; const real = await new Promise((res) => { const t = new Image(); t.onload = () => res(`${t.naturalWidth}x${t.naturalHeight}`); t.onerror = () => res('erro'); t.src = src; }); const b = im.getBoundingClientRect(); out.push(`${src.split('/').pop().slice(0, 34)} arquivo ${real} exibida ${Math.round(b.width)}x${Math.round(b.height)} css ×${devicePixelRatio} = ${Math.round(b.width * devicePixelRatio)}px necessários`); } return out; });
      console.log(`\n=== fotos de ${rota} @${w}:\n  ` + fotos.join('\n  '));
    }
    await ctx.close();
  }
  // 3 · capa do delivery e da home ao vivo, um quadro por segundo no primeiro ciclo (390)
  const ctx = await novo(390, 844, true); const page = await ctx.newPage();
  for (const [rota, n] of [['/delivery/', 8], ['/eventos/', 10]]) {
    await pronto(page, rota, 300);
    for (let i = 0; i < n; i++) { await page.waitForTimeout(1000); if ([1, 3, 5, 7].includes(i)) await page.screenshot({ path: path.join(OUT, `vivo-${rota.replace(/\//g, '')}-390-t${i + 1}s.png`), clip: { x: 0, y: 0, width: 390, height: 700 } }); }
  }
  await ctx.close();
} finally { await browser.close(); }
console.log('\nfim.');
