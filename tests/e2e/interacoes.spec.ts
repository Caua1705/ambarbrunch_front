// Experiência sem avisos internos (2026-12-11: a ordem dos blocos da home nova está em paginas.spec.ts). Os marcadores de
// prévia (material sem autorização, menu e capacidades a confirmar) existem só no build de revisão, por desenho.
import { test, expect } from '@playwright/test';

for (const url of ['/', '/reservar/', '/eventos/', '/delivery/', '/bio/']) {
  test(`${url}: sem textos internos de produção (“a confirmar” solto, “inaugura”, instruções de bastidor)`, async ({ page }) => {
    await page.goto(url);
    await expect(page.locator('.pending, .review-flag, [data-motion-toggle]')).toHaveCount(0);
    // o texto fora dos blocos de prévia
    const texto = (await page.locator('body').evaluate((b) => {
      const c = b.cloneNode(true) as HTMLElement; c.querySelectorAll('.aviso-revisao, script, style').forEach((e) => e.remove()); return c.innerText;
    })).toLowerCase();
    for (const t of ['a confirmar', 'autorização pendente', 'foto de referência', 'sem trilha sonora', 'ilustração animada', 'enquanto as reservas online', 'reservar pelo whatsapp', 'inaugura', 'lorem']) expect(texto, t).not.toContain(t);
  });
}
