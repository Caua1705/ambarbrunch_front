// Autenticação e proteção das rotas do painel nos três modos (demo, api com backend falso, indisponível).
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { DEMO, API, INDISPONIVEL, BACKEND_FALSO, entrarDemo, post } from './apoio';

async function entrarApi(page: Page) {
  await page.goto(`${API}/admin/login`);
  await page.getByLabel('E-mail').fill('gerente@teste.invalid');
  await page.getByLabel('Senha', { exact: true }).fill('senha-certa');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(`${API}/admin`);
}

test.describe('rotas protegidas', () => {
  for (const base of [DEMO, API, INDISPONIVEL]) {
    test(`sem sessão, toda página manda para o login (${base.slice(-4)})`, async ({ request }) => {
      for (const p of ['/admin', '/admin/reservas', '/admin/financeiro', '/admin/estoque', '/admin/configuracoes']) {
        const r = await request.get(base + p, { maxRedirects: 0 });
        expect(r.status(), p).toBe(303);
        expect(r.headers().location).toMatch(/^\/admin\/login/);
      }
    });
    test(`sem sessão, a ponte da API responde 401 (${base.slice(-4)})`, async ({ request }) => {
      const r = await request.get(`${base}/admin/api/reservas`);
      expect(r.status()).toBe(401);
    });
  }

  test('cookie forjado de demonstração não abre o painel no modo api', async ({ request }) => {
    const r = await request.get(`${API}/admin`, { headers: { Cookie: 'ambar_painel=demo:admin' }, maxRedirects: 0 });
    expect(r.status()).toBe(303);
  });

  test('cabeçalhos de segurança e CSP sem unsafe-inline para scripts', async ({ request }) => {
    const r = await request.get(`${DEMO}/admin/login`);
    const h = r.headers();
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['cache-control']).toContain('no-store');
    expect(h['x-robots-tag']).toContain('noindex');
    const csp = h['content-security-policy'];
    expect(csp).toContain("frame-ancestors 'none'");
    const scripts = csp.split(';').find((d) => d.trim().startsWith('script-src'))!;
    expect(scripts).not.toContain('unsafe-inline');
    expect(scripts).not.toContain('unsafe-eval');
  });
});

test.describe('proteção contra requisição forjada', () => {
  test('login sem o cabeçalho do painel é recusado', async ({ request }) => {
    const r = await post(request, `${DEMO}/admin/api/sessao`, { demo: 'admin' });
    expect(r.status()).toBe(403);
  });
  test('ação de outra origem é recusada mesmo com sessão', async ({ page }) => {
    await entrarDemo(page);
    const r = await page.request.patch(`${DEMO}/admin/api/reservas/00000000-0000-4000-8000-000000000000/status`, { headers: { 'X-Painel': '1', Origin: 'https://site-malicioso.invalid', 'Content-Type': 'application/json' }, data: { status: 'cancelada' } });
    expect(r.status()).toBe(403);
  });
  test('a ponte não deixa chegar ao login nem subir de pasta', async ({ page }) => {
    await entrarDemo(page);
    expect((await page.request.get(`${DEMO}/admin/api/auth/me`)).status()).toBe(404);
    expect((await page.request.get(`${DEMO}/admin/api/..%2F..%2Fsaude`)).status()).toBe(404);
  });
});

test.describe('modo indisponível', () => {
  test('a tela de login explica e ninguém entra', async ({ page, request }) => {
    await page.goto(`${INDISPONIVEL}/admin/login`);
    await expect(page.getByText('ainda não está conectado ao sistema do Âmbar')).toBeVisible();
    await expect(page.getByLabel('E-mail')).toHaveCount(0);
    const r = await post(request, `${INDISPONIVEL}/admin/api/sessao`, { email: 'a@b.c', senha: 'x', demo: 'admin' }, { 'X-Painel': '1' });
    expect(r.status()).toBe(503);
  });
});

test.describe('modo api (backend falso)', () => {
  test('senha errada mostra erro humano e não cria sessão', async ({ page }) => {
    await page.goto(`${API}/admin/login`);
    await page.getByLabel('E-mail').fill('gerente@teste.invalid');
    await page.getByLabel('Senha', { exact: true }).fill('senha-errada');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible();
    expect((await page.context().cookies()).find((c) => c.name === 'ambar_painel')).toBeUndefined();
  });

  test('login real: cookie HttpOnly, token nunca no navegador e Bearer repassado ao backend', async ({ page, request }) => {
    await page.goto(`${API}/admin/login?volta=/admin/reservas`);
    await page.getByLabel('E-mail').fill('gerente@teste.invalid');
    await page.getByLabel('Senha', { exact: true }).fill('senha-certa');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForURL(`${API}/admin/reservas`);
    await expect(page.getByText('Cliente Real de Teste').filter({ visible: true })).toBeVisible();

    const cookie = (await page.context().cookies()).find((c) => c.name === 'ambar_painel')!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe('Strict');
    expect(cookie.path).toBe('/admin');
    // o token não aparece no HTML, no armazenamento nem em document.cookie
    const html = await page.content();
    expect(html).not.toContain('token-de-teste-nao-secreto');
    const noNavegador = await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.cookie);
    expect(noNavegador).not.toContain('token-de-teste');
    // o servidor do painel mandou o Bearer ao backend
    const ultimo = await (await request.get(`${BACKEND_FALSO}/__ultimo`)).json();
    expect(ultimo.authorization).toBe('Bearer token-de-teste-nao-secreto');
  });

  test('liberação controlada: só Visão Geral e Reservas; o resto bloqueado no menu, na página e na API', async ({ page }) => {
    await entrarApi(page);
    const nav = page.getByRole('navigation', { name: 'Módulos' });
    // sem item Clientes (a página saiu em 02/11) nem Atendimento (saiu do painel em 13/12/2026)
    await expect(nav.getByRole('listitem')).toHaveCount(2);
    await expect(nav.getByRole('link', { name: 'Reservas' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Clientes' })).toHaveCount(0);
    for (const m of ['Atendimento', 'Clube', 'Financeiro', 'Estoque']) await expect(nav.getByRole('link', { name: new RegExp(m) })).toHaveCount(0);
    for (const p of ['/admin/clube', '/admin/financeiro', '/admin/estoque']) {
      await page.goto(API + p);
      await expect(page.getByText('Este módulo ainda não foi liberado'), p).toBeVisible();
    }
    // /admin/atendimento não é mais página: cai no início do painel
    expect((await page.request.get(`${API}/admin/atendimento`, { maxRedirects: 0 })).headers().location).toBe('/admin');
    // a ponte recusa antes de chegar ao backend (o falso responderia 404)
    for (const r of ['financeiro/resumo', 'estoque/resumo', 'clube/resumo', 'atendimento/conversas', 'arquivos/x/url']) {
      const res = await page.request.get(`${API}/admin/api/${r}`);
      expect(res.status(), r).toBe(403);
      expect((await res.json()).codigo).toBe('modulo_nao_liberado');
    }
    expect((await page.request.get(`${API}/admin/api/reservas/ambientes`)).status()).toBe(200);
    // e nada de R$ 0,00 inventado na Visão Geral
    await page.goto(`${API}/admin`);
    await expect(page.getByText('Reservas de hoje')).toBeVisible();
    await expect(page.getByText('R$ 0,00')).toHaveCount(0);
  });

  test('volta= só aceita caminhos do painel (sem redirecionamento aberto)', async ({ page }) => {
    await page.goto(`${API}/admin/login?volta=https://site-malicioso.invalid/`);
    await page.getByLabel('E-mail').fill('gerente@teste.invalid');
    await page.getByLabel('Senha', { exact: true }).fill('senha-certa');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForURL(`${API}/admin`);
  });

  test('sair revoga o token no backend, apaga a sessão e diz o que isso significa', async ({ page, request }) => {
    await entrarApi(page);
    await page.getByRole('button', { name: /Gerente Teste/ }).click();
    await page.getByRole('menuitem', { name: 'Sair' }).click();
    await page.waitForURL(`${API}/admin/login?saiu=1`);
    await expect(page.getByText('Você saiu do painel.')).toBeVisible();
    expect((await (await request.get(`${BACKEND_FALSO}/__ultimo`)).json()).revogado).toBe(true);
    expect((await page.context().cookies()).find((c) => c.name === 'ambar_painel')).toBeUndefined();
    const r = await page.request.get(`${API}/admin`, { maxRedirects: 0 });
    expect(r.status()).toBe(303);
  });

  test('login com sessão já aberta oferece encerrar (saída que falhou antes não deixa acesso esquecido)', async ({ page }) => {
    await entrarApi(page);
    await page.goto(`${API}/admin/login`);
    await expect(page.getByText('Há uma sessão aberta neste navegador')).toBeVisible();
    await page.getByRole('button', { name: 'Encerrar sessão' }).click();
    await page.waitForURL(`${API}/admin/login?saiu=1`);
    expect((await page.context().cookies()).find((c) => c.name === 'ambar_painel')).toBeUndefined();
  });

  test('o login repassa ao backend o IP de quem entrou, assinado com a chave do painel (limite por pessoa)', async ({ page, request }) => {
    await entrarApi(page);
    const ultimo = await (await request.get(`${BACKEND_FALSO}/__ultimo`)).json();
    expect(ultimo.ip_do_login).toBe('127.0.0.1');
  });

  test('isolamento entre origens nos cabeçalhos', async ({ request }) => {
    const h = (await request.get(`${API}/admin/login`)).headers();
    expect(h['cross-origin-opener-policy']).toBe('same-origin');
    expect(h['cross-origin-resource-policy']).toBe('same-origin');
  });
});
