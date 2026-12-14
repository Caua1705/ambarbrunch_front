// SEO local e medição (2026-10-30), sobre o build de produção de teste (dist-reservas-api): o que os buscadores leem
// (canonical no domínio oficial, Open Graph, dados estruturados do café, robots e sitemap) e a garantia de que, sem a
// seção de medição aprovada e sem PUBLIC_GA4_ID, nenhum pedido vai ao Google — nem na reserva concluída.
import { test, expect, type Page } from '@playwright/test';
import { apiFalsa, relogio } from './api-falsa';

const OFICIAL = 'https://ambarbrunch.com';
const meta = (page: Page, seletor: string, attr = 'content') => page.locator(seletor).first().getAttribute(attr);

test('home: título local, canonical e Open Graph no domínio oficial, imagem 1200 × 630 publicada', async ({ page, request }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Âmbar Café — cafeteria e brunch no Meireles, Fortaleza');
  expect(await meta(page, 'meta[name="description"]')).toContain('Meireles, em Fortaleza');
  expect(await meta(page, 'link[rel="canonical"]', 'href')).toBe(`${OFICIAL}/`);
  expect(await meta(page, 'meta[property="og:url"]')).toBe(`${OFICIAL}/`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  const imagem = await meta(page, 'meta[property="og:image"]');
  expect(imagem).toBe(`${OFICIAL}/og/home-v3.jpg`);
  // o arquivo existe no build (não foi podado como “não referenciado”)
  expect((await request.get(new URL(imagem!).pathname)).status()).toBe(200);
});

test('home: dados estruturados do café (CafeOrCoffeeShop) com endereço, horário e reserva — sem dado inventado', async ({ page, request }) => {
  await page.goto('/');
  const blocos = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(blocos).toHaveLength(1);
  const grafo = JSON.parse(blocos[0])['@graph'] as Record<string, any>[];
  const cafe = grafo.find((n) => n['@type'] === 'CafeOrCoffeeShop')!;
  expect(cafe.name).toBe('Âmbar Café');
  expect(cafe.alternateName).toContain('Âmbar Café & Brunch');
  expect(cafe.url).toBe(`${OFICIAL}/`);
  expect(cafe.address).toMatchObject({ streetAddress: 'Rua Tavares Coutinho, 1580', addressLocality: 'Fortaleza', addressRegion: 'CE', postalCode: '60160-130', addressCountry: 'BR' });
  // terça a domingo, 07h30–18h; segunda-feira fechado (fora da lista = fechado no schema.org)
  expect(cafe.openingHoursSpecification).toEqual([expect.objectContaining({ dayOfWeek: ['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: '07:30', closes: '18:00' })]);
  expect(cafe.description).toMatch(/terça a domingo/i);
  // 2026-12-03: o telefone público é o WhatsApp oficial que o rodapé mostra; o cardápio e os espaços que existem
  expect(cafe.telephone).toBe('+55 85 95855-1280');
  expect(cafe.hasMenu).toBe(`${OFICIAL}/cardapio/`);
  expect(cafe.amenityFeature.map((a: { name: string }) => a.name)).toEqual(['Jardim', 'Salão principal', 'Lounge', 'Sala privativa']);
  expect(cafe.potentialAction.target.urlTemplate).toBe(`${OFICIAL}/reservar/`);
  expect(cafe.sameAs).toEqual(['https://www.instagram.com/ambarbrunch/']);
  for (const campo of ['image', 'logo']) expect((await request.get(new URL(cafe[campo]).pathname)).status(), campo).toBe(200);
  // nada que o responsável não confirmou: coordenadas, faixa de preço, avaliações
  for (const campo of ['geo', 'priceRange', 'aggregateRating', 'review']) expect(cafe[campo], campo).toBeUndefined();
  expect(grafo.find((n) => n['@type'] === 'WebSite')?.url).toBe(`${OFICIAL}/`);
});

test('páginas fora do Google (privacidade, confirmação, Clube) seguem com noindex e sem canonical', async ({ page }) => {
  for (const url of ['/privacidade/', '/reserva-confirmada/', '/clube/entrar/']) {
    await page.goto(url);
    await expect(page.locator('meta[name="robots"]'), url).toHaveAttribute('content', 'noindex');
    await expect(page.locator('link[rel="canonical"]'), url).toHaveCount(0);
  }
  await page.goto('/reservar/');
  expect(await meta(page, 'link[rel="canonical"]', 'href')).toBe(`${OFICIAL}/reservar/`);
});

test('robots.txt e sitemap.xml: só o painel bloqueado; o sitemap lista só páginas indexáveis que existem', async ({ page, request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toBe(`User-agent: *\nDisallow: /admin/\n\nSitemap: ${OFICIAL}/sitemap.xml\n`);
  // (o Content-Type vem da extensão na Vercel; o servidor local dos testes não conhece .xml)
  const sitemap = await request.get('/sitemap.xml');
  expect(await sitemap.text()).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
  const locs = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(locs).toEqual([`${OFICIAL}/`, `${OFICIAL}/reservar/`, `${OFICIAL}/cardapio/`, `${OFICIAL}/eventos/`]);
  for (const loc of locs) {
    const caminho = new URL(loc).pathname;
    await page.goto(caminho);
    await expect(page.locator('meta[name="robots"]'), caminho).toHaveCount(0);
    expect(await meta(page, 'link[rel="canonical"]', 'href')).toBe(loc);
  }
});

test('sem GA4 aprovado: nenhum pedido ao Google e nenhum gtag, da home até a reserva concluída', async ({ page }) => {
  const google: string[] = [];
  page.on('request', (r) => { if (/googletagmanager|google-analytics|analytics\.google|doubleclick/.test(r.url())) google.push(r.url()); });
  await relogio(page);
  await apiFalsa(page);
  await page.goto('/');
  await page.goto('/reservar/');
  await page.locator('form.ticket').scrollIntoViewIfNeeded();
  await expect(page.locator('.data-campo:visible, .cal__grade:visible').first()).toBeVisible();
  const campo = page.locator('.data-campo');
  if ((await campo.isVisible()) && (await campo.getAttribute('aria-expanded')) !== 'true') await campo.click();
  for (let i = 0; i < 4 && !(await page.locator('.cal__dia[data-valor="2026-11-10"]').count()); i++) await page.getByRole('button', { name: 'Próximo mês' }).click();
  await page.locator('.cal__dia[data-valor="2026-11-10"]').click();
  await page.getByRole('radio', { name: '09:00', exact: true }).click();
  await page.getByLabel('Nome').fill('Maria Teste');
  await page.getByLabel('WhatsApp ou telefone').fill('85987654321');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();
  await expect(page).toHaveURL(/\/reserva-confirmada\/$/);
  await expect(page.getByRole('heading', { name: 'Mesa reservada' })).toBeVisible();
  expect(await page.evaluate(() => typeof (window as unknown as { gtag?: unknown }).gtag)).toBe('undefined');
  expect(google).toEqual([]);
  // a política continua a aprovada (2026-11-v1), com a seção de cookies de sempre e sem botão de medição
  await page.goto('/privacidade/');
  await expect(page.getByText('Este site não usa cookies de rastreamento nem ferramentas de publicidade.')).toBeVisible();
  await expect(page.getByText('Versão 2026-12-v1')).toBeVisible();
  await expect(page.locator('[data-medicao-recusa]')).toHaveCount(0);
});

// ---- 2026-12-03: SEO local (títulos, H1, página de eventos, links internos) e fontes da 1ª pintura ----------------------

test('cada página indexável tem título e descrição próprios, um H1 só e descrição de até 160 caracteres', async ({ page }) => {
  const vistos = new Set<string>();
  for (const url of ['/', '/reservar/', '/cardapio/', '/eventos/']) {
    await page.goto(url);
    const titulo = await page.title();
    const descricao = (await meta(page, 'meta[name="description"]'))!;
    expect(vistos.has(titulo), `${url}: título repetido`).toBe(false);
    vistos.add(titulo);
    expect(titulo, url).toMatch(/Fortaleza/);
    expect(descricao.length, `${url}: ${descricao}`).toBeLessThanOrEqual(160);
    await expect(page.locator('h1'), url).toHaveCount(1);
  }
  // home: o H1 diz o que é e onde fica (o logo + texto para leitores de tela e buscadores) — e só com o que a 1ª tela mostra
  await page.goto('/');
  await expect(page.locator('h1')).toHaveAccessibleName('Âmbar Café & Brunch — café, brunch & rolls no Meireles, Fortaleza');
  await expect(page.locator('.hero__headline')).toHaveText(/Café,\s*brunch\s*&\s*rolls/);
  await expect(page.locator('.hero__note strong')).toHaveText('Meireles · Fortaleza');
});

test('/eventos/: indexável, com H1, orçamento pelo WhatsApp (mensagem de evento), os quatro espaços e dados estruturados', async ({ page }) => {
  await page.goto('/eventos/');
  expect(await meta(page, 'link[rel="canonical"]', 'href')).toBe(`${OFICIAL}/eventos/`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Eventos');
  const cta = page.locator('.evp__topo a[data-wa="evento"]');
  expect(decodeURIComponent((await cta.getAttribute('href'))!)).toContain('orçamento para um evento');
  await expect(page.locator('.evp__espacos figure')).toHaveCount(4);
  for (const img of await page.locator('.evp__espacos img').all()) expect(await img.getAttribute('alt')).toBeTruthy();
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  const tipos = ld['@graph'].map((n: { '@type': string }) => n['@type']);
  expect(tipos).toEqual(['WebPage', 'Service']);
  expect(ld['@graph'][1].provider['@id']).toBe(`${OFICIAL}/#cafe`);
  // coffee break (confirmado em 2026-12-03) entre os tipos, sempre sob orçamento
  await expect(page.locator('.evp__topo .eventos__tipos li', { hasText: 'Coffee breaks' })).toHaveCount(1);
  // nada inventado: sem preço nem capacidade
  expect(await page.locator('main').textContent()).not.toMatch(/R\$|pessoas|capacidade/i);
});

test('links internos: a home leva à página de eventos e o rodapé às páginas do site e à política', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#eventos a[href="/eventos/"]')).toHaveCount(1);
  const rodape = page.locator('footer .footer__links a');
  expect(await rodape.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(['/cardapio/', '/eventos/', '/privacidade/']);
  await expect(page.locator('footer')).toContainText('antigo Giardini Café');
  // sem ferramenta de medição ligada, não há “Preferências de cookies” nem aviso
  await expect(page.locator('[data-abrir-consentimento]')).toHaveCount(0);
  await expect(page.locator('[data-consent]')).toHaveCount(0);
});

test('fontes: a home pré-carrega só os recortes da 1ª pintura e recebe as famílias completas depois; as outras páginas, as completas', async ({ page }) => {
  const fontes: string[] = [];
  page.on('request', (r) => { if (r.url().endsWith('.woff2')) fontes.push(r.url().split('/').pop()!.split('.')[0]); });
  await page.goto('/');
  const preloads = await page.locator('link[rel="preload"][as="font"]').evaluateAll((ls) => ls.map((l) => l.getAttribute('href')!.split('/').pop()!.split('.')[0]));
  expect(preloads).toEqual(['bricolage-inicial', 'fraunces-inicial']);
  await expect.poll(() => page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')).sort())).toEqual(
    expect.arrayContaining(['Bricolage Grotesque', 'Bricolage Inicial', 'Fraunces', 'Fraunces Inicial']));
  expect(fontes).toEqual(expect.arrayContaining(['bricolage-inicial', 'fraunces-inicial', 'bricolage-grotesque-latin-standard-normal', 'fraunces-latin-opsz-italic']));
  await page.goto('/cardapio/');
  expect(await page.locator('link[rel="preload"][as="font"]').evaluateAll((ls) => ls.map((l) => l.getAttribute('href')!.split('/').pop()!.split('.')[0])))
    .toEqual(['bricolage-grotesque-latin-standard-normal', 'fraunces-latin-opsz-italic']);
});

test('Roll: pedido direto no Rapidex e todo WhatsApp no número oficial único (2026-12-08)', async ({ page }) => {
  await page.goto('/');
  const pedido = page.locator('#roll .sabores__wa');
  await expect(pedido).toHaveCount(1);
  await expect(pedido).toHaveAttribute('href', 'https://pederapidex.com/roll?utm_source=ambarbrunch.com&utm_medium=referral&utm_content=fornada');
  await expect(pedido).toHaveAttribute('target', '_blank');
  // vinda de campanha: os utm_* da campanha seguem até o Rapidex (a compra lá fica com a origem verdadeira; nada inventado)
  await page.goto('/?utm_source=instagram&utm_medium=paid_social&utm_campaign=rolls_dezembro');
  const comCampanha = new URL((await page.locator('#roll .sabores__wa').getAttribute('href'))!);
  expect(Object.fromEntries(comCampanha.searchParams)).toEqual({ utm_source: 'instagram', utm_medium: 'paid_social', utm_campaign: 'rolls_dezembro' });
  // e nenhum id de clique sem o consentimento de publicidade
  await page.goto('/?utm_source=facebook&fbclid=IwAR0abcdefghij');
  expect(await page.locator('#roll .sabores__wa').getAttribute('href')).not.toContain('fbclid');
  // todos os links de WhatsApp no número oficial, cada um com a mensagem do seu contexto
  const was = await page.locator('a[data-wa]').all();
  expect(was.length).toBeGreaterThan(0);
  for (const a of was) expect(await a.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5585958551280\?text=/);
});
