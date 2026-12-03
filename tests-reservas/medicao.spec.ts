// Medição (2026-12-02): os eventos de conversão da home e da comanda, sem GA4 de verdade. O GA4 só entra no build de
// produção com a política aprovada (lib/medicao/config.ts) — aqui o script inline de components/Medicao.astro é injetado
// com um ID de teste, o gtag.js do Google é bloqueado e cada evento vai para um registro local. Nenhum dado sai da máquina.
// Confere: um evento por clique, com a seção de origem; o funil da comanda; confirmação só depois do sucesso da API;
// nenhum dado pessoal nos parâmetros; os utm_* da entrada chegando a /reserva-confirmada/.
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { apiFalsa, relogio, PRIMEIRA_RESERVAVEL as PRIMEIRA, type Cenario } from './api-falsa';

type Evento = { nome: string; params: Record<string, unknown> };

const fonte = readFileSync('src/components/Medicao.astro', 'utf8');
const corpo = /<script is:inline[^>]*>([\s\S]*?)<\/script>/.exec(fonte)![1];

async function medindo(page: Page) {
  const eventos: Evento[] = [];
  await page.exposeFunction('__registrar', (nome: string, params: Record<string, unknown>) => { eventos.push({ nome, params }); });
  // dataLayer prévio: o gtag do Medicao empurra nele; o registro guarda só os 'event'
  await page.addInitScript(`
    window.dataLayer = [];
    window.dataLayer.push = function (a) { if (a && a[0] === 'event') window.__registrar(a[1], a[2] || {}); return Array.prototype.push.call(this, a); };
    (function () { var id = 'G-TESTE00000'; ${corpo} })();
  `);
  await page.context().route(/googletagmanager\.com|google-analytics\.com|wa\.me|google\.[a-z.]+\/maps|maps\.app\.goo\.gl/, (r) => r.abort());
  return eventos;
}

const nomes = (es: Evento[]) => es.map((e) => e.nome);
const ultimo = (es: Evento[], nome: string) => [...es].reverse().find((e) => e.nome === nome);
/** clique sem navegar (os destinos externos são bloqueados; os internos ficam para os testes que navegam) */
const clicarSemIr = (page: Page, sel: string) => page.locator(sel).first().evaluate((a) => {
  a.addEventListener('click', (e) => e.preventDefault(), { once: true });
  (a as HTMLElement).click();
});

test.describe('cliques da home', () => {
  test('cada CTA manda UM evento com a seção de origem — reservar, cardápio, WhatsApp, eventos, rota', async ({ page }) => {
    const eventos = await medindo(page);
    await page.goto('/');
    const casos: [string, string, Record<string, unknown>][] = [
      ['.hero__foot a[href="#reservar"]', 'click_reserve', { secao: 'abertura' }],
      ['.hero__cardapio', 'click_menu', { secao: 'abertura', destino: 'cardapio' }],
      ['.hero__wa', 'click_whatsapp', { secao: 'abertura', contexto: 'geral' }],
      ['#gastronomia .mesa__atalhos a[href="/cardapio/#cafes"]', 'click_menu', { secao: 'para_sua_mesa', destino: 'cafes' }],
      ['#roll .sabores__link', 'click_menu', { secao: 'fornada', destino: 'rolls' }],
      ['#reservar .reserva__ajuda a', 'click_whatsapp', { secao: 'reserva', contexto: 'reserva' }],
      ['#eventos .eventos__cta', 'click_event_whatsapp', { secao: 'eventos', contexto: 'evento' }],
      ['[data-sticky-wa]', 'click_whatsapp', { secao: 'botao_fixo', contexto: 'geral' }],
      ['[data-sticky-cta]', 'click_reserve', { secao: 'botao_fixo' }],
      ['footer .footer__contatos a[data-wa]', 'click_whatsapp', { secao: 'rodape', contexto: 'geral' }],
      ['footer a[href*="maps"]', 'click_directions', { secao: 'rodape' }],
    ];
    for (const [sel, nome, params] of casos) {
      const antes = eventos.length;
      await clicarSemIr(page, sel);
      await expect.poll(() => eventos.length, { message: sel }).toBe(antes + 1);
      expect(eventos[antes], sel).toEqual({ nome, params });
    }
  });

  test('card de ambiente: click_reserve + select_environment com o ambiente, e a comanda já vem com ele', async ({ page }) => {
    await relogio(page);
    await apiFalsa(page);
    const eventos = await medindo(page);
    await page.goto('/');
    await clicarSemIr(page, '#ambientes [data-ambiente="lounge"]');
    await expect.poll(() => nomes(eventos)).toEqual(['click_reserve', 'select_environment']);
    expect(eventos[1].params).toEqual({ secao: 'ambientes', ambiente: 'lounge' });
  });

  test('menu: links das seções medidos como “menu”', async ({ page }) => {
    const eventos = await medindo(page);
    await page.goto('/');
    await page.locator('.menu-btn--hero').click();
    await clicarSemIr(page, '#menu .sheet__cta');
    await expect.poll(() => ultimo(eventos, 'click_reserve')?.params).toEqual({ secao: 'menu' });
  });
});

/** escolhe a 1ª data, o 1º horário livre e preenche os dados (sem enviar) */
async function preencher(page: Page) {
  const form = page.locator('form.ticket');
  await form.scrollIntoViewIfNeeded();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Lounge' }).click();
  const campo = page.locator('.data-campo');
  if (await campo.isVisible()) await campo.click();
  for (let i = 0; i < 4 && !(await page.locator(`.cal__dia[data-valor="${PRIMEIRA}"]`).count()); i++) await page.getByRole('button', { name: 'Próximo mês' }).click();
  await page.locator(`.cal__dia[data-valor="${PRIMEIRA}"]`).click();
  await page.getByRole('radio', { name: '09:00', exact: true }).click();
  await page.getByLabel('Nome').fill('Maria Teste');
  await page.getByLabel('WhatsApp ou telefone').fill('85987654321');
  await page.getByRole('checkbox').check();
}

const PESSOAIS = /maria|teste|85987654321|987654321|@/i;
const semDadoPessoal = (es: Evento[]) => { for (const e of es) expect(JSON.stringify(e.params), e.nome).not.toMatch(PESSOAIS); };

async function abrirComanda(page: Page, c: Cenario, url: string) {
  await relogio(page);
  const reg = await apiFalsa(page, c);
  const eventos = await medindo(page);
  await page.goto(url);
  return { reg, eventos };
}

test.describe('funil da comanda (API falsa: nada é reservado de verdade)', () => {
  test('begin_reservation com a origem do clique → select_environment → select_datetime → reservation_confirmed só depois do 201; UTMs até a confirmação', async ({ page }) => {
    const { reg, eventos } = await abrirComanda(page, {}, '/?utm_source=instagram&utm_medium=bio&utm_campaign=dezembro&fbclid=xyz');
    await page.locator('.hero__foot a[href="#reservar"]').click();
    await preencher(page);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('button', { name: 'Confirmar reserva' })).toBeVisible();
    expect(nomes(eventos)).not.toContain('reservation_confirmed');
    // um begin_reservation só, mesmo com vários toques na comanda, com a seção do botão que trouxe a pessoa
    expect(nomes(eventos).filter((n) => n === 'begin_reservation')).toHaveLength(1);
    expect(ultimo(eventos, 'begin_reservation')!.params).toMatchObject({ secao: 'abertura' });
    expect(ultimo(eventos, 'select_environment')!.params).toEqual({ secao: 'reserva', ambiente: 'lounge' });
    expect(ultimo(eventos, 'select_datetime')!.params).toMatchObject({ ambiente: 'lounge', hora: '09:00' });
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page).toHaveURL(/\/reserva-confirmada\/\?utm_source=instagram&utm_medium=bio&utm_campaign=dezembro$/);
    expect(reg.envios).toHaveLength(1);
    // o confirmado sai antes da troca de página (no sucesso da API), uma vez só
    expect(nomes(eventos).filter((n) => n === 'reservation_confirmed')).toHaveLength(1);
    expect(ultimo(eventos, 'reservation_confirmed')!.params).toMatchObject({ ambiente: 'lounge', secao: 'abertura' });
    semDadoPessoal(eventos);
  });

  for (const [envio, tipo] of [['esgotado', 'conflito'], ['erro', null]] as const) {
    test(`falha no envio (${envio}): reservation_error, nunca reservation_confirmed`, async ({ page }) => {
      const { eventos } = await abrirComanda(page, { envio }, '/reservar/');
      await preencher(page);
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: 'Confirmar reserva' }).click();
      await expect.poll(() => nomes(eventos)).toContain('reservation_error');
      const erro = ultimo(eventos, 'reservation_error')!.params;
      expect(erro).toMatchObject({ etapa: 'envio' });
      if (tipo) expect(erro.tipo_erro).toBe(tipo);
      expect(nomes(eventos)).not.toContain('reservation_confirmed');
      await expect(page).toHaveURL(/\/reservar\/$/);
      semDadoPessoal(eventos);
    });
  }

  test('validação: Continuar sem dados manda reservation_error com os NOMES dos campos, nunca os valores', async ({ page }) => {
    const { eventos } = await abrirComanda(page, {}, '/reservar/');
    await preencher(page);
    await page.getByLabel('WhatsApp ou telefone').fill('8598765');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect.poll(() => ultimo(eventos, 'reservation_error')?.params).toMatchObject({ tipo_erro: 'validacao', etapa: 'dados' });
    semDadoPessoal(eventos);
  });
});
