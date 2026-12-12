// Reprodução dos vídeos da V3 POR TEMPO REAL (2026-12-12): não basta a captura — o vídeo precisa andar.
// Abre cada página num navegador de verdade e registra, quadro a quadro de relógio, o que cada <video> fez:
// currentTime a cada 200 ms, eventos (playing, waiting, stalled, error, pause, seeking…), requisições .mp4 e quadros
// descartados. Depois confere as regras de docs/design/v3 (scripts/v3/video.js e vitrine.js):
//   1. ciclo        — toca sozinho quando entra na tela, anda sem parar por 3 voltas (ou ≥ 12 s), não recua fora da
//                     emenda, não para sozinho e a emenda do loop dura ≤ 200 ms
//   2. pausa        — o botão pausa e retoma DO MESMO PONTO
//   3. rolagem      — sai da tela: pausa; volta: retoma do ponto em que estava, sem baixar o arquivo de novo
//   4. aba oculta   — pausa; volta: retoma (visibilidade simulada: o navegador automatizado não troca de aba de verdade)
//   5. mov. reduzido— nada baixa nem toca sozinho; o botão “Reproduzir vídeo” toca
//   6. autoplay recusado (play() rejeitado com NotAllowedError, simulado) — fica a capa e o botão; um toque toca
//   7. economia de dados (navigator.connection.saveData, simulado) — idem
//   8. rede lenta (só Chromium, CDP) — a capa fica até haver dados para ir até o fim; depois de começar, não engasga
//   9. vitrine (/delivery/) — nada baixa na entrada; um vídeo por vez; 3 trocas em sequência; som em um toque; pausa e
//      retomada; teclado; sai da tela e volta
// Só leitura: nenhum clique em reserva, WhatsApp ou pedido.
//
//   node scripts/reproducao-v3.mjs --base http://127.0.0.1:4420 --out ../../AMBAR_V3_12-12/avaliacao/reproducao
//        [--browser chromium|webkit] [--viewport 390x844] [--rotas /,/delivery/,/reservar/,/eventos/] [--so ciclo,vitrine]
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4420').replace(/\/$/, '');
const OUT = path.resolve(arg('out', 'reports/reproducao'));
const MOTOR = arg('browser', 'chromium');
const [W, H] = arg('viewport', '390x844').split('x').map(Number);
const ROTAS = arg('rotas', '/,/delivery/,/reservar/,/eventos/').split(',');
const SO = arg('so', '').split(',').filter(Boolean);
const faz = (c) => !SO.length || SO.includes(c);
const CELULAR = W < 900;
fs.mkdirSync(OUT, { recursive: true });

const engine = MOTOR === 'webkit' ? webkit : chromium;
const browser = await engine.launch();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const nomeRota = (r) => (r === '/' ? 'home' : r.replace(/^\/|\/$/g, ''));
const resultado = { motor: MOTOR, versao: browser.version(), viewport: `${W}x${H}`, base: BASE, quando: new Date().toISOString(), cenarios: [] };
const linhas = [];
const registrar = (rota, cenario, video, ok, medidas, obs = '') => {
  resultado.cenarios.push({ rota, cenario, video, ok, medidas, obs });
  linhas.push(`| ${rota} | ${cenario} | ${video} | ${ok === null ? 'n/a' : ok ? 'ok' : '**FALHOU**'} | ${obs.replace(/\|/g, '/')} |`);
  console.log(`${ok === null ? ' n/a ' : ok ? '  ok ' : 'FALHA'} ${rota} · ${cenario} · ${video}${obs ? ' — ' + obs : ''}`);
};

/** Gravador dentro da página: eventos e amostras de cada <video> (os da vitrine nascem depois: MutationObserver). */
const GRAVADOR = () => {
  const w = /** @type {any} */ (window);
  w.__rec = {};
  const nome = (v) => (v.dataset.src || v.currentSrc || v.src || '').split('/').pop().replace('.web.mp4', '');
  const gravar = (v) => {
    if (v.__g) return; v.__g = true;
    const r = { eventos: [], amostras: [] };
    const chave = () => nome(v) || 'sem-nome';
    const guarda = () => { w.__rec[chave()] = r; };
    guarda();
    for (const e of ['loadstart', 'loadedmetadata', 'canplaythrough', 'playing', 'pause', 'waiting', 'stalled', 'error', 'seeking', 'ended', 'emptied'])
      v.addEventListener(e, () => { guarda(); r.eventos.push([Math.round(performance.now()), e, +v.currentTime.toFixed(3)]); });
    setInterval(() => { r.amostras.push([Math.round(performance.now()), +v.currentTime.toFixed(3), v.paused ? 1 : 0, v.readyState]); }, 200);
  };
  const varrer = () => document.querySelectorAll('video').forEach(gravar);
  // o script entra antes de existir <html>: observa o próprio documento
  new MutationObserver(varrer).observe(document, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', varrer);
};

async function abrir(rota, { contexto = {}, init = [], lenta = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: CELULAR ? 2 : 1, isMobile: CELULAR && MOTOR !== 'webkit', hasTouch: CELULAR, locale: 'pt-BR', reducedMotion: 'no-preference', ...contexto });
  // nada sai da máquina (API, medição, fontes de terceiros): só o servidor da prévia
  await ctx.route((u) => !u.toString().startsWith(BASE) && !/^(data|blob|about):/.test(u.toString()), (r) => r.abort());
  await ctx.addInitScript(GRAVADOR);
  for (const s of init) await ctx.addInitScript(s);
  const page = await ctx.newPage();
  const mp4 = [];
  const erros = [];
  page.on('request', (r) => { if (/\.mp4(\?|$)/.test(r.url())) mp4.push({ t: Date.now(), url: r.url().split('/').pop(), range: r.headers().range || '' }); });
  page.on('response', (r) => { if (/\.mp4(\?|$)/.test(r.url())) { const m = mp4.findLast((x) => x.url === r.url().split('/').pop() && !x.status); if (m) m.status = r.status(); } });
  page.on('pageerror', (e) => erros.push(String(e).slice(0, 200)));
  if (lenta) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: (600 * 1024) / 8, uploadThroughput: (300 * 1024) / 8 });
  }
  const t0 = Date.now();
  await page.goto(BASE + rota, { waitUntil: 'load', timeout: 90_000 });
  return { ctx, page, mp4, erros, t0 };
}

/** Estado de um bloco [data-video] (pelo índice na página). */
const estado = (page, i) => page.evaluate((k) => {
  const b = document.querySelectorAll('.midia[data-video]')[k];
  const v = b.querySelector('video');
  const bt = b.querySelector('[data-video-botao]');
  const q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
  return { nome: (v.dataset.src || '').split('/').pop().replace('.web.mp4', ''), src: v.getAttribute('src'), t: v.currentTime, dur: v.duration, paused: v.paused, rs: v.readyState, pronto: b.hasAttribute('data-pronto'), tocando: b.hasAttribute('data-tocando'),
    botao: bt ? { oculto: bt.hidden, rotulo: bt.getAttribute('aria-label') } : null, erro: v.error ? v.error.code : 0,
    quadros: q ? { total: q.totalVideoFrames, descartados: q.droppedVideoFrames } : null, agora: Math.round(performance.now()) };
}, i);
const centralizar = (page, i) => page.evaluate((k) => document.querySelectorAll('.midia[data-video]')[k].scrollIntoView({ block: 'center', behavior: 'instant' }), i);
const gravacao = (page, nome) => page.evaluate((n) => /** @type {any} */ (window).__rec[n] ?? null, nome);
async function ate(page, i, cond, limite = 15_000) {
  const ini = Date.now();
  for (;;) { const e = await estado(page, i); if (cond(e)) return { ok: true, ms: Date.now() - ini, e }; if (Date.now() - ini > limite) return { ok: false, ms: Date.now() - ini, e }; await espera(150); }
}

/** Analisa as amostras entre dois instantes (relógio da página): voltas, recuos fora da emenda e paradas. */
function analisar(rec, de, ate_, dur) {
  const a = rec.amostras.filter((x) => x[0] >= de && x[0] <= ate_);
  let voltas = 0, recuos = 0, paradas = 0, maiorParada = 0, andou = 0, parado = 0;
  for (let k = 1; k < a.length; k++) {
    const [t1, c1, p1] = a[k - 1], [t2, c2, p2] = a[k];
    if (p1 || p2) continue;
    const dt = (t2 - t1) / 1000, dc = c2 - c1;
    if (dc < -0.05) { if (c1 > dur - 0.7 && c2 < 0.7) voltas++; else recuos++; parado = 0; continue; }
    andou += dc;
    if (dc < dt * 0.35) { parado += dt; if (parado >= 0.4) { if (parado - dt < 0.4) paradas++; maiorParada = Math.max(maiorParada, parado); } } else parado = 0;
  }
  const ev = rec.eventos.filter((x) => x[0] >= de && x[0] <= ate_);
  const conta = (n) => ev.filter((x) => x[1] === n).length;
  // a volta do loop é uma busca ao início: o navegador emite seeking + waiting juntos e volta a tocar em dezenas de ms.
  // Isso é a EMENDA (medida à parte); espera de verdade é o `waiting` sem busca por perto.
  const buscas = ev.filter((x) => x[1] === 'seeking');
  const esperas = ev.filter((x) => x[1] === 'waiting' && !buscas.some((b) => Math.abs(b[0] - x[0]) <= 80)).length;
  let emendaMs = 0;
  for (const b of buscas) { const p = ev.find((x) => x[1] === 'playing' && x[0] >= b[0]); if (p) emendaMs = Math.max(emendaMs, p[0] - b[0]); }
  return { amostras: a.length, voltas, recuos, paradas, maiorParada: +maiorParada.toFixed(2), andou: +andou.toFixed(2), waiting: esperas, emendaMs, stalled: conta('stalled'), error: conta('error'), seeking: conta('seeking'), emptied: conta('emptied') };
}

// ───────────────────────── 1–4: ciclo, pausa, rolagem, aba oculta ─────────────────────────
for (const rota of ROTAS) {
  if (!faz('ciclo')) break;
  const { ctx, page, mp4, erros } = await abrir(rota);
  const n = await page.locator('.midia[data-video]').count();
  await espera(2500);                               // o site liga os vídeos depois do load + respiro
  const cedo = [...new Set(mp4.map((m) => m.url))];
  registrar(rota, 'entrada', '—', true, { blocos: n, mp4NaEntrada: cedo }, `${n} bloco(s) com vídeo; baixados sem rolar: ${cedo.join(', ') || 'nenhum'}`);
  for (let i = 0; i < n; i++) {
    await centralizar(page, i);
    const ini = await ate(page, i, (e) => !e.paused && e.t > 0.05 && e.pronto, 20_000);
    const nome = ini.e.nome;
    if (!ini.ok) { registrar(rota, 'ciclo', nome, false, ini.e, `não começou em ${ini.ms} ms (readyState ${ini.e.rs}, erro ${ini.e.erro}, src ${ini.e.src ? 'atribuída' : 'vazia'})`); continue; }
    const dur = ini.e.dur;
    // 3 voltas inteiras (um loop curto que parasse na 3ª volta passaria num teste de 2) ou ao menos 12 s
    const janela = Math.min(30, Math.max(12, 3 * dur + 1.5));
    const de = ini.e.agora;
    await espera(janela * 1000);
    const fim = await estado(page, i);
    const an = analisar(await gravacao(page, nome), de, fim.agora, dur);
    const okCiclo = an.recuos === 0 && an.paradas === 0 && an.error === 0 && an.waiting === 0 && an.emptied === 0 && an.andou > janela * 0.85 && !fim.paused && an.emendaMs <= 200;
    registrar(rota, 'ciclo', nome, okCiclo, { inicioMs: ini.ms, dur, janela, ...an, pausadoNoFim: fim.paused, quadros: fim.quadros },
      `começou em ${ini.ms} ms; ${janela.toFixed(1)} s observados: andou ${an.andou} s, ${an.voltas} volta(s) (emenda ≤ ${an.emendaMs} ms), ${an.recuos} recuo(s), ${an.paradas} parada(s), esperas ${an.waiting}, stalled ${an.stalled}${fim.paused ? ', PAROU SOZINHO' : ''}` + (fim.quadros ? `; quadros descartados ${fim.quadros.descartados}/${fim.quadros.total}` : ''));

    if (faz('pausa')) {
      const botao = page.locator('.midia[data-video]').nth(i).locator('[data-video-botao]');
      await botao.click();
      const p1 = await ate(page, i, (e) => e.paused, 1500);
      await espera(1000);
      const p2 = await estado(page, i);
      await botao.click();
      const p3 = await ate(page, i, (e) => !e.paused, 3000);
      await espera(700);
      const p4 = await estado(page, i);
      const parou = p1.ok && Math.abs(p2.t - p1.e.t) < 0.05;
      // num loop curto a retomada pode cruzar a emenda (4,5 s → 0,6 s): conta o avanço com a volta
      const avancou = p4.t - p2.t + (p4.t < p2.t ? dur : 0);
      const retomou = p3.ok && avancou > 0 && avancou < 1.6 && p4.src === fim.src;
      registrar(rota, 'pausa', nome, parou && retomou && p2.botao.rotulo === 'Reproduzir vídeo' && p4.botao.rotulo === 'Pausar vídeo', { pausouEm: p1.e.t, depois1s: p2.t, retomouEm: p4.t, rotuloPausado: p2.botao.rotulo, rotuloTocando: p4.botao.rotulo },
        `pausou em ${p1.e.t.toFixed(2)} s (1 s depois: ${p2.t.toFixed(2)} s); retomou e foi a ${p4.t.toFixed(2)} s; rótulo pausado “${p2.botao.rotulo}”, tocando “${p4.botao.rotulo}”`);
    }
    if (faz('rolagem')) {
      const antes = await estado(page, i);
      const pedidos = mp4.filter((m) => m.url.startsWith(nome) || m.url.includes(`${nome}.web.mp4`)).length;
      // rola para a ponta da página mais distante do bloco (ele precisa sair inteiro da tela)
      await page.evaluate((k) => { const r = document.querySelectorAll('.midia[data-video]')[k].getBoundingClientRect(); const meio = r.top + scrollY + r.height / 2; const total = document.documentElement.scrollHeight; scrollTo({ top: meio < total / 2 ? total : 0, behavior: 'instant' }); }, i);
      const s1 = await ate(page, i, (e) => e.paused, 2500);
      await espera(1200);
      const s2 = await estado(page, i);
      await centralizar(page, i);
      const s3 = await ate(page, i, (e) => !e.paused, 4000);
      await espera(600);
      const s4 = await estado(page, i);
      const depois = mp4.filter((m) => m.url.startsWith(nome) || m.url.includes(`${nome}.web.mp4`)).length;
      const mesmoPonto = s3.ok && (s4.t - s2.t + (s4.t < s2.t ? antes.dur : 0)) < 2.0;
      registrar(rota, 'rolagem', nome, s1.ok && mesmoPonto && s4.src === antes.src && depois === pedidos, { pausouFora: s1.ok, tFora: s2.t, tVolta: s4.t, pedidosAntes: pedidos, pedidosDepois: depois },
        `fora da tela: ${s1.ok ? 'pausou' : 'NÃO pausou'} em ${s2.t.toFixed(2)} s; de volta: ${s3.ok ? 'retomou' : 'NÃO retomou'} e foi a ${s4.t.toFixed(2)} s; requisições do arquivo ${pedidos}→${depois}`);
    }
    if (faz('aba')) {
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
      const a1 = await ate(page, i, (e) => e.paused, 2000);
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
      const a2 = await ate(page, i, (e) => !e.paused, 3000);
      registrar(rota, 'aba oculta (simulada)', nome, a1.ok && a2.ok, { pausou: a1.ok, retomou: a2.ok }, `oculta: ${a1.ok ? 'pausou' : 'NÃO pausou'}; visível: ${a2.ok ? 'retomou' : 'NÃO retomou'}`);
    }
  }
  if (erros.length) registrar(rota, 'erros de página', '—', false, { erros }, erros.join(' · '));
  await ctx.close();
}

// ───────────────────────── 5–7: movimento reduzido, autoplay recusado, economia de dados ─────────────────────────
const MANUAIS = [
  ['movimento reduzido', { contexto: { reducedMotion: 'reduce' } }],
  ['autoplay recusado (simulado)', { init: [() => { let gesto = false; addEventListener('click', (e) => { if (e.isTrusted) gesto = true; }, true); const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { return gesto ? play.call(this) : Promise.reject(new DOMException('simulado', 'NotAllowedError')); }; }] }],
  ['economia de dados (simulada)', { init: [() => { Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => ({ saveData: true, effectiveType: '4g' }) }); }] }],
];
for (const [cenario, opcoes] of MANUAIS) {
  if (!faz('manual')) break;
  for (const rota of ROTAS.slice(0, 2)) {
    const { ctx, page, mp4 } = await abrir(rota, opcoes);
    await espera(4000);
    const e0 = await estado(page, 0);
    const baixouSozinho = mp4.length > 0;
    const capaVisivel = await page.evaluate(() => { const img = document.querySelector('.midia[data-video] img'); return !!img && img.complete && img.naturalWidth > 0; });
    const botao = page.locator('.midia[data-video]').first().locator('[data-video-botao]');
    const visivel = await botao.isVisible();
    await botao.click();
    const toca = await ate(page, 0, (e) => !e.paused && e.t > 0.05 && e.pronto, 15_000);
    // autoplay recusado: o navegador chega a baixar (a recusa vem no play()); nos outros dois nada deve baixar antes do toque
    const esperaBaixar = cenario.startsWith('autoplay');
    registrar(rota, cenario, e0.nome, e0.paused && !e0.pronto && capaVisivel && visivel && toca.ok && (esperaBaixar || !baixouSozinho),
      { antes: e0, baixouSozinho, capaVisivel, botaoVisivel: visivel, tocouEm: toca.ms },
      `antes do toque: ${e0.paused ? 'parado' : 'TOCANDO'}, capa ${capaVisivel ? 'visível' : 'AUSENTE'}, botão “${e0.botao?.rotulo}” ${visivel ? 'visível' : 'OCULTO'}, ${baixouSozinho ? 'baixou' : 'não baixou'} o mp4; com um toque: ${toca.ok ? `tocou em ${toca.ms} ms` : 'NÃO tocou'}`);
    await ctx.close();
  }
}

// ───────────────────────── 8: rede lenta (Chromium) ─────────────────────────
if (faz('lenta')) {
  if (MOTOR !== 'chromium') registrar('—', 'rede lenta', '—', null, {}, 'só no Chromium (limite de rede por CDP)');
  else for (const rota of ROTAS.slice(0, 2)) {
    const { ctx, page, t0 } = await abrir(rota, { lenta: true });
    const carga = Date.now() - t0;
    const capaNaCarga = await page.evaluate(() => { const img = document.querySelector('.midia[data-video] img'); return !!img && img.complete && img.naturalWidth > 0; });
    const ini = await ate(page, 0, (e) => !e.paused && e.t > 0.05 && e.pronto, 70_000);
    const nome = ini.e.nome;
    let an = null;
    if (ini.ok) { const de = ini.e.agora; await espera(Math.min(22, 2 * ini.e.dur + 1) * 1000); const fim = await estado(page, 0); an = analisar(await gravacao(page, nome), de, fim.agora, ini.e.dur); }
    const rec = await gravacao(page, nome);
    const antesDeTocar = rec ? rec.eventos.filter((x) => x[1] === 'waiting' || x[1] === 'stalled').length - (an ? an.waiting + an.stalled : 0) : 0;
    registrar(rota, 'rede lenta (600 kbps, 300 ms)', nome, capaNaCarga && ini.ok && an.paradas === 0 && an.waiting === 0 && an.recuos === 0,
      { cargaMs: carga, capaNaCarga, inicioMs: ini.ms, ...an, esperasAntesDeTocar: antesDeTocar },
      `load em ${carga} ms com a capa ${capaNaCarga ? 'já visível' : 'AUSENTE'}; vídeo ${ini.ok ? `entrou ${(ini.ms / 1000).toFixed(1)} s depois, já com dados até o fim` : 'NÃO entrou em 70 s (fica a capa)'}` + (an ? `; depois de começar: ${an.paradas} parada(s), waiting ${an.waiting}, ${an.voltas} volta(s)` : ''));
    await ctx.close();
  }
}

// ───────────────────────── 9: vitrine (/delivery/) ─────────────────────────
if (faz('vitrine') && ROTAS.includes('/delivery/')) {
  const rota = '/delivery/';
  const { ctx, page, mp4 } = await abrir(rota);
  await espera(2500);
  const viz = () => page.evaluate(() => /** @type {any} */ (window).__ambarVitrine());
  const provasBaixadas = () => [...new Set(mp4.map((m) => m.url).filter((u) => /criador|criadora|criadores|prova|roll-criadora/.test(u)))];
  registrar(rota, 'vitrine · entrada', '—', provasBaixadas().length === 0, { baixados: provasBaixadas() }, `vídeos do carrossel baixados antes de chegar nele: ${provasBaixadas().length}`);
  await page.locator('[data-vitrine-trilho]').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const tocando = async (limite = 12_000) => { const ini = Date.now(); for (;;) { const s = await viz(); const v = s.videos[s.ativo]; if (v && !v.paused && v.t > 0.1) return { ok: true, ms: Date.now() - ini, s }; if (Date.now() - ini > limite) return { ok: false, ms: Date.now() - ini, s }; await espera(150); } };
  const quantosTocam = (s) => s.videos.filter((v) => v && !v.paused).length;
  const a = await tocando();
  const itens = await page.locator('[data-vitrine-item]').count();
  registrar(rota, 'vitrine · abre', `card ${a.s.ativo + 1}/${itens}`, a.ok && quantosTocam(a.s) === 1, a.s, `central tocando em ${a.ms} ms; ${quantosTocam(a.s)} vídeo(s) tocando; som ${a.s.videos[a.s.ativo]?.muted ? 'desligado (navegador recusou som sem gesto ou vídeo mudo)' : 'ligado'}`);
  // observa o central por 6 s
  const t1 = a.s.videos[a.s.ativo].t; await espera(6000); const s6 = await viz(); const t2 = s6.videos[s6.ativo].t;
  registrar(rota, 'vitrine · anda', `card ${s6.ativo + 1}`, t2 - t1 > 4.8, { de: t1, ate: t2 }, `em 6 s o central foi de ${t1.toFixed(2)} a ${t2.toFixed(2)} s`);
  // 3 trocas em sequência pelo botão “próximo”
  let trocasOk = true; const trocas = [];
  for (let k = 0; k < 3; k++) {
    const antes = (await viz()).ativo;
    await page.locator('[data-vitrine-prox]').click();
    await espera(900);
    const r = await tocando(15_000);
    const um = quantosTocam(r.s) === 1;
    const anterior = r.s.videos[antes];
    trocas.push({ de: antes + 1, para: r.s.ativo + 1, ms: r.ms, tocando: quantosTocam(r.s), anteriorPausado: !anterior || anterior.paused, anteriorMudo: !anterior || anterior.muted });
    trocasOk = trocasOk && r.ok && um && r.s.ativo === antes + 1 && (!anterior || (anterior.paused && anterior.muted));
    await espera(1500);
  }
  registrar(rota, 'vitrine · 3 trocas', '—', trocasOk, trocas, trocas.map((t) => `${t.de}→${t.para} em ${t.ms} ms (${t.tocando} tocando; anterior ${t.anteriorPausado ? 'pausado' : 'TOCANDO'})`).join('; '));
  // volta ao 1º com áudio pelo teclado e liga/desliga o som
  await page.locator('[data-vitrine-trilho]').focus();
  // o carrossel abre no 2º card no celular e no 3º em tela larga: o destino das 4 setas depende de onde as trocas pararam
  const antesTec = (await viz()).ativo; const destinoTec = Math.max(0, antesTec - 4);
  for (let k = 0; k < 4; k++) { await page.keyboard.press('ArrowLeft'); await espera(700); }
  const tec = await tocando(15_000);
  registrar(rota, 'vitrine · teclado', `card ${tec.s.ativo + 1}`, tec.ok && tec.s.ativo === destinoTec && quantosTocam(tec.s) === 1, tec.s, `4× seta esquerda a partir do card ${antesTec + 1}: central é o card ${tec.s.ativo + 1} (esperado ${destinoTec + 1}); ${quantosTocam(tec.s)} tocando`);
  // o 1º card pode ser mudo (na ordem de revisão é um corte sem faixa de voz, sem botão de som): anda até um com voz
  for (let k = 0; k < 3 && !(await page.locator('[data-vitrine-item][data-ativo][data-audio]').count()); k++) { await page.keyboard.press('ArrowRight'); await espera(900); }
  await tocando(15_000);
  const som = page.locator('[data-vitrine-item][data-ativo] [data-vitrine-som]');
  if (await som.count() && await som.isVisible()) {
    const m0 = (await viz()).videos[(await viz()).ativo].muted;
    await som.click(); await espera(500);
    const m1 = (await viz()).videos[(await viz()).ativo].muted;
    await som.click(); await espera(500);
    const m2 = (await viz()).videos[(await viz()).ativo].muted;
    registrar(rota, 'vitrine · som em um toque', `card ${(await viz()).ativo + 1}`, m1 === !m0 && m2 === m0, { m0, m1, m2 }, `mudo ${m0} → um toque: ${m1} → outro toque: ${m2}; rótulo “${await som.getAttribute('aria-label')}”`);
  } else registrar(rota, 'vitrine · som em um toque', '—', false, {}, 'botão de som do card central não está visível');
  // pausa e retomada pelo toque no card
  const toque = page.locator('[data-vitrine-item][data-ativo] [data-vitrine-toque]');
  await toque.click(); await espera(600);
  const p1 = await viz(); const tp = p1.videos[p1.ativo].t;
  await espera(900);
  const p2 = await viz();
  await toque.click(); await espera(1200);
  const p3 = await viz();
  registrar(rota, 'vitrine · pausa e retoma', `card ${p1.ativo + 1}`, p1.videos[p1.ativo].paused && Math.abs(p2.videos[p2.ativo].t - tp) < 0.05 && !p3.videos[p3.ativo].paused && p3.videos[p3.ativo].t > tp && p3.videos[p3.ativo].t - tp < 2.5,
    { tp, depois: p2.videos[p2.ativo].t, retomou: p3.videos[p3.ativo].t }, `pausou em ${tp.toFixed(2)} s; retomou e foi a ${p3.videos[p3.ativo].t.toFixed(2)} s`);
  // sai da tela e volta
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await espera(1200);
  const f1 = await viz();
  await page.locator('[data-vitrine-trilho]').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const f2 = await tocando(8000);
  registrar(rota, 'vitrine · sai e volta', `card ${f1.ativo + 1}`, quantosTocam(f1) === 0 && f2.ok && f2.s.ativo === f1.ativo, { fora: quantosTocam(f1), volta: f2.ok }, `fora da tela: ${quantosTocam(f1)} tocando; de volta: ${f2.ok ? 'retomou o mesmo card' : 'NÃO retomou'}`);
  registrar(rota, 'vitrine · downloads', '—', provasBaixadas().length <= 5, { baixados: provasBaixadas() }, `arquivos do carrossel baixados na visita inteira: ${provasBaixadas().length} de ${itens} (${provasBaixadas().join(', ')})`);
  await ctx.close();
}

await browser.close();
const falhas = resultado.cenarios.filter((c) => c.ok === false).length;
const base = path.join(OUT, `reproducao-${MOTOR}-${W}`);
fs.writeFileSync(`${base}.json`, JSON.stringify(resultado, null, 1));
fs.writeFileSync(`${base}.md`, `# Reprodução por tempo real — ${MOTOR} ${resultado.versao} · ${W}×${H}\n\nBase: ${BASE} · ${resultado.quando}\n\n${resultado.cenarios.length} verificações, ${falhas} falha(s).\n\n| rota | cenário | vídeo | resultado | observado |\n|---|---|---|---|---|\n${linhas.join('\n')}\n`);
console.log(`\n${resultado.cenarios.length} verificações, ${falhas} falha(s) → ${base}.md`);
process.exit(falhas ? 1 : 0);
