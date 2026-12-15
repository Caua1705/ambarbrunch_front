// Guarda do /admin: nenhuma página do painel sai sem sessão válida, conferida no backend a cada navegação (o backend relê
// papel, unidades e `ativo` do usuário em toda requisição: desativar alguém vale na hora).
import { defineMiddleware } from 'astro:middleware';
import { createHash } from 'node:crypto';
import { apiBase, modoPainel, clubeConvites, modulosLiberados, DEMO_PERMITIDO } from './servidor/config';
import { lerSessao, lerRenovacao, apagarSessao, gravarUnidade, COOKIE_UNIDADE, ehHttps } from './servidor/sessao';
import { renovarSessao } from './servidor/renovar';
import { chamarBackend, lerJson, BackendForaDoAr } from './servidor/backend';
import { unidadePadrao, type ContextoPainel, type Unidade, type Usuario } from './lib/sessao';

const PUBLICAS = new Set(['/admin/login', '/admin/api/sessao']);
// Cadastro facial supervisionado: a única página do painel com câmera, e a única que fala direto com a API (os quadros não
// passam pelo servidor do painel).
const CADASTRO_FACIAL = '/admin/equipe/cadastro-facial';
// Modo Operação: a seção Ponto embute o terminal oficial (/ponto, mesma origem) e precisa delegar a câmera ao iframe.
const OPERACAO = '/admin/operacao';

export const onRequest = defineMiddleware(async (ctx, next) => {
  const caminho = ctx.url.pathname.replace(/\/+$/, '') || '/';
  if (caminho !== '/admin' && !caminho.startsWith('/admin/')) return next();

  const api = caminho.startsWith('/admin/api/');
  const modo = modoPainel();
  ctx.locals.painelModo = modo;
  const https = ehHttps(ctx.request, ctx.url);
  const seguro = (res: Response) => cabecalhos(res, modo, https, caminho === CADASTRO_FACIAL, caminho === OPERACAO, caminho === '/admin/equipe');

  if (!PUBLICAS.has(caminho)) {
    let sessao = lerSessao(ctx.cookies);
    const negar = () => {
      apagarSessao(ctx.cookies);
      if (api) return json(401, { detail: 'Sua sessão terminou. Entre de novo.', codigo: 'nao_autenticado' });
      const volta = caminho === '/admin' ? '' : `?volta=${encodeURIComponent(caminho + ctx.url.search)}`;
      return ctx.redirect(`/admin/login${volta}`, 303);
    };
    // Tablet (conta do Atendente): o acesso venceu (o cookie some com ele) mas a renovação continua → acesso novo, sem
    // senha. Vale para as telas e para as chamadas de dados (a ponte, api/[...caminho].ts, também renova num 401).
    if (!sessao && modo === 'api' && lerRenovacao(ctx.cookies)) {
      const r = await renovarSessao(ctx.cookies, https);
      if (r === 'backend') return seguro(api ? json(502, { detail: 'O sistema do Âmbar não respondeu. Tente de novo em instantes.', codigo: 'backend_indisponivel' }) : paginaForaDoAr());
      if (r !== 'sessao') sessao = { token: r.token, demoPapel: null };
    }
    // Link aberto a partir de OUTRO site (WhatsApp Web, webmail): o cookie da sessão é SameSite=Strict e não vem nesta
    // primeira navegação, embora a pessoa esteja logada. Recarrega a mesma página daqui (mesmo site: o cookie vem). Sem
    // sessão de fato, a segunda ida já é do mesmo site e cai no login de sempre — não há laço.
    if (!sessao && !api && ctx.request.method === 'GET' && ctx.request.headers.get('sec-fetch-site') === 'cross-site'
      && ctx.request.headers.get('sec-fetch-mode') === 'navigate') return seguro(recarregar(caminho + ctx.url.search));
    // Sessão de demonstração só vale no modo demo (e vice-versa).
    if (!sessao || modo === 'indisponivel' || (modo === 'demo') !== (sessao.demoPapel !== null)) return seguro(negar());

    // As rotas de API não conferem /me: o backend valida o token em cada chamada repassada.
    if (!api) {
      const cookieUnidade = ctx.cookies.get(COOKIE_UNIDADE)?.value;
      let carregado = await carregarContexto(sessao.token, sessao.demoPapel, cookieUnidade);
      // Acesso recusado com a renovação ainda no aparelho: tenta uma vez (se a sessão foi encerrada, a renovação também é
      // recusada e a tela vai para o login).
      if (carregado === 'sessao' && !sessao.demoPapel && lerRenovacao(ctx.cookies)) {
        const r = await renovarSessao(ctx.cookies, https);
        if (r === 'backend') return seguro(paginaForaDoAr());
        if (r !== 'sessao') carregado = await carregarContexto(r.token, null, cookieUnidade);
      }
      if (carregado === 'sessao') return seguro(negar());
      if (carregado === 'backend') return seguro(paginaForaDoAr());
      // O Atendente (conta do tablet) vive no Modo Operação: nenhuma tela do painel administrativo tradicional.
      const destino = destinoDoAtendente(carregado.usuario.papel, caminho);
      if (destino) return seguro(ctx.redirect(destino, 303));
      // A ponte da API manda a unidade do cookie: ele precisa dizer a mesma unidade que esta página mostra no topo.
      if (carregado.unidade && carregado.unidade.codigo !== cookieUnidade) gravarUnidade(ctx.cookies, https, carregado.unidade.codigo);
      ctx.locals.painel = { ...carregado, modo };
    }
  }
  return seguro(await next());
});

type Carregado = Omit<ContextoPainel, 'modo'>;

/** Página mínima que reabre `destino` (do próprio painel) como navegação do mesmo site. Sem script: passa pela CSP. */
function recarregar(destino: string): Response {
  const url = destino.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return new Response(`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${url}"><title>Abrindo…</title>`
    + `<p style="font-family:sans-serif;padding:24px">Abrindo o painel… <a href="${url}">Continuar</a></p>`,
  { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

/** Páginas do painel que o Atendente abre por link antigo ou favorito: todas levam ao Modo Operação (na seção equivalente). */
function destinoDoAtendente(papel: string, caminho: string): string | null {
  if (papel !== 'operador' || caminho === OPERACAO || caminho === '/admin/login') return null;
  return OPERACAO;
}

async function carregarContexto(token: string, demoPapel: ContextoPainel['usuario']['papel'] | null, unidadeCookie?: string): Promise<Carregado | 'sessao' | 'backend'> {
  let usuario: Usuario;
  let unidades: Unidade[];
  if (demoPapel) {
    // Só em build local: no build da Vercel este ramo e o módulo de demonstração saem do pacote.
    if (!DEMO_PERMITIDO) return 'sessao';
    const demo = await import('./servidor/demo/sessao');
    usuario = demo.usuarioDemo(demoPapel);
    unidades = demo.UNIDADES_DEMO;
  } else {
    try {
      const [me, un] = await Promise.all([chamarBackend(token, 'auth/me'), chamarBackend(token, 'unidades')]);
      if (me.status === 401 || me.status === 403) return 'sessao';
      if (!me.ok) return 'backend';
      const u = await lerJson<Usuario>(me);
      if (!u) return 'backend';
      usuario = u;
      unidades = un.ok ? ((await lerJson<Unidade[]>(un)) ?? []) : [];
    } catch (e) {
      if (e instanceof BackendForaDoAr) return 'backend';
      throw e;
    }
  }
  const ativas = unidades.filter((u) => u.ativo);
  const unidade = ativas.find((u) => u.codigo === unidadeCookie) ?? unidadePadrao(ativas);
  return { usuario, unidades: ativas, unidade, clubeConvites: clubeConvites(), modulos: modulosLiberados() };
}

function json(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

function paginaForaDoAr() {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Painel Âmbar — sem conexão</title>
<style>body{font:16px/1.5 system-ui,sans-serif;background:#F7F5F2;color:#1F1A17;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}main{max-width:420px}a{color:#670D27;font-weight:600}</style></head>
<body><main><h1 style="font-size:20px">Não foi possível falar com o sistema do Âmbar</h1><p>O painel está no ar, mas o sistema que guarda os dados não respondeu. Seus dados não foram alterados.</p><p><a href="">Tentar de novo</a></p></main></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '30' } });
}

/**
 * Cabeçalhos de segurança do painel. A CSP libera só os scripts inline que estão NESTA resposta (hash sha256 de cada um:
 * o tema antes da pintura e o carregador das ilhas do Astro) — nada de 'unsafe-inline' para scripts.
 */
async function cabecalhos(res: Response, modo: string, https: boolean, cadastroFacial: boolean, operacao = false, equipe = false): Promise<Response> {
  const headers = new Headers(res.headers);
  // https: o navegador não volta a tentar http neste host (sem includeSubDomains: não mexe em outros subdomínios)
  if (https) headers.set('Strict-Transport-Security', 'max-age=31536000');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'same-origin');
  headers.set('Permissions-Policy', `camera=${cadastroFacial || operacao ? '(self)' : '()'}, microphone=(), geolocation=()`);
  if (modo === 'demo') headers.set('X-Painel-Modo', 'demonstracao');
  const tipo = headers.get('Content-Type') ?? '';
  if (!tipo.includes('text/html') || res.status === 304) return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  const html = await res.text();
  const hashes = new Set<string>();
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (m[1]) hashes.add(`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  }
  // `astro dev` (Vite) precisa de eval e do websocket de recarga; o build não.
  const dev = import.meta.env.DEV ? ' ws: http://localhost:* http://127.0.0.1:*' : '';
  // Quem manda arquivo grande direto à API (quadros do rosto, vídeo da abertura) precisa falar com a origem dela.
  const api = (cadastroFacial || operacao) && apiBase() ? ` ${new URL(apiBase()!).origin}` : '';
  headers.set('Content-Security-Policy', [
    "default-src 'self'",
    `script-src 'self' ${[...hashes].join(' ')}${import.meta.env.DEV ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    // documentos (notas, comprovantes) abrem por URL assinada do armazenamento do backend
    "img-src 'self' data: blob: https:",
    "frame-src 'self' blob: https:",
    // Vídeo: a prévia gravada no tablet (blob:) e o vídeo da abertura por link assinado do armazenamento (https:).
    `media-src 'self' blob:${equipe || operacao ? ' https:' : ''}`,
    `connect-src 'self'${api}${dev}`,
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '));
  return new Response(html, { status: res.status, statusText: res.statusText, headers });
}
