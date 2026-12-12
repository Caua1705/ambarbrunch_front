// @ts-check
// V3 · comportamentos das páginas públicas (fora da ilha da reserva). Sem dependências.
// Reaproveita o que já era certo: preferência de movimento, folha do menu, ação fixa e a origem da visita (utm_*).
import { initMotionPreference, motionAllowed } from '../motion.js';
import { initAcao } from './acao.js';
import { initNavSheet } from '../nav-sheet.js';
import { initVideos } from './video.js';
import { linkDePedido, registrarOrigem, utmDaVisita } from '../../lib/medicao/utm';

initMotionPreference();
// utm_* da entrada guardados na sessão: a confirmação da reserva os leva adiante (lib/medicao/utm.ts)
utmDaVisita();
// origem da visita (1ª da sessão) para o backend, junto da reserva — nunca às ferramentas (lib/medicao/utm.ts)
registrarOrigem();
// pedido no Rapidex leva a origem da visita (campanha ou "veio do site"), para a compra não chegar lá sem origem
for (const a of document.querySelectorAll('a[href^="https://pederapidex.com/"]')) {
  const ponto = a.getAttribute('data-origem') || a.closest('[data-origem]')?.getAttribute('data-origem');
  a.setAttribute('href', linkDePedido(a.getAttribute('href') || '', ponto));
}

const sheet = /** @type {HTMLDialogElement | null} */ (document.querySelector('dialog.sheet'));
initNavSheet(sheet);
// A ação da página mora no cabeçalho (components/v3/Cabecalho.astro); no celular ela só aparece quando faz falta
// (scripts/v3/acao.js). Não existe botão flutuante na base da tela.
initAcao();
initVideos();

// fio sob o cabeçalho assim que a página rola (a barra é opaca: o conteúdo passa por baixo)
const marco = document.querySelector('[data-cab-marco]');
const cab = document.querySelector('[data-cabecalho]');
if (marco && cab && 'IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => cab.classList.toggle('cab--rolou', !e.isIntersecting)).observe(marco);
}

// Toque num ambiente (“Escolha seu lugar”): avisa o formulário (ilha Preact), mesmo que ele ainda não tenha carregado,
// e rola até a reserva — sem deixar “#reservar” na URL (a âncora velha atrapalhava o F5).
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
