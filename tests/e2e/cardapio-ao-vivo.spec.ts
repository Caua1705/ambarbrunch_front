// /cardapio/ ao vivo (finalização 08/12/2026): a página do build é a base; no navegador, o catálogo da API pública atualiza preço, nome,
// descrição e disponibilidade e esconde o item que saiu, sem deploy. Falha da API = a página do build, intacta. Isolado: a API é
// interceptada (page.route); a base vem de CARDAPIO_FONTE (o mesmo arquivo do build local) ou, sem ele, da resposta da própria API.
import fs from 'node:fs';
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
