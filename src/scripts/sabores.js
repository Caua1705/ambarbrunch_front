// @ts-check
// Âmbar Brunch — “sabores do momento” (Direto da fornada): os sabores de cinnamon roll do catálogo oficial.
// O HTML já vem com os sabores do build; quando a seção chega perto da tela (~1 tela antes), a lista é lida de novo da
// API pública do cardápio e, se mudou, é trocada — trocar os sabores no backend aparece no site sem novo deploy.
// Uma leitura por visita, com tempo-limite; qualquer falha (sem rede, outro domínio sem CORS, formato inesperado) mantém
// a lista do build. Só nomes: nada de preço aqui (preço mora em /cardapio/, que é o mesmo catálogo).

const MAX_SABORES = 12;

/** @param {unknown} json @returns {string[] | null} */
function saboresDe(json) {
  const cats = /** @type {any} */ (json)?.categorias;
  if (!Array.isArray(cats)) return null;
  const rolls = cats.find((c) => c && c.id === 'cinnamon_rolls');
  if (!rolls || !Array.isArray(rolls.itens)) return null;
  const nomes = [...rolls.itens]
    .filter((i) => i && typeof i.nome === 'string' && i.nome.trim() && i.nome.length <= 60)
    .sort((a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0))
    .map((i) => i.nome.trim());
  return nomes.length && nomes.length <= MAX_SABORES ? nomes : null;
}

/** @param {HTMLElement | null} raiz */
export function initSabores(raiz) {
  const lista = raiz?.querySelector('[data-sabores-lista]');
  const fonte = raiz?.dataset.fonte;
  if (!raiz || !lista || !fonte || !('IntersectionObserver' in window) || typeof fetch !== 'function') return;
  const atualizar = async () => {
    try {
      const ctrl = new AbortController();
      const limite = window.setTimeout(() => ctrl.abort(), 5000);
      const r = await fetch(fonte, { headers: { accept: 'application/json' }, signal: ctrl.signal, credentials: 'omit' });
      window.clearTimeout(limite);
      if (!r.ok) return;
      const nomes = saboresDe(await r.json());
      if (!nomes) return;
      const atuais = [...lista.children].map((li) => li.textContent?.trim());
      if (nomes.join('|') === atuais.join('|')) return;
      lista.replaceChildren(...nomes.map((n) => { const li = document.createElement('li'); li.textContent = n; return li; }));
    } catch { /* fica a lista do build */ }
  };
  const perto = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    perto.disconnect();
    atualizar();
  }, { rootMargin: '100% 0px' });
  perto.observe(raiz);
}
