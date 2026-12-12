// Páginas da experiência digital do Âmbar Café (2026-12-11; V3 “Galeria Sensorial” em 2026-12-12): home curta (capa e dois
// blocos), /bio/, /eventos/, /delivery/, mensagens do WhatsApp por contexto, origem da visita levada ao Rapidex e
// compartilhamento por página. Nada aqui reserva, compra ou manda mensagem: só lê a página e os links.
import { test, expect } from '@playwright/test';
import { linkWhatsApp, NUMEROS } from '../../src/data/whatsapp';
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
  await expect(page.locator('#experiencia a[href="/reservar/#ambientes"]')).toHaveText(/Conheça os ambientes/);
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
    reserva: 'Olá! Gostaria de tirar uma dúvida sobre reservas de mesa.',
    evento: 'Olá! Gostaria de informações sobre eventos e confraternizações no Âmbar Café.',
    delivery: 'Olá! Gostaria de fazer um pedido no Âmbar Café.',
    cardapio: 'Olá! Gostaria de informações sobre o cardápio presencial do Âmbar Café.',
  } as const;
  for (const [c, msg] of Object.entries(esperadas)) expect(texto(linkWhatsApp(c as keyof typeof esperadas)), c).toBe(msg);
  // número original do Âmbar para tudo; o delivery segue no número do Rapidex até a troca para número único
  for (const c of ['geral', 'reserva', 'evento', 'cardapio'] as const) expect(linkWhatsApp(c)).toContain(`wa.me/${NUMEROS.ambar.e164}?`);
  expect(linkWhatsApp('delivery')).toContain(`wa.me/${NUMEROS.rapidex.e164}?`);
});

test('cada página usa o contexto certo no WhatsApp', async ({ page }) => {
  for (const [url, sel, contexto] of [
    ['/', 'footer a[data-wa]', 'geral'],
    ['/reservar/', '.reserva__ajuda a[data-wa]', 'reserva'],
    ['/eventos/', '.capa a[data-wa]', 'evento'],
    // V3: a ajuda do pedido fica na chamada final do delivery (antes, `.dlv-ajuda`)
    ['/delivery/', 'main .chamada__ajuda a[data-wa]', 'delivery'],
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
  await expect(links.locator('.atalho__titulo')).toHaveText(['Reservar mesa', 'Pedir delivery', 'Eventos e confraternizações', 'Ver cardápio', 'Fale com a equipe', 'Como chegar']);
  const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
  expect(hrefs[0]).toBe('/reservar/');
  // sem campanha na visita: o Rapidex recebe “veio do site”, com o ponto (bio)
  expect(hrefs[1]).toBe('https://pederapidex.com/roll?utm_source=ambarbrunch.com&utm_medium=referral&utm_content=bio');
  expect(hrefs[2]).toBe('/eventos/');
  expect(hrefs[3]).toBe('/cardapio/');
  expect(hrefs[4]).toBe(linkWhatsApp('geral'));
  expect(hrefs[5]).toMatch(/google\.[a-z.]+\/maps|maps\.app\.goo\.gl/);
  expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('data-posicao')))).toEqual(['1', '2', '3', '4', '5', '6']);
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

test('/delivery/: pedido no Rapidex em nova aba, sem horário do salão nem catálogo próprio', async ({ page }) => {
  await page.goto('/delivery/');
  const pedido = page.locator('main a[href^="https://pederapidex.com/roll"]');
  expect(await pedido.count()).toBeGreaterThanOrEqual(2);
  for (const a of await pedido.all()) await expect(a).toHaveAttribute('target', '_blank');
  await expect(page.locator('main')).not.toContainText('07h30');
  await expect(page.locator('main')).not.toContainText(/R\$\s?\d/);
  // o mesmo rótulo da ação do cabeçalho (um destino, um nome — avaliação R1-17)
  await expect(page.locator('main [data-cta-trigger]')).toHaveText(/Fazer pedido/);
});

test('/delivery/: um card por categoria de data/delivery.ts, cada um direto à loja com a própria origem, sem preço', async ({ page }) => {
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
    const href = new URL((await a.getAttribute('href'))!);
    expect(href.origin + href.pathname).toBe('https://pederapidex.com/roll');
    expect(href.searchParams.get('utm_content')).toBe(`delivery_${c.id.replace(/-/g, '_')}`);
    // loop do produto (capa = foto real) ou, sem vídeo, a foto real da categoria
    await expect(card.locator('img').first()).toHaveAttribute('alt', /\S/);
  }
  // 2026-12-12: sem “Como pedir” nem explicação do Rapidex
  await expect(page.locator('main')).not.toContainText(/Do catálogo à sua porta|Como pedir/);
  // sem destaque vigente, a seção nem existe
  await expect(page.locator('main section[data-origem="destaques"], main .destaques')).toHaveCount(0);
});

test('/eventos/: ação principal é pedir orçamento; sem menus e preços antigos; capacidade só marcada como prévia', async ({ page }) => {
  await page.goto('/eventos/');
  const principal = page.locator('main .capa [data-cta-trigger]');
  await expect(principal).toHaveText(/Solicitar orçamento/);
  await expect(principal).toHaveAttribute('data-wa', 'evento');
  const corpo = await page.locator('main').innerText();
  for (const antigo of ['R$ 39', 'R$ 49', 'R$ 65', 'Essencial', 'Signature']) expect(corpo, antigo).not.toContain(antigo);
  // preço novo e capacidades só dentro dos blocos de prévia (aguardam confirmação)
  // V3 (2026-12-12): o bloco de prévia do menu é `.menu-previa` e a capacidade, `.ambiente__capacidade` (antes,
  // `.menu-prev` e `.esp__cap`) — e todo bloco de prévia leva o aviso “Só na prévia”
  const precos = await page.$$eval('main *', (els) => els.filter((e) => e.children.length === 0 && /R\$\s?\d/.test(e.textContent || '')).map((e) => !!e.closest('.menu-previa')?.querySelector('.aviso-revisao')));
  expect(precos.every(Boolean)).toBe(true);
  const capacidades = await page.$$eval('#espacos .ambiente__capacidade', (els) => els.length);
  // nenhuma capacidade fora dos cards de ambiente (ex.: “até 30 pessoas” solto no texto)
  expect(await page.$$eval('main *', (els) => els.filter((e) => e.children.length === 0 && /\d+\s+pessoas/.test(e.textContent || '') && !e.closest('#espacos .ambiente__capacidade')).length)).toBe(0);
  if (capacidades) await expect(page.locator('#espacos .aviso-revisao')).toHaveCount(1);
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
  for (const [url, og] of [['/', '/og/home.jpg'], ['/reservar/', '/og/reservar.jpg'], ['/eventos/', '/og/eventos.jpg'], ['/delivery/', '/og/delivery.jpg'], ['/cardapio/', '/og/cardapio.jpg'], ['/bio/', '/og/bio.jpg']]) {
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
  // repete a logo — a marca é a do cabeçalho; o rodapé compacto também não. A logo completa segue na /bio/ (sem cabeçalho).
  await expect(page.locator('main img[src*="logo-"], footer img[src*="logo-"]')).toHaveCount(0);
  // a folha do menu leva a mesma logo compacta do cabeçalho
  await expect(page.locator('dialog#menu .sheet__topo img')).toHaveAttribute('src', /logo-ambar-palavra/);
  await page.goto('/bio/');
  await expect(page.locator('.bio__logo img')).toHaveAttribute('src', /logo-ambar-cafe/);
  await expect(page.locator('.bio__logo img')).toBeVisible();
  for (const f of ['/favicon.png', '/favicon-48.png', '/icon-192.png', '/apple-touch-icon.png']) expect((await request.get(f)).status(), f).toBe(200);
});
