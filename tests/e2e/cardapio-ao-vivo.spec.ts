// /cardapio/ ao vivo (finalização 08/12/2026): a página do build é a base; no navegador, o catálogo da API pública atualiza preço, nome,
// descrição e disponibilidade e esconde o item que saiu, sem deploy. Falha da API = a página do build, intacta. Isolado: a API é
// interceptada (page.route); a base vem de CARDAPIO_FONTE (o mesmo arquivo do build local) ou, sem ele, da resposta da própria API.
import fs from 'node:fs';
import sharp from 'sharp';
import { test, expect, type Page, type Route } from '@playwright/test';

const API = 'https://api.ambarbrunch.com/cardapio';
type Item = { id: string; preco_centavos: number; disponivel?: boolean; nome: string };
type Catalogo = { categorias: { id: string; itens: Item[] }[]; adicionais: { itens: Item[] }[] };

async function base(route: Route): Promise<Catalogo> {
  const f = process.env.CARDAPIO_FONTE;
  if (f && !/^https?:/.test(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  return (await (await route.fetch()).json()) as Catalogo;
}
const linha = (page: Page, id: string) => page.locator(`li[data-item="${id}"]`);

test('preço, indisponibilidade e item que saiu aparecem sem deploy; o PDF do build sai de cena', async ({ page }) => {
  await page.route(API, async (route) => {
    const c = await base(route);
    const todos = [...c.categorias.flatMap((x) => x.itens), ...c.adicionais.flatMap((x) => x.itens)];
    todos.find((i) => i.id === 'cafes.cafe_coado')!.preco_centavos = 1300;
    todos.find((i) => i.id === 'cafes.cappuccino')!.disponivel = false;
    todos.find((i) => i.id === 'extras.chantilly')!.preco_centavos = 500;
    const sucos = c.categorias.find((x) => x.id === 'sucos')!;
    sucos.itens = sucos.itens.filter((i) => i.id !== 'sucos.green');
    await route.fulfill({ json: c, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/cardapio/');
  await expect(page.locator('.carta')).toHaveAttribute('data-ao-vivo', '4');
  await expect(linha(page, 'cafes.cafe_coado').locator('.prato__preco')).toHaveText('R$ 13');
  await expect(linha(page, 'cafes.cappuccino')).toContainText('Indisponível no momento');
  await expect(linha(page, 'sucos.green')).toBeHidden();
  await expect(linha(page, 'extras.chantilly').locator('.precos__valor')).toHaveText('+ R$ 5');
  await expect(page.locator('[data-carta-pdf]')).toHaveCount(0);
  // o modal lê a linha: mostra o preço novo
  await linha(page, 'cafes.cafe_coado').getByRole('button').click();
  await expect(page.locator('[data-modal-preco]')).toHaveText('R$ 13');
});

test('API fora do ar: a página do build fica como está', async ({ page }) => {
  await page.route(API, (route) => route.abort());
  await page.goto('/cardapio/');
  const preco = linha(page, 'cafes.cafe_coado').locator('.prato__preco');
  await expect(preco).toHaveText(/^R\$ \d+/);
  await page.waitForTimeout(500);
  await expect(page.locator('.carta')).not.toHaveAttribute('data-ao-vivo', /.*/);
  await expect(linha(page, 'sucos.green')).toBeVisible();
});

test('resposta pela metade não esconde o cardápio', async ({ page }) => {
  await page.route(API, async (route) => {
    const c = await base(route);
    c.categorias = c.categorias.slice(0, 1);
    c.adicionais = [];
    await route.fulfill({ json: c, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/cardapio/');
  await expect(page.locator('.carta')).toHaveAttribute('data-ao-vivo', '0');
  await expect(linha(page, 'sucos.green')).toBeVisible();
});

// Ponta a ponta local (08/12/2026): CARDAPIO_VIVO é a resposta real do GET /cardapio do backend local depois de a sincronização trazer
// o preço novo da Eyemobile (giardini_back: tests/test_cardapio_comercial.py, AMBAR_E2E_CARDAPIO_SAIDA — Café coado 12 → 6 na loja falsa).
// O site foi construído com o catálogo de antes (R$ 12); sem deploy, a página mostra R$ 6.
test('ponta a ponta: preço da Eyemobile → sincronização → API → página, sem deploy', async ({ page }) => {
  const vivo = process.env.CARDAPIO_VIVO;
  test.skip(!vivo, 'sem CARDAPIO_VIVO (resposta da API do backend local)');
  await page.route(API, (route) => route.fulfill({ body: fs.readFileSync(vivo!, 'utf8'), contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }));
  await page.goto('/cardapio/');
  await expect(linha(page, 'cafes.cafe_coado').locator('.prato__preco')).toHaveText('R$ 6');
  await expect(linha(page, 'cafes.cafe_coado')).toHaveAttribute('data-preco', '600');
});

// 09/12/2026 (pedido do dono): a atualização sem deploy vale também para produto novo aprovado, imagem, categoria, ordem e visibilidade.
// Tudo pela resposta da API (o que o painel grava em PUT /cardapio/catalogo); o HTML do build não muda.
test('produto e categoria novos, ordem, imagem e visibilidade aparecem sem deploy', async ({ page }) => {
  const png = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#c8843a' } }).png().toBuffer();
  await page.route('https://imagens.teste/**', (route) => (route.request().url().endsWith('/quebrada.png')
    ? route.fulfill({ status: 404, body: '' })
    : route.fulfill({ body: png, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } })));
  let ordemCafes: string[] = [];
  let ordemBeber: string[] = [];
  await page.route(API, async (route) => {
    const c = (await base(route)) as unknown as { categorias: { id: string; nome: string; observacao: string | null; ordem: number; itens: (Item & { descricao: string | null; imagem: string | null; imagem_miniatura?: string | null; ordem: number })[] }[]; adicionais: { itens: Item[] }[] };
    const cat = (id: string) => c.categorias.find((x) => x.id === id)!;
    const rolls = cat('cinnamon_rolls');
    rolls.itens.splice(1, 0, { id: 'cinnamon_rolls.sabor_novo', nome: 'Sabor Novo', descricao: 'Recheio aprovado no painel', preco_centavos: 2700, disponivel: true, imagem: null, ordem: 0 });
    rolls.itens.forEach((i, n) => { i.ordem = n + 1; });
    // categoria nova logo depois dos cheesecakes, com imagem do catálogo
    c.categorias.push({ id: 'tortas', nome: 'Tortas', observacao: 'Fatia', ordem: cat('cheesecakes').ordem + 0.5, itens: [
      { id: 'tortas.limao', nome: 'Torta de Limão', descricao: null, preco_centavos: 2200, disponivel: true, imagem: 'https://imagens.teste/torta.png', ordem: 1 },
    ] });
    // ordem: cafés de trás para a frente; sucos antes dos cafés gelados
    const cafes = cat('cafes');
    cafes.itens.reverse().forEach((i, n) => { i.ordem = n + 1; });
    ordemCafes = cafes.itens.map((i) => i.id);
    [cat('sucos').ordem, cat('cafes_gelados').ordem] = [cat('cafes_gelados').ordem, cat('sucos').ordem];
    // imagem em produto sem foto no build; imagem que não carrega volta ao ícone
    cafes.itens.find((i) => i.id === 'cafes.cha_matte')!.imagem = 'https://imagens.teste/cha.png';
    // 0059: foto aprovada da Eyemobile traz miniatura própria (192 px) para a lista; o modal usa a 512
    Object.assign(cafes.itens.find((i) => i.id === 'cafes.cafe_coado')!, { imagem: 'https://imagens.teste/coado/512.webp', imagem_miniatura: 'https://imagens.teste/coado/192.webp' });
    cat('sucos').itens.find((i) => i.id === 'sucos.pink_limonade')!.imagem = 'https://imagens.teste/quebrada.png';
    // visibilidade: categoria inteira fora do catálogo
    cat('outras_bebidas').itens = [];
    c.categorias = c.categorias.filter((x) => x.itens.length);
    ordemBeber = [...c.categorias].sort((a, b) => a.ordem - b.ordem).map((x) => x.id).filter((id) => ['cafes', 'cafes_gelados', 'sucos'].includes(id));
    await route.fulfill({ json: c, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/cardapio/');
  await expect(page.locator('.carta')).toHaveAttribute('data-ao-vivo', /^[1-9]\d*$/);

  // produto novo, no lugar da ordem, com o ícone da categoria, e o modal abre com os dados dele
  const novo = linha(page, 'cinnamon_rolls.sabor_novo');
  await expect(novo.locator('.prato__abrir')).toHaveText('Sabor Novo');
  await expect(novo.locator('.prato__preco')).toHaveText('R$ 27');
  await expect(novo).toContainText('Recheio aprovado no painel');
  await expect(novo.locator('.prato__foto svg')).toHaveCount(1);
  await expect(page.locator('section[data-categoria="cinnamon_rolls"] li[data-item]').nth(1)).toHaveAttribute('data-item', 'cinnamon_rolls.sabor_novo');
  await novo.getByRole('button').click();
  await expect(page.locator('[data-modal-nome]')).toHaveText('Sabor Novo');
  await expect(page.locator('[data-modal-preco]')).toHaveText('R$ 27');
  await page.locator('[data-modal-fechar]').click();

  // categoria nova: seção depois dos cheesecakes, etiqueta na navegação, imagem do catálogo na linha e no modal
  const tortas = page.locator('section[data-categoria="tortas"]');
  await expect(tortas.getByRole('heading', { level: 2 })).toHaveText('Tortas');
  await expect(tortas).toContainText('Fatia');
  expect(await page.locator('section[data-categoria="cheesecakes"] + section').getAttribute('data-categoria')).toBe('tortas');
  await expect(page.locator('[data-carta-nav] a', { hasText: 'Tortas' })).toHaveAttribute('href', '#tortas');
  const torta = linha(page, 'tortas.limao');
  await expect(torta.locator('.prato__foto img')).toHaveAttribute('src', 'https://imagens.teste/torta.png');
  await expect.poll(() => torta.locator('.prato__foto img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(300);
  await torta.getByRole('button').click();
  await expect(page.locator('[data-modal-foto] img')).toHaveAttribute('src', 'https://imagens.teste/torta.png');
  await page.locator('[data-modal-fechar]').click();

  // ordem dos produtos e das categorias
  expect(await page.locator('section[data-categoria="cafes"] li[data-item]').evaluateAll((ls) => ls.map((l) => (l as HTMLElement).dataset.item))).toEqual(ordemCafes);
  const beber = await page.locator('[data-grupo="beber"] > section[data-categoria]:not([hidden])').evaluateAll((ss) => ss.map((s) => (s as HTMLElement).dataset.categoria));
  expect(beber.filter((id) => ordemBeber.includes(id!))).toEqual(ordemBeber);
  const etiquetas = await page.locator('[data-carta-nav] li:not([hidden]) a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).hash.slice(1)));
  const secoes = await page.locator('[data-carta-secao]:not([hidden])').evaluateAll((ss) => ss.map((s) => s.id));
  expect(etiquetas).toEqual(secoes);

  // imagem em produto sem foto no build; a que não carrega volta ao ícone
  await expect(linha(page, 'cafes.cha_matte').locator('.prato__foto img')).toHaveAttribute('src', 'https://imagens.teste/cha.png');
  await expect(linha(page, 'cafes.cha_matte')).not.toHaveAttribute('data-sem-foto', /.*/);
  const coado = linha(page, 'cafes.cafe_coado');
  await expect(coado.locator('.prato__foto img')).toHaveAttribute('src', 'https://imagens.teste/coado/192.webp');
  await coado.scrollIntoViewIfNeeded();
  await coado.getByRole('button').click();
  await expect(page.locator('[data-modal-foto] img')).toHaveAttribute('src', 'https://imagens.teste/coado/512.webp');
  await page.locator('[data-modal-fechar]').click();
  const limonada = linha(page, 'sucos.pink_limonade');
  await limonada.scrollIntoViewIfNeeded();
  await expect(limonada.locator('.prato__foto svg')).toHaveCount(1);
  await expect(limonada).toHaveAttribute('data-sem-foto', '');

  // categoria sem produto visível some, com a etiqueta; o PDF do build sai de cena
  await expect(page.locator('section[data-categoria="outras_bebidas"]')).toBeHidden();
  await expect(page.locator('[data-carta-nav] a[href="#outras-bebidas"]')).toBeHidden();
  await expect(page.locator('[data-carta-pdf]')).toHaveCount(0);
});

test('imagem que não é https não entra (nada de data:, javascript: ou http)', async ({ page }) => {
  await page.route(API, async (route) => {
    const c = (await base(route)) as unknown as { categorias: { id: string; itens: (Item & { imagem?: string | null })[] }[] };
    const cafes = c.categorias.find((x) => x.id === 'cafes')!;
    cafes.itens.find((i) => i.id === 'cafes.cha_matte')!.imagem = 'javascript:alert(1)';
    cafes.itens.find((i) => i.id === 'cafes.cafe_com_leite')!.imagem = 'http://imagens.teste/a.png';
    await route.fulfill({ json: c, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/cardapio/');
  await expect(page.locator('.carta')).toHaveAttribute('data-ao-vivo', /\d+/);
  for (const id of ['cafes.cha_matte', 'cafes.cafe_com_leite']) {
    await expect(linha(page, id).locator('.prato__foto img'), id).toHaveCount(0);
    await expect(linha(page, id)).toHaveAttribute('data-sem-foto', '');
  }
});
