// AVALIAÇÃO INDEPENDENTE (papel D) — fluxo de reserva no build SIMULADO (porta 4421). Nenhuma reserva real é criada.
//   node scripts/_avaliacao-reserva.mjs [--base http://127.0.0.1:4421] [--w 390] [--h 844] [--tag m]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4421').replace(/\/$/, '');
if (!/127\.0\.0\.1:4421/.test(BASE)) { console.error('Só no build simulado (4421).'); process.exit(1); }
const W = +arg('w', '390'), H = +arg('h', '844'), TAG = arg('tag', 'm');
const OUT = path.resolve(arg('out', 'C:/Users/Arenapc/Desktop/AMBAR_V3_12-12/capturas/v3-r2-estados'));
fs.mkdirSync(OUT, { recursive: true });
const celular = W < 900;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: celular ? 2 : 1, isMobile: celular, hasTouch: celular, locale: 'pt-BR' });
const page = await ctx.newPage();
const externos = [];
// trava qualquer saída para fora do servidor local (WhatsApp, loja, API, mapas)
await ctx.route((u) => !/^http:\/\/127\.0\.0\.1:4421\//.test(u.toString()) && !u.toString().startsWith('data:') && !u.toString().startsWith('blob:'), (r) => { externos.push(r.request().method() + ' ' + r.request().url().slice(0, 120)); r.abort(); });
const erros = [];
page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => erros.push('pageerror ' + String(e).slice(0, 200)));

const estado = () => page.evaluate(() => {
  const f = document.querySelector('form.ticket') || document.querySelector('[data-reserva] form') || document.querySelector('[data-reserva]');
  const r = (el) => { const b = el.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top) }; };
  const cab = document.querySelector('[data-cabecalho]')?.getBoundingClientRect();
  const fx = document.querySelector('[data-sticky-cta]');
  const fxv = fx ? (() => { const cs = getComputedStyle(fx); const b = fx.getBoundingClientRect(); return cs.visibility !== 'hidden' && +cs.opacity > 0.5 && b.top < innerHeight - 4 && cs.pointerEvents !== 'none'; })() : false;
  const lab = (el) => (el.getAttribute('aria-label') || (el.id && document.querySelector(`label[for="${el.id}"]`)?.innerText) || el.closest('label')?.innerText || el.placeholder || '').replace(/\s+/g, ' ').trim();
  return {
    url: location.pathname + location.search + location.hash, scrollY: Math.round(scrollY), etapa: f?.getAttribute?.('data-etapa') || null, busy: f?.getAttribute?.('aria-busy') || null,
    formTop: f ? Math.round(f.getBoundingClientRect().top) : null, cabBottom: cab ? Math.round(cab.bottom) : null,
    texto: (f?.innerText || '').replace(/\n{2,}/g, '\n').slice(0, 1400),
    campos: f ? [...f.querySelectorAll('input, select, textarea')].map((i) => ({ name: i.name, type: i.type, id: i.id, autocomplete: i.autocomplete, inputmode: i.inputMode, required: i.required, invalid: i.getAttribute('aria-invalid'), describedby: i.getAttribute('aria-describedby'), valor: i.type === 'checkbox' ? i.checked : i.value, rotulo: lab(i), ...r(i), fontPx: parseFloat(getComputedStyle(i).fontSize) })) : [],
    botoes: f ? [...f.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => ({ t: (b.getAttribute('aria-label') || b.innerText).replace(/\s+/g, ' ').trim().slice(0, 40), dis: b.disabled || b.getAttribute('aria-disabled'), chk: b.getAttribute('aria-checked') ?? b.getAttribute('aria-pressed') ?? b.getAttribute('aria-selected'), ...r(b) })) : [],
    alertas: [...document.querySelectorAll('[role="alert"], [aria-live] , .erro, .campo__erro, [data-erro]')].map((a) => a.innerText?.trim()).filter(Boolean).slice(0, 8),
    foco: (() => { const a = document.activeElement; return a ? `${a.tagName}${a.id ? '#' + a.id : ''}.${(a.className || '').toString().slice(0, 30)} "${(a.getAttribute('aria-label') || a.innerText || a.value || '').toString().replace(/\s+/g, ' ').slice(0, 40)}"` : null; })(),
    fixoVisivel: fxv,
  };
});
const foto = async (nome, full = false) => { await page.screenshot({ path: path.join(OUT, `reserva-${TAG}-${nome}.png`), fullPage: full }); };
const log = (rot, e, extra = {}) => { const { texto, campos, botoes, ...resto } = e; console.log(`\n=== ${rot}`); console.log(JSON.stringify({ ...resto, ...extra })); console.log('TEXTO:', texto.replace(/\n/g, ' | ').slice(0, 900)); if (campos.length) console.log('CAMPOS:', JSON.stringify(campos)); console.log('BOTÕES:', botoes.map((b) => `${b.t}${b.chk != null ? '[' + b.chk + ']' : ''}${b.dis ? '(off)' : ''} ${b.w}x${b.h}`).join(' · ')); };

try {
  await page.goto(BASE + '/reservar/', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2500);
  await foto('00-topo');
  // 1 · tocar no cartão de um ambiente pré-seleciona no formulário?
  const cartao = page.locator('a[data-ambiente="lounge"]').first();
  await cartao.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await foto('01a-ambientes');
  await cartao.click();
  await page.waitForTimeout(1600);
  let e = await estado();
  log('1 · toque no cartão "Lounge"', e);
  await foto('01b-apos-cartao-lounge');
  // outro ambiente pelo cartão, para ver se troca
  await page.evaluate(() => document.querySelector('#ambientes')?.scrollIntoView());
  await page.waitForTimeout(500);
  await page.locator('a[data-ambiente="privativa"]').first().click();
  await page.waitForTimeout(1600);
  e = await estado(); log('1b · toque no cartão "Sala privativa"', e);
  await foto('01c-apos-cartao-privativa');

  // 2 · pessoas: limites
  const mais = page.getByRole('button', { name: 'Mais uma pessoa' }); const menos = page.getByRole('button', { name: 'Menos uma pessoa' });
  for (let i = 0; i < 6; i++) { if (await menos.isEnabled().catch(() => false)) await menos.click(); }
  const minimo = await page.locator('.stepper output').innerText();
  for (let i = 0; i < 30; i++) { if (await mais.isEnabled().catch(() => false)) await mais.click(); else break; }
  const maximo = await page.locator('.stepper output').innerText();
  e = await estado(); log('2 · pessoas (limites)', e, { minimo, maximo });
  await foto('02-pessoas-maximo');
  for (let i = 0; i < 40; i++) { const v = +(await page.locator('.stepper output').innerText()); if (v <= 4) break; await menos.click(); }

  // 3 · continuar sem data
  const enviar = page.locator('form.ticket button[type="submit"]');
  await enviar.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await enviar.click(); await page.waitForTimeout(900);
  e = await estado(); log('3 · "Continuar" sem data/horário', e);
  await foto('03-erro-sem-data');

  // 4 · calendário
  const campoData = page.locator('.data-campo');
  if (await campoData.count()) { await campoData.scrollIntoViewIfNeeded(); await campoData.click(); await page.waitForTimeout(1200); }
  const cal = await page.evaluate(() => {
    const dias = [...document.querySelectorAll('#rf-cal button, .cal button')];
    return { total: dias.length, exemplo: dias.slice(0, 50).map((d) => ({ t: d.innerText.trim(), aria: d.getAttribute('aria-label'), dis: d.disabled || d.getAttribute('aria-disabled') === 'true', w: Math.round(d.getBoundingClientRect().width), h: Math.round(d.getBoundingClientRect().height) })), titulo: document.querySelector('.cal__mes, .cal [aria-live], .cal__titulo')?.innerText, semana: [...document.querySelectorAll('.cal__semana *, .cal abbr, .cal th')].map((x) => x.innerText + (x.getAttribute('title') || x.getAttribute('aria-label') ? `(${x.getAttribute('title') || x.getAttribute('aria-label')})` : '')).slice(0, 7) };
  });
  console.log('\n=== 4 · calendário'); console.log(JSON.stringify(cal));
  e = await estado(); log('4 · calendário aberto', e);
  await foto('04-calendario');
  // escolhe o primeiro dia habilitado que não seja "mês anterior/próximo"
  const dia = page.locator('#rf-cal button:not([disabled]):not([aria-disabled="true"])').filter({ hasText: /^\d{1,2}$/ }).first();
  const diaTxt = await dia.innerText().catch(() => null); const diaAria = await dia.getAttribute('aria-label').catch(() => null);
  await dia.click(); await page.waitForTimeout(1800);
  e = await estado(); log(`5 · dia escolhido (${diaTxt} · ${diaAria})`, e);
  await foto('05-horarios');
  const slots = await page.evaluate(() => [...document.querySelectorAll('.ticket__resto fieldset button, [aria-labelledby="rf-l4"] button, .slots button, .ticket__slots button')].map((b) => ({ t: b.innerText.trim(), dis: b.disabled, chk: b.getAttribute('aria-checked') ?? b.getAttribute('aria-pressed'), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) })));
  console.log('SLOTS:', JSON.stringify(slots));
  // continuar sem horário
  await enviar.scrollIntoViewIfNeeded(); await enviar.click(); await page.waitForTimeout(800);
  e = await estado(); log('5b · "Continuar" com data e sem horário', e);
  await foto('05b-erro-sem-horario');
  const slot = page.locator('.ticket__resto fieldset button:not([disabled])').first();
  if (await slot.count()) { await slot.scrollIntoViewIfNeeded(); await slot.click(); await page.waitForTimeout(600); }
  e = await estado(); log('6 · horário escolhido', e);
  await foto('06-horario-escolhido');
  await foto('06-pagina-inteira', true);
  await enviar.scrollIntoViewIfNeeded(); await enviar.click(); await page.waitForTimeout(1500);
  e = await estado(); log('7 · etapa seguinte (dados)', e);
  await foto('07-dados');
  // enviar vazio
  const enviar2 = page.locator('form.ticket button[type="submit"]');
  await enviar2.scrollIntoViewIfNeeded(); await enviar2.click(); await page.waitForTimeout(900);
  e = await estado(); log('8 · enviar com campos vazios', e);
  await foto('08-erros-vazios');
  // preencher errado
  const campos = e.campos;
  const preencher = async (sel, v) => { const l = page.locator(sel).first(); if (await l.count()) { await l.scrollIntoViewIfNeeded(); await l.fill(v); return true; } return false; };
  await preencher('form.ticket input[name*="nome" i], form.ticket input[autocomplete="name"]', 'A');
  await preencher('form.ticket input[type="tel"], form.ticket input[name*="tel" i], form.ticket input[name*="whats" i]', '123');
  await preencher('form.ticket input[type="email"]', 'x@');
  await enviar2.scrollIntoViewIfNeeded(); await enviar2.click(); await page.waitForTimeout(900);
  e = await estado(); log('9 · enviar com dados inválidos', e);
  await foto('09-erros-invalidos');
  // preencher certo (dados fictícios)
  await preencher('form.ticket input[name*="nome" i], form.ticket input[autocomplete="name"]', 'Teste Avaliação');
  await preencher('form.ticket input[type="tel"], form.ticket input[name*="tel" i], form.ticket input[name*="whats" i]', '85999990000');
  await preencher('form.ticket input[type="email"]', 'teste@example.com');
  for (const cb of await page.locator('form.ticket input[type="checkbox"]').all()) { const nome = await cb.getAttribute('name'); const req = await cb.evaluate((x) => x.required); console.log('checkbox', nome, 'required', req); }
  // marca só os obrigatórios (ou o primeiro, se nenhum estiver marcado como required)
  const cbs = await page.locator('form.ticket input[type="checkbox"]').all();
  for (const cb of cbs) { if (await cb.evaluate((x) => x.required || /consent|privac|termo|aceit/i.test(x.name + x.id))) await cb.check({ force: true }).catch(() => {}); }
  await page.waitForTimeout(300);
  e = await estado(); log('10 · preenchido', e);
  await foto('10-preenchido');
  await foto('10-pagina-inteira', true);
  await enviar2.scrollIntoViewIfNeeded(); await enviar2.click(); await page.waitForTimeout(700);
  e = await estado(); log('11 · logo após enviar (carregando?)', e);
  await foto('11-enviando');
  await page.waitForTimeout(3500);
  e = await estado(); log('12 · depois de 4 s', e);
  await foto('12-resultado');
  await foto('12-resultado-inteira', true);
  // se houver botão de confirmar/revisar, segue uma vez
  const prox = page.locator('form.ticket button[type="submit"]');
  if (await prox.count() && await prox.isVisible().catch(() => false)) {
    const t = await prox.innerText();
    console.log('há outro envio:', t);
    await prox.scrollIntoViewIfNeeded(); await prox.click(); await page.waitForTimeout(4500);
    e = await estado(); log('13 · após segundo envio', e);
    await foto('13-resultado');
    await foto('13-resultado-inteira', true);
  }
  const fim = await page.evaluate(() => ({ url: location.href, h1: document.querySelector('h1')?.innerText, corpo: document.querySelector('main')?.innerText.slice(0, 1200), links: [...document.querySelectorAll('main a[href]')].map((a) => a.innerText.trim().slice(0, 40) + ' → ' + a.getAttribute('href').slice(0, 110)) }));
  console.log('\n=== FIM'); console.log(JSON.stringify(fim, null, 1));
} catch (err) { console.log('FALHA NO ROTEIRO:', String(err).slice(0, 600)); await foto('zz-falha').catch(() => {}); }
console.log('\nSAÍDAS BLOQUEADAS:', JSON.stringify([...new Set(externos)]));
console.log('ERROS DE CONSOLE:', JSON.stringify([...new Set(erros)]));
await browser.close();
