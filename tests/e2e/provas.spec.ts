// “Quem prova, entende.” (/delivery/, 2026-12-12): o carrossel de reações reais. Só o central toca; no máximo um vídeo
// com voz; um <video> só nasce quando o card vai tocar; movimento reduzido não baixa nada; a voz automática, se o
// navegador recusar, vira o convite “Ouvir com som”; o botão depois das provas leva ao Rapidex com a própria origem.
// Nada aqui compra ou manda mensagem: só lê a página e os links.
import { test, expect } from '@playwright/test';

test('ordem: pistache e elevador (mesmas criadoras) nunca lado a lado, nem na volta do laço', async ({ page }) => {
  await page.goto('/delivery/');
  const ids = await page.locator('[data-provou] .story').evaluateAll((cs) => cs.map((c) => (c as HTMLElement).dataset.video));
  expect(ids.length).toBeGreaterThanOrEqual(5);
  const a = ids.indexOf('IF-05a');
  const b = ids.indexOf('IF-02a');
  if (a >= 0 && b >= 0) {
    const d = Math.abs(a - b);
    expect(Math.min(d, ids.length - d)).toBeGreaterThan(1);
  }
});

test('depois das provas, “Quero experimentar” leva ao Rapidex em nova aba com a própria origem', async ({ page }) => {
  await page.goto('/delivery/');
  const cta = page.locator('[data-provou] .provou__final a');
  await expect(cta).toHaveText(/Quero experimentar/);
  await expect(cta).toHaveAttribute('target', '_blank');
  const u = new URL((await cta.getAttribute('href'))!);
  expect(u.origin + u.pathname).toBe('https://pederapidex.com/roll');
  expect(u.searchParams.get('utm_content')).toBe('delivery_provas');
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('nenhum vídeo baixado nem criado sozinho', async ({ page }) => {
    const videos: string[] = [];
    page.on('request', (r) => { if (r.url().endsWith('.mp4')) videos.push(r.url()); });
    await page.goto('/delivery/', { waitUntil: 'load' });
    await page.locator('[data-provou]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    expect(videos).toEqual([]);
    await expect(page.locator('[data-provou] video')).toHaveCount(0);
  });
});

test.describe('com movimento', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('só o central toca; no máximo uma voz; fora da tela tudo para; a ação fixa não cobre os vídeos', async ({ page }) => {
    await page.goto('/delivery/', { waitUntil: 'load' });
    await page.locator('[data-provou] .stories--provou').scrollIntoViewIfNeeded();
    const central = page.locator('[data-provou] .story[data-pos="0"] video');
    await expect.poll(() => central.evaluate((v: HTMLVideoElement) => !v.paused), { timeout: 10000 }).toBe(true);
    // um vídeo de cada vez: os outros nem existem ou estão parados; voz só no central (ou convite, se recusada)
    const estado = await page.locator('[data-provou] video').evaluateAll((vs) => vs.map((v) => ({ central: v.closest('.story')!.getAttribute('data-pos') === '0', tocando: !(v as HTMLVideoElement).paused, voz: !(v as HTMLVideoElement).muted })));
    expect(estado.filter((e) => e.tocando).every((e) => e.central)).toBe(true);
    expect(estado.filter((e) => e.voz).length).toBeLessThanOrEqual(1);
    const comVoz = estado.some((e) => e.voz);
    const convite = await page.locator('[data-provou]').evaluate((r) => r.hasAttribute('data-convite'));
    expect(comVoz || convite, 'voz no central ou convite “Ouvir com som”').toBe(true);
    await expect(page.locator('[data-sticky-cta]')).not.toHaveClass(/is-visible/);
    // a seção sai da tela: nada toca
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect.poll(() => page.locator('[data-provou] video').evaluateAll((vs) => vs.every((v) => (v as HTMLVideoElement).paused))).toBe(true);
  });
});
