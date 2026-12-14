// /admin/clientes não é uma página (02/11/2026): os clientes ficam no Marketing, aba Clientes (13/12/2026; antes iam para
// o Atendimento, que saiu do painel). Links e favoritos antigos (inclusive /admin/clientes?id=…) continuam funcionando:
// 303. A sessão já foi conferida no middleware. Nenhum dado é apagado: as rotas /admin/clientes* do backend seguem lá.
import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = () => new Response(null, { status: 303, headers: { Location: '/admin/marketing?aba=clientes' } });
