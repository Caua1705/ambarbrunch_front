// @ts-check
// V3 · ação da página no cabeçalho (components/v3/Cabecalho.astro) — a ÚNICA ação persistente do site.
// Não existe botão flutuante na base da tela: nada cobre texto, preço, controle de vídeo ou rodapé (avaliação R1-02).
//   Desktop (≥ 960 px): sempre à vista.
//   Celular e tablet: só quando faz falta —
//     · nunca junto de um botão com o MESMO destino que esteja na tela (um destino, um botão por tela): o botão da
//       capa, o da chamada final, os cartões que levam ao mesmo lugar;
//     · nunca com o formulário de reserva na tela, nem com o teclado aberto.
//   Quem decide é a posição dos elementos (IntersectionObserver), nunca um valor fixo de rolagem. Sem JavaScript, a
//   ação do cabeçalho fica oculta no celular (a capa, o menu e o fim da página já a oferecem).

const DIGITANDO = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]), textarea, select';

/** Destino de um link, sem o que varia de um botão para outro (utm_*, texto da mensagem). @param {Element} a */
function destino(a) {
  const wa = a.getAttribute('data-wa');
  if (wa) return `wa:${wa}`;
  const href = a.getAttribute('href') || '';
  try {
    const u = new URL(href, location.href);
    return u.origin === location.origin ? u.pathname + u.hash : u.origin + u.pathname;
  } catch { return href; }
}

export function initAcao() {
  const acao = /** @type {HTMLAnchorElement | null} */ (document.querySelector('[data-acao-pagina]'));
  if (!acao || !('IntersectionObserver' in window)) return;
  const desktop = matchMedia('(min-width: 960px)');
  const alvo = destino(acao);
  const reserva = document.querySelector('[data-reserva]');
  const s = { iguais: new Set(), reserva: false, digitando: false };

  const atualizar = () => {
    const mostrar = desktop.matches || (!s.iguais.size && !s.reserva && !s.digitando);
    acao.classList.toggle('is-visible', mostrar);
    if (mostrar) { acao.removeAttribute('aria-hidden'); acao.removeAttribute('tabindex'); }
    else { acao.setAttribute('aria-hidden', 'true'); acao.tabIndex = -1; }
  };

  // Botões da página com o mesmo destino (e o botão principal da capa, sempre). “Na tela” = qualquer parte do botão à
  // vista abaixo do cabeçalho: enquanto sobra um pedaço dele na tela, a ação do cabeçalho não entra — nunca dois
  // botões iguais ao mesmo tempo (avaliação R1-04).
  const cab = /** @type {HTMLElement | null} */ (acao.closest('.cab'));
  const iguais = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting) s.iguais.add(e.target); else s.iguais.delete(e.target); });
    atualizar();
  }, { rootMargin: `-${cab?.offsetHeight ?? 64}px 0px 0px 0px`, threshold: 0 });
  let observados = 0;
  for (const a of document.querySelectorAll('main a[href], footer a[href]')) {
    if (a.hasAttribute('data-cta-trigger') || destino(a) === alvo) { iguais.observe(a); observados++; }
  }
  // A reserva é mais alta que a tela: conta como “na tela” quando ocupa ao menos 30% da altura visível (ou 240 px).
  if (reserva) new IntersectionObserver(([e]) => {
    s.reserva = e.intersectionRect.height >= Math.min(240, window.innerHeight * 0.3);
    atualizar();
  }, { threshold: [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 0.75, 1] }).observe(reserva);

  // Teclado virtual aberto: a tela encolhe e o cabeçalho fica só com a marca e o menu.
  document.addEventListener('focusin', (ev) => { if (/** @type {Element} */ (ev.target).matches?.(DIGITANDO)) { s.digitando = true; atualizar(); } });
  document.addEventListener('focusout', (ev) => { if (/** @type {Element} */ (ev.target).matches?.(DIGITANDO)) { s.digitando = false; atualizar(); } });
  desktop.addEventListener('change', atualizar);
  // Os observadores respondem no próximo quadro e decidem; até lá a ação segue oculta no celular (a CSS já a esconde),
  // para não piscar sobre a capa. Página sem nenhum botão igual: decide já.
  if (!observados && !reserva) atualizar();
}
