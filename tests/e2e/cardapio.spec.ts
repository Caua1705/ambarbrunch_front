// /cardapio/: o cardápio completo vem do catálogo oficial (o mesmo do build) e é igual na página, na home e no PDF.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createHash } from 'node:crypto';
import manifesto from '../../src/data/cardapio-pdf.json' with { type: 'json' };
import { validarCatalogo, formatarPreco, temCentavos, assinaturaCatalogo } from '../../src/lib/cardapio/contrato';
import { lerFonte } from '../../src/lib/cardapio/fonte';
import { FOTOS_PRODUTO } from '../../src/data/cardapio';

const carregar = async () => validarCatalogo(await lerFonte());
// o mesmo critério de lib/cardapio/catalogo.ts (pdfConfere), sem importar o módulo do build
const pdfConfere = (c: Awaited<ReturnType<typeof carregar>>) => assinaturaCatalogo(c) === manifesto.assinatura;
// Preço vem do catálogo vigente (a Eyemobile muda o preço sem deploy): nenhum teste fixa preço de produção.
const precoDe = (catalogo: Awaited<ReturnType<typeof carregar>>, id: string) =>
  catalogo.categorias.flatMap((c) => c.itens).find((i) => i.id === id)?.preco_centavos;

test('todos os produtos e adicionais, com nome, descrição e preço do catálogo, sem repetir', async ({ page }) => {
  const catalogo = await carregar();
  await page.goto('/cardapio/');
  const ids = await page.locator('main [data-item]').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.item));
  expect(new Set(ids).size).toBe(ids.length);
  const esperados = [...catalogo.categorias.flatMap((c) => c.itens), ...catalogo.adicionais.flatMap((g) => g.itens)];
  expect(ids.length).toBe(esperados.length);
  for (const c of catalogo.categorias) {
    const centavos = temCentavos(c.itens);
    for (const i of c.itens) {
      const linha = page.locator(`main [data-item="${i.id}"]`);
      await expect(linha).toHaveAttribute('data-preco', String(i.preco_centavos));
      await expect(linha).toContainText(i.nome);
      await expect(linha).toContainText(formatarPreco(i.preco_centavos, centavos));
      if (i.descricao) await expect(linha).toContainText(i.descricao);
    }
  }
  for (const g of catalogo.adicionais) {
    await expect(page.getByRole('complementary', { name: g.nome })).toBeVisible();
    for (const i of g.itens) await expect(page.locator(`main [data-item="${i.id}"]`)).toContainText(`+ ${formatarPreco(i.preco_centavos)}`);
  }
});

test('Café coado e Coado na mesa: dois produtos, cada um com o seu preço do catálogo', async ({ page }) => {
  const catalogo = await carregar();
  await page.goto('/cardapio/');
  for (const id of ['cafes.cafe_coado', 'cafes.coado_na_mesa']) {
    const preco = precoDe(catalogo, id);
    expect(preco, id).toBeGreaterThan(0);
    await expect(page.locator(`[data-item="${id}"]`)).toHaveAttribute('data-preco', String(preco));
  }
});

test('Cinnamon Rolls: os sabores cadastrados hoje na Eyemobile e a box, sem os rotativos antigos e separados dos Cheesecakes', async ({ page }) => {
  const catalogo = await carregar();
  await page.goto('/cardapio/');
  const rolls = page.locator('#' + (await page.locator('[data-item="cinnamon_rolls.tradicional"]').evaluate((e) => e.closest('section')!.id)));
  await expect(rolls.locator('[data-item]')).toHaveCount(5);
  // ids permanentes (o histórico de vendas e fotos depende deles); preço = o do catálogo vigente
  for (const id of ['tradicional', 'red_velvet', 'caramelo_salgado', 'pistache_geleia_frutas_vermelhas', 'box_4_sabores']) {
    const preco = precoDe(catalogo, `cinnamon_rolls.${id}`);
    expect(preco, id).toBeGreaterThan(0);
    await expect(rolls.locator(`[data-item="cinnamon_rolls.${id}"]`)).toHaveAttribute('data-preco', String(preco));
  }
  await expect(page.locator('main')).not.toContainText(/S.mores/i);
  for (const saiu of ['mood_cheesecake', 'kinder_bueno', 'biscoff']) await expect(page.locator(`[data-item="cinnamon_rolls.${saiu}"]`)).toHaveCount(0);
  await expect(page.locator('[data-item="cheesecakes.biscoff"]')).toHaveAttribute('data-preco', String(precoDe(catalogo, 'cheesecakes.biscoff')));
  await expect(page.locator('[data-item^="cheesecakes."]')).toHaveCount(8);
});

test('um único botão Abrir o PDF, abaixo da última categoria, levando ao PDF oficial', async ({ page, request }) => {
  const catalogo = await carregar();
  await page.goto('/cardapio/');
  const abrir = page.getByRole('link', { name: 'Abrir o PDF' });
  const pdf = await (await request.get('/cardapio/cardapio-ambar.pdf')).body();
  // o arquivo publicado fica preservado mesmo desatualizado; o botão só aparece quando o PDF é deste
  // catálogo (o PDF novo depende da aprovação do dono: npm run cardapio:pdf)
  // PDF entregue pelo dono (npm run cardapio:assinar) traz o hash no manifesto; o gerado (npm run cardapio:pdf / rotina do GitHub) não
  if ('pdf_sha256' in manifesto) expect(createHash('sha256').update(pdf).digest('hex')).toBe(manifesto.pdf_sha256);
  else expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  if (!pdfConfere(catalogo)) {
    await expect(abrir).toHaveCount(0);
    return;
  }
  await expect(abrir).toHaveCount(1);
  // o topo tem só as ações do cardápio (Reservar mesa, Pedir delivery — 2026-12-11), nunca o PDF
  await expect(page.locator('.carta__topo a[href$=".pdf"]')).toHaveCount(0);
  const ultima = (await page.locator('[data-carta-secao]').last().boundingBox())!;
  expect((await abrir.boundingBox())!.y).toBeGreaterThan(ultima.y + ultima.height - 1);
  for (const link of await abrir.all()) {
    await expect(link).toHaveAttribute('href', '/cardapio/cardapio-ambar.pdf');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).not.toHaveAttribute('download');
  }
  await expect(page.getByRole('link', { name: 'Baixar em PDF' })).toHaveCount(0);
  await expect(page.locator('main a[download]')).toHaveCount(0);
});

test('navegação: etiqueta leva à categoria, fica visível ao rolar e marca a categoria da vez', async ({ page }) => {
  const catalogo = await carregar();
  await page.goto('/cardapio/');
  const nav = page.getByRole('navigation', { name: 'Categorias do cardápio' });
  await expect(nav.getByRole('link')).toHaveCount(catalogo.categorias.length + 1);
  await nav.getByRole('link', { name: 'Cheesecakes' }).click();
  await expect(page).toHaveURL(/#cheesecakes$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Cheesecakes' })).toBeInViewport();
  await expect(nav).toBeInViewport();
  await expect(nav.getByRole('link', { name: 'Cheesecakes' })).toHaveAttribute('aria-current', 'true');
  // o título da categoria não fica escondido atrás da navegação
  const topoNav = await nav.boundingBox();
  const titulo = await page.getByRole('heading', { level: 2, name: 'Cheesecakes' }).boundingBox();
  expect(titulo!.y).toBeGreaterThanOrEqual(topoNav!.y + topoNav!.height);
});

test('sem rolagem horizontal, do menor celular ao desktop', async ({ page }) => {
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/cardapio/');
    const [rolagem, largura] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(rolagem, `${width}px`).toBeLessThanOrEqual(largura);
    // nenhum preço sai da tela nem é cortado
    const fora = await page.locator('.prato__preco, .precos__valor').evaluateAll((l, w) => l.filter((e) => e.getBoundingClientRect().right > (w as number) || e.scrollWidth > e.clientWidth + 1).length, largura);
    expect(fora, `${width}px`).toBe(0);
  }
});

test('imagens: a aprovada no painel (Eyemobile) vale sobre a do build; com texto alternativo; sem imagem, apresentação neutra', async ({ page }) => {
  const catalogo = await carregar();
  await page.goto('/cardapio/');
  const itens = catalogo.categorias.flatMap((c) => c.itens);
  const remotos = itens.filter((i) => i.imagem);
  const doBuild = itens.filter((i) => !i.imagem && FOTOS_PRODUTO[i.id]);
  const comFoto = page.locator('.prato:not([data-sem-foto]) img');
  await expect(comFoto).toHaveCount(remotos.length + doBuild.length);
  for (const alt of await comFoto.evaluateAll((l) => l.map((i) => i.getAttribute('alt')))) expect(alt).toBeTruthy();
  // foto aprovada no painel (0059): a miniatura da nossa cópia, com o nome do produto como texto alternativo
  for (const i of remotos) {
    const img = page.locator(`[data-item="${i.id}"] .prato__foto img`);
    await expect(img).toHaveAttribute('src', i.imagem_miniatura ?? i.imagem!);
    await expect(img).toHaveAttribute('alt', i.nome);
    await expect(page.locator(`[data-item="${i.id}"]`)).toHaveAttribute('data-imagem', i.imagem!);
  }
  // amostra carregada de verdade e no ladrilho quadrado (a lista toda baixaria ~60 fotos da API)
  for (const i of remotos.slice(0, 3)) {
    const img = page.locator(`[data-item="${i.id}"] .prato__foto img`);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
    const caixa = (await img.boundingBox())!;
    expect(caixa.width, i.id).toBe(caixa.height);
  }
  // sem foto aprovada, a do build (sanduiches.ragu: foto real do Âmbar, mantida no painel)
  for (const i of doBuild) {
    const foto = FOTOS_PRODUTO[i.id];
    const img = page.locator(`[data-item="${i.id}"] .prato__foto img`);
    await expect(img).toHaveAttribute('alt', foto.alt);
    await expect(img).toHaveAttribute('srcset', /avif|webp/);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
    const caixa = (await img.boundingBox())!;
    expect(caixa.width, i.id).toBe(caixa.height);
  }
  expect(new Set(Object.values(FOTOS_PRODUTO).map((f) => f.src)).size).toBe(Object.keys(FOTOS_PRODUTO).length);
  await expect(page.locator('.prato[data-sem-foto] img')).toHaveCount(0);
  if (itens.length > remotos.length + doBuild.length) await expect(page.locator('.prato[data-sem-foto] svg').first()).toBeAttached();
  // refrigerante sem foto real (Eyemobile) não ganha imagem gerada por IA (docs/technical/CARDAPIO-FOTOS-PENDENTES.md)
  for (const i of itens.filter((x) => x.id.startsWith('outras_bebidas.') && !x.imagem && !FOTOS_PRODUTO[x.id])) {
    await expect(page.locator(`[data-item="${i.id}"] img`)).toHaveCount(0);
  }
  // fora da primeira tela, só sob demanda
  await expect(page.locator('.prato__foto img[loading="eager"]')).toHaveCount(5);
  await expect(page.locator('.prato__foto img').nth(5)).toHaveAttribute('loading', 'lazy');
});

test('acessibilidade: sem violações do axe e título único', async ({ page }) => {
  await page.goto('/cardapio/');
  const { violations } = await new AxeBuilder({ page }).include('main').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});

test('SEO: canônico e cardápio estruturado com os preços do catálogo', async ({ page }) => {
  const catalogo = await carregar();
  await page.goto('/cardapio/');
  // o build de revisão sai como noindex e sem canônico; o de produção precisa dele
  if (!(await page.locator('meta[name="robots"][content*="noindex"]').count())) {
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://ambarbrunch.com/cardapio/');
  }
  const menu = JSON.parse((await page.locator('script[type="application/ld+json"]').last().textContent())!);
  expect(menu['@type']).toBe('Menu');
  expect(menu.hasMenuSection.flatMap((s: { hasMenuItem: unknown[] }) => s.hasMenuItem)).toHaveLength(catalogo.categorias.flatMap((c) => c.itens).length);
});

// 2026-12-11: na home nova, a Gastronomia mostra atalhos com foto real para o cardápio (links /cardapio/#…), nunca
// produtos ou preços; o cardápio completo é a ação do bloco
test('home: sem produtos nem preços; atalhos com foto levando às categorias do cardápio', async ({ page }) => {
  await page.goto('/');
  const secao = page.locator('#gastronomia');
  // nenhum botão de produto (o único botão é o de pausar o vídeo do bloco — na V3, `[data-video-botao]`)
  await expect(secao.locator('button:not([data-video-botao])')).toHaveCount(0);
  await expect(page.locator('main [data-item], main [data-preco]')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(/R\$\s?\d/);
  // V3 (2026-12-12, guia PAGINAS_E_CTAS: “2–3 mídias fortes”): o mosaico tem três peças (data/paginas.ts), cada uma com
  // a foto (ou vídeo) e o link para a categoria — antes eram quatro atalhos `.gastro__item a` (Cafés, Croissants,
  // Sanduíches e Cinnamon rolls). A 1ª peça mostra só sanduíches (o croissant é da capa): nome e âncora acompanham.
  // V4 (2026-12-27): o mosaico virou o índice da cozinha (data/v4.ts), uma linha por categoria, com miniatura no celular
  const pecas = secao.locator('.cozinha__indice > li');
  const atalhos = pecas.locator('a');
  await expect(pecas).toHaveCount(7);
  await expect(atalhos.locator('.cozinha__nome')).toHaveText(['Croissants', 'Brunchs', 'Sanduíches', 'Bowls', 'Cheesecakes', 'Cinnamon rolls', 'Cafés']);
  expect(await atalhos.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(['croissants', 'brunchs', 'sanduiches', 'bowls', 'cheesecakes', 'rolls', 'cafes'].map((c) => `/cardapio/#${c}`));
  for (const peca of await pecas.all()) {
    // cada atalho com a sua foto, carregada e descrita
    const img = peca.locator('img');
    await expect(img).toHaveCount(1);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
    expect((await img.getAttribute('alt'))!.length, 'foto com descrição').toBeGreaterThan(10);
    // tocar na peça (no meio da foto) leva à categoria: o link cobre a peça inteira
    const link = peca.locator('a');
    expect(await peca.evaluate((li) => {
      const r = li.getBoundingClientRect();
      return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.cozinha__indice a');
    }), `o meio da peça “${await link.textContent()}” é o link`).toBe(true);
  }
  const completo = secao.getByRole('link', { name: /^Ver cardápio/ });
  await expect(completo).toHaveAttribute('href', '/cardapio/');
  await completo.click();
  await expect(page).toHaveURL(/\/cardapio\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Cardápio' })).toBeVisible();
});

test('links oficiais de reserva e cardápio continuam no ar', async ({ request }) => {
  for (const rota of ['/cardapio/', '/reservar/']) expect((await request.get(rota)).status()).toBe(200);
});
