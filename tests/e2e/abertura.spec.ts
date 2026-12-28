// Aberturas em tela cheia (28/12/2026, components/v4/Abertura.astro): o filme antes da página, uma vez por sessão, sempre
// pulável, e nunca no caminho de quem não pode ou não quer vê-lo.
import { test, expect, type Page } from '@playwright/test';

const raiz = (page: Page) => page.locator('html');
const aberta = async (page: Page) => {
  await expect(raiz(page)).not.toHaveClass(/com-abertura/, { timeout: 9000 });
  await expect(raiz(page)).not.toHaveClass(/sai-abertura/, { timeout: 4000 });
  await expect(page.locator('main > .capa [data-cta-trigger]')).toBeVisible();
  await expect(page.locator('main > .capa .abertura__fim img')).toBeVisible();
};

test.describe('com movimento', () => {
  test.use({ reducedMotion: 'no-preference' });

  for (const url of ['/', '/reservar/', '/delivery/', '/eventos/', '/cardapio/']) {
    test(`${url}: o filme cobre a tela, termina sozinho em menos de 5 s e a página aparece; não repete na sessão`, async ({ page }) => {
      await page.goto(url, { waitUntil: 'commit' });
      await expect(raiz(page)).toHaveClass(/com-abertura/);
      const palco = page.locator('.abertura');
      await expect(palco).toHaveClass(/abertura--toca/);
      const cobre = await palco.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top <= 0 && r.left <= 0 && r.bottom >= innerHeight && r.right >= innerWidth && !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('.abertura'); });
      expect(cobre).toBe(true);
      const v = palco.locator('video');
      expect(await v.evaluate((e: HTMLVideoElement) => ({ controles: e.controls, laco: e.loop, mudo: e.muted }))).toEqual({ controles: false, laco: false, mudo: true });
      expect(await v.evaluate((e: HTMLVideoElement) => e.duration)).toBeLessThan(5);
      await aberta(page);
      await page.goto('/privacidade/');
      await page.goto(url);
      await expect(raiz(page)).not.toHaveClass(/com-abertura/);
    });
  }

  test('“Pular abertura” encerra na hora, sem acionar o que está atrás', async ({ page }) => {
    await page.goto('/', { waitUntil: 'commit' });
    const pular = page.getByRole('button', { name: 'Pular abertura' });
    await pular.click();
    await expect(raiz(page)).not.toHaveClass(/com-abertura/);
    await aberta(page);
    expect(new URL(page.url()).pathname).toBe('/');
    await expect(pular).toBeHidden();
  });

  test('qualquer tecla também encerra', async ({ page }) => {
    await page.goto('/eventos/', { waitUntil: 'commit' });
    await expect(page.locator('.abertura')).toHaveClass(/abertura--toca/);
    await page.keyboard.press('Escape');
    await expect(raiz(page)).not.toHaveClass(/com-abertura/);
  });

  test('link com âncora vai direto ao ponto, sem filme', async ({ page }) => {
    await page.goto('/reservar/#reservar');
    await expect(raiz(page)).not.toHaveClass(/com-abertura/);
    await expect(page.locator('#reservar')).toBeInViewport();
  });

  test('filme que não chega: a página abre pronta', async ({ page }) => {
    await page.route(/abertura-.*\.(mp4|webm)/, () => { /* nunca responde */ });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(raiz(page)).not.toHaveClass(/com-abertura/, { timeout: 5000 });
    await expect(page.locator('main > .capa [data-cta-trigger]')).toBeVisible();
  });

  test('a transição não empurra o layout', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'o WebKit não mede layout-shift');
    await page.goto('/reservar/');
    await aberta(page);
    const cls = await page.evaluate(() => new Promise<number>((ok) => {
      let soma = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { soma += (e as unknown as { value: number }).value; })).observe({ type: 'layout-shift', buffered: true });
      setTimeout(() => ok(soma), 300);
    }));
    expect(cls).toBeLessThan(0.02);
  });
});

test('movimento reduzido: sem filme e sem baixar vídeo, capa com o último quadro', async ({ page }) => {
  const videos: string[] = [];
  page.on('request', (r) => { if (/\.(mp4|webm)$/.test(r.url())) videos.push(r.url()); });
  await page.goto('/');
  await aberta(page);
  expect(videos).toEqual([]);
});
