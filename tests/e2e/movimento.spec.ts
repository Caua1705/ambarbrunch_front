// Movimento (2026-12-11): reduzido respeitado, sem botão de pausa geral no site (decisão de 2026-10-17; os vídeos têm o
// próprio botão), nada segurando o scroll. A entrada animada do hero de colagens saiu com a home antiga: a capa nova
// aparece pronta (título e logo nunca transparentes).
// V3 (2026-12-12): a capa não tem logo própria (a marca é a do cabeçalho) e os blocos não têm revelação animada
// (docs/design/v3/DESIGN-SYSTEM.md, “Movimento: 120 / 180 / 240 ms, baixa amplitude”): entram na tela já inteiros.
import { test, expect, type Locator } from '@playwright/test';

// opacidade que a pessoa vê: a do elemento vezes a de cada ancestral (um pai transparente esconde o filho)
const opacidade = (alvo: Locator) => alvo.evaluate((e) => {
  let o = 1;
  for (let n: Element | null = e; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
  return o;
});

test.describe('com movimento normal', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('sem botão de pausa geral e sem pausa antiga presa; capa já visível no 1º quadro', async ({ page }) => {
    // uma pausa salva por versões anteriores não pode deixar o site parado sem botão para voltar
    await page.addInitScript(() => { try { localStorage.setItem('ambar:motion', 'paused'); } catch { /* bloqueado */ } });
    // 28/12/2026: a abertura em tela cheia (abertura.spec.ts) já vista nesta sessão
    await page.addInitScript(() => { try { sessionStorage.setItem('ambar:aberturas', 'home'); } catch { /* bloqueado */ } });
    await page.goto('/');
    await expect(page.locator('[data-motion-toggle]')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-motion', 'paused');
    expect(await page.evaluate(() => localStorage.getItem('ambar:motion'))).toBeNull();
    // V3: título, foto e ação da capa e a marca do cabeçalho (antes, `.hcapa__titulo` e `.hcapa__logo img`)
    for (const sel of ['main > .capa h1', 'main > .capa .abertura__fim img', 'main > .capa [data-cta-trigger]', '.cab__marca img']) {
      await expect(page.locator(sel), sel).toBeVisible();
      expect(await opacidade(page.locator(sel)), sel).toBe(1);
    }
  });

  // V3: não há mais `[data-ed-revela]` (a revelação ao rolar saiu); a intenção é a mesma — o que entra na tela fica inteiro
  test('blocos entram na tela inteiros (nada preso transparente à espera de animação)', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-reveal], [data-ed-revela]')).toHaveCount(0);
    const pecas = page.locator('#gastronomia .cozinha__indice > li');
    expect(await pecas.count()).toBeGreaterThan(0);
    for (const peca of await pecas.all()) {
      await peca.scrollIntoViewIfNeeded();
      await expect.poll(() => opacidade(peca)).toBe(1);
      await expect.poll(() => opacidade(peca.locator('img').first())).toBe(1);
      await expect.poll(() => opacidade(peca.locator('.cozinha__nome'))).toBe(1);
    }
    for (const sel of ['#gastronomia h2', '#experiencia h2', '#experiencia a[href="/reservar/#ambientes"]', 'footer#contato']) {
      const alvo = page.locator(sel).first();
      await alvo.scrollIntoViewIfNeeded();
      await expect.poll(() => opacidade(alvo), { message: sel }).toBe(1);
    }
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
