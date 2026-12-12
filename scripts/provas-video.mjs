// Prova social do delivery (2026-12-12): cortes verticais de pessoas provando os produtos, para o carrossel “Quem prova,
// entende.” (/delivery/). Os cinco vídeos de criadores autorizados em 17/10/2026 já estão prontos em public/media/video
// (scripts/encode-influenciadores.mjs, com a voz original). Este script acrescenta os cortes NOVOS, todos ainda sem
// autorização registrada — saem em public/media/revisao/criadores/ (fora do Git, só no build de revisão):
//   - prova-magall-2026: reel de 03/12 com @_magall (colaboração). A versão baixada NÃO tem áudio: sai muda, com as
//     legendas que o próprio reel traz gravadas (as falas dele). Nada de voz ou trilha inventada.
//   - prova-ragu: reel do Âmbar de 22/11 — ela prova o sanduíche de ragù no salão. Sem o áudio (trilha do reel).
//   - prova-sanduiche: reel do Âmbar de 05/12 — ele prova o sanduíche de steak. Sem o áudio (trilha do reel).
// Cortes contínuos (um plano ou a sequência original, sem remontar falas), sem o encerramento “Âmbar × Roll”.
//
//   node scripts/provas-video.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const ACERVO = process.env.ACERVO ?? path.join(os.homedir(), 'Desktop', 'AMBAR_ACERVO_COMPLETO');
const IG = (cat, arq) => path.join(ACERVO, cat, 'instagram_ambarbrunch_2026-12-11', arq);

const CORTES = [
  { nome: 'prova-magall-2026', f: IG('08_CLIENTES_E_INFLUENCIADORAS', '2026-12-03_DggP2Duu-S0.mp4'), ss: 24.7, t: 15.2, poster: 1.6 },
  { nome: 'prova-ragu', f: IG('04_CAFES_BRUNCH_E_GASTRONOMIA', '2026-11-22_DgDh66QiYVZ.mp4'), ss: 4.0, t: 6.9, poster: 3.4 },
  { nome: 'prova-sanduiche', f: IG('04_CAFES_BRUNCH_E_GASTRONOMIA', '2026-12-05_DgktlWWxh6d.mp4'), ss: 20.9, t: 4.3, poster: 0.4 },
];

const ffmpeg = (args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error(`ffmpeg falhou: ${args.join(' ').slice(0, 200)}`);
};

const pastaVideo = path.join(ROOT, 'public/media/revisao/criadores');
const pastaCapa = path.join(ROOT, 'src/assets/media/revisao/criadores');
fs.mkdirSync(pastaVideo, { recursive: true });
fs.mkdirSync(pastaCapa, { recursive: true });
for (const c of CORTES) {
  if (!fs.existsSync(c.f)) throw new Error(`fonte não encontrada: ${c.f}`);
  const saida = path.join(pastaVideo, `${c.nome}.web.mp4`);
  ffmpeg(['-ss', String(c.ss), '-t', String(c.t), '-i', c.f,
    '-vf', 'scale=540:960:flags=lanczos,setsar=1,fps=30,format=yuv420p,eq=contrast=1.03:saturation=1.04',
    '-an', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '26', '-maxrate', '1200k', '-bufsize', '2400k',
    '-g', '60', '-movflags', '+faststart', saida]);
  ffmpeg(['-ss', String(c.poster), '-i', saida, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '84', path.join(pastaCapa, `${c.nome}.webp`)]);
  console.log(`✓ ${c.nome} · ${c.t} s · ${(fs.statSync(saida).size / 1024).toFixed(0)} KB (muda)`);
}
