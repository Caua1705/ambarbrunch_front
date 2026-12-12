// Fontes do site (2026-12-03; refeito em 2026-12-11 e de novo em 2026-12-12, refinamento visual).
//
//   src/assets/fontes/bricolage-inicial.woff2  — Bricolage (botões, rótulos, textos): recorte do português com os eixos
//                                                variáveis intactos; a família completa entra depois do 1º quadro.
//   src/assets/fontes/fraunces-titulo.woff2    — Fraunces romana dos títulos, INSTÂNCIA ESTÁTICA (wght 520, opsz 72,
//                                                SOFT 50, WONK 0), faixa latina inteira.
//   src/assets/fontes/fraunces-italico.woff2   — Fraunces itálica (subtítulos, notas, comanda), INSTÂNCIA ESTÁTICA
//                                                (wght 470, opsz 24, SOFT 100, WONK 0), faixa latina inteira.
//
// Por que a Fraunces virou estática (12/12/2026, investigação dos títulos “cortados” no celular):
//  - o recorte inicial NÃO era o problema: no Chromium ele desenha igual à família completa (comparação pixel a pixel);
//  - o problema era o eixo de tamanho óptico travado em 144 (desenho de cartaz) em títulos de 26–44 px: hastes finíssimas
//    e espaçamento apertado — com o tracking negativo, letras se encostavam (“Sanduíches”, “rolls”);
//  - e, no WebKit, a família VARIÁVEL completa (que entrava depois do load) desenhava os glifos no peso máximo mas
//    avançava com as larguras do peso normal: letras encavaladas. A instância estática desenha igual em todo navegador.
//  O desenho novo é mais encorpado (520), com tamanho óptico de texto grande (72) e terminais levemente arredondados
//  (SOFT), mais perto do pincel da logo nova. Cada arquivo tem ~30 KB e serve a página inteira (sem troca depois).
//
// Regenerar (só se a lista ou a versão das fontes mudar): node scripts/fontes-iniciais.mjs
// (precisa de subset-font: npm i --no-save subset-font@2)
import fs from 'node:fs';
import subsetFont from 'subset-font';
import { TEXTO_INICIAL } from '../src/lib/fontes.ts';

const BASE = 'node_modules/@fontsource-variable';

/** a faixa latina do site (a mesma do unicode-range das faces, layouts/Base.astro) */
const faixa = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i)).join('');
const LATINA = faixa(0x20, 0x7e) + faixa(0xa0, 0xff) + 'ıŒœˆ˚˜' + faixa(0x2010, 0x2027) +
  faixa(0x2030, 0x203a) + ' €™−';

const FONTES = [
  // Bricolage: pesos 400–800, largura e opsz livres (o Clube condensa)
  [`${BASE}/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2`, 'src/assets/fontes/bricolage-inicial.woff2', TEXTO_INICIAL, { wght: { min: 400, max: 800 } }],
  [`${BASE}/fraunces/files/fraunces-latin-full-normal.woff2`, 'src/assets/fontes/fraunces-titulo.woff2', LATINA, { wght: 520, opsz: 72, SOFT: 50, WONK: 0 }],
  [`${BASE}/fraunces/files/fraunces-latin-full-italic.woff2`, 'src/assets/fontes/fraunces-italico.woff2', LATINA, { wght: 470, opsz: 24, SOFT: 100, WONK: 0 }],
];

fs.mkdirSync('src/assets/fontes', { recursive: true });
for (const [origem, destino, texto, variationAxes] of FONTES) {
  const saida = await subsetFont(fs.readFileSync(origem), texto, { targetFormat: 'woff2', variationAxes });
  fs.writeFileSync(destino, saida);
  console.log(`${destino}: ${(saida.length / 1024).toFixed(1)} KB (origem: ${(fs.statSync(origem).size / 1024).toFixed(1)} KB)`);
}
