// Fontes da 1ª pintura da home (desempenho, 2026-12-03). Gera, a partir das MESMAS fontes do site (@fontsource-variable),
// dois recortes pequenos com os eixos variáveis intactos — o desenho é o mesmo, só com menos letras:
//   src/assets/fontes/bricolage-inicial.woff2 — maiúsculas, acentos maiúsculos e pontuação: tudo o que a abertura mostra
//     em Bricolage (título, botões e faixa são em caixa alta);
//   src/assets/fontes/fraunces-inicial.woff2  — só o “&” do título.
// A família completa entra logo depois do 1º quadro (Base.astro, `fontesTardias`). Por quê: no celular lento do Lighthouse,
// os 209 KB das duas fontes inteiras disputavam a rede com o logo (o LCP) e levavam o LCP a ~4,2 s.
// Lista de caracteres: src/lib/fontes.ts. Regenerar (só se a lista ou a versão das fontes mudar): npm i --no-save subset-font@2 && node scripts/fontes-iniciais.mjs
import fs from 'node:fs';
import subsetFont from 'subset-font';
import { MAIUSCULAS, E_COMERCIAL } from '../src/lib/fontes.ts';

const BRICOLAGE = 'node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2';
const FRAUNCES = 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-opsz-italic.woff2';


const gerar = async (origem, texto, destino) => {
  const saida = await subsetFont(fs.readFileSync(origem), texto, { targetFormat: 'woff2' });
  fs.writeFileSync(destino, saida);
  console.log(`${destino}: ${(saida.length / 1024).toFixed(1)} KB`);
};
fs.mkdirSync('src/assets/fontes', { recursive: true });
await gerar(BRICOLAGE, MAIUSCULAS, 'src/assets/fontes/bricolage-inicial.woff2');
await gerar(FRAUNCES, E_COMERCIAL, 'src/assets/fontes/fraunces-inicial.woff2');
