// Medição com consentimento (2026-12-02; Clarity, Meta Pixel, consentimento, rolagem e seções em 2026-12-03), sem
// nenhuma ferramenta de verdade. As ferramentas só entram no build de produção com a política aprovada
// (lib/medicao/config.ts) — aqui o script inline de components/Medicao.astro é injetado com IDs de teste, e os scripts do
// Google, da Microsoft e da Meta são TROCADOS por gravadores locais: cada chamada vai para um registro. Nada sai da máquina.
// Confere: nada carrega nem grava cookie antes do consentimento; medição e publicidade separadas; um evento por clique,
// com a seção de origem; o funil da comanda; reservation_confirmed (e o Schedule da Meta) só depois do sucesso da API;
// nenhum dado pessoal nos parâmetros; os utm_* da entrada chegando a /reserva-confirmada/; máscara do Clarity.
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { apiFalsa, relogio, MEDICAO_ID, PRIMEIRA_RESERVAVEL as PRIMEIRA, type Cenario } from './api-falsa';

type Evento = { nome: string; params: Record<string, unknown> };
type Chamada = { ferramenta: 'clarity' | 'meta'; args: unknown[] };

const fonte = readFileSync('src/components/Medicao.astro', 'utf8');
const central = /<script is:inline[^>]*>([\s\S]*?)<\/script>/.exec(fonte)![1];
const CFG = { ga4: 'G-TESTE00000', clarity: 'clarityteste', meta: '1234567890123', categorias: { analise: true, publicidade: true } };

// O aviso de cookies como o build o renderiza com as duas categorias (components/Consentimento.astro).
const aviso = (() => {
  const c = readFileSync('src/components/Consentimento.astro', 'utf8');
  const corpo = c.slice(c.indexOf('---', 3) + 3);
  return corpo.replace('{ferramentas}', 'medir as visitas e medir nossos anúncios')
    .split('\n').filter((l) => !/^\s*\{(analise|publicidade) && \($/.test(l) && !/^\s*\)\}$/.test(l)).join('\n');
})();

/** Gravadores no lugar das bibliotecas de terceiros: chamam window.__terceiro para cada chamada da fila e as seguintes. */
const GRAVADOR_CLARITY = `(function(){var q=(window.clarity&&window.clarity.q)||[];var r=function(a){window.__terceiro('clarity',[].slice.call(a))};q.forEach(r);window.clarity=function(){r(arguments)};})();`;
const GRAVADOR_META = `(function(){var f=window.fbq;var r=function(a){window.__terceiro('meta',[].slice.call(a))};f.queue.forEach(r);f.queue=[];f.callMethod=function(){r(arguments)};})();`;

interface Opcoes {
  /** escolha já guardada no navegador; null = ainda não escolheu (o aviso aparece) */
  escolha?: { analise?: boolean; publicidade?: boolean } | null;
  /** injeta o aviso de cookies no corpo da página */
  comAviso?: boolean;
  gpc?: boolean;
  /** simula o endereço técnico da Vercel (*.vercel.app) */
  vercel?: boolean;
}

async function medindo(page: Page, { escolha = { analise: true, publicidade: true }, comAviso = false, gpc = false, vercel = false }: Opcoes = {}) {
  const ga: Evento[] = [];
  const terceiros: Chamada[] = [];
  const pedidos: string[] = [];
  await page.exposeFunction('__registrar', (nome: string, params: Record<string, unknown>) => { ga.push({ nome, params }); });
  await page.exposeFunction('__terceiro', (ferramenta: 'clarity' | 'meta', args: unknown[]) => { terceiros.push({ ferramenta, args }); });
  await page.addInitScript(`
    ${gpc ? "Object.defineProperty(navigator, 'globalPrivacyControl', { value: true });" : ''}
    ${escolha ? `try { localStorage.setItem('ambar:consentimento', JSON.stringify(Object.assign({ v: 1, em: Date.now() }, ${JSON.stringify(escolha)}))); } catch (e) {}` : ''}
    window.dataLayer = [];
    window.dataLayer.push = function (a) {
      if (a && a[0] === 'event') {
        var p = {}; var o = a[2] || {};
        for (var k in o) if (typeof o[k] !== 'function' && k !== 'event_timeout') p[k] = o[k];
        window.__registrar(a[1], p);
      }
      return Array.prototype.push.call(this, a);
    };
    (function () { var cfg = ${JSON.stringify(CFG)}; ${vercel ? central.replace('/\\.vercel\\.app$/.test(location.hostname)', "/\\.vercel\\.app$/.test('ambarbrunch-front.vercel.app')") : central} })();
  `);
  const ctx = page.context();
  await ctx.route(/googletagmanager\.com|google-analytics\.com/, (r) => { pedidos.push('google'); return r.fulfill({ contentType: 'text/javascript', body: '' }); });
  await ctx.route(/clarity\.ms/, (r) => { pedidos.push('clarity'); return r.fulfill({ contentType: 'text/javascript', body: GRAVADOR_CLARITY }); });
  await ctx.route(/connect\.facebook\.net|facebook\.com\/tr/, (r) => { pedidos.push('meta'); return r.fulfill({ contentType: 'text/javascript', body: GRAVADOR_META }); });
  await ctx.route(/wa\.me|google\.[a-z.]+\/maps|maps\.app\.goo\.gl/, (r) => r.abort());
  if (comAviso) {
    await page.route(/127\.0\.0\.1:4423\/[^.]*$/, async (r) => {
      if (r.request().resourceType() !== 'document') return r.fallback();
      const res = await r.fetch();
      r.fulfill({ response: res, body: (await res.text()).replace('</body>', `${aviso}</body>`) });
    });
  }
  // os testes de clique olham só os eventos de ação; rolagem e seções vistas têm teste próprio
  const eventos = new Proxy(ga, { get: (alvo, k) => (k === 'todos' ? alvo : Reflect.get(alvo.filter((e) => !/^(view_section|scroll_depth)$/.test(e.nome)), k)) }) as Evento[] & { todos: Evento[] };
  return { eventos, terceiros, pedidos };
}

/** espera as ferramentas aceitas carregarem (depois do load, no tempo ocioso) */
const carregadas = (page: Page) => page.waitForFunction(() => typeof (window as unknown as { gtag?: unknown }).gtag === 'function');

/** rolagem de verdade (o WebKit do celular não aceita a roda do mouse) */
const rolar = (page: Page, y: number) => page.evaluate((v) => scrollBy(0, v), y);
const nomes = (es: Evento[]) => es.map((e) => e.nome);
const ultimo = (es: Evento[], nome: string) => [...es].reverse().find((e) => e.nome === nome);
const meta = (cs: Chamada[]) => cs.filter((c) => c.ferramenta === 'meta').map((c) => c.args);
const clarity = (cs: Chamada[]) => cs.filter((c) => c.ferramenta === 'clarity').map((c) => c.args);
/** clique sem navegar (os destinos externos são bloqueados; os internos ficam para os testes que navegam) */
const clicarSemIr = (page: Page, sel: string) => page.locator(sel).first().evaluate((a) => {
  a.addEventListener('click', (e) => e.preventDefault(), { once: true });
  (a as HTMLElement).click();
});

test.describe('consentimento', () => {
  test('sem escolha: nenhum script de terceiro, nenhum cookie e nenhum evento — o aviso aparece depois do 1º gesto, sem cobrir o “Reservar mesa”', async ({ page }) => {
    const { eventos, pedidos } = await medindo(page, { escolha: null, comAviso: true });
    await page.goto('/');
    const aviso = page.locator('[data-consent]');
    await expect(aviso).toBeHidden();
    await page.waitForTimeout(600);
    await clicarSemIr(page, '.hero__foot a[href="#reservar"]');
    expect(eventos).toHaveLength(0);
    await rolar(page, 300);
    await expect(aviso).toBeVisible();
    await expect(aviso.getByRole('button', { name: 'Recusar' })).toBeVisible();
    await expect(aviso.getByRole('button', { name: 'Aceitar' })).toBeVisible();
    // rolar até o botão fixo aparecer: o aviso fica acima dele, nunca por cima
    await page.locator('#ambientes').scrollIntoViewIfNeeded();
    const fixo = page.locator('[data-sticky-cta]');
    await expect(fixo).toHaveClass(/is-visible/);
    await expect.poll(async () => (await aviso.boundingBox())!.y + (await aviso.boundingBox())!.height).toBeLessThanOrEqual((await fixo.boundingBox())!.y);
    expect(pedidos).toEqual([]);
    expect((await page.context().cookies()).map((c) => c.name).filter((n) => /^_(ga|cl|fb)/.test(n))).toEqual([]);
  });

  test('Recusar: nada carrega, a escolha fica guardada e o aviso não volta', async ({ page }) => {
    const { pedidos } = await medindo(page, { escolha: null, comAviso: true });
    await page.goto('/');
    await rolar(page, 200);
    await page.locator('[data-consent]').getByRole('button', { name: 'Recusar' }).click();
    await expect(page.locator('[data-consent]')).toBeHidden();
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('ambar:consentimento')))!)).toMatchObject({ analise: false, publicidade: false });
    await page.reload();
    await rolar(page, 200);
    await page.waitForTimeout(800);
    await expect(page.locator('[data-consent]')).toBeHidden();
    expect(pedidos).toEqual([]);
  });

  test('Escolher só medição: GA4 e Clarity carregam, a Meta não', async ({ page }) => {
    const { pedidos } = await medindo(page, { escolha: null, comAviso: true });
    await page.goto('/');
    await rolar(page, 200);
    const aviso = page.locator('[data-consent]');
    await aviso.getByRole('button', { name: 'Escolher' }).click();
    await expect(aviso.getByRole('checkbox')).toHaveCount(2);
    for (const c of await aviso.getByRole('checkbox').all()) await expect(c).not.toBeChecked();   // nada pré-marcado
    await aviso.getByRole('checkbox', { name: /Medição/ }).check();
    await aviso.getByRole('button', { name: 'Salvar escolha' }).click();
    await expect.poll(() => [...new Set(pedidos)].sort()).toEqual(['clarity', 'google']);
    await page.waitForTimeout(500);
    expect(pedidos).not.toContain('meta');
  });

  test('Aceitar carrega as três na hora; “Preferências” reabre e retirar a publicidade apaga o cookie da Meta', async ({ page }) => {
    const { pedidos } = await medindo(page, { escolha: null, comAviso: true });
    await page.goto('/');
    await rolar(page, 200);
    await page.locator('[data-consent]').getByRole('button', { name: 'Aceitar' }).click();
    await expect.poll(() => [...new Set(pedidos)].sort()).toEqual(['clarity', 'google', 'meta']);
    await page.evaluate(() => { document.cookie = '_fbp=fb.1.123.456; path=/'; });
    await page.evaluate(() => (window as unknown as { ambarConsentimento: { abrir: () => void } }).ambarConsentimento.abrir());
    const aviso = page.locator('[data-consent]');
    await expect(aviso.getByRole('checkbox', { name: /Publicidade/ })).toBeChecked();
    await aviso.getByRole('checkbox', { name: /Publicidade/ }).uncheck();
    await aviso.getByRole('button', { name: 'Salvar escolha' }).click();
    expect(await page.evaluate(() => document.cookie)).not.toContain('_fbp');
  });

  test('Global Privacy Control: nada carrega e o aviso nem aparece', async ({ page }) => {
    const { pedidos } = await medindo(page, { escolha: null, comAviso: true, gpc: true });
    await page.goto('/');
    await rolar(page, 300);
    await page.waitForTimeout(1000);
    await expect(page.locator('[data-consent]')).toBeHidden();
    expect(pedidos).toEqual([]);
  });

  test('a recusa antiga (“Não medir minhas visitas”) continua valendo', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('ambar:medicao', 'recusada'));
    const { pedidos } = await medindo(page, { escolha: null });
    await page.goto('/');
    await page.waitForTimeout(1500);
    expect(pedidos).toEqual([]);
  });
});

test('endereço técnico da Vercel (*.vercel.app): nada é medido, mesmo com tudo aceito', async ({ page }) => {
  expect(central).toContain('/\\.vercel\\.app$/.test(location.hostname)');
  const { eventos, pedidos } = await medindo(page, { vercel: true });
  await page.goto('/');
  await page.waitForTimeout(1500);
  await clicarSemIr(page, '.hero__foot a[href="#reservar"]');
  expect(pedidos).toEqual([]);
  expect(eventos).toHaveLength(0);
});

test('?ambar_debug=1 liga o DebugView do GA4 na sessão (e só nela); visita comum não tem debug_mode', async ({ page }) => {
  await medindo(page);
  const depuracao = () => page.evaluate(() => (window as unknown as { dataLayer: unknown[][] }).dataLayer
    .some((a) => a[0] === 'config' && typeof a[2] === 'object' && (a[2] as Record<string, unknown>).debug_mode === true));
  await page.goto('/');
  await carregadas(page);
  expect(await depuracao()).toBe(false);
  await page.goto('/?ambar_debug=1');
  await carregadas(page);
  expect(await depuracao()).toBe(true);
  // a marca não vai para o endereço medido
  expect(await page.evaluate(() => JSON.stringify((window as unknown as { dataLayer: unknown[] }).dataLayer))).not.toContain('ambar_debug');
  await page.goto('/cardapio/');
  await carregadas(page);
  expect(await depuracao()).toBe(true);
});

test.describe('cliques da home', () => {
  test('cada CTA manda UM evento com a seção de origem — reservar, cardápio, WhatsApp, eventos, rota', async ({ page }) => {
    const { eventos } = await medindo(page);
    await page.goto('/');
    await carregadas(page);
    const wa = { marca: 'ambar' };
    const casos: [string, string, Record<string, unknown>][] = [
      ['.hero__foot a[href="#reservar"]', 'click_reserve', { secao: 'abertura' }],
      ['.hero__cardapio', 'click_menu', { secao: 'abertura', destino: 'cardapio' }],
      ['.hero__wa', 'click_whatsapp', { secao: 'abertura', contexto: 'geral', ...wa }],
      ['#gastronomia .mesa__atalhos a[href="/cardapio/#cafes"]', 'click_menu', { secao: 'para_sua_mesa', destino: 'cafes' }],
      ['#roll .sabores__link', 'click_menu', { secao: 'fornada', destino: 'rolls' }],
      ['#roll .sabores__wa', 'click_order', { secao: 'fornada', destino: 'rapidex' }],
      ['#reservar .reserva__ajuda a', 'click_whatsapp', { secao: 'reserva', contexto: 'reserva', ...wa }],
      ['#eventos .eventos__cta', 'click_event_whatsapp', { secao: 'eventos', contexto: 'evento', ...wa }],
      ['[data-sticky-wa]', 'click_whatsapp', { secao: 'botao_fixo', contexto: 'geral', ...wa }],
      ['[data-sticky-cta]', 'click_reserve', { secao: 'botao_fixo' }],
      ['footer .footer__contatos a[data-wa]', 'click_whatsapp', { secao: 'rodape', contexto: 'geral', ...wa }],
      ['footer a[href*="maps"]', 'click_directions', { secao: 'rodape' }],
      ['footer .footer__links a[href="/cardapio/"]', 'click_menu', { secao: 'rodape', destino: 'cardapio' }],
    ];
    for (const [sel, nome, params] of casos) {
      const antes = eventos.length;
      await clicarSemIr(page, sel);
      await expect.poll(() => eventos.length, { message: sel }).toBe(antes + 1);
      expect(eventos[antes], sel).toEqual({ nome, params });
    }
  });

  test('Meta: só os eventos de intenção certa — Contact (WhatsApp e orçamento separados), FindLocation; pedido no Rapidex, clique em reservar e clique nenhum viram Schedule, Lead ou compra', async ({ page }) => {
    const { terceiros } = await medindo(page);
    await page.goto('/');
    await carregadas(page);
    await expect.poll(() => meta(terceiros)).toContainEqual(['track', 'PageView']);
    expect(meta(terceiros)).toContainEqual(['set', 'autoConfig', false, CFG.meta]);   // sem leitura automática de botões e formulários
    for (const sel of ['.hero__foot a[href="#reservar"]', '.hero__wa', '#eventos .eventos__cta', '#roll .sabores__wa', 'footer a[href*="maps"]']) await clicarSemIr(page, sel);
    await expect.poll(() => meta(terceiros).filter((a) => a[0] !== 'set' && a[0] !== 'init' && a[1] !== 'PageView' && a[1] !== 'ViewContent')).toEqual([
      ['track', 'Contact', { content_category: 'geral' }],
      ['track', 'Contact', { content_category: 'orcamento_evento' }],
      // 2026-12-08: '#roll .sabores__wa' é o pedido direto no Rapidex (click_order): nada vai à Meta
      ['track', 'FindLocation', {}],
    ]);
    expect(JSON.stringify(meta(terceiros))).not.toMatch(/Schedule|Lead|value|currency/);
  });

  test('card de ambiente: click_reserve + select_environment com o ambiente, e a comanda já vem com ele', async ({ page }) => {
    await relogio(page);
    await apiFalsa(page);
    const { eventos } = await medindo(page);
    await page.goto('/');
    await carregadas(page);
    await clicarSemIr(page, '#ambientes [data-ambiente="lounge"]');
    await expect.poll(() => nomes(eventos)).toEqual(['click_reserve', 'select_environment']);
    expect(eventos[1].params).toEqual({ secao: 'ambientes', ambiente: 'lounge' });
  });

  test('menu: links das seções medidos como “menu”', async ({ page }) => {
    const { eventos } = await medindo(page);
    await page.goto('/');
    await carregadas(page);
    await page.locator('.menu-btn--hero').click();
    await clicarSemIr(page, '#menu .sheet__cta');
    await expect.poll(() => ultimo(eventos, 'click_reserve')?.params).toEqual({ secao: 'menu' });
  });

  test('página de eventos: orçamento medido como click_event_whatsapp da “eventos_pagina” e Contact (não Lead) na Meta', async ({ page }) => {
    const { eventos, terceiros } = await medindo(page);
    await page.goto('/eventos/');
    await carregadas(page);
    await clicarSemIr(page, '.evp__topo .eventos__cta');
    await expect.poll(() => ultimo(eventos, 'click_event_whatsapp')?.params).toEqual({ secao: 'eventos_pagina', contexto: 'evento', marca: 'ambar' });
    await expect.poll(() => meta(terceiros)).toContainEqual(['track', 'Contact', { content_category: 'orcamento_evento' }]);
    expect(JSON.stringify(meta(terceiros))).not.toContain('Lead');
  });

  test('cardápio: ViewContent na Meta ao abrir a página', async ({ page }) => {
    const { terceiros } = await medindo(page);
    await page.goto('/cardapio/');
    await carregadas(page);
    await expect.poll(() => meta(terceiros)).toContainEqual(['track', 'ViewContent', { content_category: 'cardapio' }]);
  });
});

test.describe('rolagem e seções', () => {
  test('scroll_depth 25/50/75/90 uma vez cada; view_section uma vez por seção, na ordem da página', async ({ page }) => {
    const { eventos } = await medindo(page);
    await page.goto('/');
    await carregadas(page);
    const altura = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= altura; y += 500) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(60); }
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(200);
    for (let y = 0; y <= altura; y += 900) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(30); }
    const rolagem = eventos.todos.filter((e) => e.nome === 'scroll_depth').map((e) => e.params.percent);
    expect(rolagem).toEqual([25, 50, 75, 90]);
    const secoes = eventos.todos.filter((e) => e.nome === 'view_section').map((e) => e.params.secao);
    expect(secoes).toEqual(['reacoes', 'para_sua_mesa', 'fornada', 'ambientes', 'reserva', 'eventos', 'rodape']);
  });

  test('Meta: ver a seção de eventos manda ViewContent “eventos” (as outras seções, não)', async ({ page }) => {
    const { terceiros } = await medindo(page);
    await page.goto('/');
    await carregadas(page);
    await page.locator('#eventos').scrollIntoViewIfNeeded();
    await expect.poll(() => meta(terceiros)).toContainEqual(['track', 'ViewContent', { content_category: 'eventos' }]);
    expect(meta(terceiros).filter((a) => a[1] === 'ViewContent')).toHaveLength(1);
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
const semDadoPessoal = (es: unknown[]) => { for (const e of es) expect(JSON.stringify(e).replace(/G-TESTE00000|clarityteste/g, '')).not.toMatch(PESSOAIS); };

async function abrirComanda(page: Page, c: Cenario, url: string) {
  await relogio(page);
  const reg = await apiFalsa(page, c);
  const m = await medindo(page);
  await page.goto(url);
  await carregadas(page);
  return { reg, ...m };
}

test.describe('funil da comanda (API falsa: nada é reservado de verdade)', () => {
  test('begin_reservation com a origem do clique → select_environment → select_date → select_datetime → reservation_confirmed só depois do 201; UTMs até a confirmação', async ({ page }) => {
    const { reg, eventos, terceiros } = await abrirComanda(page, {}, '/?utm_source=instagram&utm_medium=bio&utm_campaign=dezembro&fbclid=xyz');
    await page.locator('.hero__foot a[href="#reservar"]').click();
    await preencher(page);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('button', { name: 'Confirmar reserva' })).toBeVisible();
    expect(nomes(eventos)).not.toContain('reservation_confirmed');
    expect(meta(terceiros).map((a) => a[1])).not.toContain('Schedule');
    // um begin_reservation só, mesmo com vários toques na comanda, com a seção do botão que trouxe a pessoa
    expect(nomes(eventos).filter((n) => n === 'begin_reservation')).toHaveLength(1);
    expect(ultimo(eventos, 'begin_reservation')!.params).toMatchObject({ secao: 'abertura' });
    expect(ultimo(eventos, 'select_environment')!.params).toEqual({ secao: 'reserva', ambiente: 'lounge' });
    expect(ultimo(eventos, 'select_date')!.params).toMatchObject({ ambiente: 'lounge', dia_semana: 'ter' });
    expect(ultimo(eventos, 'select_datetime')!.params).toMatchObject({ ambiente: 'lounge', hora: '09:00' });
    expect(meta(terceiros)).toContainEqual(['trackCustom', 'BeginReservation', { ambiente: expect.any(String) }]);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page).toHaveURL(/\/reserva-confirmada\/\?utm_source=instagram&utm_medium=bio&utm_campaign=dezembro$/);
    expect(reg.envios).toHaveLength(1);
    // o confirmado sai antes da troca de página (no sucesso da API), uma vez só — no GA4, no Clarity e na Meta
    expect(nomes(eventos).filter((n) => n === 'reservation_confirmed')).toHaveLength(1);
    expect(ultimo(eventos, 'reservation_confirmed')!.params).toMatchObject({ ambiente: 'lounge', secao: 'abertura', situacao: 'confirmada' });
    // eventID = medicaoId da API: o mesmo event_id que o backend manda pela Conversions API (a Meta deduplica)
    expect(meta(terceiros).filter((a) => a[1] === 'Schedule')).toEqual([['track', 'Schedule', { content_category: 'reserva', ambiente: 'lounge', situacao: 'confirmada' }, { eventID: MEDICAO_ID }]]);
    // o id é só da Meta: não vai ao GA4
    expect(ultimo(eventos, 'reservation_confirmed')!.params).not.toHaveProperty('evento_id');
    expect(JSON.stringify(eventos.todos)).not.toContain(MEDICAO_ID);
    expect(clarity(terceiros)).toContainEqual(['event', 'reservation_confirmed']);
    // a página de confirmação não mede a reserva de novo
    await page.waitForTimeout(1500);
    expect(nomes(eventos).filter((n) => n === 'reservation_confirmed')).toHaveLength(1);
    semDadoPessoal(eventos.todos);
    semDadoPessoal(terceiros);
  });

  test('reserva PENDENTE (ambiente com aprovação): reservation_pending, nunca reservation_confirmed nem Schedule', async ({ page }) => {
    const { reg, eventos, terceiros } = await abrirComanda(page, { envio: 'pendente' }, '/reservar/');
    await preencher(page);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page).toHaveURL(/\/reserva-confirmada\/$/);
    expect(reg.envios).toHaveLength(1);
    expect(nomes(eventos).filter((n) => n === 'reservation_pending')).toHaveLength(1);
    expect(ultimo(eventos, 'reservation_pending')!.params).toMatchObject({ situacao: 'pendente' });
    expect(nomes(eventos)).not.toContain('reservation_confirmed');
    expect(meta(terceiros).map((a) => a[1])).not.toContain('Schedule');
    expect(clarity(terceiros)).toContainEqual(['event', 'reservation_pending']);
    // a página de confirmação não mede de novo
    await page.waitForTimeout(1500);
    expect(nomes(eventos).filter((n) => /^reservation_(pending|confirmed)$/.test(n))).toHaveLength(1);
    semDadoPessoal(eventos.todos);
    semDadoPessoal(terceiros);
  });

  test('Clarity: os dados pessoais da comanda e da revisão ficam mascarados nas gravações', async ({ page }) => {
    await abrirComanda(page, {}, '/reservar/');
    await preencher(page);
    await expect(page.locator('fieldset.ticket__dados')).toHaveAttribute('data-clarity-mask', 'true');
    await expect(page.getByLabel('Nome').locator('xpath=ancestor::*[@data-clarity-mask="true"]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Continuar' }).click();
    for (const rotulo of ['Nome', 'Telefone']) {
      await expect(page.locator('.ticket__review div', { has: page.locator('dt', { hasText: rotulo }) })).toHaveAttribute('data-clarity-mask', 'true');
    }
    await expect(page.locator('.ticket__review div', { has: page.locator('dt', { hasText: 'Ambiente' }) })).not.toHaveAttribute('data-clarity-mask', 'true');
  });

  for (const [envio, tipo] of [['esgotado', 'conflito'], ['erro', null]] as const) {
    test(`falha no envio (${envio}): reservation_error, nunca reservation_confirmed nem Schedule`, async ({ page }) => {
      const { eventos, terceiros } = await abrirComanda(page, { envio }, '/reservar/');
      await preencher(page);
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: 'Confirmar reserva' }).click();
      await expect.poll(() => nomes(eventos)).toContain('reservation_error');
      const erro = ultimo(eventos, 'reservation_error')!.params;
      expect(erro).toMatchObject({ etapa: 'envio' });
      if (tipo) expect(erro.tipo_erro).toBe(tipo);
      expect(nomes(eventos)).not.toContain('reservation_confirmed');
      expect(meta(terceiros).map((a) => a[1])).not.toContain('Schedule');
      expect(clarity(terceiros)).toContainEqual(['upgrade', 'reservation_error']);
      await expect(page).toHaveURL(/\/reservar\/$/);
      semDadoPessoal(eventos.todos);
    });
  }

  test('validação: Continuar sem dados manda reservation_error com os NOMES dos campos, nunca os valores', async ({ page }) => {
    const { eventos } = await abrirComanda(page, {}, '/reservar/');
    await preencher(page);
    await page.getByLabel('WhatsApp ou telefone').fill('8598765');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect.poll(() => ultimo(eventos, 'reservation_error')?.params).toMatchObject({ tipo_erro: 'validacao', etapa: 'dados' });
    semDadoPessoal(eventos.todos);
  });

  test('sem consentimento a reserva funciona igual e nada é medido', async ({ page }) => {
    await relogio(page);
    const reg = await apiFalsa(page, {});
    const { eventos, pedidos } = await medindo(page, { escolha: { analise: false, publicidade: false } });
    await page.goto('/reservar/');
    await preencher(page);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page).toHaveURL(/\/reserva-confirmada\/$/);
    expect(reg.envios).toHaveLength(1);
    expect(eventos.todos).toEqual([]);
    expect(pedidos).toEqual([]);
  });
});

// 2026-12-05 (backend 0047): a origem da visita vai ao BACKEND junto da reserva — nunca às ferramentas. Ids de clique só
// com o consentimento de publicidade; página de entrada só o caminho; o próprio site não é “quem indicou”.
test.describe('origem da visita na reserva (backend)', () => {
  const ANUNCIO = '/reservar/?utm_source=facebook&utm_medium=paid_social&utm_campaign=dezembro&campaign_id=120200001&adset_id=120200002&ad_id=120200003&fbclid=IwAR0_abc-1&nome=Maria';

  async function reservar(page: Page, escolha: { analise: boolean; publicidade: boolean }, url: string) {
    await relogio(page);
    const reg = await apiFalsa(page, {});
    const m = await medindo(page, { escolha });
    await page.goto(url);
    await preencher(page);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page).toHaveURL(/\/reserva-confirmada\//);
    expect(reg.envios).toHaveLength(1);
    return { corpo: reg.envios[0].corpo as Record<string, unknown>, ...m };
  }

  test('anúncio com publicidade aceita: UTMs, ids de campanha e o id de clique chegam ao backend, e só a ele', async ({ page }) => {
    const { corpo, eventos, terceiros } = await reservar(page, { analise: true, publicidade: true }, ANUNCIO);
    expect(corpo.atribuicao).toMatchObject({
      utmSource: 'facebook', utmMedium: 'paid_social', utmCampaign: 'dezembro',
      campanhaId: '120200001', conjuntoId: '120200002', anuncioId: '120200003',
      fbclid: 'IwAR0_abc-1', consentimentoMedicao: true, paginaEntrada: '/reservar/',
    });
    expect(corpo.atribuicao).not.toHaveProperty('referenciador');
    expect(JSON.stringify(corpo.atribuicao)).not.toMatch(/maria/i);   // a query inteira nunca vai
    // as ferramentas não recebem a origem para o backend (nem o id de clique, nem os ids de anúncio)
    expect(JSON.stringify([eventos.todos, terceiros])).not.toMatch(/IwAR0_abc-1|120200003|paginaEntrada/);
  });

  test('sem consentimento de publicidade: nenhum id de clique sai do navegador; a reserva vai igual', async ({ page }) => {
    const { corpo } = await reservar(page, { analise: true, publicidade: false }, ANUNCIO);
    expect(corpo.atribuicao).toMatchObject({ utmSource: 'facebook', consentimentoMedicao: false, anuncioId: '120200003' });
    expect(corpo.atribuicao).not.toHaveProperty('fbclid');
  });

  test('visita direta, sem campanha: só a página de entrada; nada inventado', async ({ page }) => {
    const { corpo } = await reservar(page, { analise: false, publicidade: false }, '/reservar/');
    expect(corpo.atribuicao).toEqual({ consentimentoMedicao: false, paginaEntrada: '/reservar/', primeiroAcessoEm: expect.any(String) });
  });

  test('a mesma reserva devolvida de novo pelo backend não vira 2ª conversão', async ({ page }) => {
    await relogio(page);
    await apiFalsa(page, {});
    const { eventos } = await medindo(page);
    await page.addInitScript(() => { try { sessionStorage.setItem('ambar:conversoes', JSON.stringify(['AMB-7Q2K'])); } catch { /* */ } });
    await page.goto('/reservar/');
    await preencher(page);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page).toHaveURL(/\/reserva-confirmada\//);
    await page.waitForTimeout(500);
    expect(nomes(eventos)).not.toContain('reservation_confirmed');
  });
});

test.describe('autoatendimento da reserva (13/12/2026)', () => {
  test('link com token: nenhuma ferramenta vê o token; alterar e cancelar têm eventos próprios, nunca reservation_confirmed', async ({ page }) => {
    await relogio(page);
    const reg = await apiFalsa(page);
    const { eventos, terceiros } = await medindo(page);
    await page.goto('/reservar/gerenciar/?token=link-ok&utm_source=whatsapp');
    await carregadas(page);
    await expect(page.getByText('AMB-7Q2K')).toBeVisible();
    // page_view do GA4 (config) e tudo o que o gtag recebeu: sem o token e sem query nenhuma neste caminho
    const camadas = await page.evaluate(() => JSON.stringify((window as unknown as { dataLayer: unknown[] }).dataLayer.map((a) => Array.from(a as ArrayLike<unknown>))));
    expect(camadas).not.toContain('link-ok');
    expect(camadas).toContain('/reservar/gerenciar/"');
    expect(JSON.stringify(terceiros)).not.toContain('link-ok');
    expect(page.url()).not.toContain('link-ok');
    await page.getByRole('button', { name: /Alterar data, horário/ }).click();
    await page.getByRole('radio', { name: '10:30', exact: true }).click();
    await page.getByRole('button', { name: 'Salvar alteração' }).click();
    await expect(page.getByText('Reserva alterada.')).toBeVisible();
    expect(reg.alteracoes).toEqual([{ hora: '10:30' }]);
    await expect.poll(() => ultimo(eventos, 'reservation_changed')?.params).toMatchObject({ ambiente: 'jardim', pessoas: 2 });
    expect(nomes(eventos)).not.toContain('reservation_confirmed');
    expect(nomes(eventos)).not.toContain('reservation_pending');
    const tudo = JSON.stringify([...eventos.todos, ...terceiros]);
    for (const proibido of ['AMB-7Q2K', 'tok-teste', 'link-ok', '987654321']) expect(tudo, proibido).not.toContain(proibido);
    expect(JSON.stringify(meta(terceiros))).not.toMatch(/Schedule|Lead|Purchase/);
  });
});
