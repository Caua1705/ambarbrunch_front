// /cardapio/ renderizado no servidor (09/12/2026). Antes, o HTML saía do build com os preços do dia do deploy e o navegador
// trocava os que tinham mudado (scripts/cardapio-ao-vivo.js): o cliente via o preço antigo por um instante, e o buscador e o
// JSON-LD ficavam com ele. Agora, no build com adaptador (Vercel; e o do painel local), a página lê a API a cada renderização,
// com cache de 30 s na CDN (src/lib/cardapio/servidor.ts). Sem adaptador (build estático, testes), segue prerenderizada.
//
// Reserva: o catálogo lido NO BUILD vai embutido no pacote do servidor (módulo virtual). Se a API não responder na
// renderização, a página sai com o último catálogo lido por aquela instância ou, sem nenhum, com o do build — nunca uma
// página de erro. Se a API não responder no BUILD, o build falha (como antes): a Vercel mantém o site anterior.
import fs from 'node:fs';

const API_CARDAPIO = 'https://api.ambarbrunch.com/cardapio';   // o mesmo de endereco.ts
const VIRTUAL = 'virtual:ambar-cardapio-reserva';
const RESOLVIDO = `\0${VIRTUAL}`;
const PAGINA = 'src/pages/cardapio.astro';

async function lerNoBuild() {
  const fonte = process.env.CARDAPIO_FONTE || API_CARDAPIO;
  if (!/^https?:/.test(fonte)) return fs.readFileSync(fonte, 'utf8');
  let erro;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const r = await fetch(fonte, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) { erro = e; }
  }
  throw new Error(`Não foi possível ler o catálogo em ${fonte} para a reserva do servidor: ${erro instanceof Error ? erro.message : String(erro)}`);
}

/** @param {{ aoVivo: boolean }} opcoes `aoVivo`: renderizar /cardapio/ no servidor (só com adaptador). */
export default function cardapioNoServidor({ aoVivo }) {
  return {
    name: 'ambar:cardapio',
    hooks: {
      /** @param {{ updateConfig: (c: object) => void }} opts */
      'astro:config:setup': ({ updateConfig }) => {
        let reserva;   // uma leitura por build, mesmo que o módulo seja carregado em mais de um ambiente do Vite
        updateConfig({
          vite: {
            plugins: [{
              name: 'ambar:cardapio-reserva',
              /** @param {string} id */
              resolveId: (id) => (id === VIRTUAL ? RESOLVIDO : null),
              /** @param {string} id */
              async load(id) {
                if (id !== RESOLVIDO) return null;
                reserva ??= lerNoBuild().then((texto) => JSON.stringify(JSON.parse(texto)));
                return `export default ${await reserva};`;
              },
            }],
          },
        });
      },
      /** @param {{ route: { component: string, prerender?: boolean } }} opts */
      'astro:route:setup': ({ route }) => {
        if (aoVivo && route.component === PAGINA) route.prerender = false;
      },
    },
  };
}
