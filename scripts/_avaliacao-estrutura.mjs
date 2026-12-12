// AVALIAÇÃO INDEPENDENTE (papel D) — leitura estrutural das seis rotas. Só leitura: nenhum clique.
//   node scripts/_avaliacao-estrutura.mjs [--base http://127.0.0.1:4420] [--out <pasta>] [--sizes 390x844,1440x900]
// Saída: <out>/estrutura.json (tipografia, alvos de toque, nomes acessíveis, imagens, vídeos, botão fixo, âncoras, contraste em fundo liso).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4420').replace(/\/$/, '');
const OUT = path.resolve(arg('out', 'C:/Users/Arenapc/Desktop/AMBAR_V3_12-12/capturas/v3-r2-estados'));
const SIZES = arg('sizes', '390x844,1440x900').split(',').map((s) => s.split('x').map(Number));
const ROTAS = arg('rotas', '/,/bio/,/reservar/,/eventos/,/cardapio/,/delivery/').split(',');
fs.mkdirSync(OUT, { recursive: true });

const coleta = () => {
  const vis = (el) => {
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false;
      if (p.tagName === 'DIALOG' && !p.open) return false;
    }
    return true;
  };
  const nome = (el) => {
    const al = el.getAttribute('aria-label');
    if (al) return al.trim();
    const lb = el.getAttribute('aria-labelledby');
    if (lb) { const t = lb.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim(); if (t) return t; }
    let t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (t) return t;
    const img = el.querySelector('img[alt]'); if (img && img.alt) return img.alt;
    if (el.title) return el.title;
    if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') {
      const l = el.id && document.querySelector(`label[for="${el.id}"]`); if (l) return l.textContent.trim();
      const pl = el.closest('label'); if (pl) return pl.textContent.trim();
      if (el.placeholder) return `(placeholder) ${el.placeholder}`;
    }
    return '';
  };
  const tip = (sel, max = 3) => [...document.querySelectorAll(sel)].filter(vis).slice(0, max).map((el) => {
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    return { sel, txt: (el.innerText || '').replace(/\s+/g, ' ').slice(0, 60), familia: cs.fontFamily.split(',')[0], px: parseFloat(cs.fontSize), peso: cs.fontWeight, lh: cs.lineHeight === 'normal' ? 'normal' : +(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)).toFixed(2), ls: cs.letterSpacing, cor: cs.color, linhas: Math.round(r.height / (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2)), w: Math.round(r.width) };
  });
  const tipografia = [].concat(tip('h1'), tip('h2', 6), tip('h3', 3), tip('.t-rotulo', 2), tip('.t-lead', 2), tip('.capa__sub', 1), tip('main p', 4), tip('.bt', 3), tip('.rodape__texto', 1), tip('.rodape__legal a', 1), tip('.rodape__base p', 1), tip('.rodape__titulo', 1));
  // interativos visíveis
  const inter = [...document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [tabindex="0"]')].filter(vis);
  const pequenos = []; const semNome = [];
  for (const el of inter) {
    if (el.closest('[aria-hidden="true"]') && el.tabIndex < 0) continue;
    const r = el.getBoundingClientRect();
    const n = nome(el);
    if (!n && el.tagName !== 'UL') semNome.push({ tag: el.tagName, cls: el.className?.toString().slice(0, 60), html: el.outerHTML.slice(0, 140) });
    if (r.height < 44 || r.width < 44) {
      const cs = getComputedStyle(el);
      pequenos.push({ tag: el.tagName, nome: n.slice(0, 50), w: Math.round(r.width), h: Math.round(r.height), cls: el.className?.toString().slice(0, 50), display: cs.display, y: Math.round(r.top + scrollY) });
    }
  }
  // imagens
  const imagens = [...document.querySelectorAll('img')].filter(vis).map((im) => {
    const r = im.getBoundingClientRect(); const cs = getComputedStyle(im);
    const nat = im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 0; const ren = r.width / r.height;
    return { src: (im.currentSrc || im.src).split('/').pop().slice(0, 70), alt: im.alt, nw: im.naturalWidth, nh: im.naturalHeight, w: Math.round(r.width), h: Math.round(r.height), fit: cs.objectFit, pos: cs.objectPosition, esticada: cs.objectFit === 'fill' && nat && Math.abs(nat - ren) / nat > 0.03, ampliada: +(r.width * devicePixelRatio / (im.naturalWidth || 1)).toFixed(2), y: Math.round(r.top + scrollY), loading: im.loading, completo: im.complete && im.naturalWidth > 0 };
  });
  const videos = [...document.querySelectorAll('video')].map((v) => {
    const r = v.getBoundingClientRect(); const cs = getComputedStyle(v);
    const bt = v.parentElement?.querySelector('[data-video-botao]');
    return { src: (v.currentSrc || v.getAttribute('src') || v.dataset.src || '').split('/').slice(-2).join('/'), dataSrc: v.dataset.src || null, carregado: !!v.currentSrc, muted: v.muted, loop: v.loop, playsinline: v.playsInline, preload: v.preload, poster: v.poster ? 'sim' : 'não', paused: v.paused, t: +v.currentTime.toFixed(2), dur: +(v.duration || 0).toFixed(2), ready: v.readyState, vw: v.videoWidth, vh: v.videoHeight, w: Math.round(r.width), h: Math.round(r.height), fit: cs.objectFit, pos: cs.objectPosition, opac: cs.opacity, y: Math.round(r.top + scrollY), botao: bt ? { label: bt.getAttribute('aria-label'), hidden: bt.hidden, w: Math.round(bt.getBoundingClientRect().width), h: Math.round(bt.getBoundingClientRect().height) } : null, erro: v.error ? v.error.code : null };
  });
  // âncoras internas
  const ancoras = [...document.querySelectorAll('a[href^="#"]')].map((a) => ({ href: a.getAttribute('href'), existe: !!document.querySelector(CSS.escape ? `#${CSS.escape(a.getAttribute('href').slice(1))}` : a.getAttribute('href')), smt: (() => { const t = document.getElementById(a.getAttribute('href').slice(1)); return t ? getComputedStyle(t).scrollMarginTop : null; })() }));
  const cab = document.querySelector('[data-cabecalho]');
  const titulos = [...document.querySelectorAll('h1,h2,h3')].filter(vis).map((h) => `${h.tagName}: ${h.innerText.replace(/\s+/g, ' ').slice(0, 70)}`);
  // contraste em fundo liso (sobe a árvore até achar fundo opaco; ignora o que está sobre mídia)
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const rgb = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[, /]+/).map(Number); return { c: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 }; };
  const fundo = (el) => { for (let p = el; p; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.backgroundImage !== 'none') return { img: true }; const b = rgb(cs.backgroundColor); if (b && b.a >= 0.99) return b; if (b && b.a > 0) return { misto: true, ...b }; } return { c: [255, 255, 255], a: 1 }; };
  const contraste = [];
  const vistos = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim()) continue; const el = n.parentElement; if (!el || vistos.has(el) || !vis(el)) continue; vistos.add(el);
    if (el.closest('.capa__texto, .midia, .vitrine, .cartao, [data-sobre-midia]')) continue;
    const cs = getComputedStyle(el); const f = rgb(cs.color); const b = fundo(el); if (!f || !b || b.img || b.misto) continue;
    const mix = f.a < 1 ? f.c.map((v, i) => v * f.a + b.c[i] * (1 - f.a)) : f.c;
    const L1 = lum(mix), L2 = lum(b.c); const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const px = parseFloat(cs.fontSize); const grande = px >= 24 || (px >= 18.66 && +cs.fontWeight >= 700);
    if (cr < (grande ? 3 : 4.5)) contraste.push({ txt: n.nodeValue.trim().slice(0, 50), cr: +cr.toFixed(2), px, peso: cs.fontWeight, cor: cs.color, fundo: `rgb(${b.c.join(',')})`, cls: el.className?.toString().slice(0, 40) });
  }
  return { titulo: document.title, robots: document.querySelector('meta[name=robots]')?.content || null, canonical: document.querySelector('link[rel=canonical]')?.href || null, lang: document.documentElement.lang, h1s: document.querySelectorAll('h1').length, titulos, cabecalho: cab ? Math.round(cab.getBoundingClientRect().height) : null, cabPos: cab ? getComputedStyle(cab).position : null, altura: document.documentElement.scrollHeight, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, tipografia, pequenos, semNome, imagens, videos, ancoras, contraste, fontes: [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.style} ${f.status}`) };
};

// botão fixo: em cada passo de rolagem, está visível? cobre o quê? há CTA igual visível ao mesmo tempo?
const fixoEm = () => {
  const fx = document.querySelector('[data-sticky-cta]'); if (!fx) return null;
  const cs = getComputedStyle(fx); const r = fx.getBoundingClientRect();
  const visivel = cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.5 && r.top < innerHeight - 4 && r.bottom > 0 && cs.pointerEvents !== 'none';
  if (!visivel) return { visivel: false };
  const href = fx.getAttribute('href');
  const iguais = [...document.querySelectorAll(`a[href="${CSS.escape ? href.replace(/"/g, '\\"') : href}"]`)].filter((a) => a !== fx && !a.closest('header') && !a.closest('dialog')).filter((a) => { const q = a.getBoundingClientRect(); return q.top >= 60 && q.bottom <= innerHeight && q.width > 0; }).map((a) => a.innerText.replace(/\s+/g, ' ').trim().slice(0, 40));
  // o que há sob o botão
  const sob = new Set();
  fx.style.pointerEvents = 'none'; const vAnt = fx.style.visibility; fx.style.visibility = 'hidden';
  for (let x = r.left + 8; x < r.right; x += Math.max(24, (r.width - 16) / 8)) for (const y of [r.top + 6, r.top + r.height / 2, r.bottom - 6]) {
    const e = document.elementFromPoint(x, y); if (!e) continue;
    const alvo = e.closest('a[href], button, input, select, [data-video-botao]');
    if (alvo) sob.add(`CONTROLE:${(alvo.getAttribute('aria-label') || alvo.innerText || alvo.tagName).replace(/\s+/g, ' ').trim().slice(0, 40)}`);
    else if (e.tagName === 'IMG' || e.tagName === 'VIDEO') sob.add(`MÍDIA:${e.tagName}`);
    else { const t = (e.innerText || '').replace(/\s+/g, ' ').trim(); if (t && e.children.length === 0) sob.add(`TEXTO:${t.slice(0, 40)}`); }
  }
  fx.style.visibility = vAnt; fx.style.pointerEvents = '';
  return { visivel: true, top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width), iguais, sob: [...sob] };
};

const browser = await chromium.launch();
const tudo = {};
try {
  for (const [w, h] of SIZES) {
    const celular = w < 900;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: celular ? 2 : 1, isMobile: celular, hasTouch: celular, locale: 'pt-BR' });
    for (const rota of ROTAS) {
      const page = await ctx.newPage();
      const pedidos = [];
      page.on('request', (r) => { const u = r.url(); if (/\.(mp4|webm)(\?|$)/.test(u)) pedidos.push(u.split('/').slice(-2).join('/')); });
      await page.goto(BASE + rota, { waitUntil: 'load', timeout: 45_000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(2500);
      const videosNoInicio = [...new Set(pedidos)];
      // percorre a página para acordar imagens/vídeos sob demanda, medindo o botão fixo
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      const fixo = [];
      for (let y = 0; y <= total - h + 120; y += 120) {
        await page.evaluate((yy) => scrollTo(0, yy), y);
        await page.waitForTimeout(220);
        const f = await page.evaluate(fixoEm);
        if (f) fixo.push({ y, ...f });
      }
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(600);
      const dados = await page.evaluate(coleta);
      dados.videosNoInicio = videosNoInicio; dados.videosAoRolar = [...new Set(pedidos)];
      dados.fixo = fixo;
      tudo[`${rota} @${w}`] = dados;
      const fv = fixo.filter((f) => f.visivel);
      console.log(`\n=== ${rota} @${w}×${h} · ${dados.altura}px · cab ${dados.cabecalho}px (${dados.cabPos}) · overflowX ${dados.overflowX} · h1=${dados.h1s} · robots=${dados.robots}`);
      console.log('  vídeos no início:', videosNoInicio.join(', ') || '—', '| ao rolar:', dados.videosAoRolar.length);
      console.log('  fixo visível em', fv.length, 'de', fixo.length, 'passos; com CTA igual à vista em', fv.filter((f) => f.iguais.length).length, '; sobre controle em', fv.filter((f) => f.sob.some((s) => s.startsWith('CONTROLE'))).length);
      console.log('  alvos <44:', dados.pequenos.length, '· sem nome:', dados.semNome.length, '· contraste liso reprovado:', dados.contraste.length, '· esticadas:', dados.imagens.filter((i) => i.esticada).length);
      await page.close();
    }
    await ctx.close();
  }
} finally { await browser.close(); }
fs.writeFileSync(path.join(OUT, 'estrutura.json'), JSON.stringify(tudo, null, 1));
console.log('\ngravado', path.join(OUT, 'estrutura.json'));
