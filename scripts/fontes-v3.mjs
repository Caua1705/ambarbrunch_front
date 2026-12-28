// Fontes da V3 — Galeria Sensorial (2026-12-12): INSTÂNCIAS ESTÁTICAS em WOFF2, faixa latina (português inteiro), geradas
// das famílias variáveis do Fontsource (todas SIL OFL 1.1). Estáticas de propósito: desenham igual em todo navegador (a
// família variável saía no peso máximo no WebKit de teste) e cada arquivo pesa 10–25 KB.
//
//   node scripts/fontes-v3.mjs            gera as fontes em uso (src/assets/fontes/v3/)
//   node scripts/fontes-v3.mjs --todas    gera também as candidatas do comparativo tipográfico (/design-system/v3/)
//
// Precisa, só para regenerar (nada disto entra no package.json; o site usa os .woff2 versionados):
//   npm i --no-save subset-font@2 @fontsource-variable/dm-sans@5.3.1 @fontsource-variable/playfair-display@5.3.1 \
//       @fontsource-variable/newsreader@5.3.1 @fontsource-variable/source-serif-4@5.3.2
import fs from 'node:fs';
import subsetFont from 'subset-font';

const BASE = 'node_modules/@fontsource-variable';
const SAIDA = 'src/assets/fontes/v3';
const faixa = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i)).join('');
/** a faixa latina do site: ASCII, Latin-1 (acentos do português), aspas, travessões, reticências, € e setas */
const LATINA = faixa(0x20, 0x7e) + faixa(0xa0, 0xff) + 'ıŒœˆ˚˜' + faixa(0x2010, 0x2027) + faixa(0x2030, 0x203a) + ' €™−←→↑↓';

const EM_USO = [
  // texto e interface
  ['dm-sans/files/dm-sans-latin-opsz-normal.woff2', 'dm-sans-400.woff2', { wght: 400, opsz: 14 }],
  ['dm-sans/files/dm-sans-latin-opsz-normal.woff2', 'dm-sans-500.woff2', { wght: 500, opsz: 14 }],
  ['dm-sans/files/dm-sans-latin-opsz-normal.woff2', 'dm-sans-600.woff2', { wght: 600, opsz: 14 }],
  // títulos (escolha registrada no comparativo de /design-system/v3/)
  ['newsreader/files/newsreader-latin-opsz-normal.woff2', 'newsreader-500.woff2', { wght: 500, opsz: 72 }],
  ['newsreader/files/newsreader-latin-opsz-italic.woff2', 'newsreader-500-italico.woff2', { wght: 500, opsz: 72 }],
  // V4 “A luz da casa” (2026-12-27): títulos grandes e leves
  ['newsreader/files/newsreader-latin-opsz-normal.woff2', 'newsreader-300.woff2', { wght: 330, opsz: 72 }],
];
const CANDIDATAS = [
  ['dm-sans/files/dm-sans-latin-opsz-normal.woff2', 'cand-dm-sans-titulo-600.woff2', { wght: 600, opsz: 40 }],
  ['playfair-display/files/playfair-display-latin-wght-normal.woff2', 'cand-playfair-500.woff2', { wght: 500 }],
  ['source-serif-4/files/source-serif-4-latin-opsz-normal.woff2', 'cand-source-serif-600.woff2', { wght: 600, opsz: 60 }],
];

fs.mkdirSync(SAIDA, { recursive: true });
const lista = process.argv.includes('--todas') ? [...EM_USO, ...CANDIDATAS] : EM_USO;
for (const [origem, destino, variationAxes] of lista) {
  const saida = await subsetFont(fs.readFileSync(`${BASE}/${origem}`), LATINA, { targetFormat: 'woff2', variationAxes });
  fs.writeFileSync(`${SAIDA}/${destino}`, saida);
  console.log(`${destino}: ${(saida.length / 1024).toFixed(1)} KB`);
}
