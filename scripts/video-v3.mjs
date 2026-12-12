// Vídeos da V3 “Galeria Sensorial” (2026-12-12): leva para o site os derivados prontos da curadoria audiovisual
// (gerados FORA do repositório por gerar-video-v3.mjs: H.264 High, yuv420p, 24 fps CFR, faststart, sem áudio nos loops).
// Aqui nada é recodificado: o .web.mp4 é copiado como está e a capa (1º quadro do vídeo, .poster.jpg) vira WebP.
//
//   node scripts/video-v3.mjs [--origem "<pasta>/midia/video"] [--limpar 1]
//
//   producao/<nome>.web.mp4        → public/media/video/v3-<nome>.web.mp4          + src/assets/media/v3/video/<nome>.webp
//   revisao/<nome>.web.mp4         → public/media/revisao/v3/<nome>.web.mp4        + src/assets/media/revisao/v3/<nome>.webp
//   revisao/provas/<nome>.web.mp4  → public/media/revisao/v3/provas/<nome>.web.mp4 + src/assets/media/revisao/v3/provas/<nome>.webp
//
// As pastas `revisao` (material que ainda aguarda autorização) ficam FORA do Git (.gitignore) e fora do build de
// produção. `--limpar 1` apaga antes o que este script tinha trazido (v3-*.web.mp4 e as pastas v3 de capas e de revisão).
// Origem, tempos de corte e autorização de cada plano: docs/design/v3/MIDIA.md (manifesto).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const ORIGEM = path.resolve(arg('origem', '../../AMBAR_V3_12-12/midia/video'));
const LIMPAR = arg('limpar', '0') === '1';

/** nome do derivado → nome da vaga no site (data/galeria.ts); os demais entram com o próprio nome */
const NOMES = { 'home-experiencia': 'experiencia', 'home-gastronomia': 'gastronomia' };

const GRUPOS = [
  { de: 'producao', video: (n) => `public/media/video/v3-${n}.web.mp4`, capa: (n) => `src/assets/media/v3/video/${n}.webp` },
  { de: 'revisao', video: (n) => `public/media/revisao/v3/${n}.web.mp4`, capa: (n) => `src/assets/media/revisao/v3/${n}.webp` },
  { de: 'revisao/provas', video: (n) => `public/media/revisao/v3/provas/${n}.web.mp4`, capa: (n) => `src/assets/media/revisao/v3/provas/${n}.webp` },
];

if (!fs.existsSync(ORIGEM)) { console.error(`origem não encontrada: ${ORIGEM}`); process.exit(1); }

if (LIMPAR) {
  for (const f of fs.readdirSync('public/media/video')) if (/^v3-.*\.web\.mp4$/.test(f)) fs.rmSync(path.join('public/media/video', f));
  for (const d of ['src/assets/media/v3/video', 'public/media/revisao/v3', 'src/assets/media/revisao/v3']) fs.rmSync(d, { recursive: true, force: true });
}

let total = 0;
for (const g of GRUPOS) {
  const pasta = path.join(ORIGEM, g.de);
  if (!fs.existsSync(pasta)) continue;
  for (const arquivo of fs.readdirSync(pasta).filter((f) => f.endsWith('.web.mp4')).sort()) {
    const base = arquivo.replace(/\.web\.mp4$/, '');
    const nome = NOMES[base] ?? base;
    const poster = path.join(pasta, `${base}.poster.jpg`);
    if (!fs.existsSync(poster)) { console.log(`SEM CAPA (ignorado): ${g.de}/${arquivo}`); continue; }
    const destinoVideo = path.resolve(g.video(nome));
    const destinoCapa = path.resolve(g.capa(nome));
    fs.mkdirSync(path.dirname(destinoVideo), { recursive: true });
    fs.mkdirSync(path.dirname(destinoCapa), { recursive: true });
    fs.copyFileSync(path.join(pasta, arquivo), destinoVideo);
    const info = await sharp(poster).webp({ quality: 84, effort: 5 }).toFile(destinoCapa);
    const kb = (fs.statSync(destinoVideo).size / 1024).toFixed(0);
    console.log(`${g.de}/${base} → ${path.relative(process.cwd(), destinoVideo).replace(/\\/g, '/')} (${kb} KB) · capa ${info.width}×${info.height} (${(info.size / 1024).toFixed(0)} KB)`);
    total++;
  }
}
console.log(`${total} vídeo(s) importado(s) de ${ORIGEM}`);
