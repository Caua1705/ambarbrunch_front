// Navegação do site editorial (2026-12-11): cabeçalho com os seis itens do menu, UMA ação por página
// (data/canais.ts → ctaFixo), folha do menu no celular com entrada e saída animadas, ambientes que escolhem na comanda e
// rodapé com o contato. Substitui os testes da home de colagens (selo do menu no hero, dock com WhatsApp, Climas).
// V3 (2026-12-12, avaliação R1-02): a ação da página mora no CABEÇALHO em qualquer largura — não existe mais botão
// flutuante na base da tela. No celular ela só aparece quando não há na tela outro botão com o mesmo destino
// (scripts/v3/acao.js): `is-visible` e sem `aria-hidden="true"`.
import { test, expect, type Page } from '@playwright/test';

const visivel = (page: Page, sel: string) => page.locator(sel).evaluate((el) => el.classList.contains('is-visible') && el.getAttribute('aria-hidden') !== 'true');
const rolarAte = (page: Page, sel: string, dy = 60) => page.locator(sel).first().evaluate((el, d) => scrollTo({ top: el.getBoundingClientRect().top + scrollY + d, behavior: 'instant' }), dy);
const MENU = ['Início', 'Reservas', 'Cardápio', 'Delivery', 'Eventos', 'Contato'];
const PAGINAS: [string, string][] = [['/', 'Início'], ['/reservar/', 'Reservas'], ['/cardapio/', 'Cardápio'], ['/delivery/', 'Delivery'], ['/eventos/', 'Eventos']];

for (const [url, atual] of PAGINAS) {
  test(`${url}: menu com os seis itens, a página atual marcada, logo levando ao início`, async ({ page }) => {
    await page.goto(url);
    await expect(page.locator('.cab__marca')).toHaveAttribute('href', '/');
    await page.locator('.cab__menu').click();
    const folha = page.locator('dialog#menu');
    await expect(folha).toBeVisible();
    await expect(folha.locator('.sheet__nav a')).toHaveText(MENU);
    await expect(folha.locator('.sheet__nav a[aria-current="page"]')).toHaveText(atual);
    // contato só no rodapé: a folha não abre conversa nem perfil — exceto o pedido do delivery (13/12/2026), que vai ao
    // WhatsApp comercial único do Âmbar
    await expect(folha.locator('a[href*="wa.me"]:not([data-wa="delivery"]), a[href*="instagram"]')).toHaveCount(0);
    await expect(folha.locator('a[data-wa="delivery"]')).toHaveAttribute('href', /^https:\/\/wa\.me\/5585958551280\?text=/);
    await page.keyboard.press('Escape');
    await expect(folha).toBeHidden();
  });
}

// V3 (2026-12-12): no desktop o “Início” é a própria logo (components/v3/Cabecalho.astro); os outros cinco itens ficam em
// linha, com a ação da página ao lado. Os seis destinos do menu continuam todos no cabeçalho.
test('desktop: os seis destinos no cabeçalho (o “Início” é a logo), sem o botão de menu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/eventos/');
  const marca = page.locator('.cab__marca');
  await expect(marca).toBeVisible();
  await expect(marca).toHaveAttribute('href', '/');
  await expect(marca).toHaveAccessibleName(/página inicial/i);
  await expect(page.locator('.cab__nav')).toBeVisible();
  await expect(page.locator('.cab__nav a')).toHaveText(MENU.filter((item) => item !== 'Início'));
  await expect(page.locator('.cab__nav a[aria-current="page"]')).toHaveText('Eventos');
  // a ação da página fica no cabeçalho, com o rótulo inteiro (o curto é o do celular estreito)
  await expect(page.locator('.cab__acao')).toBeVisible();
  await expect(page.locator('.cab__acao .cab__acao-longo')).toBeVisible();
  await expect(page.locator('.cab__acao .cab__acao-longo')).toHaveText('Solicitar orçamento');
  await expect(page.locator('.cab__acao .cab__acao-curto')).toBeHidden();
  await expect(page.locator('.cab__menu')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('menu: abre pelo botão do cabeçalho, prende o foco, fecha com Esc e devolve o foco', async ({ page }) => {
  await page.goto('/');
  const abrir = page.locator('.cab__menu');
  await abrir.click();
  const folha = page.locator('dialog#menu');
  await expect(folha).toBeVisible();
  await expect(abrir).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => !!document.activeElement?.closest('dialog#menu'))).toBe(true);
  expect(await visivel(page, '[data-acao-pagina]')).toBe(false);
  await page.keyboard.press('Escape');
  await expect(folha).toBeHidden();
  await expect(abrir).toHaveAttribute('aria-expanded', 'false');
  await expect(abrir).toBeFocused();
});

test('menu: “Contato” fecha a folha e leva ao rodapé', async ({ page }) => {
  await page.goto('/reservar/');
  await page.locator('.cab__menu').click();
  await page.locator('.sheet__nav a', { hasText: 'Contato' }).click();
  await expect(page.locator('dialog#menu')).toBeHidden();
  await expect(page.locator('footer#contato')).toBeInViewport();
});

test.describe('entrada do menu sem salto', () => {
  test.use({ reducedMotion: 'no-preference' });
  for (const onde of ['topo', 'rolado'] as const) {
    test(`390 px, ${onde}: a folha sobe direto ao lugar — sem passar do ponto, sem vão na base, página parada`, async ({ page }) => {
      await page.goto('/');
      if (onde === 'rolado') await rolarAte(page, '#experiencia', 0);
      for (let vez = 0; vez < 2; vez++) {
        await page.waitForTimeout(500);
        await page.evaluate(() => {
          const s = document.querySelector<HTMLDialogElement>('dialog#menu')!; const y0 = scrollY; const t0 = performance.now();
          const w = window as unknown as { quadros: { vao: number; top: number; dy: number }[]; pronto: boolean; aberto: number }; w.quadros = []; w.pronto = false; w.aberto = 0;
          const f = (t: number) => { if (s.open) { if (!w.aberto) w.aberto = t; const r = s.getBoundingClientRect(); w.quadros.push({ vao: innerHeight - r.bottom, top: r.top, dy: scrollY - y0 }); } if ((w.aberto && t - w.aberto > 700) || t - t0 > 6000) w.pronto = true; else requestAnimationFrame(f); };
          requestAnimationFrame(f);
        });
        await page.locator('.cab__menu').click();
        await expect.poll(() => page.evaluate(() => (window as unknown as { pronto: boolean }).pronto), { timeout: 7000 }).toBe(true);
        const q = await page.evaluate(() => (window as unknown as { quadros: { vao: number; top: number; dy: number }[] }).quadros);
        expect(q.length, 'quadros da abertura').toBeGreaterThan(5);
        const final = q.at(-1)!.top;
        expect(Math.max(...q.map((x) => x.vao)), 'vão na base').toBeLessThanOrEqual(0.5);
        expect(Math.min(...q.map((x) => x.top)), 'nunca acima do lugar final').toBeGreaterThanOrEqual(final - 0.5);
        expect(Math.max(...q.map((x) => Math.abs(x.dy))), 'página atrás parada').toBe(0);
        await page.keyboard.press('Escape');
        await expect(page.locator('dialog#menu')).toBeHidden();
      }
    });
  }
});

test.describe('saída animada do menu', () => {
  test.use({ reducedMotion: 'no-preference' });
  for (const [modo, fechar] of [
    ['X', (p: Page) => p.locator('[data-menu-close]').click()],
    ['Esc', (p: Page) => p.keyboard.press('Escape')],
  ] as const) {
    // V3 (2026-12-12): a saída é a animação `sheet-sai` (styles/v3/cabecalho.css), na escala de movimento da V3
    // (120 / 180 / 240 ms — docs/design/v3/DESIGN-SYSTEM.md); no sistema anterior era `sheet-out`, de 250 a 400 ms
    test(`fecha pelo ${modo}: continua montado durante a saída (120–240 ms) e só então fecha`, async ({ page }) => {
      await page.goto('/');
      await page.locator('.cab__menu').click();
      const folha = page.locator('dialog#menu');
      await expect(folha).toBeVisible();
      await page.waitForTimeout(600);
      await fechar(page);
      expect(await folha.evaluate((d) => (d as HTMLDialogElement).open && d.hasAttribute('data-fechando'))).toBe(true);
      expect(await folha.evaluate((d) => getComputedStyle(d).animationName)).toBe('sheet-sai');
      const ms = await folha.evaluate((d) => parseFloat(getComputedStyle(d).animationDuration) * 1000);
      expect(ms).toBeGreaterThanOrEqual(120);
      expect(ms).toBeLessThanOrEqual(240);
      await expect(folha).toBeHidden();
    });
  }
});

// Uma ação por página, no cabeçalho, e NADA flutuando sobre o conteúdo (data/canais.ts → ctaFixo)
const ACOES: [string, string, string, RegExp][] = [
  ['/', 'Reservar mesa', 'Reservar', /^\/reservar\/$/],
  ['/cardapio/', 'Reservar mesa', 'Reservar', /^\/reservar\/$/],
  ['/reservar/', 'Reservar agora', 'Reservar', /^#reservar$/],
  ['/delivery/', 'Fazer pedido', 'Fazer pedido', /^https:\/\/wa\.me\/5585958551280\?text=Quero%20fazer%20um%20pedido$/],
  ['/eventos/', 'Solicitar orçamento', 'Orçamento', /^https:\/\/wa\.me\/5585958551280\?text=/],
];
for (const [url, texto, curto, destino] of ACOES) {
  test(`${url}: uma única ação da página, “${texto}”, no cabeçalho, com o destino certo e nada flutuando`, async ({ page }) => {
    await page.goto(url);
    const cta = page.locator('[data-acao-pagina]');
    await expect(cta).toHaveCount(1);
    expect(await cta.evaluate((a) => !!a.closest('.cab'))).toBe(true);
    await expect(cta.locator('.cab__acao-longo')).toHaveText(texto);
    await expect(cta.locator('.cab__acao-curto')).toHaveText(curto);
    expect(await cta.getAttribute('href')).toMatch(destino);
    // nenhum botão flutuante: nem a ação da página, nem o WhatsApp (o link de pular para o conteúdo só aparece no foco)
    const fixos = await page.$$eval('a, button', (els) => els.filter((e) => getComputedStyle(e).position === 'fixed' && !e.closest('dialog')).map((e) => e.className));
    expect(fixos.filter((c) => !String(c).includes('skip-link'))).toEqual([]);
  });
}

test('celular estreito (320 px): logo, ação com o rótulo curto e menu cabem no cabeçalho, sem rolagem lateral', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/eventos/');
  await rolarAte(page, '#espacos', 120);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(true);
  await expect(page.locator('.cab__acao .cab__acao-curto')).toBeVisible();
  await expect(page.locator('.cab__acao .cab__acao-longo')).toBeHidden();
  const caixa = (sel: string) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return { esq: r.left, dir: r.right, alt: r.height }; });
  const [marca, acao, menu] = [await caixa('.cab__marca'), await caixa('[data-acao-pagina]'), await caixa('.cab__menu')];
  expect(acao.esq - marca.dir, 'folga entre a logo e a ação').toBeGreaterThanOrEqual(8);
  expect(menu.esq - acao.dir, 'folga entre a ação e o menu').toBeGreaterThanOrEqual(4);
  expect(acao.alt, 'altura de toque da ação').toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('/bio/: sem cabeçalho, sem menu e sem ação da página', async ({ page }) => {
  await page.goto('/bio/');
  await expect(page.locator('.cab, dialog#menu, [data-acao-pagina]')).toHaveCount(0);
});

// Um destino, um botão por tela: com o “Reservar mesa” da capa à vista, a ação do cabeçalho fica oculta; quando ele sai
// da tela, ela entra. Nunca os dois ao mesmo tempo.
test('home: a ação do cabeçalho some enquanto o “Reservar mesa” da capa está na tela e volta quando ele sai', async ({ page }) => {
  await page.goto('/');
  await rolarAte(page, '[data-cta-trigger]', -300);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(false);
  await rolarAte(page, '#gastronomia', 200);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(true);
  await rolarAte(page, '[data-cta-trigger]', -300);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(false);
});

// 2026-12-12: com os cards de ambiente na tela (eles levam à comanda) ou com a própria comanda, a ação do cabeçalho não
// aparece; “Reservar agora” da capa leva até ela
test('/reservar/: a ação do cabeçalho some com os ambientes e com a comanda na tela; “Reservar agora” leva até ela', async ({ page }) => {
  await page.goto('/reservar/');
  await rolarAte(page, '#ambientes', 100);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(false);
  await rolarAte(page, '#reservar', 0);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(false);
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('[data-cta-trigger]').click();
  await expect.poll(() => page.locator('#reservar').evaluate((el) => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(82);   // scroll-margin = cabeçalho + 16 px (80), com folga de subpixel
});

test('/cardapio/: a ação do cabeçalho entra quando o “Reservar mesa” do topo sai da tela (nunca os dois juntos)', async ({ page }) => {
  await page.goto('/cardapio/');
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(false);
  await rolarAte(page, '#croissants', 0);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(true);
});

test('ação do cabeçalho oculta não recebe toque nem foco; visível, fica no cabeçalho e nunca na base da tela', async ({ page }) => {
  await page.goto('/');
  await rolarAte(page, '[data-cta-trigger]', -300);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(false);
  const cta = page.locator('[data-acao-pagina]');
  await expect.poll(() => cta.getAttribute('tabindex')).toBe('-1');
  // a ação oculta sai de cena com `visibility: hidden` (styles/v3/cabecalho.css): não sobra botão invisível clicável
  const inerte = () => cta.evaluate((el) => { const s = getComputedStyle(el); return s.visibility === 'hidden' || s.pointerEvents === 'none'; });
  const naBase = () => page.evaluate(() => [0.25, 0.5, 0.75].some((f) => !!document.elementFromPoint(innerWidth * f, innerHeight - 36)?.closest('[data-acao-pagina]')));
  const noCabecalho = () => cta.evaluate((el) => { const r = el.getBoundingClientRect(); const c = el.closest('.cab')!.getBoundingClientRect(); return r.top >= c.top && r.bottom <= c.bottom; });
  await expect.poll(inerte).toBe(true);
  expect(await naBase(), 'nada na faixa da base da tela é a ação da página').toBe(false);
  // depois de aparecer: visível, focável, dentro do cabeçalho — e a base da tela continua livre
  await rolarAte(page, '#gastronomia', 200);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(true);
  await expect.poll(inerte).toBe(false);
  expect(await cta.getAttribute('tabindex')).toBeNull();
  expect(await noCabecalho(), 'a ação fica dentro do cabeçalho').toBe(true);
  expect(await naBase(), 'visível: a base da tela continua livre').toBe(false);
  // e de novo oculta quando o botão da capa volta à tela (a saída é animada: espera assentar)
  await rolarAte(page, '[data-cta-trigger]', -300);
  await expect.poll(() => visivel(page, '[data-acao-pagina]')).toBe(false);
  await expect.poll(inerte).toBe(true);
  expect(await cta.getAttribute('tabindex')).toBe('-1');
});

test('ambientes: tocar no card escolhe o ambiente na comanda e rola até a reserva, sem reservar nada', async ({ page }) => {
  await page.goto('/reservar/');
  for (const [id, nome] of [['privativa', 'Sala privativa'], ['lounge', 'Lounge'], ['salao', 'Salão principal'], ['jardim', 'Jardim']]) {
    await rolarAte(page, '#ambientes', 200);
    // V3 (2026-12-12): os cards de ambiente são `a.ambiente[data-ambiente]` dentro de #ambientes (antes, `.ramb__lista`)
    await page.locator(`#ambientes a[data-ambiente="${id}"]`).click();
    await expect.poll(() => page.locator('#reservar').evaluate((el) => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(82);   // scroll-margin = cabeçalho + 16 px (80), com folga de subpixel
    await expect(page.locator('#reservar .chip[aria-checked="true"]')).toHaveText(nome);
  }
  expect(await page.evaluate(() => location.hash)).toBe('');
  await expect(page.locator('#reservar')).not.toContainText(/reserva confirmada|mesa reservada/i);
});

test('ambientes: acessível pelo teclado', async ({ page }) => {
  await page.goto('/reservar/');
  await page.locator('#ambientes a[data-ambiente="salao"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#reservar .chip[aria-checked="true"]')).toHaveText('Salão principal');
});

test('home: “Conhecer os ambientes e reservar” leva aos ambientes de /reservar/', async ({ page }) => {
  await page.goto('/');
  await page.locator('#experiencia a[href="/reservar/#ambientes"]').first().click();
  await expect(page).toHaveURL(/\/reservar\/#ambientes$/);
  await expect(page.locator('#ambientes')).toBeInViewport();
});

test('pular para o conteúdo: primeiro elemento focável', async ({ page, browserName }) => {
  await page.goto('/');
  const link = page.locator('.skip-link');
  if (browserName === 'webkit') await link.focus();
  else await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  await expect(link).toHaveAttribute('href', '#conteudo');
  await expect(page.locator('#conteudo')).toHaveCount(1);
});

test('rodapé: endereço, horário do salão, como chegar e os contatos do Âmbar — sem a Roll como marca à parte', async ({ page }) => {
  for (const url of ['/', '/reservar/', '/delivery/']) {
    await page.goto(url);
    const rod = page.locator('footer#contato');
    await expect(rod).toContainText('Rua Tavares Coutinho, 1580');
    await expect(rod).toContainText('Meireles');
    await expect(rod).toContainText('07h30 às 18h');
    await expect(rod).toContainText(/Segunda-feira\s*Fechado/);
    await expect(rod.locator('a[href*="google."], a[href*="maps.app.goo.gl"]')).toHaveCount(1);
    // 13/12/2026: o número comercial único, à vista e com link; o antigo 0369 não aparece mais
    await expect(rod.locator('a[href^="https://wa.me/5585958551280"]')).toHaveCount(1);
    await expect(rod).toContainText('(85) 95855-1280');
    await expect(rod.locator('a[href*="instagram.com/ambarbrunch"]')).toHaveCount(1);
    await expect(rod.locator('a[href*="roll.ofc"], a[href*="5585958550369"]')).toHaveCount(0);
    await expect(rod).not.toContainText('95855-0369');
    await expect(rod).not.toContainText(/\bRoll\b/);
  }
});

test('âncoras antigas da home continuam funcionando', async ({ page }) => {
  for (const [antiga, nova] of [['/#reservar', /\/reservar\/#reservar$/], ['/#ambientes', /\/reservar\/#ambientes$/], ['/#eventos', /\/eventos\/$/], ['/#roll', /\/delivery\/$/]] as const) {
    await page.goto(antiga);
    await expect(page, antiga).toHaveURL(nova);
  }
});
