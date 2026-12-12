// @ts-check
// V3 · vitrine de vídeos (sections/v3/Vitrine.astro). Regras:
//  - UM vídeo por vez: só o card central toca; ao trocar, o anterior pausa na hora. Os vizinhos são só a capa.
//  - O <video> é criado quando o card vira o central e a vitrine está perto da tela — nada é baixado na entrada da página
//    e a URL nunca é trocada depois (sair e voltar à tela retoma do mesmo ponto).
//  - SOM em um toque: na 1ª vez o central tenta tocar com a voz; se o navegador recusar som sem gesto, toca mudo e o
//    botão “Assistir com som” fica evidente — um toque liga. Sem nova tentativa com som até haver um gesto da pessoa.
//    A escolha (com ou sem som) vale para os próximos vídeos da vitrine. Vídeo sem faixa de áudio não mostra o botão.
//  - Não troca de vídeo sozinha (nunca no meio de um depoimento): ao terminar, o vídeo volta ao início e espera.
//  - Fora da tela ou com a aba oculta: pausa; retoma só se não foi a pessoa quem pausou.
//  - Movimento reduzido: nada toca sozinho — o botão de reproduzir está sempre lá.
//  - Navegação: arrastar, setas na tela, teclado (← →) e toque num vizinho. Tab para só no card central: foco nunca
//    troca de vídeo (só Enter/Espaço tocam ou pausam).
// Medição discreta (só com consentimento): video_start na 1ª reprodução de cada vídeo e video_unmute quando a pessoa
// liga o som. Nunca por segundo assistido; nunca venda, lead ou conversão.
import { motionAllowed } from '../motion.js';
import { medir } from '../../lib/medicao/eventos';

/** @param {HTMLElement} raiz */
export function initVitrine(raiz) {
  const trilho = /** @type {HTMLElement | null} */ (raiz.querySelector('[data-vitrine-trilho]'));
  const itens = /** @type {HTMLElement[]} */ ([...raiz.querySelectorAll('[data-vitrine-item]')]);
  if (!trilho || !itens.length) return;
  const btAnt = /** @type {HTMLButtonElement | null} */ (raiz.querySelector('[data-vitrine-ant]'));
  const btProx = /** @type {HTMLButtonElement | null} */ (raiz.querySelector('[data-vitrine-prox]'));
  const numero = raiz.querySelector('[data-vitrine-n]');

  let ativo = Math.max(0, Math.min(itens.length - 1, Number(raiz.dataset.inicio) || 0));
  // em tela larga cabem dois vizinhos de cada lado: abre um card adiante para não sobrar vazio à esquerda
  if (matchMedia('(min-width: 960px)').matches && itens.length > 4) ativo = Math.min(ativo + 1, itens.length - 1);
  let naTela = false;
  let perto = false;
  let querSom = true;          // preferência de som da visita (começa ligada: “áudio primeiro”)
  let somLiberado = false;     // já houve um gesto da pessoa na vitrine (o navegador aceita som)
  let somRecusado = false;     // o navegador recusou som sem gesto: não tenta de novo até um gesto
  let pausouPessoa = false;
  const medidos = new Set();

  /** @param {HTMLElement} item */
  const videoDe = (item) => /** @type {HTMLVideoElement | null} */ (item.querySelector('video'));
  /**
   * Legenda da fala: a faixa WebVTT carrega escondida (cada navegador desenha legenda de um jeito e por cima dos
   * botões) e o texto da fala do momento vai num elemento do próprio card. Vale com e sem som.
   * @param {HTMLElement} item @param {HTMLVideoElement} v
   */
  const legendar = (item, v) => {
    const url = item.dataset.legendas;
    const caixa = /** @type {HTMLElement | null} */ (item.querySelector('[data-vitrine-legenda]'));
    const texto = caixa?.querySelector('span');
    if (!url || !caixa || !texto) return;
    const faixa = document.createElement('track');
    faixa.kind = 'captions'; faixa.srclang = 'pt-BR'; faixa.label = 'Português'; faixa.src = url;
    v.append(faixa);
    faixa.track.mode = 'hidden';
    faixa.track.addEventListener('cuechange', () => {
      const fala = [...(faixa.track.activeCues || [])].map((c) => /** @type {VTTCue} */ (c).text).join(' ').trim();
      texto.textContent = fala;
      caixa.hidden = !fala;
    });
  };

  /** @param {HTMLElement} item */
  const criar = (item) => {
    let v = videoDe(item);
    if (v) return v;
    v = document.createElement('video');
    v.playsInline = true; v.muted = true; v.preload = 'auto';
    v.setAttribute('playsinline', ''); v.setAttribute('disableremoteplayback', '');
    v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1;
    v.src = item.dataset.src || '';
    const video = v;
    v.addEventListener('playing', () => { item.setAttribute('data-pronto', ''); item.setAttribute('data-tocando', ''); item.removeAttribute('data-carregando'); rotular(item); });
    v.addEventListener('pause', () => { item.removeAttribute('data-tocando'); rotular(item); });
    v.addEventListener('waiting', () => item.setAttribute('data-carregando', ''));
    v.addEventListener('ended', () => { video.currentTime = 0; item.removeAttribute('data-tocando'); pausouPessoa = true; rotular(item); });
    v.addEventListener('timeupdate', () => { if (video.duration) item.style.setProperty('--p', (video.currentTime / video.duration).toFixed(3)); });
    v.addEventListener('error', () => { item.setAttribute('data-falhou', ''); item.removeAttribute('data-pronto'); item.removeAttribute('data-tocando'); });
    item.querySelector('.vitrine__quadro img')?.after(v);
    legendar(item, v);
    return v;
  };

  /** rótulos e estado dos botões do card @param {HTMLElement} item */
  const rotular = (item) => {
    const v = videoDe(item);
    const toque = item.querySelector('[data-vitrine-toque]');
    const som = /** @type {HTMLButtonElement | null} */ (item.querySelector('[data-vitrine-som]'));
    const i = itens.indexOf(item);
    const nome = toque?.getAttribute('data-nome') || '';
    const tocando = !!v && !v.paused && !v.ended;
    if (toque) toque.setAttribute('aria-label', i !== ativo ? `Ver vídeo ${i + 1} de ${itens.length}: ${nome}` : `${tocando ? 'Pausar' : 'Reproduzir'} vídeo ${i + 1} de ${itens.length}: ${nome}`);
    if (som) {
      const comSom = !!v && !v.muted;
      som.hidden = !(i === ativo && v && (tocando || comSom));
      som.setAttribute('aria-pressed', String(comSom));
      som.setAttribute('aria-label', comSom ? 'Desligar o som' : 'Assistir com som');
    }
  };

  const pausarOutros = () => itens.forEach((item, i) => { if (i !== ativo) { const v = videoDe(item); if (v && !v.paused) v.pause(); if (v) v.muted = true; rotular(item); } });

  /** toca o central @param {boolean} gesto veio de um toque/clique da pessoa */
  const tocar = (gesto) => {
    const item = itens[ativo];
    if (item.hasAttribute('data-falhou')) return;
    pausarOutros();
    const v = criar(item);
    if (gesto) { somLiberado = true; somRecusado = false; }
    const comSom = querSom && item.hasAttribute('data-audio') && (somLiberado || !somRecusado);
    v.muted = !comSom;
    const depois = () => {
      const id = item.dataset.video;
      if (id && !medidos.has(id)) { medidos.add(id); medir('video_start', { secao: 'provas', video: id, posicao: ativo + 1, som: !v.muted }); }
      rotular(item);
    };
    v.play().then(depois, (/** @type {DOMException} */ erro) => {
      if (erro?.name !== 'NotAllowedError') return;
      if (!v.muted) {
        // som recusado sem gesto: segue mudo, com o botão “Assistir com som” à vista
        somRecusado = true; v.muted = true;
        v.play().then(depois, () => rotular(item));
      } else rotular(item);
    });
  };
  const decidir = () => {
    const item = itens[ativo];
    const v = videoDe(item);
    if (naTela && !document.hidden && motionAllowed() && !pausouPessoa) tocar(false);
    else if (v && !v.paused && (!naTela || document.hidden)) v.pause();
    else if (perto && motionAllowed() && !pausouPessoa) criar(item);
  };

  const marcar = () => {
    // Teclado: só o card central é parada de Tab (os vizinhos são alcançados pelas setas e pelos botões anterior /
    // próximo). Focar um vizinho rolava o trilho e trocava o vídeo a cada Tab. Se o foco estava no card que deixou de
    // ser o central, ele acompanha o novo central — sem rolar a página.
    const foco = document.activeElement;
    itens.forEach((item, i) => {
      item.toggleAttribute('data-ativo', i === ativo);
      const toque = /** @type {HTMLElement | null} */ (item.querySelector('[data-vitrine-toque]'));
      if (toque) toque.tabIndex = i === ativo ? 0 : -1;
      rotular(item);
    });
    if (foco instanceof HTMLElement && foco !== trilho && trilho.contains(foco) && !itens[ativo].contains(foco)) {
      /** @type {HTMLElement | null} */ (itens[ativo].querySelector('[data-vitrine-toque]'))?.focus({ preventScroll: true });
    }
    if (numero) numero.textContent = String(ativo + 1);
    if (btAnt) btAnt.disabled = ativo === 0;
    if (btProx) btProx.disabled = ativo === itens.length - 1;
  };
  /** @param {number} i */
  const centro = (i) => itens[i].offsetLeft - (trilho.clientWidth - itens[i].offsetWidth) / 2;
  /** @param {number} i @param {boolean} [suave] */
  const irPara = (i, suave = true) => {
    const alvo = Math.max(0, Math.min(itens.length - 1, i));
    trilho.scrollTo({ left: centro(alvo), behavior: suave && motionAllowed() ? 'smooth' : 'auto' });
  };
  const maisProximo = () => {
    const meio = trilho.scrollLeft + trilho.clientWidth / 2;
    let melhor = 0, dist = Infinity;
    itens.forEach((item, i) => { const d = Math.abs(item.offsetLeft + item.offsetWidth / 2 - meio); if (d < dist) { dist = d; melhor = i; } });
    return melhor;
  };

  // a rolagem (arraste, setas ou teclado) define o central; o vídeo novo só começa quando a rolagem assenta
  let quadro = 0, assenta = 0;
  const assentou = () => { clearTimeout(assenta); pausouPessoa = false; decidir(); };
  trilho.addEventListener('scroll', () => {
    if (!quadro) quadro = requestAnimationFrame(() => {
      quadro = 0;
      const i = maisProximo();
      if (i !== ativo) { ativo = i; marcar(); pausarOutros(); }
    });
    clearTimeout(assenta);
    assenta = window.setTimeout(assentou, 160);
  }, { passive: true });

  btAnt?.addEventListener('click', () => { somLiberado = true; somRecusado = false; irPara(ativo - 1); });
  btProx?.addEventListener('click', () => { somLiberado = true; somRecusado = false; irPara(ativo + 1); });
  trilho.addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    ev.preventDefault();
    somLiberado = true; somRecusado = false;
    irPara(ativo + (ev.key === 'ArrowRight' ? 1 : -1));
  });

  itens.forEach((item, i) => {
    item.querySelector('[data-vitrine-toque]')?.addEventListener('click', () => {
      if (i !== ativo) { somLiberado = true; somRecusado = false; irPara(i); return; }
      const v = videoDe(item);
      if (v && !v.paused) { pausouPessoa = true; v.pause(); } else { pausouPessoa = false; tocar(true); }
    });
    item.querySelector('[data-vitrine-som]')?.addEventListener('click', () => {
      const v = videoDe(item);
      if (!v) return;
      somLiberado = true; somRecusado = false;
      querSom = v.muted;                 // estava mudo → a pessoa quer som (e vice-versa)
      v.muted = !querSom;
      if (querSom) {
        medir('video_unmute', { secao: 'provas', video: item.dataset.video, posicao: i + 1 });
        if (v.paused) { pausouPessoa = false; tocar(true); }
      }
      rotular(item);
    });
  });

  // posição inicial (sem animação): o card de abertura no centro, com um vizinho de cada lado
  const posicionar = () => { trilho.scrollLeft = centro(ativo); };
  posicionar();
  addEventListener('load', posicionar, { once: true });
  // largura da tela mudou (girar o aparelho, redimensionar a janela): o central continua no centro
  let larguraVista = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== larguraVista) { larguraVista = innerWidth; posicionar(); } });
  marcar();

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { perto = e.isIntersecting; if (perto) decidir(); }, { rootMargin: '60% 0px' }).observe(raiz);
    new IntersectionObserver(([e]) => { naTela = e.isIntersecting; decidir(); }, { threshold: 0.5 }).observe(trilho);
  }
  document.addEventListener('visibilitychange', decidir);
  window.addEventListener('ambar:motion', decidir);

  // diagnóstico (testes de reprodução)
  /** @type {any} */ (window).__ambarVitrine = () => ({
    ativo, naTela, querSom, somRecusado, pausouPessoa,
    videos: itens.map((item) => { const v = videoDe(item); return v ? { id: item.dataset.video, paused: v.paused, muted: v.muted, t: +v.currentTime.toFixed(2), readyState: v.readyState } : null; }),
  });
}
