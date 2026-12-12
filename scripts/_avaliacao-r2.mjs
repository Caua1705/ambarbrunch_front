// AVALIAÇÃO INDEPENDENTE (papel D) — rodada 2: ação do cabeçalho por largura e rolagem, cartões de ambiente da reserva,
// cardápio (faixa de categorias, âncoras, miniatura quebrada), fotos novas, alvos de toque e ordem de Tab.
// Só leitura: nenhuma saída externa, nada é enviado fora do build simulado.
//   node scripts/_avaliacao-r2.mjs --base http://127.0.0.1:4421 --so cab,cartoes4,cardapio,midia,toque,tab [--larguras 320,360,390]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4421').replace(/\/$/, '');
const SO = arg('so', 'cab,cartoes4,cardapio,midia,toque,tab').split(',');
const LARGURAS = arg('larguras', '320,360,390,430,768,1440').split(',').map(Number);
const OUT = path.resolve(arg('out', 'C:/Users/Arenapc/Desktop/AMBAR_V3_12-12/capturas/v3-r3-avaliacao'));
fs.mkdirSync(OUT, { recursive: true });
const nome = (r) => (r === '/' ? 'home' : r.replace(/[\/#]/g, ''));
const alt = (w) => ({ 320: 640, 360: 800, 390: 844, 430: 932, 768: 1024, 1440: 900 })[w] ?? 844;
const opcoes = (w) => (w < 900 ? { viewport: { width: w, height: alt(w) }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' } : { viewport: { width: w, height: alt(w) }, deviceScaleFactor: 1, locale: 'pt-BR' });
const trava = async (ctx, extra) => ctx.route((u) => { const s = u.toString(); return (!s.startsWith(BASE) && !/^(data|blob|about):/.test(s)) || (extra ? extra.test(s) : false); }, (r) => r.abort());
const pronto = async (page, url, espera = 1800) => { await page.goto(BASE + url, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(espera); };
const parte = async (rotulo, fn) => { try { await fn(); } catch (e) { console.log(`\n!!! ${rotulo} falhou: ${String(e).split('\n')[0]}`); } };

// estado da ação do cabeçalho e dos botões de mesmo destino que estão na tela
const lerCab = (page) => page.evaluate(() => {
  const vis = (e) => { if (!e) return false; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.5 && r.width > 4 && r.height > 4 && cs.pointerEvents !== 'none' && r.bottom > 0 && r.top < innerHeight; };
  const chave = (h) => { try { const u = new URL(h, location.href); const q = [...u.searchParams].filter(([k]) => !/^utm_/.test(k)).map(([k, v]) => k + '=' + v).join('&'); return u.origin + u.pathname + (q ? '?' + q : '') + u.hash; } catch { return h; } };
  const a = document.querySelector('[data-acao-pagina]'); const cab = document.querySelector('[data-cabecalho]');
  const av = vis(a); const k = a ? chave(a.href) : null;
  const curto = a?.querySelector('.cab__acao-curto'); const longo = a?.querySelector('.cab__acao-longo');
  const cabB = cab ? cab.getBoundingClientRect().bottom : 0;
  const iguais = [...document.querySelectorAll('main a[href], footer a[href]')].filter((x) => chave(x.href) === k && vis(x) && x.getBoundingClientRect().bottom > cabB + 4).map((x) => (x.innerText || x.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 26));
  const form = document.querySelector('#reservar form, form.ticket'); const fr = form?.getBoundingClientRect(); const formNaTela = !!fr && fr.bottom > cabB + 40 && fr.top < innerHeight - 40;
  const r = a?.getBoundingClientRect(); const marca = document.querySelector('.cab__marca')?.getBoundingClientRect(); const menu = document.querySelector('[data-menu-open]'); const mr = menu?.getBoundingClientRect(); const menuVis = vis(menu);
  return { y: Math.round(scrollY), av, rot: av ? (curto && getComputedStyle(curto).display !== 'none' ? curto.innerText : longo?.innerText) : null, iguais, formNaTela, caixa: av ? `${Math.round(r.width)}x${Math.round(r.height)} x=${Math.round(r.left)}..${Math.round(r.right)}` : null, folgaMarca: av && marca ? Math.round(r.left - marca.right) : null, folgaMenu: av && menuVis ? Math.round(mr.left - r.right) : null, cabAlt: cab ? Math.round(cab.getBoundingClientRect().height) : null, fim: Math.round(document.documentElement.scrollHeight - innerHeight) };
});

const browser = await chromium.launch();
try {
  // ───────── A · ação do cabeçalho em cada largura, do topo ao fim
  if (SO.includes('cab')) for (const w of LARGURAS) await parte(`cab ${w}`, async () => {
    const ctx = await browser.newContext(opcoes(w)); await trava(ctx, /\.(mp4|webm)(\?|$)/); const page = await ctx.newPage();
    for (const rota of ['/', '/reservar/', '/eventos/', '/cardapio/', '/delivery/']) {
      await pronto(page, rota, 1200);
      const passo = rota === '/cardapio/' ? 700 : 220; const linhas = []; let fotoMeio = false;
      const fim = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      for (let y = 0; ; y += passo) {
        const alvo = Math.min(y, fim);
        await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), alvo); await page.waitForTimeout(420);
        const e = await lerCab(page); linhas.push(e);
        if (!fotoMeio && e.av && alvo > 300) { fotoMeio = true; await page.screenshot({ path: path.join(OUT, `cab-${nome(rota)}-${w}-meio.png`), clip: { x: 0, y: 0, width: w, height: Math.min(alt(w), 200) } }); }
        if (alvo >= fim) break;
      }
      await page.screenshot({ path: path.join(OUT, `cab-${nome(rota)}-${w}-fim.png`), clip: { x: 0, y: 0, width: w, height: Math.min(alt(w), 200) } });
      const comAcao = linhas.filter((l) => l.av); const dup = comAcao.filter((l) => l.iguais.length); const semNada = linhas.filter((l) => !l.av && !l.iguais.length && !l.formNaTela); const sobreForm = comAcao.filter((l) => l.formNaTela);
      const multi = linhas.filter((l) => l.iguais.length > 1);
      const g = comAcao[0];
      console.log(`\n=== A · ${rota} @${w}: ${linhas.length} passos · ação visível em ${comAcao.length} · topo ${linhas[0].av ? 'COM ação' : 'sem ação'} (iguais no topo: ${JSON.stringify(linhas[0].iguais)}) · fim ${linhas.at(-1).av ? 'COM ação' : 'sem ação'} (iguais no fim: ${JSON.stringify(linhas.at(-1).iguais)})`);
      console.log(`  duplicada com botão de mesmo destino na tela: ${dup.length}${dup.length ? ' → y=' + dup.slice(0, 6).map((l) => `${l.y}${JSON.stringify(l.iguais)}`).join(' ') : ''}`);
      console.log(`  ação visível com o formulário na tela: ${sobreForm.length}${sobreForm.length ? ' → y=' + sobreForm.slice(0, 6).map((l) => l.y).join(',') : ''}`);
      console.log(`  passos sem ação e sem botão equivalente na tela: ${semNada.length}${semNada.length ? ' → y=' + semNada.slice(0, 8).map((l) => l.y).join(',') : ''}`);
      console.log(`  dois ou mais botões normais de mesmo destino na mesma tela: ${multi.length}${multi.length ? ' → y=' + multi.slice(0, 5).map((l) => `${l.y}${JSON.stringify(l.iguais)}`).join(' ') : ''}`);
      console.log(`  geometria: cabeçalho ${linhas[0].cabAlt}px · ação ${g ? `"${g.rot}" ${g.caixa} · folga até a marca ${g.folgaMarca}px · até o menu ${g.folgaMenu}px` : '— nunca visível'} · altura da página ${fim + alt(w)}px`);
    }
    await ctx.close();
  });

  // ───────── B · reserva: cada cartão marca o ambiente certo (antes e depois de a comanda carregar) + calendário no desktop
  if (SO.includes('cartoes4')) await parte('cartoes4', async () => {
    const lerChips = (page) => page.evaluate(() => { const f = document.querySelector('form.ticket'); const chips = [...(f?.querySelectorAll('[role="radio"]') ?? [])].map((c) => `${c.innerText.trim()}${c.getAttribute('aria-checked') === 'true' ? '✔' : ''}`); const a = document.activeElement; return { chips, marcados: chips.filter((c) => c.endsWith('✔')), foco: `${a.tagName}${a.id ? '#' + a.id : ''} "${(a.getAttribute('aria-label') || a.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`, modo: f?.getAttribute('data-modo') ?? f?.closest('[data-modo]')?.getAttribute('data-modo'), topoForm: f ? Math.round(f.getBoundingClientRect().top) : null, acaoCab: (() => { const x = document.querySelector('[data-acao-pagina]'); if (!x) return null; const cs = getComputedStyle(x); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.5; })() }; });
    const ctx = await browser.newContext(opcoes(390)); await trava(ctx, /\.(mp4|webm)(\?|$)/); const page = await ctx.newPage();
    console.log('\n=== B · cartões de ambiente (390×844)');
    for (const id of ['jardim', 'salao', 'lounge', 'privativa']) {
      // 1) toque logo após a carga, antes de a comanda ter aparecido na tela
      await page.goto(BASE + '/reservar/', { waitUntil: 'domcontentloaded' });
      const cartao = page.locator(`a[data-ambiente="${id}"]`).first(); const nomeCartao = (await cartao.innerText()).split('\n')[0].trim();
      await cartao.click(); await page.waitForTimeout(2200);
      const cedo = await lerChips(page);
      // 2) com a comanda já carregada: volta aos cartões, toca outro e depois este
      await page.evaluate(() => document.querySelector('#ambientes')?.scrollIntoView({ behavior: 'instant' })); await page.waitForTimeout(400);
      const outro = id === 'jardim' ? 'lounge' : 'jardim';
      await page.locator(`a[data-ambiente="${outro}"]`).first().click(); await page.waitForTimeout(1200);
      await page.evaluate(() => document.querySelector('#ambientes')?.scrollIntoView({ behavior: 'instant' })); await page.waitForTimeout(400);
      await cartao.click(); await page.waitForTimeout(1500);
      const depois = await lerChips(page);
      console.log(`  cartão "${nomeCartao}" (${id}) → cedo: ${JSON.stringify(cedo.marcados)} de ${JSON.stringify(cedo.chips)} | depois de carregada: ${JSON.stringify(depois.marcados)} | foco: ${depois.foco} | topo do formulário ${depois.topoForm}px | ação no cabeçalho ${depois.acaoCab}`);
      if (id === 'privativa') await page.screenshot({ path: path.join(OUT, 'reserva-390-cartao-privativa.png') });
    }
    await ctx.close();
    // desktop: calendário centrado?
    const ctx2 = await browser.newContext(opcoes(1440)); await trava(ctx2, /\.(mp4|webm)(\?|$)/); const p2 = await ctx2.newPage();
    await pronto(p2, '/reservar/', 1500);
    await p2.evaluate(() => document.querySelector('form.ticket')?.scrollIntoView({ behavior: 'instant', block: 'start' })); await p2.waitForTimeout(1500);
    const campo = p2.locator('.data-campo'); if (await campo.count()) { await campo.click().catch(() => {}); await p2.waitForTimeout(900); }
    const cal = await p2.evaluate(() => { const c = document.querySelector('#rf-cal') || document.querySelector('.cal'); if (!c) return null; const g = c.getBoundingClientRect(); const col = c.closest('fieldset, .ticket__bloco, form')?.getBoundingClientRect(); const dias = [...c.querySelectorAll('button')].filter((b) => /^\d{1,2}$/.test(b.innerText.trim())); const d = dias.find((b) => !b.disabled)?.getBoundingClientRect(); const xs = dias.map((b) => b.getBoundingClientRect()); const esq = Math.min(...xs.map((r) => r.left)); const dir = Math.max(...xs.map((r) => r.right)); return { grade: `${Math.round(dir - esq)}px de ${Math.round(esq)} a ${Math.round(dir)}`, coluna: col ? `${Math.round(col.width)}px de ${Math.round(col.left)} a ${Math.round(col.right)}` : null, sobraEsq: col ? Math.round(esq - col.left) : null, sobraDir: col ? Math.round(col.right - dir) : null, dia: d ? `${Math.round(d.width)}x${Math.round(d.height)}` : null, rotulo: dias.find((b) => !b.disabled)?.getAttribute('aria-label') }; });
    console.log('  desktop 1440 — calendário:', JSON.stringify(cal));
    await p2.screenshot({ path: path.join(OUT, 'reserva-1440-calendario.png') });
    await ctx2.close();
  });

  // ───────── C · cardápio: faixa de categorias, âncoras, fim da página, miniatura quebrada
  if (SO.includes('cardapio')) for (const w of [390, 1440]) await parte(`cardapio ${w}`, async () => {
    const ctx = await browser.newContext(opcoes(w)); await trava(ctx); const page = await ctx.newPage();
    await pronto(page, '/cardapio/', 2200);
    const faixa = () => page.evaluate(() => { const links = [...document.querySelectorAll('a[href^="#"]')].filter((a) => document.getElementById(a.getAttribute('href').slice(1))?.matches('section, [id]') && a.closest('nav, [role="tablist"], ul')); const barra = links[0]?.closest('nav') || links[0]?.parentElement?.parentElement; if (!barra) return null; const rolavel = [barra, ...barra.querySelectorAll('*')].find((e) => e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX)); const alvoMask = [barra, rolavel, ...(rolavel ? [rolavel.parentElement] : [])].filter(Boolean).map((e) => getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage).find((m) => m && m !== 'none'); const ativo = links.filter((a) => a.getAttribute('aria-current') || /ativ|atual|is-/.test(a.className)).map((a) => a.innerText.trim()); const b = barra.getBoundingClientRect(); return { n: links.length, ultimo: links.at(-1)?.innerText.trim(), ativo, barra: `${Math.round(b.top)}..${Math.round(b.bottom)}`, rola: rolavel ? `${rolavel.scrollLeft}/${rolavel.scrollWidth - rolavel.clientWidth}` : 'não rola', mascara: alvoMask ? alvoMask.slice(0, 90) : 'nenhuma' }; });
    console.log(`\n=== C · cardápio ${w}: faixa no topo`, JSON.stringify(await faixa()));
    await page.evaluate(() => scrollTo({ top: 900, behavior: 'instant' })); await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `cardapio-${w}-faixa-inicio.png`), clip: { x: 0, y: 0, width: w, height: 240 } });
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })); await page.waitForTimeout(1200);
    console.log(`  no fim da página:`, JSON.stringify(await faixa()), '· último título na tela:', await page.evaluate(() => [...document.querySelectorAll('main h2')].filter((h) => h.getBoundingClientRect().top < innerHeight).at(-1)?.innerText.trim()));
    await page.screenshot({ path: path.join(OUT, `cardapio-${w}-fim.png`) });
    for (const anc of ['#sanduiches', '#rolls', '#croissants']) {
      await page.goto(BASE + '/cardapio/' + anc, { waitUntil: 'load' }); await page.waitForTimeout(1500);
      console.log(`  âncora ${anc}:`, JSON.stringify(await page.evaluate((a) => { const s = document.getElementById(a.slice(1)); if (!s) return 'sem alvo'; const h = s.querySelector('h2') || s; const fixos = [...document.querySelectorAll('body *')].filter((e) => { const cs = getComputedStyle(e); return (cs.position === 'sticky' || cs.position === 'fixed') && e.getBoundingClientRect().height > 20 && e.getBoundingClientRect().top < 140 && e.getBoundingClientRect().width > innerWidth * 0.6; }); const base = Math.max(0, ...fixos.map((e) => e.getBoundingClientRect().bottom)); return { tituloTop: Math.round(h.getBoundingClientRect().top), barrasAte: Math.round(base), livre: Math.round(h.getBoundingClientRect().top - base), titulo: h.innerText.trim().slice(0, 24), scrollY: Math.round(scrollY) }; }, anc)));
      if (anc === '#sanduiches') await page.screenshot({ path: path.join(OUT, `cardapio-${w}-ancora-sanduiches.png`) });
    }
    console.log('  miniaturas (fotos da API bloqueadas neste teste):', JSON.stringify(await page.evaluate(() => { const ims = [...document.querySelectorAll('main li img, main .prato img')].slice(0, 40); const q = ims.filter((i) => !(i.complete && i.naturalWidth > 0)); const x = q[0]; return { total: ims.length, quebradas: q.length, exemplo: x ? { visivel: getComputedStyle(x).visibility + '/' + getComputedStyle(x).opacity + '/' + getComputedStyle(x).display, cor: getComputedStyle(x).color, fonte: getComputedStyle(x).fontSize, fundoPai: getComputedStyle(x.parentElement).backgroundColor, classePai: x.parentElement.className } : null }; })));
    await ctx.close();
  });

  // ───────── D · fotos novas: cada imagem grande fora da capa, em 390, 430 e 1440
  if (SO.includes('midia')) for (const [rota, ws] of [['/eventos/', [390, 430, 1440]], ['/', [390]], ['/bio/', [390]]]) for (const w of ws) await parte(`midia ${rota} ${w}`, async () => {
    const ctx = await browser.newContext(opcoes(w)); await trava(ctx, /\.(mp4|webm)(\?|$)/); const page = await ctx.newPage();
    await pronto(page, rota, 1500);
    await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); } scrollTo({ top: 0, behavior: 'instant' }); }); await page.waitForTimeout(600);
    const lista = await page.evaluate((min) => [...document.querySelectorAll('main img')].map((im, i) => { im.dataset.avImg = String(i); const r = im.getBoundingClientRect(); return { i, w: Math.round(r.width), h: Math.round(r.height), nat: `${im.naturalWidth}x${im.naturalHeight}`, src: (im.currentSrc || im.src).split('/').pop().slice(0, 44), alt: im.alt.slice(0, 70), fit: getComputedStyle(im).objectFit, pos: getComputedStyle(im).objectPosition, capa: !!im.closest('.capa'), video: !!im.parentElement.querySelector('video') }; }).filter((x) => x.w >= min && !x.capa), rota === '/bio/' ? 40 : 250);
    console.log(`\n=== D · imagens de ${rota} @${w}`);
    let k = 0;
    for (const im of lista) { k += 1; console.log(`  ${k}. ${im.w}x${im.h} (arquivo ${im.nat}, ${(w < 900 ? 2 : 1) * im.w > +im.nat.split('x')[0] ? 'AMPLIADA' : 'ok'}) ${im.fit} ${im.pos} ${im.video ? '[poster de vídeo]' : ''} — ${im.src} — "${im.alt}"`); if (rota !== '/bio/' && k <= 8) await page.locator(`[data-av-img="${im.i}"]`).screenshot({ path: path.join(OUT, `img-${nome(rota)}-${w}-${k}.png`) }).catch(() => {}); }
    if (rota === '/bio/') await page.screenshot({ path: path.join(OUT, `bio-${w}.png`) });
    await ctx.close();
  });

  // ───────── E · alvos de toque e alinhamentos apontados na R1, entrelinha do título, botões da capa em 320/360
  if (SO.includes('toque')) await parte('toque', async () => {
    for (const w of [320, 360, 390]) {
      const ctx = await browser.newContext(opcoes(w)); await trava(ctx, /\.(mp4|webm)(\?|$)/); const page = await ctx.newPage();
      for (const rota of ['/', '/eventos/', '/delivery/', '/reservar/', '/cardapio/']) {
        await pronto(page, rota, 900);
        const r = await page.evaluate(() => { const h1 = document.querySelector('h1'); const hs = getComputedStyle(h1); const acoes = [...document.querySelectorAll('.capa__acoes a, .capa__acoes button')].map((a) => { const q = a.getBoundingClientRect(); return `"${a.innerText.trim()}" ${Math.round(q.width)}x${Math.round(q.height)} y=${Math.round(q.top)}`; }); const caixa = (sel, txt) => { const e = [...document.querySelectorAll(sel)].find((x) => (x.innerText || '').includes(txt)); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); const q = e.getBoundingClientRect(); const ant = e.previousElementSibling || e.parentElement; const base = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); const rs = [...rg.getClientRects()]; return rs.length ? Math.round(rs.at(-1).bottom) : null; }; const irmaoTexto = [...e.parentElement.childNodes].find((n) => n !== e && (n.textContent || '').trim().length > 3); let baseIrmao = null; if (irmaoTexto) { const rg = document.createRange(); rg.selectNodeContents(irmaoTexto); const rs = [...rg.getClientRects()]; baseIrmao = rs.length ? Math.round(rs.at(-1).bottom) : null; } return { caixa: `${Math.round(q.width)}x${Math.round(q.height)}`, baseTexto: base(e), baseVizinho: baseIrmao }; }; const toque = getComputedStyle(document.querySelector('a.bt, .bt, a')).webkitTapHighlightColor; const bt = document.querySelector('.bt'); return { h1: `${parseFloat(hs.fontSize).toFixed(1)}px lh ${(parseFloat(hs.lineHeight) / parseFloat(hs.fontSize)).toFixed(2)}`, acoes, reserve: caixa('a', 'Reserve uma mesa'), equipe: caixa('a', 'Fale com a equipe'), toque, selecao: bt ? getComputedStyle(bt).userSelect : null, overflowX: document.documentElement.scrollWidth - innerWidth }; });
        console.log(`\n=== E · ${rota} @${w}: h1 ${r.h1} · overflowX ${r.overflowX} · ações da capa: ${r.acoes.join(' | ') || '—'}${r.reserve ? ` · "Reserve uma mesa" ${JSON.stringify(r.reserve)}` : ''}${r.equipe ? ` · "Fale com a equipe" ${JSON.stringify(r.equipe)}` : ''} · realce de toque ${r.toque} · seleção em botão ${r.selecao}`);
      }
      await ctx.close();
    }
  });

  // ───────── F · ordem de Tab na capa (1440), foco no cabeçalho sem rolar (390), menu prende o foco (390)
  if (SO.includes('tab')) await parte('tab', async () => {
    let ctx = await browser.newContext(opcoes(1440)); await trava(ctx); let page = await ctx.newPage();
    for (const rota of ['/', '/delivery/']) {
      await pronto(page, rota, 1500); const seq = [];
      for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); seq.push(await page.evaluate(() => { const a = document.activeElement; const onde = a.closest('[data-cabecalho]') ? 'cab' : a.closest('.capa') ? 'CAPA' : a.closest('main') ? 'main' : 'outro'; return `${onde}:${(a.getAttribute('aria-label') || a.innerText || a.tagName).trim().replace(/\s+/g, ' ').slice(0, 20)}`; })); }
      console.log(`\n=== F · ordem de Tab ${rota} @1440: ${seq.join(' → ')}`);
    }
    await ctx.close();
    ctx = await browser.newContext(opcoes(390)); await trava(ctx, /\.(mp4|webm)(\?|$)/); page = await ctx.newPage();
    await pronto(page, '/', 1200);
    await page.evaluate(() => scrollTo({ top: 900, behavior: 'instant' })); await page.waitForTimeout(600);
    const antes = await page.evaluate(() => Math.round(scrollY)); await page.evaluate(() => document.querySelector('[data-menu-open]').focus()); await page.waitForTimeout(400); const d1 = await page.evaluate(() => Math.round(scrollY));
    await page.evaluate(() => document.querySelector('[data-acao-pagina]')?.focus()); await page.waitForTimeout(400); const d2 = await page.evaluate(() => Math.round(scrollY));
    console.log(`\n=== F · foco no cabeçalho a 390: scrollY ${antes} → ${d1} (menu) → ${d2} (ação)`);
    await page.locator('[data-menu-open]').click(); await page.waitForTimeout(700);
    const focos = []; for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); focos.push(await page.evaluate(() => { const a = document.activeElement; return (a.closest('dialog') ? '' : 'FORA:') + (a.getAttribute('aria-label') || a.innerText || a.tagName).trim().slice(0, 14); })); }
    console.log(`  menu aberto, Tab ×14: ${focos.join(' → ')} · rolagem do fundo: ${await page.evaluate(() => getComputedStyle(document.documentElement).overflow + '/' + getComputedStyle(document.body).overflow)}`);
    await page.screenshot({ path: path.join(OUT, 'menu-390.png') });
    await ctx.close();
  });
  // ───────── G · telas inteiras numa largura intermediária (padrão 768), vídeo bloqueado (só capa), escala 1
  if (SO.includes('telas')) for (const w of arg('telas-larguras', '768').split(',').map(Number)) await parte(`telas ${w}`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: alt(w) }, deviceScaleFactor: 1, isMobile: w < 900, hasTouch: w < 900, locale: 'pt-BR' }); await trava(ctx, /\.(mp4|webm)(\?|$)/); const page = await ctx.newPage();
    for (const rota of arg('telas-rotas', '/,/reservar/,/eventos/,/delivery/').split(',')) {
      await pronto(page, rota, 1200);
      await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); } scrollTo({ top: 0, behavior: 'instant' }); }); await page.waitForTimeout(500);
      const m = await page.evaluate(() => ({ alt: document.documentElement.scrollHeight, overflowX: document.documentElement.scrollWidth - innerWidth, colunas: [...document.querySelectorAll('main section')].slice(0, 8).map((s) => { const k = [...s.querySelectorAll(':scope > * > *, :scope > *')].filter((e) => e.getBoundingClientRect().width > 60); const xs = new Set(k.map((e) => Math.round(e.getBoundingClientRect().left / 20))); return `${(s.id || s.className).toString().slice(0, 18)}:${xs.size}`; }) }));
      console.log(`\n=== G · ${rota} @${w}: altura ${m.alt}px · overflowX ${m.overflowX} · ${m.colunas.join(' ')}`);
      await page.screenshot({ path: path.join(OUT, `tela-${nome(rota)}-${w}-1.png`) });
      await page.screenshot({ path: path.join(OUT, `tela-${nome(rota)}-${w}-full.png`), fullPage: true });
    }
    await ctx.close();
  });
} finally { await browser.close(); }
console.log('\nfim.');
