// Páginas da experiência digital do Âmbar Café (2026-12-11; V3 “Galeria Sensorial” em 2026-12-12): home curta (capa e dois
// blocos), /bio/, /eventos/, /delivery/, mensagens do WhatsApp por contexto, origem da visita levada ao Rapidex e
// compartilhamento por página. Nada aqui reserva, compra ou manda mensagem: só lê a página e os links.
import { test, expect } from '@playwright/test';
import { linkWhatsApp, NUMERO } from '../../src/data/whatsapp';
import { categoriasVisiveis } from '../../src/data/delivery';

const texto = (href: string) => new URL(href).searchParams.get('text');

// 2026-12-12: a seção “Visite” saiu (endereço e horário ficam no rodapé).
// V3 (2026-12-12, guia PAGINAS_E_CTAS): a home é curta — capa, gastronomia e experiência, e o rodapé enxuto. A faixa de
// reações saiu da home (a prova social é o carrossel do /delivery/); título novo da capa; na 1ª dobra, Reservar mesa
// (principal), Ver cardápio e o atalho do delivery.
test('home: capa e dois blocos (gastronomia, experiência), nessa ordem, e o rodapé com o contato', async ({ page }) => {
  await page.goto('/');
  const blocos = await page.$$eval('main#conteudo > section', (ss) => ss.map((s) => s.id || s.getAttribute('data-origem')));
  expect(blocos).toEqual(['capa', 'gastronomia', 'experiencia']);
  await expect(page.locator('#reacoes, #visite')).toHaveCount(0);
  await expect(page.locator('main#conteudo + footer#contato')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('Bom café, boa companhia.', { useInnerText: true });
  await expect(page.locator('#experiencia a[href="/reservar/#ambientes"]').filter({ hasText: 'Conheça os ambientes' })).toHaveCount(1);
  // 14/12/2026: os quatro ambientes com nome, em miniaturas diferentes dos quadros do vídeo
  await expect(page.locator('#experiencia .lugar__nomes figcaption')).toHaveText(['Jardim', 'Salão principal', 'Lounge', 'Sala privativa']);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('[data-cta-trigger]')).toHaveAttribute('href', '/reservar/');
  await expect(page.locator('[data-cta-trigger]')).toHaveText(/Reservar mesa/);
  // as outras duas ações da capa: cardápio e delivery, à vista (não escondidas no menu)
  const capa = page.locator('main#conteudo > section[data-origem="capa"]');
  await expect(capa.locator('a[href="/cardapio/"]')).toHaveText('Ver cardápio');
  await expect(capa.locator('a[href="/delivery/"]')).toHaveText('Pedir delivery');
  for (const a of await capa.locator('a').all()) await expect(a).toBeVisible();
});

test('home: atalhos da gastronomia abrem a categoria certa do cardápio', async ({ page }) => {
  await page.goto('/');
  // V3: mosaico de três mídias (uma grande e duas menores), cada uma com o seu link para uma categoria
  const hrefs = await page.$$eval('#gastronomia .mosaico__item a.mosaico__link', (as) => as.map((a) => a.getAttribute('href')!));
  expect(hrefs.length).toBe(3);
  expect(new Set(hrefs).size, 'cada atalho leva a uma categoria diferente').toBe(3);
  await page.goto('/cardapio/');
  for (const h of hrefs) {
    expect(h).toMatch(/^\/cardapio\/#[\w-]+$/);
    await expect(page.locator(`#${h.split('#')[1]}`), h).toHaveCount(1);
  }
});

test('mensagens do WhatsApp por contexto, cada uma num lugar só (data/whatsapp.ts)', () => {
  const esperadas = {
    geral: 'Olá! Gostaria de informações sobre o Âmbar Café.',
    reserva: 'Olá! Gostaria de informações sobre reservas no Âmbar Café.',
    gerenciar: 'Olá! Preciso de ajuda com uma reserva existente.',
    evento: 'Olá! Gostaria de informações sobre confraternizações no Âmbar Café.',
    menu60: 'Olá! Gostaria de informações sobre o menu de confraternizações do Âmbar Café.',
    delivery: 'Quero fazer um pedido',   // 14/12/2026 (dono): a frase que abre o pedido no Rapidex
    cardapio: 'Olá! Gostaria de informações sobre o cardápio presencial do Âmbar Café.',
  } as const;
  for (const [c, msg] of Object.entries(esperadas)) expect(texto(linkWhatsApp(c as keyof typeof esperadas)), c).toBe(msg);
  // 13/12/2026: UM número comercial para todos os contextos — (85) 95855-1280; o 0369 não é mais destino
  expect(NUMERO.e164).toBe('5585958551280');
  for (const c of Object.keys(esperadas) as (keyof typeof esperadas)[]) expect(linkWhatsApp(c), c).toContain('wa.me/5585958551280?');
});

test('cada página usa o contexto certo no WhatsApp', async ({ page }) => {
  for (const [url, sel, contexto] of [
    ['/', 'footer a[data-wa]', 'geral'],
    ['/reservar/', '.reserva__ajuda a[data-wa]', 'reserva'],
    ['/eventos/', '.capa a[data-wa]', 'evento'],
    // 13/12/2026: o próprio pedido do delivery é pelo WhatsApp (botão principal da capa)
    ['/delivery/', '.capa a[data-wa]', 'delivery'],
    ['/delivery/', 'footer a[data-wa]', 'geral'],
  ] as const) {
    await page.goto(url);
    const a = page.locator(sel).first();
    await expect(a, url).toHaveAttribute('data-wa', contexto);
    await expect(a, url).toHaveAttribute('href', linkWhatsApp(contexto));
    await expect(a, url).toHaveAttribute('target', '_blank');
  }
});

test('/bio/: links na ordem configurada, com destino e posição, cabendo na tela do celular', async ({ page }) => {
  await page.goto('/bio/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  // V3 (2026-12-12): cada link é um `.atalho` da lista (antes, `.bio__link` / `.bio__titulo` / `.bio__link--destaque`)
  const links = page.locator('.bio__lista a.atalho');
  // 13/12/2026: exatamente seis ações (o catálogo do delivery fica só na /delivery/)
  await expect(links.locator('.atalho__titulo')).toHaveText(['Reservar mesa', 'Pedir delivery', 'Eventos e confraternizações', 'Ver cardápio', 'Fale com a equipe', 'Como chegar']);
  const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
  expect(hrefs[0]).toBe('/reservar/');
  // 13/12/2026: pedir delivery = WhatsApp comercial único, com a mensagem de pedido
  expect(hrefs[1]).toBe(linkWhatsApp('delivery'));
  expect(hrefs[1]).toBe('https://wa.me/5585958551280?text=Quero%20fazer%20um%20pedido');
  expect(hrefs[2]).toBe('/eventos/');
  expect(hrefs[3]).toBe('/cardapio/');
  expect(hrefs[4]).toBe(linkWhatsApp('geral'));
  expect(hrefs[5]).toMatch(/google\.[a-z.]+\/maps|maps\.app\.goo\.gl/);
  expect(hrefs.some((h) => h.includes('pederapidex.com')), 'sem catálogo do Rapidex na bio').toBe(false);
  expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('data-posicao')))).toEqual(['1', '2', '3', '4', '5', '6']);
  await expect(links.nth(1)).toHaveAttribute('data-wa', 'delivery');
  await expect(links.first()).toHaveClass(/atalho--destaque/);
  await expect(page.locator('.bio__lista a.atalho--destaque')).toHaveCount(1);
  // os seis botões e o “Conheça o Âmbar” cabem na 1ª tela de 390 × 844
  const fim = await page.locator('.bio__conheca').boundingBox();
  expect(fim!.y + fim!.height).toBeLessThanOrEqual(844);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('origem da campanha atravessa as páginas e chega ao Rapidex sem ser trocada', async ({ page }) => {
  await page.goto('/?utm_source=instagram&utm_medium=social&utm_campaign=bio');
  await page.goto('/delivery/');
  const href = await page.locator('.capa a[href^="https://pederapidex.com/"]').getAttribute('href');
  const u = new URL(href!);
  expect(u.searchParams.get('utm_source')).toBe('instagram');
  expect(u.searchParams.get('utm_medium')).toBe('social');
  expect(u.searchParams.get('utm_campaign')).toBe('bio');
  // nenhum dado pessoal nos parâmetros
  for (const k of u.searchParams.keys()) expect(k).toMatch(/^(utm_\w+|gclid|fbclid|gbraid|wbraid)$/);
});

test('/delivery/: pedido pelo WhatsApp comercial e catálogo online como link secundário, em nova aba, sem horário do salão nem preço', async ({ page }) => {
  await page.goto('/delivery/');
  const whats = page.locator('main a[data-wa="delivery"]');
  expect(await whats.count()).toBeGreaterThanOrEqual(2);
  for (const a of await whats.all()) {
    await expect(a).toHaveAttribute('href', 'https://wa.me/5585958551280?text=Quero%20fazer%20um%20pedido');
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('data-marca', 'ambar');
  }
  // o catálogo: só na capa (logo abaixo do botão principal) e no fim, cada um com a sua origem
  const catalogo = page.locator('main a[href^="https://pederapidex.com/roll"]');
  expect(await catalogo.evaluateAll((as) => as.map((a) => a.getAttribute('data-origem')))).toEqual(['delivery_catalogo_capa', 'delivery_catalogo_final']);
  for (const a of await catalogo.all()) { await expect(a).toHaveAttribute('target', '_blank'); await expect(a).toHaveText(/Ver catálogo online/); }
  await expect(page.locator('main [data-cta-trigger]')).toHaveAttribute('data-wa', 'delivery');
  await expect(page.locator('main')).not.toContainText('07h30');
  await expect(page.locator('main')).not.toContainText(/R\$\s?\d/);
  // o mesmo rótulo da ação do cabeçalho (um destino, um nome — avaliação R1-17)
  await expect(page.locator('main [data-cta-trigger]')).toHaveText(/Fazer pedido/);
});

test('/delivery/: um card por categoria de data/delivery.ts, cada um direto ao WhatsApp do pedido com a própria origem, sem preço', async ({ page }) => {
  await page.goto('/delivery/');
  const cats = categoriasVisiveis();
  // V3 (2026-12-12): cada categoria é uma `.ficha` (mídia + título + ação) em #categorias; o link da ficha cobre o card
  // inteiro (antes, `.dlv-cat__lista > li`, `.dlv-cat__nome` e `a.dlv-cat__rodape`)
  const cards = page.locator('#categorias ul > li.ficha');
  await expect(cards).toHaveCount(cats.length);
  for (const [i, c] of cats.entries()) {
    const card = cards.nth(i);
    await expect(card).toHaveId(`delivery-${c.id}`);
    await expect(card.getByRole('heading', { level: 3 })).toHaveText(c.nome);
    const a = card.locator('a.ficha__link');
    await expect(a).toHaveCount(1);
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('href', linkWhatsApp('delivery'));
    await expect(a).toHaveAttribute('data-wa', 'delivery');
    await expect(a).toHaveAttribute('data-origem', `delivery_${c.id.replace(/-/g, '_')}`);
    // loop do produto (capa = foto real) ou, sem vídeo, a foto real da categoria
    await expect(card.locator('img').first()).toHaveAttribute('alt', /\S/);
  }
  // 2026-12-12: sem “Como pedir” nem explicação do Rapidex
  await expect(page.locator('main')).not.toContainText(/Do catálogo à sua porta|Como pedir/);
  // sem destaque vigente, a seção nem existe
  await expect(page.locator('main section[data-origem="destaques"], main .destaques')).toHaveCount(0);
});

test('/eventos/: ação principal é pedir orçamento; menu especial de R$ 60 aprovado; sem menus antigos; capacidades confirmadas nos ambientes', async ({ page }) => {
  await page.goto('/eventos/');
  const principal = page.locator('main .capa [data-cta-trigger]');
  await expect(principal).toHaveText(/Solicitar orçamento/);
  await expect(principal).toHaveAttribute('data-wa', 'evento');
  const corpo = await page.locator('main').innerText();
  for (const antigo of ['R$ 39', 'R$ 49', 'R$ 50', 'R$ 65', 'Essencial', 'Signature', 'cheesecake', 'Cheesecake']) expect(corpo, antigo).not.toContain(antigo);
  // 13/12/2026: o menu especial aprovado — um preço só (R$ 60 por pessoa), sem mínimo, taxa ou condição inventada
  const menu = page.locator('#menus');
  await expect(menu.locator('h2')).toHaveText('Menu de confraternizações');
  await expect(menu).toContainText('R$ 60 por pessoa');
  await expect(menu.locator('.menu60__preco')).toHaveText('R$ 60 por pessoa');
  const grupos = menu.locator('.menu60__grupo');
  await expect(grupos.locator('h3')).toHaveText(['Escolha um prato', 'Escolha uma bebida', 'Cortesia']);
  await expect(grupos.nth(0).locator('li')).toHaveText(['Croissant Caprese', 'Toast Brie & Blueberry', 'Avocado Toast — abacate e ovos mexidos']);
  await expect(grupos.nth(1).locator('li')).toHaveText(['Suco de laranja', 'Cappuccino', 'Iced Latte', 'Espresso']);
  await expect(grupos.nth(2).locator('li')).toHaveText(['Mini cinnamon roll']);
  await expect(menu).toContainText('O valor inclui um prato, uma bebida e um mini roll por pessoa.');
  await expect(menu).not.toContainText(/mínimo|taxa|convidados/i);
  expect(corpo.match(/R\$\s?\d+/g)?.map((m) => m.replace(/\s+/, ' '))).toEqual(['R$ 60']);
  // 14/12/2026: a peça visual é o cardápio ilustrado oficial (o texto dele está no alt e em HTML ao lado)
  await expect(menu.locator('img')).toHaveAttribute('alt', /Croissant Caprese/);
  const cta = menu.locator('a[data-wa]');
  await expect(cta).toHaveText(/Consultar disponibilidade/);
  await expect(cta).toHaveAttribute('data-wa', 'menu60');
  await expect(cta).toHaveAttribute('href', linkWhatsApp('menu60'));
  await expect(cta).toHaveAttribute('target', '_blank');
  // 14/12/2026: capacidades para eventos confirmadas pelo dono, uma por ambiente e só nos cartões
  await expect(page.locator('#espacos .ambientes__capacidade')).toHaveText(['Até 30 pessoas', 'Até 50 pessoas', 'Até 15 pessoas', 'De 15 a 25 pessoas']);
  expect(await page.$$eval('main *', (els) => els.filter((e) => e.children.length === 0 && /\d+\s+pessoas/.test(e.textContent || '') && !e.closest('#espacos .ambientes__capacidade')).length)).toBe(0);
  await expect(page.locator('main a[href="/reservar/"]')).toHaveCount(1);   // só o “Só quer uma mesa?”
});

test('nenhuma página pública apresenta a Roll como marca à parte', async ({ page }) => {
  for (const url of ['/', '/reservar/', '/eventos/', '/delivery/', '/bio/']) {
    await page.goto(url);
    const t = await page.locator('body').innerText();
    expect(t, url).not.toMatch(/\bRoll\b|roll\.ofc|Âmbar × Roll/);
    await expect(page.locator('img[src*="logo-roll"]'), url).toHaveCount(0);
  }
});

test('compartilhamento: imagem, título e descrição próprios em cada página', async ({ page, request }) => {
  for (const [url, og] of [['/', '/og/home-v3.jpg'], ['/reservar/', '/og/reservar-v3.jpg'], ['/eventos/', '/og/eventos-v3.jpg'], ['/delivery/', '/og/delivery-v3.jpg'], ['/cardapio/', '/og/cardapio-v3.jpg'], ['/bio/', '/og/bio-v3.jpg']]) {
    await page.goto(url);
    const img = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(img, url).toContain(og);
    expect((await request.get(og)).status(), og).toBe(200);
    expect(await page.locator('meta[name="description"]').getAttribute('content'), url).toBeTruthy();
    expect(await page.title(), url).toContain('Âmbar Café');
  }
});

test('logo nova no cabeçalho, no rodapé e nos ícones', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('.cab__marca img')).toHaveAttribute('src', /logo-ambar-palavra/);
  await expect(page.locator('.cab__marca img')).toBeVisible();
  // V3 (2026-12-12, guia DESIGN_SYSTEM: “Home não precisa de logotipo gigante separado do header”): a capa da home não
  // repete a logo — a marca é a do cabeçalho. 14/12/2026: o rodapé compacto assina com a logo completa (pequena).
  await expect(page.locator('main img[src*="logo-"]')).toHaveCount(0);
  await expect(page.locator('footer .rodape__marca img')).toHaveAttribute('src', /logo-ambar-cafe/);
  // a folha do menu leva a mesma logo compacta do cabeçalho
  await expect(page.locator('dialog#menu .sheet__topo img')).toHaveAttribute('src', /logo-ambar-palavra/);
  await page.goto('/bio/');
  await expect(page.locator('.bio__logo img')).toHaveAttribute('src', /logo-ambar-cafe/);
  await expect(page.locator('.bio__logo img')).toBeVisible();
  for (const f of ['/favicon.png', '/favicon-48.png', '/icon-192.png', '/apple-touch-icon.png']) expect((await request.get(f)).status(), f).toBe(200);
});
