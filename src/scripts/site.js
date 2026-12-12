// @ts-check
// Âmbar Brunch — comportamentos do site (fora da ilha da reserva). Sem dependências.
import { initMotionPreference, initReveal, initHeroEntrance, initHeroDescida, motionAllowed } from './motion.js';
import { initDock } from './sticky-cta.js';
import { initNavSheet } from './nav-sheet.js';
import { initCapasVideo } from './capa-video.js';
import { initVivo } from './vivo.js';
import { linkDePedido, registrarOrigem, utmDaVisita } from '../lib/medicao/utm';

initMotionPreference();
initHeroEntrance();
initHeroDescida();
initReveal();
initVivo();
// utm_* da entrada guardados na sessão: a confirmação da reserva os leva adiante (lib/medicao/utm.ts)
utmDaVisita();
// origem da visita (1ª da sessão) para o backend, junto da reserva — nunca às ferramentas (lib/medicao/utm.ts)
registrarOrigem();
// pedido no Rapidex leva a origem da visita (campanha ou "veio do site"), para a compra não chegar lá sem origem
for (const a of document.querySelectorAll('a[href^="https://pederapidex.com/"]')) {
  // ponto do site: o data-origem do link ou o do bloco onde ele está (ex.: 'bio') — só sem utm_* da visita
  const ponto = a.getAttribute('data-origem') || a.closest('[data-origem]')?.getAttribute('data-origem');
  a.setAttribute('href', linkDePedido(a.getAttribute('href') || '', ponto));
}

const sheet = /** @type {HTMLDialogElement | null} */ (document.querySelector('dialog.sheet'));
initNavSheet(sheet);
// 2026-12-11: UMA ação fixa por página (components/CtaFixo.astro): entra quando o botão principal da capa sai da tela
// e some sobre a comanda de reserva
initDock({
  cta: document.querySelector('[data-sticky-cta]'),
  trigger: document.querySelector('[data-cta-trigger]'),
  reserva: document.querySelector('[data-reserva]'),
  ocultas: document.querySelectorAll('[data-cta-oculta]'),
  sheet,
});
initCapasVideo();

// Home: a logo do cabeçalho entra quando a logo grande da capa sai da tela (as duas nunca juntas)
const marcaCapa = document.querySelector('[data-marca-capa]');
const cabecalho = document.querySelector('[data-cabecalho]');
if (marcaCapa && cabecalho && 'IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => cabecalho.classList.toggle('cab--sem-marca', e.isIntersecting), { rootMargin: '-58px 0px 0px 0px' }).observe(marcaCapa);
}

// Toque num ambiente (“Escolha seu lugar”): avisa a comanda (ilha Preact), mesmo que ela ainda não tenha carregado,
// e rola suave até a reserva — sem deixar “#reservar” na URL (a âncora velha atrapalhava o F5).
document.addEventListener('click', (ev) => {
  const link = /** @type {HTMLElement} */ (ev.target).closest?.('[data-ambiente]');
  if (!link) return;
  const id = /** @type {HTMLElement} */ (link).dataset.ambiente;
  /** @type {any} */ (window).__ambarAmbiente = id;
  window.dispatchEvent(new CustomEvent('ambar:ambiente', { detail: id }));
  const destino = /** @type {HTMLElement | null} */ (document.querySelector(link.getAttribute('href') ?? '') ?? null);
  if (!destino) return;
  ev.preventDefault();
  destino.scrollIntoView({ behavior: motionAllowed() ? 'smooth' : 'auto', block: 'start' });
  destino.focus({ preventScroll: true });
});

// Imagens que só aparecem depois de um toque (seções com [data-antecipar]): o lazy do
// navegador só as baixaria no toque, e o cartão abria com a foto em branco. Quando a seção chega a ~1 tela de distância,
// elas passam a “eager” e baixam em segundo plano; seções longe da tela continuam sem custo no carregamento inicial.
if ('IntersectionObserver' in window) {
  const antecipar = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    antecipar.unobserve(e.target);
    e.target.querySelectorAll('img[loading="lazy"]').forEach((img) => { /** @type {HTMLImageElement} */ (img).loading = 'eager'; });
  }), { rootMargin: '120% 0px' });
  document.querySelectorAll('[data-antecipar]').forEach((el) => antecipar.observe(el));
}
