// @ts-check
// V4 · a revelação das fotos em ripas. Sem dependências. (As aberturas têm script próprio em components/v4/Abertura.astro.)
import { motionAllowed } from '../motion.js';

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
  if ('IntersectionObserver' in window) ripas();
}
