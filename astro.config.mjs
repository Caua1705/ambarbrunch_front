import { readFile, writeFile } from 'node:fs/promises';
// @ts-check
import { defineConfig, envField } from 'astro/config';
import preact from '@astrojs/preact';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import painel from './src/admin/integracao.mjs';
import cardapio from './src/lib/cardapio/integracao.mjs';
import { avaliacao } from './src/data/avaliacao.ts';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Vídeos de páginas montadas no servidor (/cardapio/ na Vercel): não há HTML no build que os cite. Nunca podar. */
const VIDEOS_DO_SERVIDOR = /^media\/video\/abertura-cardapio-/;

/**
 * Tudo em public/ é copiado para o build, referenciado ou não. Vídeos da Roll com autorização pendente
 * ficam fora das páginas de produção; este passo também os tira da PASTA do build, para que nenhum
 * arquivo não referenciado vá parar num deploy. Remove também os .gitkeep de estrutura.
 */
function podarMidiaNaoReferenciada({ podarCodigo = true } = {}) {
  return {
    name: 'ambar:podar-midia',
    hooks: {
      /** @param {{ dir: URL, logger: { info: (m: string) => void } }} opts */
      'astro:build:done': ({ dir, logger }) => {
        const raiz = fileURLToPath(dir);
        /** @type {string[]} */
        const htmls = [];
        const andar = (/** @type {string} */ d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) andar(p); else if (p.endsWith('.html')) htmls.push(fs.readFileSync(p, 'utf8')); } };
        andar(raiz);
        const todo = htmls.join('\n');
        // vídeos e legendas em qualquer pasta de media/ (inclusive media/revisao/, só de revisão local)
        const media = path.join(raiz, 'media');
        const podar = (/** @type {string} */ d) => {
          for (const f of fs.readdirSync(d)) {
            const p = path.join(d, f);
            if (fs.statSync(p).isDirectory()) { podar(p); if (!fs.readdirSync(p).length) fs.rmdirSync(p); continue; }
            const rel = path.relative(raiz, p).replaceAll('\\', '/');
            if (f === '.gitkeep' && rel.startsWith('media/video/')) { fs.rmSync(p); continue; }
            if (/\.(mp4|webm|vtt)$/.test(f) && !VIDEOS_DO_SERVIDOR.test(rel) && !todo.includes(`/${rel}`)) { fs.rmSync(p); logger.info(`fora do build (não referenciado): ${rel}`); }
          }
        };
        if (fs.existsSync(media)) podar(media);
        for (const sub of ['brand', 'graphics', 'photography']) { const g = path.join(raiz, 'media', sub, '.gitkeep'); if (fs.existsSync(g)) fs.rmSync(g); }
        // Imagens emitidas pelo bundler e não usadas por nenhuma página, folha de estilo ou script
        // (ex.: originais importados pelo glob de mídia, inclusive os de autorização pendente).
        // Com o painel (/admin) ligado, as páginas do painel são renderizadas no servidor e não deixam HTML no build:
        // os scripts, estilos e imagens delas pareceriam órfãos. Nesse build, _astro/ fica intacto.
        const assets = path.join(raiz, '_astro');
        if (podarCodigo && fs.existsSync(assets)) {
          const textos = [todo, ...fs.readdirSync(assets).filter((f) => /\.(css|js)$/.test(f)).map((f) => fs.readFileSync(path.join(assets, f), 'utf8'))].join('\n');
          let n = 0;
          for (const f of fs.readdirSync(assets)) if (/\.(png|jpe?g|webp|avif|mp4)$/.test(f) && !textos.includes(f)) { fs.rmSync(path.join(assets, f)); n++; }
          if (n) logger.info(`${n} imagens não referenciadas removidas de _astro/`);
          // Scripts e folhas de estilo sem nenhuma página (ex.: os da página interna /design-system/, que não é gerada
          // em produção): alcançáveis = citados no HTML ou em outro arquivo alcançável.
          const codigo = fs.readdirSync(assets).filter((f) => /\.(css|js)$/.test(f));
          const vivos = new Set(codigo.filter((f) => todo.includes(f)));
          for (let novo = true; novo;) {
            novo = false;
            for (const f of [...vivos]) {
              const txt = fs.readFileSync(path.join(assets, f), 'utf8');
              for (const g of codigo) if (!vivos.has(g) && txt.includes(g)) { vivos.add(g); novo = true; }
            }
          }
          const mortos = codigo.filter((f) => !vivos.has(f));
          for (const f of mortos) fs.rmSync(path.join(assets, f));
          if (mortos.length) logger.info(`${mortos.length} scripts/estilos sem página removidos de _astro/`);
        }
      },
    },
  };
}

// Painel administrativo (/admin, src/admin/): o painel da equipe é servido por este mesmo projeto. Entra no build com
// PAINEL_ADMIN=1 (scripts/painel.mjs) e, na Vercel, por padrão (preview e produção) — PAINEL_ADMIN=0 desliga. Desligado,
// o build é o do site público de sempre — estático, sem adaptador e sem nenhuma rota /admin. Ligado, as páginas
// públicas continuam pré-geradas com o mesmo HTML; só as do /admin rodam no servidor.
const PAINEL = process.env.PAINEL_ADMIN === '1' || (!!process.env.VERCEL && process.env.PAINEL_ADMIN !== '0');

// Site estático. Preact só nas ilhas (src/islands; o painel tem as próprias em src/admin/).
// 14/12/2026: a Vercel casa os redirecionamentos do Astro exatamente (`^/avaliar$`), então ambarbrunch.com/avaliar/
// — o endereço do botão do template de avaliação e das placas — dava 404. Depois do build (e do adaptador), cada
// redirecionamento 30x passa a aceitar também a barra final. Só mexe em rotas com cabeçalho Location.
const redirecionamentosComBarra = {
  name: 'redirecionamentos-com-barra',
  hooks: {
    'astro:build:done': async () => {
      const arquivo = new URL('./.vercel/output/config.json', import.meta.url);
      let config;
      try { config = JSON.parse(await readFile(arquivo, 'utf-8')); } catch { return; }
      for (const r of config.routes ?? []) {
        if (r.status >= 300 && r.status < 400 && r.headers?.Location && /^\^\/[^?*()]+[^/]\$$/.test(r.src)) {
          r.src = r.src.replace(/\$$/, '/?$');
        }
      }
      await writeFile(arquivo, JSON.stringify(config, null, 2));
    },
  },
};

export default defineConfig({
  site: 'https://ambarbrunch.com',
  output: 'static',
  // Com o painel: as páginas públicas continuam pré-geradas; só as do /admin rodam no servidor.
  ...(PAINEL ? { adapter: process.env.VERCEL ? vercel() : node({ mode: 'standalone' }) } : {}),
  // a carteira antiga (/clube/membro) virou a área do membro: o endereço velho continua funcionando
  // /avaliar (placas NFC e QR de avaliação): redirecionamento imediato ao Google, destino só em src/data/avaliacao.ts
  redirects: {
    '/clube/membro': '/clube/conta/',
    [avaliacao.caminho]: { status: avaliacao.status, destination: avaliacao.destino },
  },
  integrations: [preact(), podarMidiaNaoReferenciada({ podarCodigo: !PAINEL }), cardapio({ aoVivo: PAINEL }), ...(PAINEL ? [painel()] : []), redirecionamentosComBarra],
  // Lidas pelo servidor do painel em tempo de execução (nunca chegam ao navegador). Ver src/admin/servidor/config.ts.
  env: {
    schema: {
      PAINEL_MODO: envField.enum({ context: 'server', access: 'secret', values: ['api', 'demo', 'indisponivel'], optional: true }),
      PAINEL_API_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      PAINEL_CLUBE_CONVITES: envField.boolean({ context: 'server', access: 'secret', optional: true }),
      // Liberação controlada: módulos visíveis e acessíveis (ex.: "visao-geral,reservas"). Vazia = todos.
      PAINEL_MODULOS: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Segredo do servidor do painel = AMBAR_PAINEL_CHAVE do backend: só com ele o backend aceita o IP e o navegador
      // de quem entra (limite de login por pessoa, não pelo IP da Vercel). Nunca vai ao navegador.
      PAINEL_API_CHAVE: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  build: { inlineStylesheets: 'auto', assets: '_astro' },
  image: { responsiveStyles: false },
  devToolbar: { enabled: false },
  vite: { build: { assetsInlineLimit: 0 } },
});
