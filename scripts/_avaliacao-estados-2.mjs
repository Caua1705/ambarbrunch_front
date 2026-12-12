// AVALIAÇÃO INDEPENDENTE (papel D) — estados, parte 2: capa (poster, log de reprodução, contraste do texto sobre a
// mídia), movimento reduzido, reflow 320 / zoom 200%, modal do cardápio e área de toque, UTM, fim de vídeo do
// carrossel e rede lenta. Só leitura: nenhum link externo é seguido, nada é enviado.
//   node scripts/_avaliacao-estados-2.mjs [--base http://127.0.0.1:4400] [--so hero,rm,reflow,cardapio,utm,fim,lento]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4400').replace(/\/$/, '');
const SO = arg('so', 'hero,rm,reflow,cardapio,utm,fim,lento').split(',');
const OUT = path.resolve(arg('out', 'C:/Users/Arenapc/Desktop/AMBAR_V3_12-12/capturas/v3-r2-estados'));
fs.mkdirSync(OUT, { recursive: true });
const nome = (r) => (r === '/' ? 'home' : r.replace(/\//g, ''));
const cel = (w, h, extra = {}) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', ...extra });
const trava = async (ctx, extra) => ctx.route((u) => { const s = u.toString(); return (!s.startsWith(BASE) && !/^(data|blob|about):/.test(s)) || (extra ? extra.test(s) : false); }, (r) => r.abort());
const pronto = async (page, url, espera = 2200) => { await page.goto(BASE + url, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(espera); };
const videos = (page) => page.evaluate(() => [...document.querySelectorAll('video')].map((v) => { const bt = v.parentElement?.querySelector('[data-video-botao]'); const im = v.parentElement?.querySelector('img'); const r = v.getBoundingClientRect(); return `${(v.currentSrc || v.dataset.src || '').split('/').pop()} ${v.currentSrc ? 'carregado' : 'NÃO-carregado'} ${v.paused ? 'PAUSADO' : 'TOCANDO'} t=${v.currentTime.toFixed(1)} rs=${v.readyState} op=${getComputedStyle(v).opacity} y=${Math.round(r.top + scrollY)} | botão: ${bt ? `"${bt.getAttribute('aria-label')}" hidden=${bt.hidden}` : '—'} | capa(img) completa=${im ? im.complete && im.naturalWidth > 0 : '—'}`; }));
const parte = async (rotulo, fn) => { try { await fn(); } catch (e) { console.log(`\n!!! ${rotulo} falhou: ${String(e).split('\n')[0]}`); } };

// contraste do texto da capa sobre a mídia: esconde só a tinta do texto, fotografa a caixa e mede a luminância do fundo
async function contrasteCapa(page, ana) {
  const itens = await page.evaluate(() => {
    const raiz = document.querySelector('.capa__texto') || document.querySelector('.capa');
    if (!raiz) return [];
    const els = [...raiz.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1) && !e.closest('a, button'));
    return els.map((e, i) => { e.dataset.av = String(i); const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { i, txt: e.innerText.trim().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height, cor: cs.color, fs: parseFloat(cs.fontSize), fw: cs.fontWeight, sombra: cs.textShadow !== 'none' }; }).filter((q) => q.w > 4 && q.h > 4 && q.y < innerHeight && q.y + q.h > 0);
  });
  const saida = [];
  for (const it of itens) {
    await page.evaluate((i) => { const e = document.querySelector(`[data-av="${i}"]`); e.dataset.avCor = e.style.cssText; e.style.setProperty('color', 'transparent', 'important'); e.style.setProperty('-webkit-text-fill-color', 'transparent', 'important'); e.style.setProperty('text-shadow', 'none', 'important'); }, it.i);
    const buf = await page.screenshot({ clip: { x: Math.max(0, it.x), y: Math.max(0, it.y), width: Math.max(2, it.w), height: Math.max(2, it.h) } });
    await page.evaluate((i) => { const e = document.querySelector(`[data-av="${i}"]`); e.style.cssText = e.dataset.avCor || ''; }, it.i);
    const m = await ana.evaluate(async ({ b64, cor }) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const L = []; for (let p = 0; p < d.length; p += 4) L.push(0.2126 * lin(d[p]) + 0.7152 * lin(d[p + 1]) + 0.0722 * lin(d[p + 2]));
      L.sort((a, b) => a - b); const q = (f) => L[Math.min(L.length - 1, Math.floor(f * L.length))];
      const n = cor.match(/[\d.]+/g).map(Number); const Lt = 0.2126 * lin(n[0]) + 0.7152 * lin(n[1]) + 0.0722 * lin(n[2]);
      const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const media = L.reduce((s, v) => s + v, 0) / L.length;
      return { media: +cr(Lt, media).toFixed(2), p90: +cr(Lt, q(0.9)).toFixed(2), p99: +cr(Lt, q(0.99)).toFixed(2), fundoMedio: +media.toFixed(3) };
    }, { b64: buf.toString('base64'), cor: it.cor });
    const grande = it.fs >= 24 || (it.fs >= 18.66 && +it.fw >= 700);
    saida.push(`"${it.txt}" ${it.fs.toFixed(1)}px/${it.fw} cor=${it.cor}${it.sombra ? ' +sombra' : ''} → contraste média ${m.media} · p90 ${m.p90} · pior(p99) ${m.p99} (mínimo AA ${grande ? 3 : 4.5}) ${m.p90 < (grande ? 3 : 4.5) ? 'ABAIXO' : 'ok'}`);
  }
  return saida;
}

const browser = await chromium.launch();
try {
  // ───────── A · capa: poster sem vídeo, log temporal de reprodução, contraste do texto sobre a mídia
  if (SO.includes('hero')) for (const rota of ['/', '/delivery/', '/eventos/', '/reservar/']) await parte(`hero ${rota}`, async () => {
    const n = nome(rota);
    // 1) vídeo indisponível → o que fica na tela é o poster
    let ctx = await browser.newContext(cel(390, 844)); await trava(ctx, /\.(mp4|webm)(\?|$)/); let page = await ctx.newPage(); let ana = await ctx.newPage(); await page.bringToFront();
    await pronto(page, rota, 2500);
    console.log(`\n=== A · capa ${rota} 390×844 — SEM vídeo (só poster)`);
    console.log((await videos(page)).slice(0, 1).join('\n'));
    await page.screenshot({ path: path.join(OUT, `hero-${n}-390-poster.png`) });
    for (const l of await contrasteCapa(page, ana)) console.log('  poster:', l);
    await ctx.close();
    // 2) reprodução normal: log temporal + quadros
    ctx = await browser.newContext(cel(390, 844)); await trava(ctx); page = await ctx.newPage(); ana = await ctx.newPage(); await page.bringToFront();
    await page.goto(BASE + rota, { waitUntil: 'load' });
    await page.evaluate(() => { const v = document.querySelector('video'); window.__ev = []; if (!v) return; const t0 = performance.now(); for (const e of ['loadstart', 'loadeddata', 'canplay', 'playing', 'waiting', 'stalled', 'error', 'pause', 'ended', 'seeking', 'emptied']) v.addEventListener(e, () => window.__ev.push(`${e}@${Math.round(performance.now() - t0)}ms(t=${v.currentTime.toFixed(2)})`)); window.__am = []; setInterval(() => window.__am.push(+v.currentTime.toFixed(2)), 500); });
    for (const [i, ms] of [[1, 1200], [2, 4000], [3, 4000]]) {
      await page.waitForTimeout(ms);
      await page.screenshot({ path: path.join(OUT, `hero-${n}-390-q${i}.png`) });
      const linhas = await contrasteCapa(page, ana);
      for (const l of linhas) console.log(`  quadro ${i}:`, l);
    }
    await page.waitForTimeout(3500);
    const log = await page.evaluate(() => { const v = document.querySelector('video'); const q = v?.getVideoPlaybackQuality?.(); return { dur: v ? +v.duration.toFixed(2) : null, src: v ? v.currentSrc.split('/').pop() : null, dims: v ? `${v.videoWidth}x${v.videoHeight}` : null, ev: window.__ev, am: window.__am, quadros: q ? `${q.totalVideoFrames} totais / ${q.droppedVideoFrames} descartados` : '—' }; });
    console.log(`=== A · capa ${rota} — reprodução: ${log.src} ${log.dims} dur=${log.dur}s · quadros ${log.quadros}`);
    console.log('  eventos:', log.ev.join(' · '));
    console.log('  currentTime a cada 0,5 s:', log.am.join(' '));
    const parados = log.am.filter((t, i) => i > 2 && t === log.am[i - 1]).length; const voltas = log.am.filter((t, i) => i > 0 && t < log.am[i - 1]).length;
    console.log(`  amostras sem avanço: ${parados} · reinícios (loop): ${voltas}`);
    await ctx.close();
  });

  // ───────── B · movimento reduzido
  if (SO.includes('rm')) for (const rota of ['/', '/delivery/']) await parte(`rm ${rota}`, async () => {
    const ctx = await browser.newContext(cel(390, 844, { reducedMotion: 'reduce' })); await trava(ctx); const page = await ctx.newPage();
    await pronto(page, rota, 2500);
    console.log(`\n=== B · movimento reduzido ${rota} 390×844`);
    console.log((await videos(page)).join('\n'));
    await page.screenshot({ path: path.join(OUT, `rm-${nome(rota)}-390.png`) });
    if (rota === '/delivery/') {
      await page.evaluate(() => document.querySelector('[data-vitrine]')?.scrollIntoView({ block: 'center' })); await page.waitForTimeout(2500);
      console.log('  carrossel na tela:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-vitrine-item]')].map((it, i) => { const v = it.querySelector('video'); return `${i + 1}${it.dataset.ativo !== undefined && it.dataset.ativo !== 'false' ? '*' : ''}:${v && v.currentSrc ? (v.paused ? 'pausado' : 'TOCANDO' + (v.muted ? '-mudo' : '-COM-SOM')) : 'poster'}`; }))));
      console.log('  comportamento de rolagem:', await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior + ' / trilho ' + getComputedStyle(document.querySelector('[data-vitrine-trilho]')).scrollBehavior));
      await page.screenshot({ path: path.join(OUT, 'rm-delivery-390-carrossel.png') });
    }
    await ctx.close();
  });

  // ───────── C · reflow a 320 px e zoom 200% (1440×900 → 720×450)
  if (SO.includes('reflow')) for (const [rot, w, h, movel] of [['reflow320', 320, 640, true], ['zoom200', 720, 450, false]]) for (const rota of ['/', '/bio/', '/reservar/', '/eventos/', '/cardapio/', '/delivery/']) await parte(`${rot} ${rota}`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: movel, hasTouch: movel, locale: 'pt-BR' }); await trava(ctx, /\.(mp4|webm)(\?|$)/); const page = await ctx.newPage();
    await pronto(page, rota, 1500);
    const r = await page.evaluate(() => {
      const fora = [...document.querySelectorAll('body *')].filter((e) => { const q = e.getBoundingClientRect(); if (q.width < 2 || q.height < 2) return false; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || cs.position === 'fixed') return false; let p = e.parentElement; while (p) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return false; p = p.parentElement; } return q.right > innerWidth + 1 || q.left < -1; }).slice(0, 6).map((e) => `${e.tagName}.${String(e.className).slice(0, 30)}`);
      const h1 = document.querySelector('h1'); const hs = getComputedStyle(h1); const cab = document.querySelector('[data-cabecalho]')?.getBoundingClientRect();
      const cortados = [...document.querySelectorAll('h1, h2, h3, a, button, .btn')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 2 && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'visible'; }).slice(0, 6).map((e) => `${e.tagName}:"${(e.innerText || '').trim().slice(0, 24)}"`);
      const acoes = [...document.querySelectorAll('.capa__acoes a, .capa a.btn, main a.btn')].slice(0, 4).map((a) => { const q = a.getBoundingClientRect(); return `"${a.innerText.trim()}" ${Math.round(q.width)}x${Math.round(q.height)} y=${Math.round(q.top)}`; });
      const navVisivel = [...document.querySelectorAll('[data-cabecalho] nav a')].filter((a) => a.getBoundingClientRect().width > 0).length; const menuBt = document.querySelector('[data-menu-open]'); const menuVis = menuBt ? menuBt.getBoundingClientRect().width > 0 : false;
      return { overflowX: document.documentElement.scrollWidth - innerWidth, h1: `${hs.fontSize} lh ${(parseFloat(hs.lineHeight) / parseFloat(hs.fontSize)).toFixed(2)} linhas≈${Math.round(h1.getBoundingClientRect().height / parseFloat(hs.lineHeight))} base y=${Math.round(h1.getBoundingClientRect().bottom)}`, cab: cab ? `${Math.round(cab.height)}px (${Math.round(100 * cab.height / innerHeight)}% da altura)` : '—', nav: `links visíveis ${navVisivel} · botão de menu ${menuVis}`, fora, cortados, acoes };
    });
    console.log(`\n=== C · ${rot} ${rota} ${w}×${h}: overflowX=${r.overflowX} · h1 ${r.h1} · cabeçalho ${r.cab} · ${r.nav}`);
    console.log(`  fora da tela: ${JSON.stringify(r.fora)} · texto cortado: ${JSON.stringify(r.cortados)}`); console.log(`  ações: ${r.acoes.join(' | ')}`);
    await page.screenshot({ path: path.join(OUT, `${rot}-${nome(rota)}.png`) });
    await ctx.close();
  });

  // ───────── D · cardápio: área de toque da linha e janela do prato; delivery: link esticado dos cartões
  if (SO.includes('cardapio')) await parte('cardapio', async () => {
    for (const [w, h] of [[390, 844], [1440, 900]]) {
      const ctx = await browser.newContext(w < 900 ? cel(w, h) : { viewport: { width: w, height: h }, locale: 'pt-BR' }); await trava(ctx); const page = await ctx.newPage();
      await pronto(page, '/cardapio/', 2500);
      const alvo = await page.evaluate(() => { const b = document.querySelector('.prato__abrir'); const linha = b.closest('li, article, .prato'); const q = linha.getBoundingClientRect(); const img = linha.querySelector('img')?.getBoundingClientRect(); const em = (x, y) => { const e = document.elementFromPoint(x, y); return e ? `${e.tagName}.${String(e.className).slice(0, 24)}${e.closest('.prato__abrir') ? '(botão)' : ''}` : '—'; }; const bq = b.getBoundingClientRect(); const depois = getComputedStyle(b, '::after'); return { nome: b.innerText.trim(), linha: `${Math.round(q.width)}x${Math.round(q.height)}`, botao: `${Math.round(bq.width)}x${Math.round(bq.height)}`, after: `${depois.position} ${depois.content !== 'none' ? 'com conteúdo' : 'sem'} inset=${depois.inset}`, noMeio: em(q.x + q.width / 2, q.y + q.height / 2), naFoto: img ? em(img.x + img.width / 2, img.y + img.height / 2) : '—', noPreco: em(q.right - 30, q.y + 20), fotoXY: img ? [img.x + img.width / 2, img.y + img.height / 2] : [q.x + 30, q.y + 30] }; });
      console.log(`\n=== D · cardápio ${w}×${h}: linha do prato`, JSON.stringify(alvo));
      await page.mouse.click(alvo.fotoXY[0], alvo.fotoXY[1]); await page.waitForTimeout(1500);
      const modal = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); if (!d) return null; const q = d.getBoundingClientRect(); const im = d.querySelector('img'); const fx = d.querySelector('[aria-label*="echar"], button'); const fq = fx?.getBoundingClientRect(); const fixo = document.querySelector('[data-sticky-cta]'); return { modal: d.matches(':modal'), caixa: `${Math.round(q.width)}x${Math.round(q.height)} top=${Math.round(q.top)}`, rotulo: d.getAttribute('aria-label') || d.getAttribute('aria-labelledby'), foco: (document.activeElement.getAttribute('aria-label') || document.activeElement.innerText || document.activeElement.tagName).slice(0, 30), imagem: im ? `${im.complete && im.naturalWidth > 0 ? 'carregada' : 'NÃO carregada'} ${Math.round(im.getBoundingClientRect().width)}x${Math.round(im.getBoundingClientRect().height)}` : 'sem imagem', fechar: fx ? `"${fx.getAttribute('aria-label') || fx.innerText}" ${Math.round(fq.width)}x${Math.round(fq.height)}` : '—', texto: d.innerText.trim().replace(/\s+/g, ' ').slice(0, 160), fixo: fixo ? getComputedStyle(fixo).opacity + '/' + getComputedStyle(fixo).visibility : null }; });
      console.log('  toque na foto → janela:', JSON.stringify(modal));
      await page.screenshot({ path: path.join(OUT, `cardapio-${w}-modal.png`) });
      await page.keyboard.press('Escape'); await page.waitForTimeout(600);
      console.log('  após Esc:', JSON.stringify(await page.evaluate(() => ({ aberta: !!document.querySelector('dialog[open]'), foco: (document.activeElement.getAttribute('aria-label') || document.activeElement.innerText || document.activeElement.tagName).trim().slice(0, 30) }))));
      await ctx.close();
    }
  });

  // ───────── D2 · delivery: o cartão inteiro é link? (toque na mídia, na pausa e no título)  — use --so cartoes
  if (SO.includes('cartoes') || SO.includes('cardapio')) await parte('cartoes', async () => {
    const ctx = await browser.newContext(cel(390, 844)); await trava(ctx); const page = await ctx.newPage();
    await pronto(page, '/delivery/', 2000);
    const cartoes = await page.evaluate(() => [...document.querySelectorAll('.ficha__link')].map((a) => { const cartao = a.closest('article, li, .ficha'); cartao.scrollIntoView({ block: 'center', behavior: 'instant' }); const q = cartao.getBoundingClientRect(); const midia = cartao.querySelector('video, img').getBoundingClientRect(); const bt = cartao.querySelector('[data-video-botao]'); const em = (x, y) => { const e = document.elementFromPoint(x, y); return e ? (e.closest('[data-video-botao]') ? 'botão de pausa' : e.closest('a') ? `link "${e.closest('a').innerText.trim()}"` : e.tagName) : '—'; }; const bq = bt?.getBoundingClientRect(); const tit = cartao.querySelector('h3, h2')?.getBoundingClientRect(); return { link: a.innerText.trim(), href: a.href, alvo: a.target, rel: a.rel, caixaLink: `${Math.round(a.getBoundingClientRect().width)}x${Math.round(a.getBoundingClientRect().height)}`, cartao: `${Math.round(q.width)}x${Math.round(q.height)}`, toqueNaMidia: em(midia.x + midia.width / 2, midia.y + midia.height / 2), toqueNaPausa: bq ? em(bq.x + bq.width / 2, bq.y + bq.height / 2) : '—', toqueNoTitulo: tit ? em(tit.x + 20, tit.y + 10) : '—' }; }));
    console.log('\n=== D2 · delivery 390: cartões de categoria', JSON.stringify(cartoes, null, 1));
    await ctx.close();
  });

  // ───────── E · UTM e aviso de consentimento
  if (SO.includes('utm')) await parte('utm', async () => {
    const q = '?utm_source=instagram&utm_medium=bio&utm_campaign=avaliacao';
    for (const rota of ['/bio/', '/delivery/', '/']) {
      const ctx = await browser.newContext(cel(390, 844)); await trava(ctx); const page = await ctx.newPage();
      await pronto(page, rota + q, 2500);
      const ler = () => page.evaluate(() => { const vistos = new Set(); return [...document.querySelectorAll('a[href]')].filter((a) => /pederapidex|wa\.me|maps|google|^\/|127\.0\.0\.1/.test(a.getAttribute('href'))).map((a) => `${(a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 26)} → ${a.href.replace(location.origin, '').slice(0, 150)}`).filter((s) => !vistos.has(s) && vistos.add(s)).slice(0, 14); });
      console.log(`\n=== E · UTM ${rota}${q}`); for (const l of await ler()) console.log('  ', l);
      const mudou = await page.evaluate(() => { const a = document.querySelector('a[href*="pederapidex"]'); if (!a) return 'sem link da loja'; const antes = a.href; for (const t of ['pointerdown', 'mousedown', 'touchstart']) a.dispatchEvent(new Event(t, { bubbles: true })); return antes === a.href ? `loja (sem mudança ao apertar): ${a.href}` : `loja muda ao apertar: ${antes} → ${a.href}`; });
      console.log('  ', mudou);
      console.log('   armazenamento:', JSON.stringify(await page.evaluate(() => ({ session: Object.keys(sessionStorage), local: Object.keys(localStorage) }))));
      console.log('   aviso de consentimento:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => { const cs = getComputedStyle(e); return (cs.position === 'fixed' || cs.position === 'sticky') && e.getBoundingClientRect().width > 0 && /cookie|aceitar|consent|privacidade/i.test(e.innerText || ''); }).map((e) => `${e.tagName}.${String(e.className).slice(0, 30)}: ${(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 90)}`).slice(0, 3))));
      await ctx.close();
    }
  });

  // ───────── F · carrossel: o que acontece quando o vídeo ativo termina
  if (SO.includes('fim')) await parte('fim', async () => {
    const ctx = await browser.newContext(cel(390, 844)); await trava(ctx); const page = await ctx.newPage();
    await pronto(page, '/delivery/', 1500);
    await page.evaluate(() => document.querySelector('[data-vitrine]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(3500);
    const estado = () => page.evaluate(() => { const its = [...document.querySelectorAll('[data-vitrine-item]')]; const a = its.findIndex((it) => it.querySelector('video') && !it.querySelector('video').paused); const v = a >= 0 ? its[a].querySelector('video') : null; return { tocando: a + 1, conta: document.querySelector('[data-vitrine-conta]')?.innerText.trim(), t: v ? +v.currentTime.toFixed(1) : null, dur: v ? +v.duration.toFixed(1) : null, loop: v ? v.loop : null, mudo: v ? v.muted : null, terminados: its.map((it, i) => (it.querySelector('video')?.ended ? i + 1 : 0)).filter(Boolean) }; });
    console.log('\n=== F · carrossel 390 — antes:', JSON.stringify(await estado()));
    await page.evaluate(() => { const v = [...document.querySelectorAll('[data-vitrine-item] video')].find((x) => !x.paused); if (v) { v.muted = true; v.currentTime = Math.max(0, v.duration - 1.5); } });
    await page.waitForTimeout(1000); console.log('  a 0,5 s do fim:', JSON.stringify(await estado()));
    await page.waitForTimeout(3500); console.log('  3 s depois do fim:', JSON.stringify(await estado()));
    await page.screenshot({ path: path.join(OUT, 'carrossel-390-11-apos-fim.png') });
    await ctx.close();
  });

  // ───────── H · folha de quadros de cada vídeo de capa/seção (8 quadros ao longo do loop) — use --so folha
  if (SO.includes('folha')) for (const rota of ['/', '/delivery/', '/eventos/', '/reservar/']) await parte(`folha ${rota}`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1480, height: 760 }, locale: 'pt-BR' }); await trava(ctx); const page = await ctx.newPage();
    await pronto(page, rota, 1200);
    const lista = await page.evaluate(() => [...document.querySelectorAll('video.midia__video, .midia video')].map((v) => v.currentSrc || v.dataset.src).filter(Boolean).slice(0, 3));
    let k = 0;
    for (const src of lista) {
      k += 1;
      const info = await page.evaluate(async (src) => {
        document.getElementById('av-folha')?.remove();
        const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = src;
        await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('vídeo não carregou')); });
        const N = 8, W = 180, H = Math.round((W * v.videoHeight) / v.videoWidth);
        const c = document.createElement('canvas'); c.id = 'av-folha'; c.width = N * W; c.height = H; c.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#000';
        const g = c.getContext('2d'); const tempos = [];
        for (let i = 0; i < N; i++) { const t = (v.duration * (i + 0.5)) / N; tempos.push(+t.toFixed(1)); v.currentTime = t; await new Promise((ok) => { v.onseeked = ok; }); g.drawImage(v, i * W, 0, W, H); }
        document.body.appendChild(c);
        return { arquivo: src.split('/').pop(), dur: +v.duration.toFixed(1), dims: `${v.videoWidth}x${v.videoHeight}`, tempos, w: c.width, h: c.height };
      }, src);
      console.log(`\n=== H · folha ${rota} vídeo ${k}: ${info.arquivo} ${info.dims} ${info.dur}s · quadros em ${info.tempos.join(' / ')} s`);
      await page.screenshot({ path: path.join(OUT, `folha-${nome(rota)}-${k}.png`), clip: { x: 0, y: 0, width: info.w, height: Math.min(info.h, 760) } });
    }
    await ctx.close();
  });

  // ───────── G · rede lenta: o poster aparece antes do vídeo?
  if (SO.includes('lento')) for (const rota of ['/', '/delivery/']) await parte(`lento ${rota}`, async () => {
    const ctx = await browser.newContext(cel(390, 844)); await trava(ctx); const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: (1600 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    const t0 = Date.now(); page.goto(BASE + rota, { waitUntil: 'commit' }).catch(() => {});
    console.log(`\n=== G · rede lenta (1,6 Mbps, 300 ms) ${rota} 390×844`);
    for (const ms of [1500, 3500, 7000, 12000]) {
      await page.waitForTimeout(ms - (Date.now() - t0) > 0 ? ms - (Date.now() - t0) : 1);
      const e = await page.evaluate(() => { const v = document.querySelector('video'); const im = v?.parentElement?.querySelector('img'); const h1 = document.querySelector('h1'); return { h1: h1 ? getComputedStyle(h1).fontFamily.split(',')[0] : 'sem h1', poster: im ? (im.complete && im.naturalWidth > 0 ? 'visível' : 'carregando') : '—', video: v ? `${v.currentSrc ? 'pedido' : 'não pedido'} rs=${v.readyState} ${v.paused ? 'parado' : 'tocando'} t=${v.currentTime.toFixed(1)} op=${getComputedStyle(v).opacity}` : '—', fontes: document.fonts.status }; }).catch(() => ({ erro: 'página ainda sem documento' }));
      console.log(`  ${ms} ms:`, JSON.stringify(e));
      await page.screenshot({ path: path.join(OUT, `lento-${nome(rota)}-390-${ms}ms.png`) }).catch(() => {});
    }
    await ctx.close();
  });
} finally { await browser.close(); }
console.log('\nfim.');
