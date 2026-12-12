// utilitário temporário (não versionar): confere as correções da avaliação R1 num build local. Só leitura — nenhuma
// saída para fora do servidor local (WhatsApp, loja, API e mapas são bloqueados) e a reserva só no modo simulado.
//   node scripts/_conferir.mjs --base http://127.0.0.1:4422 [--out <pasta>] [--so cab,capa,reserva,foco,vitrine,eventos]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4422').replace(/\/$/, '');
const OUT = path.resolve(arg('out', 'C:/Users/Arenapc/Desktop/AMBAR_V3_12-12/capturas/v3-r3-conferencia'));
const SO = arg('so', 'cab,capa,reserva,foco,vitrine,eventos').split(',');
fs.mkdirSync(OUT, { recursive: true });
const nome = (r) => (r === '/' ? 'home' : r.replace(/\//g, ''));
const falhas = [];
const ok = (cond, msg) => { console.log(`${cond ? '  ok   ' : '  FALHA'} ${msg}`); if (!cond) falhas.push(msg); };

const browser = await chromium.launch();
const abrir = async (w, h, extra = {}) => {
  const cel = w < 900;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: cel ? 2 : 1, isMobile: cel, hasTouch: cel, locale: 'pt-BR', reducedMotion: 'reduce', ...extra });
  await ctx.route((u) => { const s = u.toString(); return !s.startsWith(BASE) && !/^(data|blob|about):/.test(s); }, (r) => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('  pageerror:', String(e).slice(0, 200)); falhas.push(`pageerror ${String(e).slice(0, 120)}`); });
  return { ctx, page };
};
const ir = async (page, rota) => { await page.goto(BASE + rota, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(900); };
const acao = (page) => page.evaluate(() => {
  const a = document.querySelector('[data-acao-pagina]');
  if (!a) return null;
  const cs = getComputedStyle(a); const r = a.getBoundingClientRect();
  return { visivel: cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.9, texto: a.innerText.trim(), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), dir: Math.round(r.right), tab: a.getAttribute('tabindex'), oculto: a.getAttribute('aria-hidden') };
});

// ---------------------------------------------------------------- cabeçalho e ação da página
if (SO.includes('cab')) {
  for (const [w, h] of [[320, 640], [360, 780], [390, 844], [430, 932], [768, 1024], [1440, 900]]) {
    const { ctx, page } = await abrir(w, h);
    for (const rota of ['/', '/reservar/', '/cardapio/', '/delivery/', '/eventos/']) {
      console.log(`\n[cab] ${rota} · ${w}x${h}`);
      await ir(page, rota);
      const topo = await page.evaluate(() => {
        const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(b.left), d: Math.round(b.right), h: Math.round(b.height), vis: cs.display !== 'none' && cs.visibility !== 'hidden' }; };
        const fixos = [...document.querySelectorAll('a, button')].filter((e) => getComputedStyle(e).position === 'fixed' && !e.closest('dialog') && !e.closest('.consent') && !e.classList.contains('skip-link')).map((e) => e.className);
        // contra a largura útil (clientWidth): o cardápio guarda a calha da barra de rolagem (scrollbar-gutter)
        return { sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth, marca: r('.cab__marca'), acao: r('[data-acao-pagina]'), menu: r('.cab__menu'), nav: r('.cab__nav'), fixos, cab: Math.round(document.querySelector('.cab').getBoundingClientRect().height) };
      });
      // negativo = calha da barra de rolagem guardada (cardápio: scrollbar-gutter: stable), não sobra lateral
      ok(topo.sobra <= 0, `sem rolagem lateral (sobra ${topo.sobra})`);
      ok(topo.fixos.length === 0, `nenhum botão flutuante (${topo.fixos.join(' | ') || 'nenhum'})`);
      const a0 = await acao(page);
      if (w >= 960) ok(a0?.visivel === true, `desktop: ação sempre à vista (“${a0?.texto}”)`);
      else ok(a0?.visivel === false, `topo: ação do cabeçalho oculta enquanto o botão da capa está na tela (tab ${a0?.tab}, aria-hidden ${a0?.oculto})`);
      // meio da página: a ação aparece; mede a barra
      const alvoMeio = rota === '/reservar/' ? '#ambientes' : rota === '/cardapio/' ? '#croissants' : rota === '/delivery/' ? '#categorias' : rota === '/eventos/' ? '#espacos' : '#experiencia';
      await page.evaluate((s) => { const e = document.querySelector(s); scrollTo({ top: e.getBoundingClientRect().top + scrollY + 120, behavior: 'instant' }); }, alvoMeio);
      await page.waitForTimeout(500);
      const a1 = await acao(page);
      const barra = await page.evaluate(() => {
        const b = (s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return { x: r.left, d: r.right, vis: getComputedStyle(e).display !== 'none' }; };
        return { marca: b('.cab__marca'), acao: b('[data-acao-pagina]'), menu: b('.cab__menu'), largura: innerWidth };
      });
      if ((rota === '/delivery/' || rota === '/reservar/') && w < 960) {
        // os cartões (categorias do delivery, ambientes da reserva) levam ao MESMO destino da ação: com um deles na
        // tela, a ação fica oculta (um destino, um botão por tela)
        ok(a1.visivel === false, `meio (${alvoMeio}): ação oculta — os cartões na tela levam ao mesmo destino`);
      } else ok(a1?.visivel === true, `meio (${alvoMeio}): ação visível “${a1?.texto}” ${a1?.w}x${a1?.h}`);
      if (a1?.visivel) {
        ok(a1.h >= 44, `ação com ${a1.h} px de altura (≥ 44)`);
        ok(barra.acao.x - barra.marca.d >= 8, `folga logo → ação: ${Math.round(barra.acao.x - barra.marca.d)} px`);
        if (barra.menu.vis) ok(barra.menu.x - barra.acao.d >= 4, `folga ação → menu: ${Math.round(barra.menu.x - barra.acao.d)} px`);
        ok(barra.acao.d <= barra.largura && barra.menu.d <= barra.largura + 12, 'ação e menu dentro da tela');
        if ([320, 390, 1440].includes(w)) await page.screenshot({ path: path.join(OUT, `cab-${nome(rota)}-${w}-meio.png`) });
      }
      // fim da página
      await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await page.waitForTimeout(500);
      const a2 = await acao(page);
      console.log(`  info  fim da página: ação ${a2.visivel ? 'visível' : 'oculta'}`);
      if ([320, 390].includes(w)) await page.screenshot({ path: path.join(OUT, `cab-${nome(rota)}-${w}-fim.png`) });
    }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- capa: botões em 320/360, entrelinha do H1, ordem de Tab
if (SO.includes('capa')) {
  for (const [w, h] of [[320, 640], [360, 780], [390, 844], [1440, 900]]) {
    const { ctx, page } = await abrir(w, h);
    for (const rota of ['/', '/reservar/', '/delivery/', '/eventos/']) {
      console.log(`\n[capa] ${rota} · ${w}x${h}`);
      await ir(page, rota);
      const c = await page.evaluate(() => {
        const h1 = document.querySelector('.capa h1'); const cs = getComputedStyle(h1);
        const bts = [...document.querySelectorAll('.capa__acoes a')].map((a) => { const r = a.getBoundingClientRect(); return { t: a.innerText.trim(), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), base: Math.round(r.bottom) }; });
        const rot = document.querySelector('.capa .t-rotulo')?.getBoundingClientRect();
        const midia = document.querySelector('.capa__midia').getBoundingClientRect();
        const txt = document.querySelector('.capa__texto').getBoundingClientRect();
        const foca = [...document.querySelectorAll('.capa a, .capa button')].filter((e) => !e.hidden && e.tabIndex >= 0).map((e) => e.className.split(' ')[0] || e.tagName);
        return { lh: +(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)).toFixed(3), linhas: Math.round(h1.getBoundingClientRect().height / parseFloat(cs.lineHeight)), bts, rotTop: rot ? Math.round(rot.top) : null, midiaTop: Math.round(midia.top), midiaBase: Math.round(midia.bottom), txtTop: Math.round(txt.top), foca, vh: innerHeight };
      });
      ok(c.lh >= 1.12 && c.lh <= 1.22, `H1 entrelinha ${c.lh} (${c.linhas} linhas)`);
      c.bts.forEach((b) => ok(b.h <= 56, `botão “${b.t}” ${b.w}x${b.h}`));
      ok(c.bts[0].base <= c.vh, `ação principal dentro da 1ª dobra (base ${c.bts[0].base} de ${c.vh})`);
      if (w < 960) ok(c.rotTop === null || c.rotTop >= c.midiaTop, `rótulo dentro da mídia (topo ${c.rotTop}, mídia ${c.midiaTop}–${c.midiaBase})`);
      const iControle = c.foca.findIndex((x) => x === 'midia__controle');
      ok(iControle === -1 || iControle === c.foca.length - 1, `ordem de Tab na capa: ${c.foca.join(' → ')}`);
      if ([320, 390, 1440].includes(w)) await page.screenshot({ path: path.join(OUT, `capa-${nome(rota)}-${w}.png`) });
    }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- reserva simulada: card → ambiente; revisão sem id cru
if (SO.includes('reserva')) {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    console.log(`\n[reserva] ${w}x${h}`);
    const { ctx, page } = await abrir(w, h);
    await ir(page, '/reservar/');
    const modo = await page.evaluate(() => document.querySelector('form.ticket')?.getAttribute('data-modo') ?? document.querySelector('.ticket__stamp')?.textContent);
    console.log(`  info  modo da comanda: ${modo}`);
    // o 1º toque acontece ANTES de a ilha carregar (ela só hidrata ao chegar na tela): o pedido tem de valer mesmo assim
    for (const [id, rotulo] of [['privativa', 'Sala privativa'], ['lounge', 'Lounge'], ['salao', 'Salão principal'], ['jardim', 'Jardim'], ['privativa', 'Sala privativa']]) {
      await page.evaluate(() => scrollTo({ top: document.querySelector('#ambientes').getBoundingClientRect().top + scrollY + 150, behavior: 'instant' }));
      await page.locator(`#ambientes a[data-ambiente="${id}"]`).click();
      await page.locator('#reservar astro-island:not([ssr])').waitFor({ state: 'attached' });
      await page.waitForTimeout(700);
      const marcado = await page.locator('#reservar .chip[aria-checked="true"]').first().innerText();
      ok(marcado.trim() === rotulo, `card “${rotulo}” marca “${marcado.trim()}” na comanda`);
    }
    // segue até a revisão com a Sala privativa
    const validos = page.locator('[aria-labelledby="rf-l3"] [role="radio"]:not([disabled]):not([aria-disabled="true"])');
    let achou = false;
    for (let i = 0; i < 4 && !achou; i++) {
      const campo = page.locator('#reservar .data-campo');
      if (await campo.isVisible() && (await campo.getAttribute('aria-expanded')) !== 'true') await campo.click();
      await validos.nth(i).click();
      await page.waitForTimeout(1200);
      achou = (await page.locator('[aria-labelledby="rf-l4"] [role="radio"]:not([disabled])').count()) > 0;
    }
    ok(achou, 'horários simulados disponíveis');
    if (achou) {
      // sem horário: o foco vai ao 1º horário e, escolhido um, a região viva não guarda o erro (R1-12, resto)
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.waitForTimeout(400);
      const focoHora = await page.evaluate(() => { const e = document.activeElement; return `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}|${e.closest('[aria-labelledby="rf-l4"]') ? 'horário' : 'fora'}`; });
      ok(/chip\|horário/.test(focoHora), `erro “escolha um horário”: foco em ${focoHora}`);
      await page.locator('[aria-labelledby="rf-l4"] [role="radio"]:not([disabled])').first().click();
      await page.waitForTimeout(200);
      const vivoHora = await page.locator('#reservar [aria-live="polite"].visually-hidden').innerText().catch(() => '?');
      ok(vivoHora.trim() === '', `região viva limpa depois de escolher o horário (“${vivoHora.trim()}”)`);
      await page.locator('#rf-nome').fill('Cliente de Teste');
      await page.locator('#rf-telefone').fill('85999990000');
      // com o e-mail a revisão fica mais alta que a tela do celular (é o caso em que a rolagem pode sair do topo)
      if (await page.locator('#rf-email').count()) await page.locator('#rf-email').fill('teste@example.com');
      await page.locator('#rf-consentimento').click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.waitForTimeout(500);
      const revisao = await page.locator('#reservar .ticket').innerText();
      ok(/Sala privativa/.test(revisao), 'revisão mostra “Sala privativa”');
      ok(!/\bprivativa\b(?<!Sala privativa)/.test(revisao.replace(/Sala privativa/g, '')), 'revisão sem o id cru “privativa”');
      const vivo = await page.locator('#reservar [aria-live="polite"].visually-hidden').innerText().catch(() => '');
      console.log(`  info  região viva na revisão: “${vivo}”`);
      await page.locator('#reservar .ticket').screenshot({ path: path.join(OUT, `reserva-revisao-${w}.png`) });
      // R2-10: o cartão da revisão começa ABAIXO do cabeçalho
      const pos = await page.evaluate(() => ({ y: Math.round(scrollY), cartao: Math.round(document.querySelector('form.ticket').getBoundingClientRect().top), cab: Math.round(document.querySelector('.cab').getBoundingClientRect().bottom), foco: document.activeElement?.className }));
      ok(pos.cartao >= pos.cab + 8, `revisão: cartão a ${pos.cartao} px, cabeçalho termina em ${pos.cab} px (rolagem ${pos.y}, foco em .${pos.foco})`);
      await page.screenshot({ path: path.join(OUT, `reserva-revisao-tela-${w}.png`) });
    }
    // erro sem data: o foco vai ao campo
    await ir(page, '/reservar/');
    await page.locator('#reservar').evaluate((el) => el.scrollIntoView());
    await page.locator('#reservar astro-island:not([ssr])').waitFor({ state: 'attached' });
    await page.waitForTimeout(900);
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.waitForTimeout(400);
    const foco = await page.evaluate(() => { const e = document.activeElement; return `${e.tagName.toLowerCase()}.${e.className.split(' ')[0]}`; });
    ok(/data-campo|cal__dia/.test(foco), `erro “escolha uma data”: foco em ${foco}`);
    const dia = await page.evaluate(() => { const d = document.querySelector('.cal__dia[role="radio"]'); if (!d) return null; const r = d.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), rotulo: d.getAttribute('aria-label') }; });
    // no celular o calendário abre pelo campo da data: mede com ele aberto
    const fechado = !dia || dia.h === 0;
    if (fechado) { const campo = page.locator('#reservar .data-campo'); if (await campo.isVisible()) await campo.click(); await page.waitForTimeout(400); }
    const dia2 = !fechado ? dia : await page.evaluate(() => { const d = document.querySelector('.cal__dia[role="radio"]'); const r = d.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), rotulo: d.getAttribute('aria-label') }; });
    ok(dia2.h >= 44, `dia do calendário ${dia2.w}x${dia2.h}, rótulo “${dia2.rotulo}”`);
    const cal = await page.evaluate(() => { const c = document.querySelector('.cal'); const p = c.parentElement.getBoundingClientRect(); const r = c.getBoundingClientRect(); return { esq: Math.round(r.left - p.left), dir: Math.round(p.right - r.right) }; });
    ok(Math.abs(cal.esq - cal.dir) <= 2, `calendário centrado na coluna (sobra ${cal.esq} / ${cal.dir})`);
    await ctx.close();
  }
}

// ---------------------------------------------------------------- foco no cabeçalho com a página rolada: sem salto
if (SO.includes('foco')) {
  for (const rota of ['/', '/cardapio/', '/delivery/']) {
    console.log(`\n[foco] ${rota}`);
    const { ctx, page } = await abrir(390, 844);
    await ir(page, rota);
    await page.evaluate(() => scrollTo({ top: 900, behavior: 'instant' }));
    await page.waitForTimeout(300);
    const y0 = await page.evaluate(() => scrollY);
    for (const s of ['.cab__marca', '.cab__menu']) {
      await page.evaluate((sel) => document.querySelector(sel).focus(), s);
      await page.waitForTimeout(200);
      const y = await page.evaluate(() => scrollY);
      ok(Math.abs(y - y0) < 2, `focar ${s} com a página em ${y0}: rolagem ${y - y0} px`);
    }
    // âncora continua parando abaixo do cabeçalho
    if (rota === '/cardapio/') {
      await page.locator('[data-carta-nav] a').nth(3).click();
      await page.waitForTimeout(700);
      const p = await page.evaluate(() => { const a = document.querySelector('[data-carta-nav] a[aria-current="true"]'); const s = document.querySelector(a.hash); return { topo: Math.round(s.getBoundingClientRect().top), barra: Math.round(document.querySelector('[data-carta-nav]').getBoundingClientRect().bottom), nome: a.innerText }; });
      ok(p.topo >= p.barra && p.topo <= p.barra + 30, `âncora “${p.nome}”: seção a ${p.topo} px, barra termina em ${p.barra}`);
      await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await page.waitForTimeout(500);
      const fim = await page.evaluate(() => document.querySelector('[data-carta-nav] a[aria-current="true"]')?.innerText);
      ok(fim === 'Adicionais', `fim da página marca “${fim}”`);
    }
    await ctx.close();
  }
  { // desktop: fim do cardápio marca a última seção; a faixa esmaece
    const { ctx, page } = await abrir(1440, 900);
    await ir(page, '/cardapio/');
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(600);
    const fim = await page.evaluate(() => document.querySelector('[data-carta-nav] a[aria-current="true"]')?.innerText);
    ok(fim === 'Adicionais', `[1440] fim do cardápio marca “${fim}”`);
    await page.screenshot({ path: path.join(OUT, 'cardapio-1440-fim.png') });
    await page.evaluate(() => scrollTo({ top: 700, behavior: 'instant' }));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, 'cardapio-1440-faixa.png'), clip: { x: 0, y: 0, width: 1440, height: 220 } });
    await ctx.close();
  }
}

// ---------------------------------------------------------------- vitrine pelo teclado
if (SO.includes('vitrine')) {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    console.log(`\n[vitrine] ${w}x${h}`);
    const { ctx, page } = await abrir(w, h, { reducedMotion: 'no-preference' });
    await ir(page, '/delivery/');
    await page.locator('[data-vitrine]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(1500);
    const est = () => page.evaluate(() => { const v = window.__ambarVitrine(); const e = document.activeElement; return { ativo: v.ativo, foco: e?.closest('[data-vitrine-item]') ? [...document.querySelectorAll('[data-vitrine-item]')].indexOf(e.closest('[data-vitrine-item]')) : (e?.className || e?.tagName), tocando: v.videos.filter((x) => x && !x.paused).length, paradas: document.querySelectorAll('[data-vitrine] [data-vitrine-toque]:not([tabindex="-1"])').length, total: document.querySelectorAll('[data-vitrine-item]').length }; });
    const e0 = await est();
    console.log(`  info  ${e0.total} cards; central ${e0.ativo + 1}; tocando ${e0.tocando}`);
    ok(e0.paradas === 1, `só o card central é parada de Tab (${e0.paradas})`);
    await page.locator('[data-vitrine-trilho]').focus();
    await page.keyboard.press('Tab');
    await page.waitForTimeout(500);
    const e1 = await est();
    ok(e1.ativo === e0.ativo && e1.foco === e0.ativo, `Tab a partir do trilho: foco no card ${typeof e1.foco === 'number' ? e1.foco + 1 : e1.foco}, central continua ${e1.ativo + 1}`);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(900);
    const e2 = await est();
    ok(e2.ativo === e0.ativo + 1 && e2.foco === e2.ativo, `seta →: central ${e2.ativo + 1}, foco no card ${typeof e2.foco === 'number' ? e2.foco + 1 : e2.foco}`);
    ok(e2.tocando <= 1, `um vídeo por vez (${e2.tocando})`);
    await page.locator('[data-vitrine-trilho]').focus();
    await page.waitForTimeout(200);
    await page.locator('[data-vitrine]').screenshot({ path: path.join(OUT, `vitrine-foco-${w}.png`) });
    await ctx.close();
  }
}

// ---------------------------------------------------------------- vitrine: posição inicial antes de chegar nela
if (SO.includes('inicio')) {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    console.log(`\n[inicio] ${w}x${h}`);
    const { ctx, page } = await abrir(w, h, { reducedMotion: 'no-preference' });
    await ir(page, '/delivery/');
    const ler = () => page.evaluate(() => { const t = document.querySelector('[data-vitrine-trilho]'); const it = [...document.querySelectorAll('[data-vitrine-item]')]; const meio = t.scrollLeft + t.clientWidth / 2; const perto = it.map((i) => Math.abs(i.offsetLeft + i.offsetWidth / 2 - meio)); return { esq: Math.round(t.scrollLeft), n: document.querySelector('[data-vitrine-n]').textContent, ativo: it.findIndex((i) => i.hasAttribute('data-ativo')) + 1, noMeio: perto.indexOf(Math.min(...perto)) + 1, largura: t.clientWidth, rolavel: t.scrollWidth }; });
    const quer = w >= 960 ? 3 : 2;
    const a = await ler();
    ok(a.ativo === quer && +a.n === quer && a.noMeio === quer, `sem rolar a página: central ${a.ativo}, contador ${a.n}, no meio do trilho o card ${a.noMeio} (scrollLeft ${a.esq})`);
    await page.screenshot({ path: path.join(OUT, `inicio-${w}-full.png`), fullPage: true });
    const b = await ler();
    ok(b.ativo === quer && b.noMeio === quer, `depois da captura de página inteira: central ${b.ativo}, no meio ${b.noMeio} (scrollLeft ${b.esq})`);
    await page.locator('[data-vitrine]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(1200);
    const c = await ler();
    ok(c.ativo === quer && c.noMeio === quer, `com a vitrine na tela: central ${c.ativo}, no meio ${c.noMeio} (scrollLeft ${c.esq})`);
    await ctx.close();
  }
}

// ---------------------------------------------------------------- legendas da fala no card central do carrossel
if (SO.includes('legendas')) {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    console.log(`\n[legendas] ${w}x${h}`);
    const { ctx, page } = await abrir(w, h, { reducedMotion: 'no-preference' });
    await ir(page, '/delivery/');
    await page.locator('[data-vitrine]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const comFala = await page.evaluate(() => [...document.querySelectorAll('[data-vitrine-item]')].map((i, n) => (i.dataset.legendas ? n + 1 : 0)).filter(Boolean));
    console.log(`  info  cards com legenda (.vtt): ${comFala.join(', ') || 'nenhum'}`);
    const central = page.locator('[data-vitrine-item][data-ativo]');
    ok(await central.evaluate((i) => !!i.dataset.legendas), 'o card que abre tem legenda da fala');
    // espera a primeira fala aparecer no card (o vídeo toca sozinho, sem som)
    let fala = '';
    for (let t = 0; t < 40 && !fala; t++) {
      await page.waitForTimeout(400);
      fala = await central.evaluate((i) => { const c = i.querySelector('[data-vitrine-legenda]'); return c && !c.hidden ? c.innerText.trim() : ''; });
    }
    ok(!!fala, `fala na tela: “${fala.slice(0, 70)}”`);
    if (fala) {
      const m = await central.evaluate((i) => {
        const cx = (e) => { const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right }; };
        const q = cx(i.querySelector('.vitrine__quadro')); const l = cx(i.querySelector('[data-vitrine-legenda] span'));
        const botoes = [...i.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0 && !b.matches('[data-vitrine-toque]')).map(cx);
        const cs = getComputedStyle(i.querySelector('[data-vitrine-legenda] span'));
        return { dentro: l.l >= q.l - 1 && l.r <= q.r + 1 && l.t >= q.t - 1 && l.b <= q.b + 1, cobre: botoes.some((b) => !(l.r <= b.l || l.l >= b.r || l.b <= b.t || l.t >= b.b)), fonte: cs.fontSize, linhas: Math.round((l.b - l.t) / parseFloat(cs.lineHeight)) };
      });
      ok(m.dentro, 'legenda dentro do quadro do vídeo');
      ok(!m.cobre, 'legenda não cobre os botões do card');
      ok(parseFloat(m.fonte) >= 14, `legenda com ${m.fonte}, ${m.linhas} linha(s)`);
      const outras = await page.evaluate(() => [...document.querySelectorAll('[data-vitrine-item]:not([data-ativo]) [data-vitrine-legenda]')].filter((c) => c.getBoundingClientRect().width > 0).length);
      ok(outras === 0, `nenhuma legenda nos cards vizinhos (${outras})`);
      await central.screenshot({ path: path.join(OUT, `legenda-${w}.png`) });
    }
    // a faixa nativa segue escondida (o navegador não desenha a legenda dele por cima)
    const modos = await central.evaluate((i) => [...(i.querySelector('video')?.textTracks || [])].map((t) => t.mode));
    ok(modos.length === 1 && modos[0] === 'hidden', `faixa nativa: ${modos.join(', ') || 'nenhuma'}`);
    await ctx.close();
  }
}

// ---------------------------------------------------------------- eventos: um pedido de orçamento por tela; altura
if (SO.includes('eventos')) {
  console.log('\n[eventos] 390x844');
  const { ctx, page } = await abrir(390, 844);
  await ir(page, '/eventos/');
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log(`  info  altura da página: ${altura} px`);
  let pior = 0;
  for (let y = 0; y <= altura - 844; y += 120) {
    await page.evaluate((t) => scrollTo({ top: t, behavior: 'instant' }), y);
    await page.waitForTimeout(140);
    // “visível” = à vista de verdade: o que está atrás do cabeçalho (opaco, sempre no alto) não conta
    const vistos = await page.evaluate(() => {
      const cab = document.querySelector('.cab').getBoundingClientRect().bottom;
      return [...document.querySelectorAll('a[data-wa="evento"]')].filter((a) => {
        const cs = getComputedStyle(a); const r = a.getBoundingClientRect();
        if (cs.visibility === 'hidden' || +cs.opacity <= 0.5 || r.width === 0 || a.closest('dialog')) return false;
        return a.closest('.cab') ? true : r.bottom > cab + 1 && r.top < innerHeight - 1;
      }).map((a) => `${a.closest('.cab') ? 'cabeçalho' : a.closest('[data-origem]')?.getAttribute('data-origem')}@${Math.round(a.getBoundingClientRect().top)}`);
    });
    if (vistos.length > pior) { pior = vistos.length; if (pior > 1) console.log(`  info  y=${y}: ${vistos.join(' + ')}`); }
  }
  ok(pior <= 1, `no máximo um pedido de orçamento visível por tela (pior caso ${pior})`);
  const rotulos = await page.evaluate(() => [...new Set([...document.querySelectorAll('main a[data-wa="evento"]')].map((a) => a.innerText.trim()))]);
  ok(rotulos.length === 1, `rótulo único: ${rotulos.join(' | ')}`);
  const ajuda = await page.evaluate(() => { const a = document.querySelector('.chamada__ajuda a'); const r = a.getBoundingClientRect(); return { h: Math.round(r.height), t: a.innerText.trim() }; });
  ok(ajuda.h >= 44, `link “${ajuda.t}” com ${ajuda.h} px de altura`);
  await page.screenshot({ path: path.join(OUT, 'eventos-390-full.png'), fullPage: true });
  await ir(page, '/delivery/');
  const aj2 = await page.evaluate(() => { const p = document.querySelector('.chamada__ajuda'); const a = p.querySelector('a'); const r = a.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(p.firstChild); const t = range.getBoundingClientRect(); return { h: Math.round(r.height), meioLink: Math.round(r.top + r.height / 2), meioTexto: Math.round(t.top + t.height / 2) }; });
  ok(aj2.h >= 44 && Math.abs(aj2.meioLink - aj2.meioTexto) <= 3, `delivery · “Fale com a equipe”: ${aj2.h} px, desalinho ${aj2.meioLink - aj2.meioTexto} px`);
  await ctx.close();
}

// ---------------------------------------------------------------- R2-04: etiqueta “Só na prévia” em cada mídia pendente
if (SO.includes('previa')) {
  const quer = { '/': 1, '/reservar/': 1, '/delivery/': 6, '/eventos/': 1, '/bio/': 0, '/cardapio/': 0 };
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const { ctx, page } = await abrir(w, h);
    for (const [rota, n] of Object.entries(quer)) {
      await ir(page, rota);
      const m = await page.evaluate(() => {
        const cx = (e) => { const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, w: r.width }; };
        const etqs = [...document.querySelectorAll('.etq-previa')];
        // toda mídia servida de /media/revisao/ ou de capa de revisão tem etiqueta
        const pendentes = [...document.querySelectorAll('.midia, .vitrine__quadro')].filter((q) => /revisao/.test(q.querySelector('video')?.dataset.src || '') || /revisao/.test(q.closest('[data-src]')?.dataset.src || ''));
        const semEtq = pendentes.filter((q) => !q.querySelector('.etq-previa')).length;
        const cobre = etqs.filter((e) => { const a = cx(e); return [...(e.parentElement?.querySelectorAll('button') || [])].filter((b) => !b.matches('[data-vitrine-toque]') && !b.hidden && b.getBoundingClientRect().width > 0).some((b) => { const c = cx(b); return !(a.r <= c.l || a.l >= c.r || a.b <= c.t || a.t >= c.b); }); }).length;
        const fora = etqs.filter((e) => { const a = cx(e), q = cx(e.parentElement); return a.l < q.l || a.r > q.r || a.t < q.t || a.b > q.b; }).length;
        return { total: etqs.length, pendentes: pendentes.length, semEtq, cobre, fora, fonte: etqs[0] ? getComputedStyle(etqs[0]).fontSize : '' };
      });
      ok(m.total === n && m.semEtq === 0 && m.cobre === 0 && m.fora === 0, `[previa ${w}] ${rota}: ${m.total} etiqueta(s) (esperado ${n}), ${m.pendentes} mídia(s) de revisão, ${m.semEtq} sem etiqueta, ${m.cobre} sobre botão, ${m.fora} fora do quadro ${m.fonte}`);
    }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- R1-22 (resto): Tab dá a volta dentro do menu aberto
if (SO.includes('menu')) {
  console.log('\n[menu] 390x844');
  const { ctx, page } = await abrir(390, 844);
  await ir(page, '/');
  await page.locator('[data-menu-open]').first().click();
  await page.waitForTimeout(500);
  const dentro = () => page.evaluate(() => { const e = document.activeElement; return { dentro: !!e?.closest('dialog.sheet'), quem: (e?.innerText || e?.getAttribute('aria-label') || e?.tagName || '').trim().slice(0, 30) }; });
  const n = await page.evaluate(() => document.querySelectorAll('dialog.sheet a[href], dialog.sheet button').length);
  const fora = [];
  for (let i = 0; i < n * 2 + 3; i++) { await page.keyboard.press('Tab'); const d = await dentro(); if (!d.dentro) fora.push(`Tab ${i + 1}: ${d.quem}`); }
  for (let i = 0; i < n + 3; i++) { await page.keyboard.press('Shift+Tab'); const d = await dentro(); if (!d.dentro) fora.push(`Shift+Tab ${i + 1}: ${d.quem}`); }
  ok(fora.length === 0, `menu aberto: ${n} paradas, ${n * 3 + 6} Tabs, foco fora do diálogo ${fora.length} vez(es) ${fora.slice(0, 3).join(' · ')}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  const volta = await page.evaluate(() => document.activeElement?.matches('[data-menu-open]'));
  ok(volta, 'Esc fecha e devolve o foco ao botão do menu');
  await ctx.close();
}

await browser.close();
console.log(`\n${falhas.length ? `FALHAS (${falhas.length}):\n- ${falhas.join('\n- ')}` : 'Tudo certo.'}`);
process.exit(falhas.length ? 1 : 0);
