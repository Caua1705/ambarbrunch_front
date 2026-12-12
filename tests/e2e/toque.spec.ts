// Toque: sem o realce azul nativo em nada clicável; controles não selecionam texto; feedback próprio de pressionar;
// textos informativos e campos continuam selecionáveis; foco de teclado continua visível.
import { test, expect } from '@playwright/test';

const TRANSPARENTE = /^(transparent|rgba\(0, 0, 0, 0\))$/;

test('nenhum elemento clicável com realce de toque (-webkit-tap-highlight-color) visível', async ({ page }) => {
  await page.goto('/');
  const comRealce = await page.$$eval('a, button, summary, label, [role="button"], input, select, textarea, [tabindex]', (els) =>
    els.map((e) => ({ el: `${e.tagName.toLowerCase()}.${(e as HTMLElement).className}`, cor: getComputedStyle(e).getPropertyValue('-webkit-tap-highlight-color') }))
      .filter((x) => x.cor && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(x.cor)));
  expect(comRealce).toEqual([]);
  const raiz = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('-webkit-tap-highlight-color'));
  if (raiz) expect(raiz).toMatch(TRANSPARENTE);
  // o WebKit do Playwright no Windows não implementa a propriedade (é do WebKit de iOS/Android): lá não há realce a tirar
  if (!(await page.evaluate(() => CSS.supports('-webkit-tap-highlight-color', 'transparent')))) return;
  const regra = await page.evaluate(() => {
    // as regras ficam dentro de @layer: percorre os grupos
    const todas = (rs: CSSRuleList): CSSRule[] => [...rs].flatMap((r) => ('cssRules' in r ? [r, ...todas((r as CSSGroupingRule).cssRules)] : [r]));
    return [...document.styleSheets].flatMap((s) => { try { return todas(s.cssRules); } catch { return []; } })
      // o minificador pode juntar seletores (“html, *, ::before, ::after”): basta o html estar na lista
      .some((r) => r instanceof CSSStyleRule && r.selectorText.split(',').map((s) => s.trim()).includes('html') && /tap-highlight-color:\s*transparent/.test(r.cssText));
  });
  expect(regra).toBe(true);
});

test('controles não selecionam texto; textos e campos seguem selecionáveis', async ({ page }) => {
  await page.goto('/');
  const sel = (s: string) => page.locator(s).first().evaluate((e) => getComputedStyle(e).userSelect || getComputedStyle(e).webkitUserSelect);
  // V3 (2026-12-12): os controles da home são o botão do menu, o de fechar a folha e o de pausa dos vídeos; os textos, o
  // apoio da capa e o rodapé. (Os seletores antigos — `.hero__foot .btn`, `.menu-btn`, `.provou__seta`, `.footer__texto`…
  // — não existem mais: com eles o teste passava sem conferir nada.)
  const controles = ['.cab__menu', '.sheet__fechar', '[data-video-botao]'];
  const textos = ['main > .capa h1', '.capa__sub', '.rodape__texto'];
  for (const s of [...controles, ...textos]) expect(await page.locator(s).count(), `${s} existe na home`).toBeGreaterThan(0);
  for (const s of controles) expect(await sel(s), s).toBe('none');
  for (const s of textos) expect(await sel(s), s).not.toBe('none');
  const campo = page.locator('input:not([type="hidden"]), textarea').first();
  if (await campo.count()) expect(await campo.evaluate((e) => getComputedStyle(e).userSelect)).not.toBe('none');
});

test('pressionar dá retorno próprio (afunda) e soltar volta', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit móvel não aplica :active pelo mouse sintético (coberto no Chromium)');
  await page.goto('/');
  // V3 (2026-12-12): o retorno de pressão é o do botão `.bt` (styles/v3/botao.css: `scale: .985`, baixa amplitude). Antes
  // o teste usava a seta do carrossel (`.provou__seta`, 0.96), que não existe mais — e ficava pulado na home.
  const botao = page.locator('main > .capa a.bt[data-cta-trigger]');
  await expect(botao).toBeVisible();
  // só o retorno visual: o clique não navega (nada de sair da página no meio do teste)
  await botao.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  const escala = () => botao.evaluate((e) => getComputedStyle(e).scale);
  expect(await escala()).toMatch(/^(none|1)$/);
  const box = (await botao.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect.poll(escala).toBe('0.985');
  await page.mouse.up();
  await expect.poll(escala).toMatch(/^(none|1)$/);
  await expect(page).toHaveURL(/\/$/);
});

test('foco de teclado continua visível nos controles (contorno do Design System)', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Tab no WebKit não percorre botões por padrão (preferência do sistema)');
  await page.goto('/');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const contorno = await page.evaluate(() => { const e = document.activeElement!; const s = getComputedStyle(e); return { tag: e.tagName, estilo: s.outlineStyle, largura: s.outlineWidth }; });
  expect(contorno.estilo, contorno.tag).not.toBe('none');
  expect(contorno.largura).not.toBe('0px');
});
