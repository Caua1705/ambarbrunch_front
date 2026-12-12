// Fotos da V3 “Galeria Sensorial” (2026-12-12): leva para o site SÓ as fotos escolhidas na curadoria (mestres JPEG fora
// do repositório) como WebP de até 1600 px no lado maior. Nada é ampliado, retocado nem gerado; só redimensionado.
// O acervo integral e os mestres ficam fora do Git — aqui entram apenas os derivados usados pelas páginas.
//
//   node scripts/midia-v3.mjs --origem "<pasta>/midia/fotos/selecionadas"
//
// Origem, motivo e texto alternativo de cada foto: manifesto de mídia da V3 (docs/design/v3/MIDIA.md).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const ORIGEM = path.resolve(arg('origem', '../../AMBAR_V3_12-12/midia/fotos/selecionadas'));
const DESTINO = path.resolve('src/assets/media/v3');
const LADO = 1600;

/** mestre (dentro de `selecionadas/`) → arquivo em src/assets/media/v3/ */
const FOTOS = {
  // só o que alguma página usa (a curadoria tem mais opções em `selecionadas/`; entram aqui quando forem para a página)
  'A_ambientes/salao-principal-mesa-longa-4x5.jpg': 'ambientes/salao.webp',
  'A_ambientes/salao-principal-mesa-longa-3x2.jpg': 'ambientes/salao-3x2.webp',
  'A_ambientes/sala-privativa-sofa-piano-4x5.jpg': 'ambientes/privativa.webp',
  'A_ambientes/piano-sala-privativa-4x5.jpg': 'ambientes/piano.webp',
  'B_home_gastronomia/destaque-rolls-kinder-e-geleia-close-4x5.jpg': 'gastronomia/rolls-close.webp',
  'B_home_gastronomia/croissant-caprese-4x5.jpg': 'gastronomia/croissant.webp',
  'B_home_gastronomia/cheesecake-mirtilo-prato-1x1.jpg': 'gastronomia/cheesecake.webp',
  'D_delivery/sanduiche-empilhado-recheio-4x5.jpg': 'delivery/sanduiches.webp',
  'D_delivery/sanduiche-ragu-prato-4x5.jpg': 'delivery/sanduiche-ragu.webp',
  'D_delivery/rolls-caixa-quatro-sabores-4x5.jpg': 'delivery/rolls.webp',
  'D_delivery/rolls-bandeja-geleia-e-farofa-4x5.jpg': 'delivery/rolls-bandeja.webp',
  // rodada R2 (correção depois da 1ª avaliação visual): eventos sem a mesa vazia e sem o croissant repetido, e
  // miniaturas da bio mais claras
  'R2/eventos-reunir-4x5.jpg': 'eventos/reunir.webp',
  'R2/bio-delivery-1x1.jpg': 'bio/delivery.webp',
  'R2/bio-eventos-1x1.jpg': 'bio/eventos.webp',
  // rodada R3 (depois da 2ª avaliação): a foto de reserva do azulejo “Sanduíches” é o quadro que abre o vídeo novo (a
  // faca cortando o steak & herbs) e os menus de eventos ficam com a fatia de cheesecake inteira, do mesmo post
  'R3/home-mosaico-sanduiche-4x5.jpg': 'gastronomia/sanduiche-steak-corte.webp',
  'R3/eventos-menus-4x5.jpg': 'eventos/menus.webp',
};

for (const [de, para] of Object.entries(FOTOS)) {
  const entrada = path.join(ORIGEM, de);
  if (!fs.existsSync(entrada)) { console.log(`FALTA ${de}`); continue; }
  const saida = path.join(DESTINO, para);
  fs.mkdirSync(path.dirname(saida), { recursive: true });
  const info = await sharp(entrada).rotate().resize({ width: LADO, height: LADO, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, effort: 5 }).toFile(saida);
  console.log(`${path.relative(process.cwd(), saida).replace(/\\/g, '/')}: ${info.width}×${info.height} · ${(info.size / 1024).toFixed(0)} KB`);
}
