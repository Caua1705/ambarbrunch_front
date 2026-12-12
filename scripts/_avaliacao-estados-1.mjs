// AVALIAÇÃO INDEPENDENTE (papel D) — estados interativos, parte 1: menu, foco por teclado, pausa da capa,
// movimento reduzido, rede lenta / vídeo indisponível, autoplay bloqueado. Só leitura: nenhum link externo é seguido.
//   node scripts/_avaliacao-estados-1.mjs [--base http://127.0.0.1:4420] [--so menu,foco,pausa,rm,lento,autoplay]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4420').replace(/\/$/, '');
const SO = arg('so', 'menu,foco,pausa,rm,lento,autoplay').split(',');
const OUT = path.resolve(arg('out', 'C:/Users/Arenapc/Desktop/AMBAR_V3_12-12/capturas/v3-r2-estados'));
fs.mkdirSync(OUT, { recursive: true });
const cel = (w, h, extra = {}) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', ...extra });
const trava = async (ctx) => ctx.route((u) => !u.toString().startsWith(BASE) && !/^(data|blob):/.test(u.toString()), (r) => r.abort());
const pronto = async (page, url, espera = 2200) => { await page.goto(BASE + url, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(espera); };
const videos = (page) => page.evaluate(() => [...document.querySelectorAll('video')].map((v) => { const bt = v.parentElement?.querySelector('[data-video-botao]'); const im = v.parentElement?.querySelector('img'); const r = v.getBoundingClientRect(); return `${(v.currentSrc || v.dataset.src || '').split('/').pop()} ${v.currentSrc ? 'carregado' : 'NÃO-carregado'} ${v.paused ? 'PAUSADO' : 'TOCANDO'} t=${v.currentTime.toFixed(1)} rs=${v.readyState} op=${getComputedStyle(v).opacity} vis=${getComputedStyle(v).visibility} y=${Math.round(r.top + scrollY)} | botão: ${bt ? `"${bt.getAttribute('aria-label')}" hidden=${bt.hidden} pressed=${bt.getAttribute('aria-pressed')}` : '—'} | capa(img) completa=${im ? im.complete && im.naturalWidth > 0 : '—'}`; }));

const browser = await chromium.launch();
try {
  // ───────── A · menu no celular
  if (SO.includes('menu')) for (const [w, h] of [[390, 844], [360, 640]]) {
    const ctx = await browser.newContext(cel(w, h)); await trava(ctx); const page = await ctx.newPage();
    await pronto(page, '/');
    await page.evaluate(() => scrollTo(0, 700)); await page.waitForTimeout(500);
    const bt = page.locator('[data-menu-open]');
    const antes = await bt.evaluate((b) => ({ w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height), exp: b.getAttribute('aria-expanded'), label: b.getAttribute('aria-label') }));
    await bt.click(); await page.waitForTimeout(700);
    const aberto = await page.evaluate(() => { const d = document.getElementById('menu'); const r = d.getBoundingClientRect(); const fx = document.querySelector('[data-sticky-cta]'); const links = [...d.querySelectorAll('a, button')].map((a) => { const q = a.getBoundingClientRect(); return `${(a.getAttribute('aria-label') || a.innerText).trim().slice(0, 22)} ${Math.round(q.width)}x${Math.round(q.height)} y${Math.round(q.top)}`; }); const ult = [...d.querySelectorAll('*')].reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0); return { open: d.open, modal: d.matches(':modal'), caixa: `${Math.round(r.width)}x${Math.round(r.height)} top=${Math.round(r.top)}`, rolaDentro: d.scrollHeight > d.clientHeight + 1, scrollH: d.scrollHeight, clientH: d.clientHeight, ultimoConteudo: Math.round(ult), vh: innerHeight, exp: document.querySelector('[data-menu-open]').getAttribute('aria-expanded'), foco: (document.activeElement.getAttribute('aria-label') || document.activeElement.innerText || document.activeElement.tagName).slice(0, 30), fixoOpac: fx ? getComputedStyle(fx).opacity + '/' + getComputedStyle(fx).visibility : null, bodyOverflow: getComputedStyle(document.body).overflow + '/' + getComputedStyle(document.documentElement).overflow, links }; });
    console.log(`\n=== A · menu ${w}×${h}`); console.log('botão:', JSON.stringify(antes)); console.log(JSON.stringify(aberto, null, 1));
    await page.screenshot({ path: path.join(OUT, `menu-${w}-aberto.png`) });
    // foco preso?
    const focos = []; for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); focos.push(await page.evaluate(() => { const a = document.activeElement; return (a.closest('dialog') ? '' : 'FORA:') + (a.getAttribute('aria-label') || a.innerText || a.tagName).trim().slice(0, 18); })); }
    console.log('Tab ×12 com o menu aberto:', focos.join(' → '));
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    console.log('após Esc:', JSON.stringify(await page.evaluate(() => ({ open: document.getElementById('menu').open, exp: document.querySelector('[data-menu-open]').getAttribute('aria-expanded'), foco: (document.activeElement.getAttribute('aria-label') || document.activeElement.tagName), scrollY: Math.round(scrollY) }))));
    await ctx.close();
  }

  // ───────── B · foco por teclado (desktop e celular)
  if (SO.includes('foco')) for (const [w, h, rota] of [[1440, 900, '/'], [1440, 900, '/delivery/'], [390, 844, '/reservar/'], [1440, 900, '/bio/'], [1440, 900, '/cardapio/']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 900 ? 2 : 1, locale: 'pt-BR' }); await trava(ctx); const page = await ctx.newPage();
    await pronto(page, rota);
    console.log(`\n=== B · foco por teclado ${rota} ${w}×${h}`);
    const N = rota === '/' ? 16 : 12;
    for (let i = 1; i <= N; i++) {
      await page.keyboard.press('Tab'); await page.waitForTimeout(160);
      const f = await page.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); const r = a.getBoundingClientRect(); const dentro = r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; const cab = document.querySelector('[data-cabecalho]')?.getBoundingClientRect(); const sobCab = cab && !a.closest('[data-cabecalho]') && r.top < cab.bottom - 2 && r.bottom > 0; return { quem: `${a.tagName}.${(a.className || '').toString().split(' ')[0]} "${(a.getAttribute('aria-label') || a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 34)}"`, outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor} off=${cs.outlineOffset}`, sombra: cs.boxShadow === 'none' ? '' : cs.boxShadow.slice(0, 60), caixa: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`, naTela: dentro, sobCabecalho: !!sobCab, ariaHidden: !!a.closest('[aria-hidden="true"]') }; });
      console.log(`  Tab ${String(i).padStart(2)}: ${f.quem} | outline: ${f.outline}${f.sombra ? ' | sombra: ' + f.sombra : ''} | ${f.caixa}${f.naTela ? '' : ' | FORA DA TELA'}${f.sobCabecalho ? ' | SOB O CABEÇALHO' : ''}${f.ariaHidden ? ' | DENTRO DE aria-hidden' : ''}`);
      if (i <= 9 || i === N) await page.screenshot({ path: path.join(OUT, `foco-${rota === '/' ? 'home' : rota.replace(/\//g, '')}-${w}-tab${String(i).padStart(2, '0')}.png`) });
    }
    await ctx.close();
  }

  // ───────── C · pausa da capa
  if (SO.includes('pausa')) {
    const ctx = await browser.newContext(cel(390, 844)); await trava(ctx); const page = await ctx.newPage();
    await pronto(page, '/', 3000);
    console.log('\n=== C · pausa da capa (home 390)'); console.log('antes:', (await videos(page)).join('\n       '));
    const t0 = await page.evaluate(() => document.querySelector('video').currentTime);
    await page.waitForTimeout(2000);
    const t1 = await page.evaluate(() => document.querySelector('video').currentTime);
    console.log(`tempo correu em 2 s: ${t0.toFixed(2)} → ${t1.toFixed(2)}`);
    const bt = page.locator('.capa [data-video-botao]').first();
    console.log('botão:', JSON.stringify(await bt.evaluate((b) => { const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return { label: b.getAttribute('aria-label'), caixa: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`, fundo: cs.backgroundColor, cor: cs.color }; })));
    await bt.click(); await page.waitForTimeout(700);
    console.log('após tocar em pausar:', (await videos(page))[0]);
    await page.screenshot({ path: path.join(OUT, 'pausa-home-390-pausado.png') });
    await page.evaluate(() => scrollTo(0, 1800)); await page.waitForTimeout(1200);
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(1500);
    console.log('rolou e voltou (deve seguir pausado):', (await videos(page))[0]);
    await bt.click(); await page.waitForTimeout(900);
    console.log('após tocar em reproduzir:', (await videos(page))[0]);
    // laço: 2 ciclos sem reinício involuntário
    const amostras = []; for (let i = 0; i < 12; i++) { await page.waitForTimeout(1000); amostras.push(await page.evaluate(() => +document.querySelector('video').currentTime.toFixed(1))); }
    console.log('currentTime a cada 1 s (12 s):', amostras.join(' '));
    const q = await page.evaluate(() => { const v = document.querySelector('video'); const p = v.getVideoPlaybackQuality?.(); return p ? { total: p.totalVideoFrames, descartados: p.droppedVideoFrames } : null; });
    console.log('quadros:', JSON.stringify(q));
    await ctx.close();
  }

  // ───────── D · movimento reduzido
  if (SO.includes('rm')) for (const rota of ['/', '/delivery/', '/reservar/']) {
    const ctx = await browser.newContext(cel(390, 844, { reducedMotion: 'reduce' })); await trava(ctx); const page = await ctx.newPage();
    const mp4 = []; page.on('request', (r) => { if (/\.mp4/.test(r.url())) mp4.push(r.url().split('/').pop()); });
    await pronto(page, rota, 3000);
    console.log(`\n=== D · movimento reduzido ${rota}`); console.log('mp4 pedidos:', JSON.stringify(mp4)); console.log((await videos(page)).join('\n'));
    await page.screenshot({ path: path.join(OUT, `rm-${rota === '/' ? 'home' : rota.replace(/\//g, '')}-390.png`) });
    const bt = page.locator('.capa [data-video-botao]').first();
    if (await bt.count() && await bt.isVisible()) { await bt.click(); await page.waitForTimeout(1500); console.log('após tocar no controle:', (await videos(page))[0]); await page.screenshot({ path: path.join(OUT, `rm-${rota === '/' ? 'home' : rota.replace(/\//g, '')}-390-apos-play.png`) }); }
    else console.log('controle da capa NÃO visível com movimento reduzido');
    if (rota === '/delivery/') {
      await page.evaluate(() => document.querySelector('[data-vitrine]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(2500);
      console.log('carrossel com movimento reduzido:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-vitrine-item]')].filter((li) => li.hasAttribute('data-ativo') || li.querySelector('video')).map((li) => { const v = li.querySelector('video'); return { ativo: li.hasAttribute('data-ativo'), v: v ? `${v.paused ? 'PAUSADO' : 'TOCANDO'} ${v.muted ? 'mudo' : 'COM-SOM'}` : 'sem <video>', rotulo: li.querySelector('[data-vitrine-toque]').getAttribute('aria-label').slice(0, 40) }; }))));
      await page.screenshot({ path: path.join(OUT, 'rm-delivery-390-carrossel.png') });
    }
    console.log('scroll-behavior:', await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior));
    await ctx.close();
  }

  // ───────── E · rede lenta (vídeo demora 9 s) e vídeo indisponível
  if (SO.includes('lento')) for (const [modo, rota] of [['lento', '/'], ['lento', '/delivery/'], ['falha', '/'], ['falha', '/delivery/']]) {
    const ctx = await browser.newContext(cel(390, 844)); const page = await ctx.newPage();
    await ctx.route(/\.mp4/, async (r) => { if (modo === 'falha') return r.abort(); await new Promise((ok) => setTimeout(ok, 9000)); return r.continue().catch(() => {}); });
    await ctx.route((u) => !u.toString().startsWith(BASE) && !/^(data|blob):/.test(u.toString()), (r) => r.abort());
    const nome = rota === '/' ? 'home' : rota.replace(/\//g, '');
    const t = Date.now();
    await page.goto(BASE + rota, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, `${modo}-${nome}-390-1s.png`) });
    console.log(`\n=== E · ${modo} ${rota} — a ${(Date.now() - t) / 1000}s`); console.log((await videos(page)).slice(0, 2).join('\n'));
    await page.waitForTimeout(4000);
    await page.screenshot({ path: path.join(OUT, `${modo}-${nome}-390-5s.png`) });
    console.log(`a ${(Date.now() - t) / 1000}s:`); console.log((await videos(page)).slice(0, 2).join('\n'));
    if (modo === 'falha' && rota === '/delivery/') {
      await page.evaluate(() => document.querySelector('[data-vitrine]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(3000);
      await page.screenshot({ path: path.join(OUT, 'falha-delivery-390-carrossel.png') });
      console.log('carrossel sem vídeo:', JSON.stringify(await page.evaluate(() => { const li = document.querySelector('[data-vitrine-item][data-ativo]'); const v = li.querySelector('video'); return { video: v ? `${v.paused ? 'PAUSADO' : 'TOCANDO'} rs=${v.readyState} erro=${v.error?.code ?? null}` : 'sem <video>', rotulo: li.querySelector('[data-vitrine-toque]').getAttribute('aria-label'), texto: li.innerText.trim().slice(0, 80) }; })));
    }
    if (modo === 'lento') { await page.waitForTimeout(7000); console.log(`a ${(Date.now() - t) / 1000}s:`); console.log((await videos(page)).slice(0, 2).join('\n')); await page.screenshot({ path: path.join(OUT, `${modo}-${nome}-390-12s.png`) }); }
    await ctx.close();
  }
} finally { await browser.close(); }

// ───────── F · autoplay bloqueado pelo navegador
if (SO.includes('autoplay')) {
  const b2 = await chromium.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  try {
    for (const rota of ['/', '/delivery/']) {
      const ctx = await b2.newContext(cel(390, 844)); await trava(ctx); const page = await ctx.newPage();
      const erros = []; page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text().slice(0, 160)); }); page.on('pageerror', (e) => erros.push('pageerror ' + String(e).slice(0, 160)));
      await pronto(page, rota, 3500);
      console.log(`\n=== F · autoplay bloqueado ${rota}`); console.log((await videos(page)).join('\n'));
      await page.screenshot({ path: path.join(OUT, `autoplay-bloqueado-${rota === '/' ? 'home' : 'delivery'}-390.png`) });
      if (rota === '/delivery/') {
        await page.evaluate(() => document.querySelector('[data-vitrine]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(3000);
        console.log('carrossel:', JSON.stringify(await page.evaluate(() => { const li = document.querySelector('[data-vitrine-item][data-ativo]'); const v = li.querySelector('video'); const som = li.querySelector('[data-vitrine-som]'); return { video: v ? `${v.paused ? 'PAUSADO' : 'TOCANDO'} ${v.muted ? 'mudo' : 'COM-SOM'} t=${v.currentTime.toFixed(1)}` : 'sem <video>', rotulo: li.querySelector('[data-vitrine-toque]').getAttribute('aria-label').slice(0, 50), som: som ? `hidden=${som.hidden} "${som.getAttribute('aria-label')}"` : null }; })));
        await page.screenshot({ path: path.join(OUT, 'autoplay-bloqueado-delivery-390-carrossel.png') });
      }
      console.log('erros:', JSON.stringify([...new Set(erros)]));
      await ctx.close();
    }
  } finally { await b2.close(); }
}
