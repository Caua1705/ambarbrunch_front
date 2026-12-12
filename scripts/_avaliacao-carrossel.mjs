// AVALIAÇÃO INDEPENDENTE (papel D) — carrossel "Quem prova, entende." do /delivery/ (um vídeo por vez, som, setas, teclado, vizinhos).
//   node scripts/_avaliacao-carrossel.mjs [--base http://127.0.0.1:4420] [--sizes 390x844,1440x900]
// Só interage com o carrossel (play/pausa/som/setas). Nenhum link é seguido; saídas externas ficam bloqueadas.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:4420').replace(/\/$/, '');
const SIZES = arg('sizes', '390x844,1440x900').split(',').map((s) => s.split('x').map(Number));
const OUT = path.resolve(arg('out', 'C:/Users/Arenapc/Desktop/AMBAR_V3_12-12/capturas/v3-r2-estados'));
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
for (const [W, H] of SIZES) {
  const celular = W < 900;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: celular ? 2 : 1, isMobile: celular, hasTouch: celular, locale: 'pt-BR' });
  await ctx.route((u) => !u.toString().startsWith(BASE) && !/^(data|blob):/.test(u.toString()), (r) => r.abort());
  const page = await ctx.newPage();
  const mp4 = [];
  page.on('response', (r) => { const u = r.url(); if (/\.mp4/.test(u)) mp4.push(`${r.status()} ${u.split('/').slice(-1)[0]} len=${r.headers()['content-length'] || '?'} range=${r.request().headers()['range'] || '-'}`); });
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => erros.push('pageerror ' + String(e).slice(0, 160)));
  const st = () => page.evaluate(() => {
    const itens = [...document.querySelectorAll('[data-vitrine-item]')];
    return { conta: document.querySelector('[data-vitrine-conta]')?.innerText.replace(/\s+/g, ' ').trim(), foco: document.activeElement ? (document.activeElement.getAttribute('aria-label') || document.activeElement.tagName).slice(0, 50) : null,
      itens: itens.map((li, i) => { const v = li.querySelector('video'); const som = li.querySelector('[data-vitrine-som]'); const r = li.getBoundingClientRect(); const cs = getComputedStyle(li);
        return { i: i + 1, ativo: li.hasAttribute('data-ativo'), x: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height), op: cs.opacity, v: v ? `${v.paused ? 'PAUSADO' : 'TOCANDO'}${v.muted ? ' mudo' : ' COM-SOM'} t=${v.currentTime.toFixed(1)}/${(v.duration || 0).toFixed(1)} rs=${v.readyState}${v.loop ? ' loop' : ''}` : '(sem <video>)', som: som ? `${som.hidden ? 'oculto' : 'visível'} pressed=${som.getAttribute('aria-pressed')} "${som.getAttribute('aria-label')}" ${Math.round(som.getBoundingClientRect().width)}x${Math.round(som.getBoundingClientRect().height)}` : '(sem botão de som)', toque: li.querySelector('[data-vitrine-toque]')?.getAttribute('aria-label')?.slice(0, 44) }; }) };
  });
  const mostra = (rot, s, tudo = false) => { console.log(`\n--- ${rot} · contador "${s.conta}" · foco: ${s.foco}`); const toc = s.itens.filter((x) => x.v.startsWith('TOCANDO')); console.log(`   tocando: ${toc.length} [${toc.map((x) => x.i).join(',')}] · ativo: ${s.itens.filter((x) => x.ativo).map((x) => x.i).join(',')}`); for (const x of s.itens) if (tudo || x.ativo || x.v.startsWith('TOCANDO')) console.log(`   #${x.i}${x.ativo ? '*' : ' '} x=${x.x} ${x.w}x${x.h} | ${x.v} | som: ${x.som} | ${x.toque || ''}`); };
  const foto = (n) => page.screenshot({ path: path.join(OUT, `carrossel-${W}-${n}.png`) });
  try {
    console.log(`\n================ ${W}×${H}`);
    await page.goto(BASE + '/delivery/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(2500);
    console.log('mp4 pedidos sem rolar:', JSON.stringify([...new Set(mp4.map((m) => m.split(' ')[1]))]));
    mostra('0 · antes de rolar', await st(), true);
    await page.evaluate(() => document.querySelector('[data-vitrine]').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(2500);
    let s = await st(); mostra('1 · carrossel na tela (2,5 s)', s, true);
    await foto('01-na-tela');
    const geo = await page.evaluate(() => { const t = document.querySelector('[data-vitrine-trilho]'); const r = t.getBoundingClientRect(); const cs = getComputedStyle(t); const setas = [...document.querySelectorAll('.vitrine__seta')].map((b) => { const q = b.getBoundingClientRect(); return `${b.getAttribute('aria-label')} ${Math.round(q.width)}x${Math.round(q.height)} disabled=${b.disabled}`; }); return { trilho: `${Math.round(r.width)}x${Math.round(r.height)} top=${Math.round(r.top)}`, overflowX: cs.overflowX, snap: cs.scrollSnapType, scrollLeft: Math.round(t.scrollLeft), scrollWidth: t.scrollWidth, setas, vh: innerHeight }; });
    console.log('geometria:', JSON.stringify(geo));
    await page.waitForTimeout(6000);
    s = await st(); mostra('2 · +6 s (avança sozinho? tempo corre?)', s);
    // som em um toque
    const somAtivo = page.locator('[data-vitrine-item][data-ativo] [data-vitrine-som]');
    if (await somAtivo.count() && await somAtivo.isVisible()) { await somAtivo.click(); await page.waitForTimeout(1200); s = await st(); mostra('3 · toque em "Assistir com som"', s); await foto('03-com-som'); } else console.log('3 · botão de som não visível no item ativo');
    // próximo ×3
    for (let k = 1; k <= 3; k++) { await page.locator('[data-vitrine-prox]').click(); await page.waitForTimeout(1800); s = await st(); mostra(`4.${k} · próximo`, s); if (k === 1) await foto('04-proximo'); }
    await page.locator('[data-vitrine-ant]').click(); await page.waitForTimeout(1800); s = await st(); mostra('5 · anterior', s);
    // teclado
    await page.locator('[data-vitrine-trilho]').focus(); await page.waitForTimeout(200);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1600); s = await st(); mostra('6a · teclado → (foco no trilho)', s);
    await foto('06-teclado-foco');
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(1600); s = await st(); mostra('6b · teclado ←', s);
    await page.keyboard.press('Tab'); await page.waitForTimeout(300); s = await st(); console.log('   Tab a partir do trilho → foco em:', s.foco);
    await foto('06b-tab');
    // pausa por toque no vídeo ativo
    const toque = page.locator('[data-vitrine-item][data-ativo] [data-vitrine-toque]');
    await toque.click({ position: { x: 40, y: 60 } }); await page.waitForTimeout(900); s = await st(); mostra('7a · toque no vídeo ativo (pausa?)', s); await foto('07-pausado');
    await toque.click({ position: { x: 40, y: 60 } }); await page.waitForTimeout(900); s = await st(); mostra('7b · toque de novo (retoma?)', s);
    // vizinho parcialmente visível
    const ativoN = s.itens.find((x) => x.ativo)?.i || 1;
    const viz = page.locator('[data-vitrine-item]').nth(ativoN); // próximo (0-based = ativoN)
    const caixa = await viz.boundingBox();
    if (caixa) { const px = Math.min(W - 6, caixa.x + 14); await page.mouse.click(px, caixa.y + caixa.height / 2); await page.waitForTimeout(1800); s = await st(); mostra(`8 · toque no vizinho da direita (#${ativoN + 1}) em x=${Math.round(px)}`, s); }
    // deslizar (rolagem do trilho)
    await page.evaluate(() => { const t = document.querySelector('[data-vitrine-trilho]'); const li = t.querySelector('[data-vitrine-item]'); t.scrollBy({ left: li.getBoundingClientRect().width + 16, behavior: 'smooth' }); });
    await page.waitForTimeout(2200); s = await st(); mostra('9 · deslizar o trilho uma posição', s);
    // até o fim
    for (let k = 0; k < 9; k++) { const b = page.locator('[data-vitrine-prox]'); if (await b.isDisabled()) break; await b.click(); await page.waitForTimeout(700); }
    await page.waitForTimeout(1500); s = await st(); mostra('10 · fim do carrossel', s, true);
    console.log('   setas no fim:', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.vitrine__seta')].map((b) => `${b.getAttribute('aria-label')} disabled=${b.disabled} aria-disabled=${b.getAttribute('aria-disabled')}`))));
    await foto('10-fim');
    // sair de vista e voltar
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(1500); s = await st(); mostra('11a · fora de vista (topo)', s);
    await page.evaluate(() => document.querySelector('[data-vitrine]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(2200); s = await st(); mostra('11b · de volta', s);
    // aba oculta
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(800); s = await st(); mostra('12 · aba oculta (visibilitychange)', s);
    console.log('\nmp4 (todas as respostas):'); for (const m of [...new Set(mp4)]) console.log('  ', m);
    console.log('erros:', JSON.stringify([...new Set(erros)]));
  } catch (e) { console.log('FALHA:', String(e).slice(0, 500)); await foto('zz-falha').catch(() => {}); }
  await ctx.close();
}
await browser.close();
