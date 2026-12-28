// @ts-check
// V4 · filmes de página (components/v4/Filme.astro) e a revelação das fotos em ripas. Sem dependências.
import { motionAllowed } from '../motion.js';

/** @param {HTMLElement} bloco @param {boolean} economia */
function montar(bloco, economia) {
  const v = bloco.querySelector('video');
  let naTela = false, acabou = false, falhou = false;
  const estado = (/** @type {string} */ e) => { bloco.dataset.estado = e; };
  if (!v) { estado('parado'); return; }
  const fonte = () => {
    if (v.getAttribute('src')) return;
    const lado = matchMedia('(min-width: 960px)').matches ? 'paisagem' : 'retrato';
    const webm = v.dataset[lado + 'Webm'];
    const mp4 = v.dataset[lado + 'Mp4'] || v.dataset.retratoMp4 || '';
    v.preload = 'auto';
    // WebKit (iPhone, inclusive o navegador do Instagram) responde “probably” ao WebM, mas não chega a tocá-lo: vai de MP4
    const apple = /^Apple/.test(navigator.vendor);
    v.src = webm && !apple && v.canPlayType('video/webm; codecs="vp9"') === 'probably' ? webm : mp4;
    v.dataset.reserva = v.src.endsWith('.webm') ? mp4 : '';
  };
  const decidir = () => {
    if (falhou || acabou) return;
    if (economia || !motionAllowed()) { v.pause(); if (!v.currentTime) estado('parado'); return; }
    if (naTela && !document.hidden) {
      fonte();
      v.play().catch((/** @type {DOMException} */ e) => { if (e.name === 'NotAllowedError') estado('parado'); });
    } else if (!v.paused) v.pause();
  };
  v.addEventListener('playing', () => estado('tocando'));
  v.addEventListener('pause', () => { if (!v.ended && v.currentTime) estado('pausado'); });
  v.addEventListener('ended', () => { acabou = true; estado('fim'); });
  v.addEventListener('error', () => {
    if (v.dataset.reserva) { v.src = v.dataset.reserva; v.dataset.reserva = ''; decidir(); return; }
    falhou = true; estado('parado');
  });
  new IntersectionObserver(([e]) => {
    naTela = e.isIntersecting && (e.intersectionRatio >= 0.35 || e.intersectionRect.height >= innerHeight * 0.4);
    decidir();
  }, { threshold: [0, 0.2, 0.35, 0.5, 0.75, 1] }).observe(bloco);
  window.addEventListener('ambar:motion', decidir);
  document.addEventListener('visibilitychange', decidir);
}

function filmes() {
  const rede = /** @type {{ saveData?: boolean, effectiveType?: string } | undefined} */ (/** @type {any} */ (navigator).connection);
  const economia = !!rede && (rede.saveData === true || /2g$/.test(rede.effectiveType || ''));
  document.querySelectorAll('[data-filme]').forEach((b) => montar(/** @type {HTMLElement} */ (b), economia));
}

/** Fotos abaixo da dobra abrem em ripas, uma vez. Só o script esconde: sem ele, a foto está sempre visível. */
function ripas() {
  if (!motionAllowed() || !CSS.supports('mask-image', 'linear-gradient(#000,#000)') || !('registerProperty' in CSS)) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    e.target.classList.add('ripas--abre');
    setTimeout(() => e.target.classList.remove('ripas--espera', 'ripas--abre'), 1300);
  }), { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('[data-ripas]').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight) return;
    el.classList.add('ripas--espera');
    io.observe(el);
  });
}

export function initV4() {
  if (!('IntersectionObserver' in window)) return;
  ripas();
  const ligar = () => setTimeout(filmes, 120);
  if (document.readyState === 'complete') ligar(); else addEventListener('load', ligar, { once: true });
}
