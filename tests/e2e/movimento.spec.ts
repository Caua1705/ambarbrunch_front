// Movimento (2026-12-11): reduzido respeitado, sem botão de pausa geral no site (decisão de 2026-10-17; os vídeos têm o
// próprio botão), nada segurando o scroll. A entrada animada do hero de colagens saiu com a home antiga: a capa nova
// aparece pronta (título e logo nunca transparentes) e os blocos se revelam ao entrar na tela.
import { test, expect } from '@playwright/test';

test.describe('com movimento normal', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('sem botão de pausa geral e sem pausa antiga presa; capa já visível no 1º quadro', async ({ page }) => {
    // uma pausa salva por versões anteriores não pode deixar o site parado sem botão para voltar
    await page.addInitScript(() => { try { localStorage.setItem('ambar:motion', 'paused'); } catch { /* bloqueado */ } });
    await page.goto('/');
    await expect(page.locator('[data-motion-toggle]')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-motion', 'paused');
    expect(await page.evaluate(() => localStorage.getItem('ambar:motion'))).toBeNull();
    for (const sel of ['.hcapa__titulo', '.hcapa__logo img']) expect(Number(await page.locator(sel).evaluate((e) => getComputedStyle(e).opacity)), sel).toBe(1);
  });

  test('blocos se revelam ao entrar na tela e ficam inteiros', async ({ page }) => {
    await page.goto('/');
    const card = page.locator('.gastro__grade [data-ed-revela]').first();
    await card.scrollIntoViewIfNeeded();
    await expect.poll(() => card.evaluate((e) => Number(getComputedStyle(e).opacity))).toBe(1);
  });

  test('o scroll não é sequestrado (sem listeners de wheel/touch bloqueantes, sem smooth scroll por JS)', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright: "Mouse wheel is not supported in mobile WebKit" (verificado; coberto no Chromium)');
    await page.goto('/');
    const antes = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 1200);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(antes + 600);
  });
});

test.describe('com movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });

  for (const url of ['/', '/reservar/', '/eventos/', '/delivery/', '/bio/']) {
    test(`${url}: nenhuma animação infinita, nada escondido, nenhum vídeo tocando`, async ({ page }) => {
      await page.goto(url);
      const infinitas = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).length);
      expect(infinitas).toBe(0);
      const ocultos = await page.$$eval('[data-reveal], [data-ed-revela]', (els) => els.filter((e) => Number(getComputedStyle(e).opacity) < 1).length);
      expect(ocultos).toBe(0);
      expect(await page.$$eval('video', (vs) => vs.filter((v) => !(v as HTMLVideoElement).paused).length)).toBe(0);
    });
  }
});
