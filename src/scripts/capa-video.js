// @ts-check
// Vídeos cinematográficos das páginas (components/VideoCapa.astro): a capa já está na tela; o vídeo só baixa e toca
// quando o bloco chega a ~meia tela de distância e o movimento automático está liberado. Fora da tela, pausa.
// Movimento reduzido: nada toca (fica a capa) e o botão some. Autoplay recusado pelo navegador: fica a capa.
// O vídeo entra por cima da capa quando o 1º quadro já pode ser pintado (sem piscar preto).
import { motionAllowed } from './motion.js';

let respiroFeito = false;
export function initCapasVideo() {
  // nada de vídeo antes do `load` + um respiro: a capa (pôster) é o LCP e, no celular lento, as fontes e as fotos da 1ª
  // tela não disputam banda com o mp4. O vídeo entra quando o navegador fica ocioso (no máximo ~1,2 s depois do load).
  if (document.readyState !== 'complete') { addEventListener('load', () => initCapasVideo(), { once: true }); return; }
  if (!respiroFeito) {
    respiroFeito = true;
    const depois = () => setTimeout(initCapasVideo, 600);
    if ('requestIdleCallback' in window) requestIdleCallback(depois, { timeout: 600 }); else depois();
    return;
  }
  const blocos = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('[data-vcapa]')]);
  if (!blocos.length || !('IntersectionObserver' in window)) return;

  for (const bloco of blocos) {
    const v = /** @type {HTMLVideoElement} */ (bloco.querySelector('video'));
    const botao = /** @type {HTMLButtonElement | null} */ (bloco.querySelector('[data-vcapa-pausa]'));
    let visivel = false;
    let pausadoPeloVisitante = false;

    const carregar = () => { if (!v.src && v.dataset.src) { v.src = v.dataset.src; v.preload = 'auto'; } };
    const marcar = () => {
      bloco.toggleAttribute('data-tocando', !v.paused);
      botao?.setAttribute('aria-pressed', String(v.paused));
      botao?.setAttribute('aria-label', v.paused ? 'Tocar vídeo' : 'Pausar vídeo');
    };
    const decidir = () => {
      const pode = motionAllowed();
      if (botao) botao.hidden = !pode;
      if (visivel && pode && !pausadoPeloVisitante) {
        carregar();
        v.play().then(marcar, () => { bloco.removeAttribute('data-tocando'); });
      } else if (!v.paused) { v.pause(); marcar(); }
    };
    v.addEventListener('playing', () => bloco.setAttribute('data-pronto', ''), { once: true });
    v.addEventListener('pause', marcar);
    v.addEventListener('play', marcar);
    botao?.addEventListener('click', () => {
      pausadoPeloVisitante = !v.paused;
      if (v.paused) { pausadoPeloVisitante = false; carregar(); v.play().catch(() => {}); } else v.pause();
    });

    new IntersectionObserver(([e]) => { visivel = e.isIntersecting; decidir(); }, { rootMargin: '50% 0px', threshold: 0 }).observe(bloco);
    window.addEventListener('ambar:motion', decidir);
    // aba em segundo plano: o navegador já pausa; ao voltar, retoma se ainda fizer sentido
    document.addEventListener('visibilitychange', () => { if (!document.hidden) decidir(); });
  }
}
