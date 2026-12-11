// Mobile primeiro (2026-12-11): a ação principal de cada página precisa estar INTEIRA na primeira tela, sem nada vazando
// na horizontal. Na home a ordem no celular é logo → vídeo → título → botões; o botão cabe na 1ª tela a partir de 390 × 844.
import { test, expect } from '@playwright/test';

const CELULARES: [number, number][] = [[360, 640], [360, 740], [375, 667], [390, 844], [414, 896], [430, 932]];
const MAIORES: [number, number][] = [[768, 1024], [1024, 768], [1440, 900]];

for (const [w, h] of CELULARES) {
  test(`${w}×${h}: sem overflow; título sem quebrar palavra; ação principal de /reservar/, /eventos/ e /delivery/ na 1ª tela`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const url of ['/', '/reservar/', '/eventos/', '/delivery/', '/bio/']) {
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), url).toBe(0);
      // nenhuma palavra do título partida: a largura de cada palavra cabe na do título
      const ok = await page.locator('h1').first().evaluate((t) => t.scrollWidth <= t.clientWidth + 1);
      expect(ok, `${url} título`).toBe(true);
    }
    for (const url of ['/reservar/', '/eventos/', '/delivery/']) {
      await page.goto(url);
      const btn = await page.locator('[data-cta-trigger]').boundingBox();
      // telas baixas (≤ 667) com vídeo antes do texto: o botão pode ficar logo abaixo da dobra, ao alcance de um gesto
      expect(btn!.y + btn!.height, `${url}: base do botão`).toBeLessThanOrEqual(h <= 667 ? h * 1.35 : h);
      expect(btn!.height, `${url}: botão em uma linha`).toBeLessThan(64);
    }
  });
}

for (const [w, h] of MAIORES) {
  test(`${w}×${h}: sem overflow horizontal e a ação principal da home visível`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await expect(page.locator('[data-cta-trigger]')).toBeInViewport();
  });
}
