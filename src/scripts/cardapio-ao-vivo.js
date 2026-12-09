// @ts-check
// Âmbar Brunch — /cardapio/ ao vivo (finalização 08/12/2026). O HTML sai com o catálogo do build (SEO, sem JS, e a última versão
// boa se a API cair). No navegador, a página lê o catálogo da API pública (o mesmo do build) e aplica o que mudou desde o build:
// preço (o da Eyemobile, levado pela sincronização do backend), nome, descrição, disponível/indisponível e item que saiu (oculto).
// Item NOVO aparece no próximo build (o HTML dele — foto, ícone, lugar na página — vem de lá). Mudou algo: o botão do PDF some,
// porque o PDF publicado era o do catálogo do build (site e PDF nunca com preços diferentes).
// Qualquer falha (sem rede, sem CORS, formato inesperado, resposta muito menor que a página) mantém a página do build.
import { formatarPreco, temCentavos } from '../lib/cardapio/preco';

/** @typedef {{ nome: string, descricao: string | null, preco_centavos: number, disponivel: boolean }} ItemVivo */

/** @param {unknown} json @returns {Map<string, ItemVivo> | null} */
export function itensDe(json) {
  const raiz = /** @type {any} */ (json);
  if (!raiz || !Array.isArray(raiz.categorias)) return null;
  /** @type {Map<string, ItemVivo>} */
  const mapa = new Map();
  const ler = (/** @type {any} */ i) => {
    if (!i || typeof i.id !== 'string' || typeof i.nome !== 'string' || !i.nome.trim() || i.nome.length > 80) return false;
    if (!Number.isInteger(i.preco_centavos) || i.preco_centavos <= 0) return false;
    mapa.set(i.id, { nome: i.nome.trim(), descricao: typeof i.descricao === 'string' && i.descricao.trim() ? i.descricao.trim() : null,
      preco_centavos: i.preco_centavos, disponivel: i.disponivel !== false });
    return true;
  };
  for (const c of raiz.categorias) if (!Array.isArray(c?.itens) || !c.itens.every(ler)) return null;
  for (const g of Array.isArray(raiz.adicionais) ? raiz.adicionais : []) if (!Array.isArray(g?.itens) || !g.itens.every(ler)) return null;
  return mapa.size ? mapa : null;
}

/** Aplica o catálogo vivo na página. Devolve quantas linhas mudaram (0 = a página já estava igual). @param {HTMLElement} carta @param {Map<string, ItemVivo>} vivos */
export function aplicar(carta, vivos) {
  const linhas = /** @type {HTMLElement[]} */ ([...carta.querySelectorAll('li[data-item]')]);
  // resposta parcial (menos da metade do que a página tem): não esconde nada
  if (linhas.filter((l) => vivos.has(l.dataset.item ?? '')).length < linhas.length / 2) return 0;
  let mudou = 0;
  for (const lista of new Set(linhas.map((l) => l.parentElement))) {
    if (!lista) continue;
    const doGrupo = linhas.filter((l) => l.parentElement === lista);
    const centavos = temCentavos(doGrupo.map((l) => vivos.get(l.dataset.item ?? '')).filter((x) => !!x).map((x) => /** @type {ItemVivo} */ (x)));
    for (const linha of doGrupo) {
      const vivo = vivos.get(linha.dataset.item ?? '');
      if (!vivo) {
        if (!linha.hidden) { linha.hidden = true; mudou++; }
        continue;
      }
      const adicional = !linha.classList.contains('prato');
      const preco = linha.querySelector(adicional ? '.precos__valor' : '.prato__preco');
      const texto = `${adicional ? '+ ' : ''}${formatarPreco(vivo.preco_centavos, centavos)}`;
      const nome = linha.querySelector(adicional ? '.precos__nome' : '.prato__abrir');
      let alterou = false;
      if (preco && preco.textContent?.trim() !== texto) { preco.textContent = texto; alterou = true; }
      if (String(vivo.preco_centavos) !== linha.dataset.preco) { linha.dataset.preco = String(vivo.preco_centavos); alterou = true; }
      if (nome && nome.textContent?.trim() !== vivo.nome) { nome.textContent = vivo.nome; alterou = true; }
      if (!adicional) {
        const bloco = linha.querySelector('.prato__texto');
        let desc = /** @type {HTMLElement | null} */ (bloco?.querySelector('p:not([data-indisponivel])') ?? null);
        if (vivo.descricao && !desc && bloco) { desc = document.createElement('p'); bloco.append(desc); }
        if (desc && (desc.textContent ?? '') !== (vivo.descricao ?? '')) { desc.textContent = vivo.descricao ?? ''; desc.hidden = !vivo.descricao; alterou = true; }
      }
      const marca = linha.querySelector('[data-indisponivel]');
      if (!vivo.disponivel && !marca) {
        const aviso = document.createElement(adicional ? 'span' : 'p');
        aviso.dataset.indisponivel = '';
        aviso.className = 'prato__indisponivel';
        aviso.textContent = 'Indisponível no momento';
        (linha.querySelector(adicional ? '.precos__nome' : '.prato__texto') ?? linha).append(aviso);
        linha.classList.add('item--indisponivel');
        alterou = true;
      } else if (vivo.disponivel && marca) {
        marca.remove();
        linha.classList.remove('item--indisponivel');
        alterou = true;
      }
      if (linha.hidden) { linha.hidden = false; alterou = true; }
      if (alterou) mudou++;
    }
  }
  if (mudou) carta.querySelectorAll('[data-carta-pdf]').forEach((pdf) => /** @type {HTMLElement} */ (pdf).remove());
  return mudou;
}

/** @param {HTMLElement | null} carta */
export function initCardapioAoVivo(carta) {
  const fonte = carta?.dataset.fonte;
  if (!carta || !fonte || typeof fetch !== 'function') return;
  (async () => {
    try {
      const ctrl = new AbortController();
      const limite = window.setTimeout(() => ctrl.abort(), 6000);
      const r = await fetch(fonte, { headers: { accept: 'application/json' }, signal: ctrl.signal, credentials: 'omit' });
      window.clearTimeout(limite);
      if (!r.ok) return;
      const vivos = itensDe(await r.json());
      if (!vivos) return;
      carta.dataset.aoVivo = String(aplicar(carta, vivos));
    } catch { /* fica a página do build */ }
  })();
}
