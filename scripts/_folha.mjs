// utilitário temporário: folha de contato de uma lista de imagens (não versionar)
import sharp from 'sharp';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const [,, raiz, saida, cols = '6', lado = '320'] = process.argv;
const andar = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? andar(p) : /\.(webp|jpe?g|png)$/i.test(f) ? [p] : []; });
const arqs = andar(raiz);
const C = +cols, L = +lado, H = L + 34;
const comps = await Promise.all(arqs.map(async (p, i) => {
  const m = await sharp(p).metadata();
  const img = await sharp(p).resize(L, L, { fit: 'contain', background: '#222' }).jpeg({ quality: 80 }).toBuffer();
  const nome = relative(raiz, p).replace(/\\/g, '/');
  const txt = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="34"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="14" font-family="Arial" font-size="12">${nome}</text><text x="4" y="29" font-family="Arial" font-size="11" fill="#666">${m.width}×${m.height}</text></svg>`);
  const x = (i % C) * (L + 6), y = Math.floor(i / C) * (H + 6);
  return [{ input: img, left: x, top: y }, { input: txt, left: x, top: y + L }];
}));
const linhas = Math.ceil(arqs.length / C);
await sharp({ create: { width: C * (L + 6), height: linhas * (H + 6), channels: 3, background: '#fff' } }).composite(comps.flat()).jpeg({ quality: 82 }).toFile(saida);
console.log(arqs.length, 'imagens →', saida);
