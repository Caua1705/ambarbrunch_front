// @ts-check
// V3 · vídeos de página (components/v3/Midia.astro). Regras, na ordem em que valem:
//  1. A CAPA (foto) já está na tela e é o LCP; nada de vídeo antes do `load` + um respiro.
//  2. O vídeo só baixa quando o bloco chega perto da tela, e só TOCA quando já tem dados para ir até o fim sem parar
//     (canplaythrough / buffer completo). Antes disso fica a capa — nunca um vídeo que anda e engasga.
//  3. A URL é atribuída UMA vez. Sair e voltar à tela pausa e retoma do ponto em que estava; nada é recarregado.
//  4. Pausa fora da tela e com a aba oculta; retoma sozinho só se não foi a pessoa quem pausou.
//  5. Autoplay recusado, movimento reduzido, economia de dados ou rede lenta demais: fica a capa, com o botão
//     “Reproduzir vídeo” (o vídeo é opcional, a pessoa decide). Erro de mídia: fica a capa, sem botão.
//  6. Três esperas por dados em sequência (rede que não acompanha): pausa e passa ao modo manual, sem insistir.
//     Só conta a espera que dura (≥ 250 ms sem dados); o `waiting` instantâneo da emenda do loop não é espera.
import { motionAllowed } from '../motion.js';

/** @typedef {{ estado: () => Record<string, unknown> }} Controle */
/** @type {WeakMap<Element, Controle>} */
const controles = new WeakMap();

/** @param {HTMLElement} bloco @param {boolean} economia */
function montar(bloco, economia) {
  const v = /** @type {HTMLVideoElement | null} */ (bloco.querySelector('video'));
  const botao = /** @type {HTMLButtonElement | null} */ (bloco.querySelector('[data-video-botao]'));
  if (!v || !v.dataset.src) return;

  let naTela = false;                // parte relevante do bloco visível
  let pausouPessoa = false;          // a pessoa pausou: não retoma sozinho
  let manual = economia;             // só toca com um gesto (autoplay recusado, rede lenta, economia de dados)
  let falhou = false;
  let pedido = false;                // a pessoa pediu para tocar (vale mesmo sem buffer completo)
  /** @type {number[]} */
  let esperas = [];
  let tocou = 0;                     // nº de vezes que `playing` disparou (diagnóstico)

  const carregar = () => { if (!v.getAttribute('src')) { v.preload = 'auto'; v.src = /** @type {string} */ (v.dataset.src); } };
  const prontoParaIrAteOFim = () => {
    if (v.readyState >= 4) return true;
    if (!v.duration || !v.buffered.length) return false;
    return v.buffered.end(v.buffered.length - 1) >= v.duration - 0.25;
  };
  const marcar = () => {
    const tocando = !v.paused && !v.ended;
    bloco.toggleAttribute('data-tocando', tocando);
    if (botao) botao.setAttribute('aria-label', tocando ? 'Pausar vídeo' : 'Reproduzir vídeo');
  };
  const tocar = () => {
    v.play().then(marcar, (/** @type {DOMException} */ erro) => {
      // autoplay recusado pelo navegador: fica a capa e o botão; sem nova tentativa automática
      if (erro && erro.name === 'NotAllowedError') manual = true;
      marcar();
    });
  };
  const decidir = () => {
    if (falhou) return;
    const automatico = motionAllowed() && !manual && !pausouPessoa;
    if (naTela && !document.hidden && (automatico || pedido)) {
      carregar();
      if (pedido || prontoParaIrAteOFim()) tocar();
    } else if (!v.paused) v.pause();
  };

  v.addEventListener('canplaythrough', decidir);
  v.addEventListener('progress', () => { if (v.paused) decidir(); });
  // Espera DE VERDADE = ficou ≥ 250 ms sem dados. O navegador também emite `waiting` por ~30 ms a cada volta do loop
  // (a emenda é uma busca ao início): isso não é rede lenta — contar essas voltas pausava os loops curtos na 3ª volta.
  let aguardando = 0;
  v.addEventListener('playing', () => { clearTimeout(aguardando); tocou++; bloco.setAttribute('data-pronto', ''); marcar(); });
  v.addEventListener('pause', () => { clearTimeout(aguardando); marcar(); });
  v.addEventListener('waiting', () => {
    clearTimeout(aguardando);
    aguardando = window.setTimeout(() => {
      if (v.paused || v.readyState >= 3) return;
      const agora = performance.now();
      esperas = esperas.filter((t) => agora - t < 12000);
      esperas.push(agora);
      if (esperas.length >= 3 && !pedido) { manual = true; v.pause(); }
    }, 250);
  });
  v.addEventListener('error', () => {
    falhou = true;
    bloco.removeAttribute('data-pronto'); bloco.removeAttribute('data-tocando');
    if (botao) botao.hidden = true;
  });

  if (botao) {
    botao.hidden = false;
    botao.addEventListener('click', () => {
      if (v.paused) { pausouPessoa = false; pedido = true; naTela = true; decidir(); }
      else { pausouPessoa = true; pedido = false; v.pause(); }
    });
  }

  // perto da tela (a menos de 30% da altura dela): começa a baixar, sem tocar — vídeo abaixo da dobra só sob demanda,
  // não na entrada da página. Na tela = ao menos METADE do bloco à vista (ou, num bloco mais alto que a tela, 60% da
  // altura dela): uma tira do cartão no pé da tela não toca junto com a capa — um vídeo de cada vez chama a atenção.
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && motionAllowed() && !manual && !pausouPessoa) carregar();
  }, { rootMargin: '30% 0px' }).observe(bloco);
  new IntersectionObserver(([e]) => {
    naTela = e.isIntersecting && (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= window.innerHeight * 0.6);
    if (!naTela) pedido = false;
    decidir();
  }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.75, 1] }).observe(bloco);
  window.addEventListener('ambar:motion', decidir);
  document.addEventListener('visibilitychange', decidir);

  controles.set(bloco, {
    estado: () => ({ src: v.getAttribute('src'), paused: v.paused, t: v.currentTime, readyState: v.readyState, naTela, pausouPessoa, manual, falhou, esperas: esperas.length, tocou }),
  });
}

const BLOCOS = '.midia[data-video]';
let agendado = false;
/** Liga os vídeos da página depois do `load` e de um respiro (a capa é o LCP; o mp4 não disputa a rede com ela). */
export function initVideos() {
  // só os blocos de mídia de página: os cards da vitrine também usam data-video (o id do vídeo) e têm script próprio
  if (!document.querySelector(BLOCOS) || !('IntersectionObserver' in window)) return;
  if (document.readyState !== 'complete') { addEventListener('load', () => initVideos(), { once: true }); return; }
  if (!agendado) {
    agendado = true;
    const depois = () => setTimeout(initVideos, 300);
    if ('requestIdleCallback' in window) requestIdleCallback(depois, { timeout: 800 }); else depois();
    return;
  }
  const rede = /** @type {{ saveData?: boolean, effectiveType?: string } | undefined} */ (/** @type {any} */ (navigator).connection);
  const economia = !!rede && (rede.saveData === true || rede.effectiveType === 'slow-2g' || rede.effectiveType === '2g');
  document.querySelectorAll(BLOCOS).forEach((b) => montar(/** @type {HTMLElement} */ (b), economia));
  // diagnóstico (testes de reprodução): estado de cada vídeo, sem expor nada da pessoa
  /** @type {any} */ (window).__ambarVideos = () => [...document.querySelectorAll(BLOCOS)].map((b) => controles.get(b)?.estado());
}
