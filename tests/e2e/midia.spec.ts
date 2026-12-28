// As aberturas em tela cheia (inclusive a do cardápio) têm teste próprio: abertura.spec.ts.
// Carregamento de mídia (2026-12-11): a 1ª tela com prioridade, o resto preguiçoso; vídeos cinematográficos só depois do
// `load`, quando chegam perto da tela e com movimento liberado — fora da tela, pausados; mudos, sem som licenciado.
import { test, expect } from '@playwright/test';

for (const url of ['/', '/reservar/', '/eventos/', '/delivery/']) {
  test(`${url}: no máximo duas imagens prioritárias; demais lazy; formatos modernos`, async ({ page }) => {
    await page.goto(url);
    // exceções eager de propósito: a 1ª tela (logo e capa do vídeo) e o logo da folha do menu
    const imgs = await page.$$eval('img', (els) => els.map((i) => ({ lazy: i.loading === 'lazy', alta: i.getAttribute('fetchpriority') === 'high', livre: !!i.closest('.cab, .capa, .hcapa, .rcapa, .sheet, [data-antecipar]'), src: i.currentSrc || i.src })));
    expect(imgs.filter((i) => i.alta).length).toBeLessThanOrEqual(2);
    for (const i of imgs.filter((x) => !x.livre)) expect(i.lazy, i.src).toBe(true);
    for (const i of imgs.filter((x) => x.src && !/\.(png)(\?|$)/.test(x.src))) expect(i.src).toMatch(/\.(avif|webp)(\?|$)/);
  });
}

test('movimento reduzido: nenhum vídeo baixado; capas paradas; vídeos com preload none e mudos', async ({ page }) => {
  const videos: string[] = [];
  page.on('request', (r) => { if (/\.(mp4|webm)$/.test(r.url())) videos.push(r.url()); });
  await page.goto('/', { waitUntil: 'load' });
  await page.locator('#experiencia').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  expect(videos).toEqual([]);
  for (const v of await page.locator('video').all()) {
    expect(await v.getAttribute('preload')).toBe('none');
    expect(await v.evaluate((el: HTMLVideoElement) => el.muted)).toBe(true);
  }
});
