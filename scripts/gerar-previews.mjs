// Imagens de prévia de link (Open Graph, 1200×630, JPEG) — 14/12/2026, refinamento final (substitui os cartões de 11/12
// com fotos laterais, que levavam bandeja do Roll no delivery). O quadrado central (recorte do WhatsApp) leva a logo.
// A logo OFICIAL (src/assets/media/brand/logo-ambar-cafe.png, sem redesenho) sobre o creme da marca, com uma moldura
// fina vinho, o ✻ do cardápio ilustrado e uma linha por página. Sem Roll, sem foto de terceiros.
// Uso: node scripts/gerar-previews.mjs  → grava public/og/{home,reservar,eventos,delivery,cardapio,bio}-v3.jpg (nome novo a cada arte nova: cache)
// (Playwright desenha o HTML com as fontes da marca; sharp grava o JPEG.)
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const b64 = (p) => fs.readFileSync(path.join(raiz, p)).toString('base64');
const logo = `data:image/png;base64,${b64('src/assets/media/brand/logo-ambar-cafe.png')}`;
const fonte = (arq) => `data:font/woff2;base64,${b64(`src/assets/fontes/v3/${arq}`)}`;

const PAGINAS = {
  home: 'Café, brunch e bons encontros',
  reservar: 'Reserve sua mesa',
  eventos: 'Confraternizações e eventos',
  delivery: 'Peça suas delícias favoritas',
  cardapio: 'Conheça o cardápio',
  bio: 'Meireles · Fortaleza',
};

const html = (linha) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: N; src: url(${fonte('newsreader-500.woff2')}) format('woff2'); font-weight: 100 900; }
@font-face { font-family: D; src: url(${fonte('dm-sans-600.woff2')}) format('woff2'); font-weight: 600; }
* { margin: 0; box-sizing: border-box; }
html, body { width: 1200px; height: 630px; }
body { background: #F6EDE1; display: grid; place-items: center; position: relative; overflow: hidden; }
.moldura { position: absolute; inset: 28px; border: 2px solid #6F0D23; border-radius: 22px; }
.moldura::before { content: ""; position: absolute; inset: 8px; border: 1px solid rgba(111,13,35,.28); border-radius: 16px; }
.canto { position: absolute; color: #C6863E; font: 600 30px/1 D, sans-serif; }
.c1 { top: 58px; left: 66px; } .c2 { top: 58px; right: 66px; } .c3 { bottom: 58px; left: 66px; } .c4 { bottom: 58px; right: 66px; }
main { display: grid; justify-items: center; gap: 48px; }
img { width: 560px; height: auto; display: block; }
p { font: 500 46px/1.1 N, serif; color: #3A2317; letter-spacing: -.01em; display: flex; gap: 18px; align-items: center; }
p::before, p::after { content: "✻"; font: 600 26px/1 D, sans-serif; color: #C6863E; }
</style></head><body><div class="moldura"></div>
<span class="canto c1">✻</span><span class="canto c2">✻</span><span class="canto c3">✻</span><span class="canto c4">✻</span>
<main><img src="${logo}" alt=""><p>${linha}</p></main></body></html>`;

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
for (const [nome, linha] of Object.entries(PAGINAS)) {
  await pg.setContent(html(linha), { waitUntil: 'load' });
  await pg.evaluate(() => document.fonts.ready);
  const png = await pg.screenshot({ type: 'png' });
  const destino = path.join(raiz, 'public/og', `${nome}-v3.jpg`);
  await sharp(png).jpeg({ quality: 88, mozjpeg: true }).toFile(destino);
  console.log(nome, fs.statSync(destino).size);
}
await b.close();
