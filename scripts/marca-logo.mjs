// Versões web da LOGO OFICIAL (2026-12-11): “ÂMBAR” manuscrito em vinho + “CAFÉ & BRUNCH”, entregue pelo responsável
// como JPEG 1080 × 1350 sobre creme (Desktop/ambarbrunch_front/nova_logo.jpeg). Nada é redesenhado nem vetorizado:
// a arte é a mesma, só sem as margens vazias e com o fundo creme virado transparência.
//
// Como a transparência sai de um JPEG: cada pixel é uma mistura da tinta com o creme do fundo. A opacidade é a distância
// do pixel ao creme dividida pela distância da tinta ao creme; a cor é “desmisturada” do creme (o inverso da composição).
// Assim as bordas do pincel continuam macias e, sobre o creme original, o PNG volta a ser idêntico ao JPEG.
//
//   node scripts/marca-logo.mjs [caminho/da/logo.jpeg]
//
// Saídas:
//   src/assets/media/brand/logo-ambar-cafe.png     logo completa (ÂMBAR + CAFÉ & BRUNCH), transparente, recortada
//   src/assets/media/brand/logo-ambar-palavra.png  só “ÂMBAR” (cabeçalho e usos pequenos), transparente
//   public/favicon.png (512) · favicon-48.png · icon-192.png · apple-touch-icon.png (180): o “Â” da logo sobre creme
//   public/media/brand/logo-ambar-cafe.png         logo completa em PNG (dados estruturados e quem precisar da URL fixa)
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const ORIGEM = path.resolve(process.argv[2] ?? path.join(ROOT, '..', 'nova_logo.jpeg'));
const CREME = [0xf4, 0xee, 0xe3]; // --cream: fundo dos ícones

const { data, info } = await sharp(ORIGEM).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const px = (x, y) => { const i = (y * W + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };

// fundo = cor dos cantos; tinta = a cor mais frequente entre os pixels escuros (o vinho da logo)
const fundo = px(4, 4);
const contagem = new Map();
for (let i = 0; i < data.length; i += 3) {
  if (data[i] + data[i + 1] + data[i + 2] > 200) continue;
  const k = `${data[i] >> 2},${data[i + 1] >> 2},${data[i + 2] >> 2}`;
  contagem.set(k, (contagem.get(k) ?? 0) + 1);
}
const tinta = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map((v) => Number(v) * 4 + 2);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const total = dist(tinta, fundo);

const rgba = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const p = px(x, y);
  let a = Math.min(1, dist(p, fundo) / total);
  if (a < 0.05) a = 0;                                // ruído do JPEG no creme
  const o = (y * W + x) * 4;
  for (let c = 0; c < 3; c++) rgba[o + c] = a ? Math.max(0, Math.min(255, Math.round((p[c] - (1 - a) * fundo[c]) / a))) : 0;
  rgba[o + 3] = Math.round(a * 255);
}

/** caixa dos pixels visíveis numa faixa de linhas */
function caixa(y0, y1) {
  let x0 = W, x1 = -1, t = H, b = -1;
  for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) if (rgba[(y * W + x) * 4 + 3] > 24) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < t) t = y; if (y > b) b = y;
  }
  return { left: x0, top: t, width: x1 - x0 + 1, height: b - t + 1 };
}
// linhas vazias entre a palavra e o “CAFÉ & BRUNCH”: o vão separa as duas partes
const linhaVazia = (y) => { for (let x = 0; x < W; x++) if (rgba[(y * W + x) * 4 + 3] > 24) return false; return true; };
const tudo = caixa(0, H);
let vao = -1;
for (let y = tudo.top + Math.round(tudo.height * 0.55); y < tudo.top + tudo.height; y++) if (linhaVazia(y)) { vao = y; break; }
if (vao < 0) throw new Error('não achei o vão entre ÂMBAR e CAFÉ & BRUNCH');
const palavra = caixa(tudo.top, vao);

const base = () => sharp(rgba, { raw: { width: W, height: H, channels: 4 } });
const folga = (c, f) => ({ left: Math.max(0, c.left - f), top: Math.max(0, c.top - f), width: Math.min(W - c.left + f, c.width + 2 * f), height: Math.min(H - c.top + f, c.height + 2 * f) });

const brand = path.join(ROOT, 'src/assets/media/brand');
await base().extract(folga(tudo, 6)).png({ compressionLevel: 9 }).toFile(path.join(brand, 'logo-ambar-cafe.png'));
await base().extract(folga(palavra, 6)).png({ compressionLevel: 9 }).toFile(path.join(brand, 'logo-ambar-palavra.png'));
fs.mkdirSync(path.join(ROOT, 'public/media/brand'), { recursive: true });
await base().extract(folga(tudo, 6)).png({ compressionLevel: 9 }).toFile(path.join(ROOT, 'public/media/brand/logo-ambar-cafe.png'));

// Ícone: a palavra inteira, centrada num quadrado creme (o “Â” sozinho perde a assinatura; a palavra ainda se lê em 48 px)
const palavraPng = await base().extract(folga(palavra, 2)).png().toBuffer();
async function icone(lado, arquivo, margem) {
  const larg = Math.round(lado * (1 - 2 * margem));
  const img = await sharp(palavraPng).resize({ width: larg }).toBuffer();
  await sharp({ create: { width: lado, height: lado, channels: 4, background: { r: CREME[0], g: CREME[1], b: CREME[2], alpha: 1 } } })
    .composite([{ input: img, gravity: 'center' }]).png({ compressionLevel: 9 }).toFile(path.join(ROOT, 'public', arquivo));
}
await icone(512, 'favicon.png', 0.1);
await icone(192, 'icon-192.png', 0.1);
await icone(180, 'apple-touch-icon.png', 0.12);
await icone(48, 'favicon-48.png', 0.04);

console.log(`fundo rgb(${fundo}) · tinta rgb(${tinta}) · logo ${tudo.width}×${tudo.height} · palavra ${palavra.width}×${palavra.height}`);
