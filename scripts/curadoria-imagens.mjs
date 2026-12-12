// Curadoria de imagens (2026-12-12, refinamento visual): quadros dos reels do @ambarbrunch e fotos reais recentes do
// acervo, recortados e salvos em src/assets/media (o Astro gera as larguras responsivas no build).
//
//   node scripts/curadoria-imagens.mjs
//   ACERVO=/caminho/do/acervo node scripts/curadoria-imagens.mjs
//
// Critério (brief de 12/12): material real e recente, produto reconhecível (nada de close que esconde o que é), boa luz,
// sem embalagem “Âmbar × Roll” em destaque e sem rosto identificável sem autorização registrada.
// Quadros de vídeo: tirados de um plano parado (sem desfoque de movimento), conferidos um a um na prancha de contato.
// Fotos de celular de 27/11/2026 (fotos_celular_interiores): o espaço como está hoje — jardim de dia, lounge, salão e a
// sala com o piano.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const ACERVO = process.env.ACERVO ?? path.join(os.homedir(), 'Desktop', 'AMBAR_ACERVO_COMPLETO');
const IG = (cat, arq) => path.join(ACERVO, cat, 'instagram_ambarbrunch_2026-12-11', arq);
const GASTRO = (arq) => IG('04_CAFES_BRUNCH_E_GASTRONOMIA', arq);
const FOTO = (pasta, arq) => path.join(ACERVO, '02_FOTOS_DOS_AMBIENTES', pasta, arq);

// Quadros de vídeo: fonte, instante (s), destino (src/assets/media/...), proporção do recorte e foco vertical (0–1)
const QUADROS = [
  { f: GASTRO('2026-12-05_DgktlWWxh6d.mp4'), t: 17.3, d: 'gastronomia/sanduiche-prato.webp', r: 4 / 5, fy: 0.5 },
  { f: GASTRO('2026-12-05_DgktlWWxh6d.mp4'), t: 14.9, d: 'gastronomia/sanduiche-corte.webp', r: 4 / 5, fy: 0.5 },
  { f: GASTRO('2026-12-05_DgktlWWxh6d.mp4'), t: 18.3, d: 'gastronomia/sanduiche-metades.webp', r: 4 / 5, fy: 0.45 },
  { f: GASTRO('2026-11-24_DgIRisPRmLj.mp4'), t: 6.6, d: 'gastronomia/croissant-caprese.webp', r: 4 / 5, fy: 0.5 },
  { f: GASTRO('2026-11-26_DgNYKBExkr_.mp4'), t: 5.6, d: 'gastronomia/sanduiche-brie.webp', r: 4 / 5, fy: 0.5 },
  { f: IG('06_DELIVERY', '2026-12-03_Dgf9cgZi65L.mp4'), t: 0.5, d: 'gastronomia/rolls-red-velvet.webp', r: 4 / 5, fy: 0.4 },
  { f: IG('05_CINNAMON_ROLLS', '2026-12-10_DgxeriRxKuN.mp4'), t: 8.8, d: 'gastronomia/roll-abrindo.webp', r: 4 / 5, fy: 0.5 },
];

// Fotos (originais 4032 × 3024): destino e largura máxima. O recorte final fica com o CSS (object-position por card).
const FOTOS = [
  { f: FOTO('fotos_celular_interiores', 'IMG_7611.jpg'), d: 'ambientes/jardim-dia.webp', w: 1600 },
  { f: FOTO('fotos_celular_interiores', 'IMG_7614.jpg'), d: 'ambientes/lounge-dia.webp', w: 1600 },
  { f: FOTO('fotos_celular_interiores', 'IMG_7617.jpg'), d: 'ambientes/salao-mesa-longa.webp', w: 1600 },
  { f: FOTO('fotos_celular_interiores', 'IMG_7619.jpg'), d: 'ambientes/sala-piano.webp', w: 1600 },
  { f: FOTO('fotos_celular_interiores', 'IMG_7621.jpg'), d: 'ambientes/piano.webp', w: 1600 },
  { f: FOTO('fachada_e_interior_whatsapp_2026-11-01', 'WhatsApp Image 2026-11-01 at 16.25.23.jpeg'), d: 'ambientes/fachada.webp', w: 1600 },
  { f: FOTO('fachada_e_interior_whatsapp_2026-11-01', 'WhatsApp Image 2026-11-01 at 16.26.13.jpeg'), d: 'ambientes/salao-janela.webp', w: 1600 },
];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ambar-quadros-'));
for (const q of QUADROS) {
  if (!fs.existsSync(q.f)) throw new Error(`fonte não encontrada: ${q.f}`);
  const png = path.join(tmp, 'q.png');
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(q.t), '-i', q.f, '-frames:v', '1', png]);
  if (r.status !== 0) throw new Error(`ffmpeg falhou em ${q.f}`);
  const img = sharp(png);
  const { width: w, height: h } = await img.metadata();
  const ch = Math.min(h, Math.round(w / q.r));
  const top = Math.round((h - ch) * q.fy);
  const destino = path.join(ROOT, 'src/assets/media', q.d);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  // correção moderada: um pouco de contraste e calor, nunca saturação de filtro
  await sharp(png).extract({ left: 0, top, width: w, height: ch }).modulate({ saturation: 1.04 }).linear(1.04, -4)
    .webp({ quality: 88 }).toFile(destino);
  console.log(`✓ ${q.d} (${w}×${ch})`);
}
for (const p of FOTOS) {
  if (!fs.existsSync(p.f)) throw new Error(`fonte não encontrada: ${p.f}`);
  const destino = path.join(ROOT, 'src/assets/media', p.d);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const info = await sharp(p.f).rotate().resize({ width: p.w, withoutEnlargement: true }).modulate({ saturation: 1.03 })
    .webp({ quality: 84 }).toFile(destino);
  console.log(`✓ ${p.d} (${info.width}×${info.height})`);
}
fs.rmSync(tmp, { recursive: true, force: true });
