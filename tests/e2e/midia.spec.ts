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
  page.on('request', (r) => { if (r.url().endsWith('.mp4')) videos.push(r.url()); });
  await page.goto('/', { waitUntil: 'load' });
  await page.locator('#experiencia').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  expect(videos).toEqual([]);
  for (const v of await page.locator('video').all()) {
    expect(await v.getAttribute('preload')).toBe('none');
    expect(await v.evaluate((el: HTMLVideoElement) => el.muted)).toBe(true);
  }
});

test.describe('reprodução', () => {
  test.use({ reducedMotion: 'no-preference' });
  // V3 (2026-12-12): o vídeo de página é o bloco `.midia[data-video]` (components/v3/Midia.astro + scripts/v3/video.js),
  // com o botão `[data-video-botao]` (“Pausar vídeo” / “Reproduzir vídeo”); antes, `.hcapa [data-vcapa]` e
  // `[data-vcapa-pausa]` (“Tocar vídeo”). A faixa de reações saiu da home: para tirar a capa da tela, rola até o rodapé.
  test('nada antes do load; toca o que está na tela, pausa o que saiu; botão de pausa funciona', async ({ page }) => {
    const pedidos: { url: string; antesDoLoad: boolean }[] = [];
    let carregou = false;
    page.on('load', () => { carregou = true; });
    page.on('request', (r) => { if (r.url().endsWith('.mp4')) pedidos.push({ url: r.url(), antesDoLoad: !carregou }); });
    await page.goto('/');
    const capa = page.locator('main > .capa [data-video]');
    const video = capa.locator('video');
    const parado = () => video.evaluate((v: HTMLVideoElement) => v.paused);
    await expect.poll(() => capa.evaluate((b) => b.hasAttribute('data-tocando')), { timeout: 8000 }).toBe(true);
    expect(pedidos.filter((p) => p.antesDoLoad)).toEqual([]);
    // vídeo da experiência (longe) ainda não pedido
    expect(pedidos.some((p) => /experiencia/.test(p.url))).toBe(false);
    const fonte = await video.getAttribute('src');
    await page.locator('footer#contato').scrollIntoViewIfNeeded();
    await expect.poll(parado).toBe(true);
    await expect(capa).not.toHaveAttribute('data-tocando', /.*/);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    const pausa = capa.locator('[data-video-botao]');
    await expect.poll(parado).toBe(false);
    // voltar à tela retoma o mesmo vídeo: a URL não é trocada nem baixada de novo
    expect(await video.getAttribute('src')).toBe(fonte);
    expect(pedidos.filter((p) => p.url.endsWith(fonte!)).length, 'um pedido só do vídeo da capa').toBe(1);
    await expect(pausa).toBeVisible();
    await expect(pausa).toHaveAttribute('aria-label', 'Pausar vídeo');
    await pausa.click();
    await expect.poll(parado).toBe(true);
    await expect(pausa).toHaveAttribute('aria-label', 'Reproduzir vídeo');
    // quem pausou foi a pessoa: sair e voltar à tela não retoma sozinho; o botão volta a tocar
    await page.locator('footer#contato').scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(600);
    expect(await parado()).toBe(true);
    await pausa.click();
    await expect.poll(parado).toBe(false);
    await expect(pausa).toHaveAttribute('aria-label', 'Pausar vídeo');
  });
});
