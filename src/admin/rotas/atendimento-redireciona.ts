// /admin/atendimento saiu do painel (13/12/2026): a caixa comercial do WhatsApp é o Rapidex. Links e favoritos antigos
// (inclusive do sino: ?filtro=, ?conversa=, ?eventos=) caem no início do painel com 303. A sessão já foi conferida no
// middleware (o Atendente vai para o Modo Operação). Nenhum dado é apagado: as rotas atendimento/* do backend seguem lá.
import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = () => new Response(null, { status: 303, headers: { Location: '/admin' } });
