// ATENÇÃO (2026-12-14): este script gera os vídeos do sistema ANTERIOR (public/media/video/<nome>.web.mp4, 30 fps, com
// fusões). As páginas V3 usam public/media/video/v3-<nome>.web.mp4 (24 fps, cortes secos), feitos pelo gerador da curadoria
// (Desktop/AMBAR_V3_12-12/midia/video/gerar-video-v3.mjs) e trazidos por scripts/video-v3.mjs. As capas home-capa,
// experiencia, reservar-capa e eventos-capa foram refeitas em 14/12 (R3): plano a plano em docs/design/v3/MIDIA.md.
// Composições cinematográficas do site (2026-12-11): os melhores takes dos reels do @ambarbrunch, cortados, enquadrados
// para o formato de cada página (sem distorcer vertical em horizontal), com cor harmonizada, sem áudio (nunca a música
// dos reels) e em loop sem emenda. Cada composição sai em H.264 com faststart + uma capa (poster) do 1º quadro.
//
//   node scripts/composicoes-video.mjs            todas
//   node scripts/composicoes-video.mjs home-capa  só as indicadas
//   ACERVO=/caminho/do/acervo node scripts/...     acervo fora do Desktop
//
// Origem: Desktop/AMBAR_ACERVO_COMPLETO (inventário de 11/12/2026). Os brutos nunca entram no Git.
// Direitos: `autorizada: true` só com material do próprio Âmbar, sem rosto identificável nem marca d'água “Âmbar × Roll”.
// Takes de criadores (@_magall, apresentação dos ambientes de 30/11) e de pessoas sem autorização de imagem registrada
// saem como `revisao`: vão para public/media/revisao/ (ignorado no Git; só o build de revisão os referencia).
//
// Loop sem emenda: a sequência S (com fusões de 0,4 s entre os takes) é montada uma vez; o arquivo final começa em S[d]
// e termina fundindo o fim de S com S[0..d] — o último quadro do arquivo é o primeiro, e o vídeo volta sem salto.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const ACERVO = process.env.ACERVO ?? path.join(os.homedir(), 'Desktop', 'AMBAR_ACERVO_COMPLETO');
const PASTA_IG = (cat) => path.join(ACERVO, cat, 'instagram_ambarbrunch_2026-12-11');
const F = {
  espresso: [PASTA_IG('04_CAFES_BRUNCH_E_GASTRONOMIA'), '2026-11-17_Df2151GC2pm.mp4'],
  gelado: [PASTA_IG('04_CAFES_BRUNCH_E_GASTRONOMIA'), '2026-12-11_Dgz_vsLRAyJ.mp4'],
  sanduiche: [PASTA_IG('04_CAFES_BRUNCH_E_GASTRONOMIA'), '2026-12-05_DgktlWWxh6d.mp4'],
  brie: [PASTA_IG('04_CAFES_BRUNCH_E_GASTRONOMIA'), '2026-11-26_DgNYKBExkr_.mp4'],
  ragu: [PASTA_IG('04_CAFES_BRUNCH_E_GASTRONOMIA'), '2026-11-22_DgDh66QiYVZ.mp4'],
  croissant: [PASTA_IG('04_CAFES_BRUNCH_E_GASTRONOMIA'), '2026-11-24_DgIRisPRmLj.mp4'],
  fimDeTarde: [PASTA_IG('04_CAFES_BRUNCH_E_GASTRONOMIA'), '2026-12-08_DgsYvA0iGv7.mp4'],
  rolls: [PASTA_IG('05_CINNAMON_ROLLS'), '2026-12-10_DgxeriRxKuN.mp4'],
  delivery: [PASTA_IG('06_DELIVERY'), '2026-12-03_Dgf9cgZi65L.mp4'],
  espacos: [PASTA_IG('07_EVENTOS_E_CONFRATERNIZACOES'), '2026-11-28_DgSROPcxVUD.mp4'],
  ambientes: [PASTA_IG('08_CLIENTES_E_INFLUENCIADORAS'), '2026-11-30_DgYTrpRiTU5.mp4'],
  magall: [PASTA_IG('08_CLIENTES_E_INFLUENCIADORAS'), '2026-12-03_DggP2Duu-S0.mp4'],
  // 2026-12-12: o mesmo reel de 30/11 no arquivo original (1080 × 1920, HEVC), melhor que a versão pública de 720 p
  ambientesHQ: [path.join(ACERVO, '08_CLIENTES_E_INFLUENCIADORAS', 'reel_ambar_DgYTrpRiTU5', 'bruto'), 'IMG_9393.MOV'],
};
// Fotos reais recentes (27/11/2026 e 01/11/2026), já tratadas por scripts/curadoria-imagens.mjs: entram como takes com
// aproximação lenta (o piano, o jardim de dia e o salão só existem em foto no acervo).
const FOTOS = {
  jardimDia: 'src/assets/media/ambientes/jardim-dia.webp',
  loungeDia: 'src/assets/media/ambientes/lounge-dia.webp',
  salaoMesaLonga: 'src/assets/media/ambientes/salao-mesa-longa.webp',
  salaPiano: 'src/assets/media/ambientes/sala-piano.webp',
  piano: 'src/assets/media/ambientes/piano.webp',
  fachada: 'src/assets/media/ambientes/fachada.webp',
  salaoJanela: 'src/assets/media/ambientes/salao-janela.webp',
};

// Formatos de saída. Retrato 4:5: painéis da capa (celular e desktop). Paisagem 16:9: capa larga (só de fontes horizontais).
const FORMATOS = { retrato: { w: 720, h: 900, maxrate: '1300k' }, paisagem: { w: 1280, h: 720, maxrate: '1700k' } };

// Cor: harmonização moderada (contraste, saturação e um leve calor iguais para todos) + ajuste de exposição por take.
const COR = 'eq=contrast=1.05:saturation=1.06,colorbalance=rm=.02:bm=-.02';

// Takes: fonte, início e duração (s), foco do recorte (0–1 na horizontal e na vertical) e exposição (gamma).
// Cada take fica dentro de um único plano do original (cortes medidos com o detector de cena do ffmpeg). Os tempos foram escolhidos assistindo aos originais quadro a quadro: fora dos trechos com texto gravado, logo
// “Âmbar × Roll” do encerramento e rostos.
const T = {
  espressoExtracao: { f: 'espresso', ss: 10.05, t: 1.95, fx: 0.57, gamma: 1.12 },
  espressoMoagem: { f: 'espresso', ss: 4.1, t: 1.85, fx: 0.5, gamma: 1.12 },
  geladoDespejo: { f: 'gelado', ss: 10.3, t: 2.4, fy: 0.62 },
  geladoVapor: { f: 'gelado', ss: 5.45, t: 1.5, fy: 0.45 },
  croissant: { f: 'croissant', ss: 3.0, t: 2.5, fy: 0.42 },
  croissantMesa: { f: 'croissant', ss: 6.0, t: 1.9, fy: 0.5 },
  sanduichePesto: { f: 'sanduiche', ss: 7.3, t: 2.5, fy: 0.45 },
  sanduicheMontagem: { f: 'sanduiche', ss: 17.35, t: 1.45, fy: 0.5 },
  brie: { f: 'brie', ss: 5.5, t: 1.3, fy: 0.5 },
  // delivery (2026-12-11): planos medidos com o detector de cena — carne 14,31–15,81 · 8,24–14,31; ragù 2,97–4,47
  sanduicheCorte: { f: 'sanduiche', ss: 14.4, t: 1.35, fy: 0.5 },
  sanduicheErvas: { f: 'sanduiche', ss: 8.4, t: 2.1, fy: 0.5 },
  raguClose: { f: 'ragu', ss: 3.05, t: 1.35, fy: 0.45 },
  rollsBandeja: { f: 'rolls', ss: 2.6, t: 2.7, fy: 0.45 },
  rollsAbrindo: { f: 'rolls', ss: 8.25, t: 1.6, fy: 0.5 },
  redVelvet: { f: 'delivery', ss: 0.0, t: 1.4, fy: 0.42 },
  redVelvetBandeja: { f: 'delivery', ss: 1.5, t: 1.05, fy: 0.4 },
  lounge: { f: 'espacos', ss: 2.05, t: 1.85, fx: 0.55 },
  salaoQuente: { f: 'espacos', ss: 4.0, t: 1.9, fx: 0.5 },
  escada: { f: 'espacos', ss: 8.1, t: 1.9, fx: 0.5 },
  xadrez: { f: 'espacos', ss: 18.1, t: 1.85, fx: 0.5 },
  espressoServico: { f: 'espacos', ss: 20.1, t: 1.9, fx: 0.4, gamma: 1.08 },
  // 2026-12-12 · refinamento: planos novos (prancha de contato de 1 quadro/s de cada reel)
  sanduicheFatia: { f: 'sanduiche', ss: 14.35, t: 1.45, fy: 0.5 },          // a faca atravessa o pão (preparo)
  sanduichePrato: { f: 'sanduiche', ss: 16.75, t: 1.3, fy: 0.5 },           // o sanduíche servido, inteiro e reconhecível
  sanduicheMetades: { f: 'sanduiche', ss: 18.0, t: 1.2, fy: 0.45 },        // as metades levantadas: recheio à vista
  croissantPrato: { f: 'croissant', ss: 6.0, t: 1.8, fy: 0.5 },
  brieCorte: { f: 'brie', ss: 5.0, t: 1.7, fy: 0.5 },
  rollsPuxando: { f: 'rolls', ss: 8.2, t: 1.7, fy: 0.5 },                  // a massa abrindo nas mãos (sem o texto gravado)
  redVelvetClose: { f: 'delivery', ss: 0.0, t: 1.35, fy: 0.4 },
  salaoPessoas: { f: 'espacos', ss: 4.0, t: 1.8, fx: 0.48 },               // salão de luz baixa, gente ao fundo (sem rosto)
  // fotos com aproximação lenta (zoom de 1 a 1,07; foco 0–1)
  fJardim: { foto: 'jardimDia', t: 2.1, fx: 0.5, fy: 0.55 },
  fPiano: { foto: 'piano', t: 2.0, fx: 0.72, fy: 0.55 },
  fSalaPiano: { foto: 'salaPiano', t: 2.0, fx: 0.5, fy: 0.55 },
  fSalao: { foto: 'salaoMesaLonga', t: 2.0, fx: 0.5, fy: 0.55 },
  fLounge: { foto: 'loungeDia', t: 2.0, fx: 0.5, fy: 0.55 },
  fSalaoJanela: { foto: 'salaoJanela', t: 2.0, fx: 0.5, fy: 0.5 },
  fFachada: { foto: 'fachada', t: 2.0, fx: 0.5, fy: 0.45 },
  // só revisão (criadores / pessoas sem autorização de imagem registrada)
  mulherCafe: { f: 'ambientesHQ', ss: 22.9, t: 2.0, fy: 0.45 },            // a criadora tomando café no salão (30/11)
  hqJardim: { f: 'ambientesHQ', ss: 27.6, t: 2.4, fy: 0.55 },
  hqSalao: { f: 'ambientesHQ', ss: 11.8, t: 1.9, fy: 0.5 },
  hqLounge: { f: 'ambientesHQ', ss: 14.2, t: 1.8, fy: 0.5 },
  hqEntrada: { f: 'ambientesHQ', ss: 4.3, t: 1.6, fy: 0.5 },
  ambSalao: { f: 'ambientes', ss: 11.6, t: 1.85, fy: 0.5 },
  ambJardim: { f: 'ambientes', ss: 27.6, t: 2.6, fy: 0.55 },
  ambMesas: { f: 'ambientes', ss: 15.6, t: 1.85, fy: 0.55 },
  magallLounge: { f: 'magall', ss: 6.0, t: 2.4, fy: 0.4 },
  magallSalao: { f: 'magall', ss: 9.0, t: 2.2, fy: 0.4 },
  magallMesa: { f: 'magall', ss: 24.6, t: 2.6, fy: 0.4 },
  fimDeTardeLeitura: { f: 'fimDeTarde', ss: 4.2, t: 2.4, fy: 0.5 },
  fimDeTardeCroissant: { f: 'fimDeTarde', ss: 8.15, t: 1.9, fy: 0.45 },
};

const COMPOSICOES = [
  // 2026-12-12 · refinamento. Narrativa da capa da home: o preparo → o produto → a experiência → o espaço.
  { nome: 'home-capa', formato: 'retrato', autorizada: true, takes: ['espressoExtracao', 'sanduicheFatia', 'croissantPrato', 'redVelvetClose', 'salaoPessoas', 'fJardim'] },
  { nome: 'home-capa', formato: 'retrato', autorizada: false, takes: ['espressoExtracao', 'sanduicheFatia', 'croissantPrato', 'redVelvetClose', 'mulherCafe', 'hqJardim'] },
  // Home · ambientes e experiência: o lugar de dia, o piano e as pessoas (produção: fotos + salão; revisão: + criadora)
  { nome: 'experiencia', formato: 'retrato', autorizada: true, takes: ['fJardim', 'fLounge', 'fPiano', 'salaoPessoas', 'fSalao'] },
  { nome: 'experiencia', formato: 'retrato', autorizada: false, takes: ['mulherCafe', 'hqEntrada', 'hqLounge', 'fPiano', 'hqJardim', 'magallLounge'] },
  // Reservas · capa: os ambientes como são hoje — jardim, lounge, salão, o piano, o salão à noite
  { nome: 'reservar-capa', formato: 'paisagem', autorizada: true, takes: ['fSalao', 'fJardim', 'fLounge', 'fPiano', 'lounge'] },
  { nome: 'reservar-capa-retrato', formato: 'retrato', autorizada: true, takes: ['fSalao', 'fJardim', 'fLounge', 'fPiano', 'salaoPessoas'] },
  { nome: 'reservar-capa-retrato', formato: 'retrato', autorizada: false, takes: ['hqJardim', 'hqLounge', 'hqSalao', 'fPiano', 'mulherCafe'] },
  // Eventos · capa: mesas para reunir gente — a mesa longa do salão, a sala do piano, o jardim e o serviço
  { nome: 'eventos-capa', formato: 'retrato', autorizada: true, takes: ['fSalao', 'fSalaPiano', 'espressoServico', 'fJardim', 'salaoPessoas'] },
  { nome: 'eventos-capa', formato: 'retrato', autorizada: false, takes: ['fSalao', 'hqSalao', 'fSalaPiano', 'hqJardim', 'mulherCafe'] },
  // Delivery · capa: pão, recheio e cobertura — sanduíche cortado, servido, metades, brie, rolls puxando e red velvet
  { nome: 'delivery-capa', formato: 'retrato', autorizada: true, takes: ['sanduicheFatia', 'redVelvetClose', 'sanduicheMetades', 'rollsPuxando', 'brieCorte'] },
  // Delivery · categorias (loops curtos, um por categoria)
  { nome: 'dlv-sanduiches', formato: 'retrato', autorizada: true, takes: ['sanduichePrato', 'sanduicheMetades', 'brieCorte'] },
  { nome: 'dlv-rolls', formato: 'retrato', autorizada: true, takes: ['redVelvetClose', 'rollsPuxando', 'rollsBandeja'] },
  // Home · gastronomia: só produto
  { nome: 'gastronomia', formato: 'retrato', autorizada: true, takes: ['sanduichePrato', 'brieCorte', 'rollsPuxando', 'croissantMesa', 'raguClose'] },
];

const FUSAO = 0.35;
const ffmpeg = (args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error(`ffmpeg falhou: ${args.join(' ').slice(0, 300)}`);
};
const probe = (arq) => {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', arq], { encoding: 'utf8' });
  const [w, h] = r.stdout.trim().split(',').map(Number);
  return { w, h };
};

/** recorte do take para o formato: maior janela na proporção de saída, posicionada pelo foco, depois escala */
function filtroTake(take, fonte, fmt) {
  const { w, h } = probe(fonte);
  const alvo = fmt.w / fmt.h;
  let cw = w, ch = h;
  if (w / h > alvo) cw = Math.round(h * alvo / 2) * 2; else ch = Math.round(w / alvo / 2) * 2;
  const x = Math.round(Math.min(w - cw, Math.max(0, (take.fx ?? 0.5) * w - cw / 2)));
  const y = Math.round(Math.min(h - ch, Math.max(0, (take.fy ?? 0.5) * h - ch / 2)));
  const exp = take.gamma ? `,eq=gamma=${take.gamma}` : '';
  return `crop=${cw}:${ch}:${x}:${y},scale=${fmt.w}:${fmt.h}:flags=lanczos,setsar=1,fps=30,format=yuv420p,${COR}${exp}`;
}

/** take de FOTO: recorte na proporção de saída (pelo foco), 3× maior para a aproximação não tremer, zoom 1 → 1,07 */
function filtroFoto(take, fmt) {
  const n = Math.round(take.t * 30);
  const W = fmt.w * 3, H = fmt.h * 3;
  return `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}:(iw-${W})*${take.fx ?? 0.5}:(ih-${H})*${take.fy ?? 0.5},` +
    `zoompan=z='1+0.07*on/${n}':x='(iw-iw/zoom)*${take.fx ?? 0.5}':y='(ih-ih/zoom)*${take.fy ?? 0.5}':d=1:s=${fmt.w}x${fmt.h}:fps=30,` +
    `setsar=1,format=yuv420p,${COR}`;
}

const so = process.argv.slice(2);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ambar-video-'));
for (const c of COMPOSICOES) {
  if (so.length && !so.includes(c.nome)) continue;
  const fmt = FORMATOS[c.formato];
  const takes = c.takes.map((id) => ({ id, ...T[id] }));
  const entradas = [];
  const filtros = [];
  takes.forEach((tk, i) => {
    if (tk.foto) {
      const foto = path.join(ROOT, FOTOS[tk.foto]);
      if (!fs.existsSync(foto)) throw new Error(`foto não encontrada: ${foto} (rode scripts/curadoria-imagens.mjs)`);
      entradas.push('-loop', '1', '-framerate', '30', '-t', String(tk.t), '-i', foto);
      filtros.push(`[${i}:v]${filtroFoto(tk, fmt)},trim=duration=${tk.t},settb=AVTB,setpts=PTS-STARTPTS[v${i}]`);
      return;
    }
    const fonte = path.join(...F[tk.f]);
    if (!fs.existsSync(fonte)) throw new Error(`fonte não encontrada: ${fonte}`);
    entradas.push('-ss', String(tk.ss), '-t', String(tk.t), '-i', fonte);
    filtros.push(`[${i}:v]${filtroTake(tk, fonte, fmt)},settb=AVTB,setpts=PTS-STARTPTS[v${i}]`);
  });
  // cadeia de fusões
  let rotulo = 'v0', fim = takes[0].t;
  for (let i = 1; i < takes.length; i++) {
    const saida = `x${i}`;
    filtros.push(`[${rotulo}][v${i}]xfade=transition=fade:duration=${FUSAO}:offset=${(fim - FUSAO).toFixed(3)}[${saida}]`);
    fim = fim - FUSAO + takes[i].t;
    rotulo = saida;
  }
  const seq = path.join(tmp, `${c.nome}-${c.autorizada}-seq.mp4`);
  ffmpeg([...entradas, '-filter_complex', filtros.join(';'), '-map', `[${rotulo}]`, '-an', '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', seq]);

  // loop: começa em S[d] e termina fundindo o fim de S com o começo
  const d = FUSAO;
  const L = fim;
  const pastaVideo = c.autorizada ? path.join(ROOT, 'public/media/video') : path.join(ROOT, 'public/media/revisao/video');
  const pastaCapa = c.autorizada ? path.join(ROOT, 'src/assets/media/video') : path.join(ROOT, 'src/assets/media/revisao/video');
  fs.mkdirSync(pastaVideo, { recursive: true });
  fs.mkdirSync(pastaCapa, { recursive: true });
  const saida = path.join(pastaVideo, `${c.nome}.web.mp4`);
  ffmpeg([
    '-ss', String(d), '-i', seq, '-t', String(2 * d), '-i', seq,
    '-filter_complex', `[0:v]settb=AVTB,setpts=PTS-STARTPTS[a];[1:v]settb=AVTB,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=${d}:offset=${(L - 2 * d).toFixed(3)},format=yuv420p[v]`,
    '-map', '[v]', '-an', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '25',
    '-maxrate', fmt.maxrate, '-bufsize', String(parseInt(fmt.maxrate) * 2) + 'k', '-g', '60', '-movflags', '+faststart', saida,
  ]);
  const capa = path.join(pastaCapa, `${c.nome}.webp`);
  ffmpeg(['-i', saida, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '86', capa]);
  const kb = (fs.statSync(saida).size / 1024).toFixed(0);
  console.log(`✓ ${c.nome}${c.autorizada ? '' : ' (revisão)'} · ${c.formato} ${fmt.w}×${fmt.h} · ${(L - d).toFixed(1)} s · ${kb} KB · ${c.takes.join(' → ')}`);
}
fs.rmSync(tmp, { recursive: true, force: true });
