// “Quem prova, entende.” (/delivery/, 2026-12-12): o carrossel de reações reais. Só o central toca; no máximo um vídeo
// com voz; um <video> só nasce quando o card vai tocar; movimento reduzido não baixa nada; a voz automática, se o
// navegador recusar, vira o convite “Assistir com som”; o botão depois das provas leva ao Rapidex com a própria origem.
// Nada aqui compra ou manda mensagem: só lê a página e os links.
// V3 (2026-12-12): o carrossel é a vitrine (sections/v3/Vitrine.astro + scripts/v3/vitrine.js) dentro de #provas —
// `[data-vitrine]`, cards `[data-vitrine-item]` (o central leva `data-ativo`), botões `[data-vitrine-toque]`,
// `[data-vitrine-som]`, `[data-vitrine-ant]` e `[data-vitrine-prox]`. Antes: `[data-provou] .story[data-pos]`,
// `.provou__final` e o convite `data-convite` (“Ouvir com som”).
import { test, expect } from '@playwright/test';

const VITRINE = '#provas [data-vitrine]';

test('ordem: pistache e elevador (mesmas criadoras) nunca lado a lado, nem na volta do laço', async ({ page }) => {
  await page.goto('/delivery/');
  const ids = await page.locator(`${VITRINE} [data-vitrine-item]`).evaluateAll((cs) => cs.map((c) => (c as HTMLElement).dataset.video));
  expect(ids.length).toBeGreaterThanOrEqual(5);
  expect(new Set(ids).size, 'nenhum vídeo repetido').toBe(ids.length);
  const a = ids.indexOf('IF-05a');
  const b = ids.indexOf('IF-02a');
  if (a >= 0 && b >= 0) {
    const d = Math.abs(a - b);
    expect(Math.min(d, ids.length - d)).toBeGreaterThan(1);
  }
});

// O carrossel abre no 2º card no celular e no 3º em tela larga (dois vizinhos de cada lado): nas duas larguras, quem
// abre é um vídeo com a fala do criador e com legenda — nunca um vídeo mudo (data/criadores.ts).
for (const [nome, largura, altura] of [['celular', 390, 844], ['tela larga', 1440, 900]] as const) {
  test(`abertura (${nome}): o card central tem voz e legenda da fala`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await page.goto('/delivery/');
    await page.locator(VITRINE).scrollIntoViewIfNeeded();
    // espera o script da vitrine assumir (é ele que escolhe o card de abertura pela largura da tela)
    await expect.poll(() => page.evaluate(() => typeof (window as unknown as { __ambarVitrine?: unknown }).__ambarVitrine === 'function')).toBe(true);
    const central = page.locator(`${VITRINE} [data-vitrine-item][data-ativo]`);
    await expect(central).toHaveCount(1);
    const posicao = await central.evaluate((c) => [...c.parentElement!.children].indexOf(c) + 1);
    expect(posicao, 'card de abertura').toBe(largura >= 960 ? 3 : 2);
    expect(await central.evaluate((c) => c.hasAttribute('data-audio')), 'tem a voz do criador').toBe(true);
    expect(await central.evaluate((c) => !!(c as HTMLElement).dataset.legendas), 'tem legenda (.vtt)').toBe(true);
  });
}

test('depois das provas, “Quero experimentar” abre o WhatsApp do pedido e o catálogo online fica logo abaixo', async ({ page }) => {
  await page.goto('/delivery/');
  // V3: a chamada depois dos vídeos é `.provas__final`, ainda dentro de #provas (antes, `.provou__final`)
  // 13/12/2026: o botão vai ao WhatsApp do Âmbar conectado ao Rapidex; o catálogo do Rapidex é o link secundário
  const cta = page.locator('#provas .provas__final a[data-wa="delivery"]');
  await expect(cta).toHaveCount(1);
  await expect(cta).toHaveText(/Quero experimentar/);
  await expect(cta).toHaveAttribute('target', '_blank');
  await expect(cta).toHaveAttribute('data-origem', 'delivery_final');
  await expect(cta).toHaveAttribute('href', /^https:\/\/wa\.me\/5585958551280\?text=/);
  // vem depois da vitrine, não antes
  expect(await cta.evaluate((a) => !!(document.querySelector('#provas [data-vitrine]')!.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  const cat = page.locator('#provas .provas__final a[href^="https://pederapidex.com/"]');
  await expect(cat).toHaveCount(1);
  await expect(cat).toHaveAttribute('target', '_blank');
  const u = new URL((await cat.getAttribute('href'))!);
  expect(u.origin + u.pathname).toBe('https://pederapidex.com/roll');
  // a origem que chega ao Rapidex é a do próprio link, e nenhum outro link do catálogo usa a mesma
  const origem = await cat.getAttribute('data-origem');
  expect(origem).toBe('delivery_catalogo_final');
  expect(u.searchParams.get('utm_content')).toBe(origem);
  const origens = await page.locator('main a[href^="https://pederapidex.com/"]').evaluateAll((as) => as.map((a) => a.getAttribute('data-origem')));
  expect(origens.every((o) => !!o && /^delivery_[a-z0-9_]+$/.test(o)), origens.join(', ')).toBe(true);
  expect(new Set(origens).size, 'cada link do catálogo com a sua origem').toBe(origens.length);
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('nenhum vídeo baixado nem criado sozinho', async ({ page }) => {
    const videos: string[] = [];
    page.on('request', (r) => { if (r.url().endsWith('.mp4')) videos.push(r.url()); });
    await page.goto('/delivery/', { waitUntil: 'load' });
    await page.locator(VITRINE).scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    expect(videos).toEqual([]);
    await expect(page.locator(`${VITRINE} video`)).toHaveCount(0);
    // o vídeo é opcional: o botão de reproduzir do card central está lá para quem quiser ver
    await expect(page.locator(`${VITRINE} [data-vitrine-item][data-ativo] [data-vitrine-toque]`)).toHaveAccessibleName(/^Reproduzir vídeo/);
  });
});

test.describe('com movimento', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('só o central toca; no máximo uma voz; fora da tela tudo para; a ação fixa não cobre os vídeos', async ({ page }) => {
    await page.goto('/delivery/', { waitUntil: 'load' });
    await page.locator(`${VITRINE} [data-vitrine-trilho]`).scrollIntoViewIfNeeded();
    const central = page.locator(`${VITRINE} [data-vitrine-item][data-ativo]`);
    await expect(central).toHaveCount(1);
    await expect.poll(() => central.locator('video').evaluate((v: HTMLVideoElement) => !v.paused), { timeout: 10000 }).toBe(true);
    // um vídeo de cada vez: os outros nem existem ou estão parados; voz só no central (ou convite, se recusada)
    const estado = () => page.locator(`${VITRINE} video`).evaluateAll((vs) => vs.map((v) => ({ central: v.closest('[data-vitrine-item]')!.hasAttribute('data-ativo'), tocando: !(v as HTMLVideoElement).paused, voz: !(v as HTMLVideoElement).muted })));
    const agora = await estado();
    expect(agora.filter((e) => e.tocando).every((e) => e.central)).toBe(true);
    expect(agora.filter((e) => e.voz).length).toBeLessThanOrEqual(1);
    expect(agora.filter((e) => e.voz).every((e) => e.central), 'voz só no central').toBe(true);
    const comVoz = agora.some((e) => e.voz);
    // vídeo com faixa de áudio: ou já toca com a voz, ou o convite “Assistir com som” está à vista no card central
    if (await central.evaluate((c) => c.hasAttribute('data-audio'))) {
      const convite = central.locator('[data-vitrine-som]');
      if (!comVoz) {
        await expect(convite).toBeVisible();
        await expect(convite).toHaveAccessibleName('Assistir com som');
        await expect(convite).toHaveAttribute('aria-pressed', 'false');
      }
      expect(comVoz || (await convite.isVisible()), 'voz no central ou convite “Assistir com som”').toBe(true);
    }
    // nada flutua sobre a vitrine: a ação da página mora no cabeçalho (antes, um botão fixo que se escondia aqui)
    expect(await page.$$eval('a, button', (els) => els.filter((e) => getComputedStyle(e).position === 'fixed' && !e.closest('dialog') && !e.classList.contains('skip-link')).length)).toBe(0);
    // trocar de vídeo: o anterior para na hora e só o novo central toca
    const antes = await central.getAttribute('data-video');
    await page.locator(`${VITRINE} [data-vitrine-prox]`).click();
    await expect.poll(() => central.getAttribute('data-video')).not.toBe(antes);
    await expect.poll(() => central.locator('video').evaluate((v: HTMLVideoElement) => !v.paused).catch(() => false), { timeout: 10000 }).toBe(true);
    const depois = await estado();
    expect(depois.filter((e) => e.tocando).length, 'um vídeo por vez').toBe(1);
    expect(depois.filter((e) => e.tocando).every((e) => e.central)).toBe(true);
    expect(depois.filter((e) => e.voz).every((e) => e.central), 'voz só no central').toBe(true);
    // a seção sai da tela: nada toca
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect.poll(() => page.locator(`${VITRINE} video`).evaluateAll((vs) => vs.every((v) => (v as HTMLVideoElement).paused))).toBe(true);
  });
});
