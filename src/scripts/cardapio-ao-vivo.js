// @ts-check
// Âmbar Brunch — /cardapio/ ao vivo (finalização 08/12/2026; ampliado em 09/12). O HTML sai com o catálogo do build (SEO, sem JS, e a última
// versão boa se a API cair). No navegador, a página lê o catálogo da API pública (o mesmo do build) e aplica o que mudou desde o build, sem deploy:
//   • preço (o da Eyemobile, levado pela sincronização do backend), nome, descrição, disponível/indisponível;
//   • produto NOVO aprovado no catálogo: linha nova, com o ícone da categoria (ou a imagem do catálogo), no lugar da ordem;
//   • categoria NOVA: seção e etiqueta na navegação, no grupo da categoria anterior na ordem do catálogo, com a apresentação neutra;
//   • ordem dos produtos em cada categoria e das categorias em cada grupo (a do catálogo);
//   • imagem: `imagem` do catálogo (só https) troca a miniatura e a do modal; sem imagem no catálogo fica a foto do build; imagem que não
//     carrega volta ao ícone;
//   • visibilidade: item que saiu do catálogo fica oculto; categoria sem nenhum item visível some, com a etiqueta.
// Mudou algo: o botão do PDF some, porque o PDF publicado era o do catálogo do build (site e PDF nunca com preços diferentes).
// Qualquer falha (sem rede, sem CORS, formato inesperado, resposta muito menor que a página) mantém a página do build.
// Nada vem como HTML: texto por textContent, imagem por src — o catálogo nunca injeta marcação.
import { formatarPreco, temCentavos } from '../lib/cardapio/preco';

/** @typedef {{ id: string, nome: string, descricao: string | null, preco_centavos: number, disponivel: boolean, imagem: string | null, miniatura: string | null, ordem: number }} ItemVivo */
/** @typedef {{ id: string, nome: string, observacao: string | null, ordem: number, itens: ItemVivo[] }} CategoriaViva */
/** @typedef {{ itens: Map<string, ItemVivo>, categorias: CategoriaViva[] }} CatalogoVivo */

const ID_CATEGORIA = /^[a-z0-9_]{1,40}$/;
const ID_ITEM = /^[a-z0-9_]{1,40}\.[a-z0-9_]{1,80}$/;
/** teto de produtos novos de uma vez: resposta estranha não enche a página */
const MAX_NOVOS = 120;

/** Só endereço https (nada de data:, javascript: ou http). @param {unknown} valor @returns {string | null} */
export function imagemSegura(valor) {
  if (typeof valor !== 'string' || !valor || valor.length > 300) return null;
  try {
    const u = new URL(valor);
    return u.protocol === 'https:' ? u.href : null;
  } catch { return null; }
}

/** @param {unknown} v @param {number} max */
const texto = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** O catálogo da API, validado. Qualquer item fora do contrato invalida a resposta inteira. @param {unknown} json @returns {CatalogoVivo | null} */
export function catalogoDe(json) {
  const raiz = /** @type {any} */ (json);
  if (!raiz || !Array.isArray(raiz.categorias)) return null;
  /** @type {Map<string, ItemVivo>} */
  const itens = new Map();
  /** @returns {ItemVivo | null} */
  const ler = (/** @type {any} */ i, /** @type {number} */ n) => {
    if (!i || typeof i.id !== 'string' || !ID_ITEM.test(i.id) || typeof i.nome !== 'string' || !i.nome.trim() || i.nome.length > 80) return null;
    if (!Number.isInteger(i.preco_centavos) || i.preco_centavos <= 0) return null;
    const vivo = { id: i.id, nome: i.nome.trim(), descricao: texto(i.descricao, 400), preco_centavos: i.preco_centavos,
      disponivel: i.disponivel !== false, imagem: imagemSegura(i.imagem), miniatura: imagemSegura(i.imagem_miniatura), ordem: Number.isFinite(i.ordem) ? i.ordem : n };
    itens.set(i.id, vivo);
    return vivo;
  };
  /** @type {CategoriaViva[]} */
  const categorias = [];
  for (const [n, c] of raiz.categorias.entries()) {
    if (!c || typeof c.id !== 'string' || !ID_CATEGORIA.test(c.id) || !Array.isArray(c.itens)) return null;
    const lidos = c.itens.map(ler);
    if (lidos.some((/** @type {ItemVivo | null} */ x) => !x)) return null;
    categorias.push({ id: c.id, nome: texto(c.nome, 60) ?? c.id, observacao: texto(c.observacao, 200),
      ordem: Number.isFinite(c.ordem) ? c.ordem : n + 1,
      itens: /** @type {ItemVivo[]} */ (lidos).sort((a, b) => a.ordem - b.ordem) });
  }
  for (const g of Array.isArray(raiz.adicionais) ? raiz.adicionais : []) {
    if (!Array.isArray(g?.itens) || !g.itens.every((/** @type {any} */ i, /** @type {number} */ n) => ler(i, n))) return null;
  }
  if (!itens.size) return null;
  categorias.sort((a, b) => a.ordem - b.ordem);
  return { itens, categorias };
}

/** Compatível com a versão de 08/12: só o mapa de itens. @param {unknown} json @returns {Map<string, ItemVivo> | null} */
export function itensDe(json) {
  return catalogoDe(json)?.itens ?? null;
}

/** @param {Element} raiz @param {string} seletor @returns {DocumentFragment | null} */
const modelo = (raiz, seletor) => {
  const t = /** @type {HTMLTemplateElement | null} */ (raiz.querySelector(seletor));
  return t ? /** @type {DocumentFragment} */ (document.importNode(t.content, true)) : null;
};

/** ícone da categoria (o mesmo do build) na miniatura da linha @param {HTMLElement} linha */
const mostrarIcone = (linha) => {
  const secao = linha.closest('section');
  const icone = secao && modelo(secao, ':scope > template[data-modelo-icone]');
  const caixa = linha.querySelector('.prato__foto');
  if (caixa && icone) caixa.replaceChildren(icone);
  linha.setAttribute('data-sem-foto', '');
  linha.querySelector(':scope > template')?.remove();
};

/** imagem do catálogo na miniatura e no modal (cardapio-modal.js lê o <template> da linha) @param {HTMLElement} linha @param {ItemVivo} vivo */
const mostrarImagem = (linha, vivo) => {
  const caixa = linha.querySelector('.prato__foto');
  const endereco = vivo.imagem;
  if (!caixa || !endereco) return;
  const mini = document.createElement('img');
  // 0059: a foto aprovada da Eyemobile tem miniatura própria (192 px); as outras usam a mesma
  Object.assign(mini, { src: vivo.miniatura ?? endereco, alt: vivo.nome, width: 64, height: 64, loading: 'lazy', decoding: 'async' });
  mini.addEventListener('error', () => {
    if (linha.dataset.imagem !== endereco) return;
    delete linha.dataset.imagem;
    linha.dataset.imagemFalhou = endereco;   // não tenta de novo nesta visita
    mostrarIcone(linha);
  }, { once: true });
  caixa.replaceChildren(mini);
  linha.removeAttribute('data-sem-foto');
  linha.dataset.imagem = endereco;
  linha.querySelector(':scope > template')?.remove();
  const molde = document.createElement('template');
  const quadro = document.createElement('div');
  quadro.className = 'produto-modal__quadro';
  quadro.dataset.ajustar = '';   // proporção real ao carregar (cardapio-modal.js)
  quadro.style.setProperty('--natural', '480px');
  quadro.style.setProperty('--proporcao', '1/1');
  const grande = document.createElement('img');
  Object.assign(grande, { src: endereco, alt: vivo.nome });
  quadro.append(grande);
  molde.content.append(quadro);
  linha.append(molde);
};

/** etiqueta da navegação de uma seção @param {HTMLElement} carta @param {string} ancora */
const etiqueta = (carta, ancora) => /** @type {HTMLElement | null} */ (carta.querySelector(`[data-carta-nav] a[href="#${CSS.escape(ancora)}"]`)?.closest('li') ?? null);

/** Seções e linhas que o catálogo tem e a página não. Só cria o esqueleto: nome, preço e descrição vêm do mesmo passo que atualiza as linhas.
 * @param {HTMLElement} carta @param {CategoriaViva[]} categorias */
function incluir(carta, categorias) {
  let novos = 0;
  /** @type {HTMLElement | null} */
  let anterior = null;
  for (const c of categorias) {
    let secao = /** @type {HTMLElement | null} */ (carta.querySelector(`section[data-categoria="${c.id}"]`));
    if (!secao) {
      const nova = /** @type {HTMLElement | null} */ (modelo(carta, 'template[data-modelo-categoria]')?.firstElementChild ?? null);
      const grupo = anterior?.parentElement ?? carta.querySelector('[data-grupo]');
      if (!nova || !grupo) continue;
      let ancora = c.id.replace(/_/g, '-');
      if (document.getElementById(ancora)) ancora = `categoria-${ancora}`;
      nova.id = ancora;
      nova.dataset.categoria = c.id;
      nova.setAttribute('aria-labelledby', `titulo-${ancora}`);
      const h2 = /** @type {HTMLElement} */ (nova.querySelector('h2'));
      h2.id = `titulo-${ancora}`;
      h2.textContent = c.nome;
      if (c.observacao) {
        const p = document.createElement('p');
        p.textContent = c.observacao;
        h2.after(p);
      }
      const primeira = grupo.querySelector(':scope > section[data-categoria]');
      if (anterior) anterior.after(nova);
      else if (primeira) primeira.before(nova);
      else grupo.append(nova);
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `#${ancora}`;
      a.textContent = c.nome;
      li.append(a);
      const depois = anterior && etiqueta(carta, anterior.id);
      if (depois) depois.after(li);
      else carta.querySelector('[data-carta-nav] ul')?.prepend(li);
      secao = nova;
    }
    const lista = secao.querySelector('ul.pratos');
    for (const item of c.itens) {
      if (!lista || novos >= MAX_NOVOS || carta.querySelector(`li[data-item="${item.id}"]`)) continue;
      const linha = /** @type {HTMLElement | null} */ (modelo(carta, 'template[data-modelo-prato]')?.firstElementChild ?? null);
      if (!linha) continue;
      linha.dataset.item = item.id;
      lista.append(linha);
      mostrarIcone(linha);
      novos++;
    }
    anterior = secao;
  }
}

/** Ordem do catálogo: produtos dentro de cada categoria, categorias dentro de cada grupo, etiquetas na mesma ordem da página.
 * Devolve quantas listas mudaram de ordem. @param {HTMLElement} carta @param {CategoriaViva[]} categorias */
function ordenar(carta, categorias) {
  let mudou = 0;
  const posicao = new Map(categorias.map((c, n) => [c.id, n]));
  /** @param {Element[]} atuais @param {Element[]} desejada */
  const diferente = (atuais, desejada) => atuais.some((e, n) => e !== desejada[n]);
  for (const c of categorias) {
    const lista = carta.querySelector(`section[data-categoria="${c.id}"] ul.pratos`);
    if (!lista) continue;
    const ordem = new Map(c.itens.map((i, n) => [i.id, n]));
    // só os que o catálogo tem decidem a ordem; o que saiu (oculto) não conta como mudança
    const atuais = /** @type {HTMLElement[]} */ ([...lista.children]).filter((e) => ordem.has(e.dataset.item ?? ''));
    const lugar = (/** @type {HTMLElement} */ e) => /** @type {number} */ (ordem.get(e.dataset.item ?? ''));
    const desejada = [...atuais].sort((a, b) => lugar(a) - lugar(b));
    if (diferente(atuais, desejada)) { lista.prepend(...desejada); mudou++; }
  }
  for (const grupo of carta.querySelectorAll('[data-grupo]')) {
    const todas = /** @type {HTMLElement[]} */ ([...grupo.querySelectorAll(':scope > section[data-categoria]')]);
    const atuais = todas.filter((s) => posicao.has(s.dataset.categoria ?? ''));
    const lugar = (/** @type {HTMLElement} */ s) => /** @type {number} */ (posicao.get(s.dataset.categoria ?? ''));
    const desejada = [...atuais].sort((a, b) => lugar(a) - lugar(b));
    if (!diferente(atuais, desejada)) continue;
    const fim = todas.at(-1)?.nextElementSibling ?? null;
    for (const s of desejada) grupo.insertBefore(s, fim);
    mudou++;
  }
  const nav = carta.querySelector('[data-carta-nav] ul');
  if (nav) {
    const atuais = [...nav.children];
    const desejada = /** @type {Element[]} */ ([...carta.querySelectorAll('[data-carta-secao]')].map((s) => etiqueta(carta, s.id)).filter((x) => !!x));
    if (desejada.length === atuais.length && diferente(atuais, desejada)) nav.append(...desejada);
  }
  return mudou;
}

/** Aplica o catálogo vivo na página. Devolve quantas linhas e listas mudaram (0 = a página já estava igual).
 * Aceita o mapa de itens (versão de 08/12: só atualiza linhas existentes) ou o catálogo completo.
 * @param {HTMLElement} carta @param {Map<string, ItemVivo> | CatalogoVivo} catalogo */
export function aplicar(carta, catalogo) {
  const vivos = catalogo instanceof Map ? catalogo : catalogo.itens;
  const categorias = catalogo instanceof Map ? null : catalogo.categorias;
  const daPagina = /** @type {HTMLElement[]} */ ([...carta.querySelectorAll('li[data-item]')]);
  // resposta parcial (menos da metade do que a página tem): não esconde nem acrescenta nada
  if (daPagina.filter((l) => vivos.has(l.dataset.item ?? '')).length < daPagina.length / 2) return 0;
  if (categorias) incluir(carta, categorias);
  const linhas = /** @type {HTMLElement[]} */ ([...carta.querySelectorAll('li[data-item]')]);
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
      const valor = `${adicional ? '+ ' : ''}${formatarPreco(vivo.preco_centavos, centavos)}`;
      const nome = linha.querySelector(adicional ? '.precos__nome' : '.prato__abrir');
      let alterou = false;
      if (preco && preco.textContent?.trim() !== valor) { preco.textContent = valor; alterou = true; }
      if (String(vivo.preco_centavos) !== linha.dataset.preco) { linha.dataset.preco = String(vivo.preco_centavos); alterou = true; }
      if (nome && nome.textContent?.trim() !== vivo.nome) { nome.textContent = vivo.nome; alterou = true; }
      if (!adicional) {
        const bloco = linha.querySelector('.prato__texto');
        let desc = /** @type {HTMLElement | null} */ (bloco?.querySelector('p:not([data-indisponivel])') ?? null);
        if (vivo.descricao && !desc && bloco) { desc = document.createElement('p'); bloco.append(desc); }
        if (desc && (desc.textContent ?? '') !== (vivo.descricao ?? '')) { desc.textContent = vivo.descricao ?? ''; desc.hidden = !vivo.descricao; alterou = true; }
        if (vivo.imagem && linha.dataset.imagem !== vivo.imagem && linha.dataset.imagemFalhou !== vivo.imagem) { mostrarImagem(linha, vivo); alterou = true; }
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
  if (categorias) mudou += ordenar(carta, categorias);
  // categoria sem nenhum produto visível some, com a etiqueta (e volta quando houver)
  for (const secao of /** @type {NodeListOf<HTMLElement>} */ (carta.querySelectorAll('section[data-categoria]'))) {
    const vazia = !secao.querySelector('li[data-item]:not([hidden])');
    if (secao.hidden !== vazia) {
      secao.hidden = vazia;
      const li = etiqueta(carta, secao.id);
      if (li) li.hidden = vazia;
      mudou++;
    }
  }
  if (mudou) {
    carta.querySelectorAll('[data-carta-pdf]').forEach((pdf) => /** @type {HTMLElement} */ (pdf).remove());
    carta.dispatchEvent(new CustomEvent('cardapio:atualizado'));   // a navegação relê seções e etiquetas
  }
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
      const vivo = catalogoDe(await r.json());
      if (!vivo) return;
      carta.dataset.aoVivo = String(aplicar(carta, vivo));
    } catch { /* fica a página do build */ }
  })();
}
