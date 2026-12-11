// Fontes da 1ª pintura (desempenho; 2026-12-03, refeito em 2026-12-11 para o visual novo). Gera, a partir das MESMAS fontes
// do site (@fontsource-variable), recortes com os eixos variáveis intactos — o desenho é o mesmo, só com menos caracteres
// (português corrente: src/lib/fontes.ts → TEXTO_INICIAL):
//   src/assets/fontes/bricolage-inicial.woff2        — Bricolage (botões, rótulos, textos)
//   src/assets/fontes/fraunces-romana-inicial.woff2  — Fraunces romana (títulos)
//   src/assets/fontes/fraunces-inicial.woff2         — Fraunces itálica (subtítulos)
// As famílias completas entram logo depois do 1º quadro (Base.astro, `fontesTardias`) e assumem tudo sem mudar nada à vista.
// Por quê: no celular lento do Lighthouse, os 275 KB das três fontes inteiras disputavam a rede com a foto de capa (o LCP).
// Regenerar (só se a lista ou a versão das fontes mudar): npm i --no-save subset-font@2 && node scripts/fontes-iniciais.mjs
import fs from 'node:fs';
import subsetFont from 'subset-font';
import { TEXTO_INICIAL } from '../src/lib/fontes.ts';

const BASE = 'node_modules/@fontsource-variable';
const FONTES = [
  // eixos: só os valores que o site usa (estilo computado de todas as páginas públicas e do Clube, 11/12/2026) — dentro
  // deles o desenho é idêntico ao da família completa. Bricolage: pesos 400–800, largura e opsz livres (o Clube condensa).
  [`${BASE}/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2`, 'src/assets/fontes/bricolage-inicial.woff2', { wght: { min: 400, max: 800 } }],
  // romana: só títulos, sempre 400 com "opsz" 144 (--fvs-editorial)
  [`${BASE}/fraunces/files/fraunces-latin-opsz-normal.woff2`, 'src/assets/fontes/fraunces-romana-inicial.woff2', { wght: 400, opsz: 144 }],
  // itálica: subtítulos e notas, pesos 400–600, opsz automático entre 15 e 26 px
  [`${BASE}/fraunces/files/fraunces-latin-opsz-italic.woff2`, 'src/assets/fontes/fraunces-inicial.woff2', { wght: { min: 400, max: 600 }, opsz: { min: 14, max: 28 } }],
];

fs.mkdirSync('src/assets/fontes', { recursive: true });
for (const [origem, destino, variationAxes] of FONTES) {
  const saida = await subsetFont(fs.readFileSync(origem), TEXTO_INICIAL, { targetFormat: 'woff2', variationAxes });
  fs.writeFileSync(destino, saida);
  console.log(`${destino}: ${(saida.length / 1024).toFixed(1)} KB (inteira: ${(fs.statSync(origem).size / 1024).toFixed(1)} KB)`);
}
