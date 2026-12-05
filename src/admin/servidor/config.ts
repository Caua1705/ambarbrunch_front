// Configuração do servidor do painel, lida em tempo de execução (astro:env, nunca no navegador).
import { PAINEL_MODO, PAINEL_API_URL, PAINEL_CLUBE_CONVITES, PAINEL_MODULOS, PAINEL_API_CHAVE } from 'astro:env/server';
import type { ModoPainel } from '../lib/sessao';
import type { Modulo } from '../lib/permissoes';

/** `false` no build da Vercel (integracao.mjs): lá a demonstração não existe nem no código. */
export const DEMO_PERMITIDO = import.meta.env.PAINEL_DEMO_PERMITIDO === true;

/**
 * - `api`: fala com o backend em PAINEL_API_URL (login real, dados reais).
 * - `demo`: dados de DEMONSTRAÇÃO em memória, nada sai para o backend. Só em build local (nunca na Vercel).
 * - `indisponivel`: a tela de login explica que o painel ainda não está conectado; ninguém entra.
 * Padrão: `api` na Vercel (o painel publicado fala com o backend real), `indisponivel` fora dela.
 */
export function modoPainel(): ModoPainel {
  const modo = PAINEL_MODO ?? (process.env.VERCEL ? 'api' : 'indisponivel');
  if (modo === 'demo') return DEMO_PERMITIDO && !process.env.VERCEL ? 'demo' : 'indisponivel';
  if (modo === 'api') return apiBase() ? 'api' : 'indisponivel';
  return 'indisponivel';
}

/**
 * URL base do backend, sem barra no fim. Na Vercel só https. Sem PAINEL_API_URL, vale a mesma API do site público
 * deste ambiente (PUBLIC_RESERVAS_API_URL, gravada no build): o painel e as reservas do site falam com o mesmo backend.
 */
export function apiBase(): string | null {
  const url = (PAINEL_API_URL?.trim() || (import.meta.env.PUBLIC_RESERVAS_API_URL ?? '').trim()).replace(/\/+$/, '');
  if (!url) return null;
  if (process.env.VERCEL && !url.startsWith('https://')) return null;
  return url;
}

export const clubeConvites = () => PAINEL_CLUBE_CONVITES === true;

/** Chave do servidor do painel junto ao backend (AMBAR_PAINEL_CHAVE). Sem ela, o login segue sem o IP de quem entra. */
export const chavePainel = (): string | null => PAINEL_API_CHAVE?.trim() || null;

const TODOS_OS_MODULOS: Modulo[] = ['visao-geral', 'reservas', 'atendimento', 'clube', 'financeiro', 'estoque', 'equipe', 'marketing'];

/**
 * Liberação controlada: PAINEL_MODULOS=visao-geral,reservas mostra e libera só esses módulos — no menu, nas páginas e
 * na ponte da API (o servidor recusa as rotas dos outros com 403). Sem a variável, todos. Assim publicar o backend de um
 * módulo (Financeiro, Estoque…) não o abre para a equipe por consequência: abrir é uma decisão de configuração.
 */
export function modulosLiberados(): Modulo[] {
  const bruto = PAINEL_MODULOS?.trim();
  if (!bruto) return TODOS_OS_MODULOS;
  const pedidos = bruto.split(',').map((m) => m.trim());
  return TODOS_OS_MODULOS.filter((m) => pedidos.includes(m));
}

/** Módulo dono de uma rota da API do backend (`reservas/…` → reservas). `null` = rota comum (sessão, unidades). */
export function moduloDaRota(caminho: string): Modulo | 'arquivos' | null {
  const raiz = caminho.split('/')[0];
  // clientes/* continua no backend (sem página no painel desde 02/11/2026): segue a liberação de Reservas, como antes.
  // A ficha do contato, as duplicidades e os vínculos do Atendimento vêm por atendimento/*.
  if (raiz === 'reservas' || raiz === 'clientes') return 'reservas';
  if (raiz === 'atendimento') return 'atendimento';
  if (raiz === 'clube') return 'clube';
  if (raiz === 'financeiro') return 'financeiro';
  if (raiz === 'estoque') return 'estoque';
  if (raiz === 'ponto') return 'equipe';
  // checklist de abertura (Modo Operação e consulta em Equipe)
  if (raiz === 'abertura') return 'equipe';
  if (raiz === 'visao-geral') return 'visao-geral';
  if (raiz === 'marketing') return 'marketing';
  if (raiz === 'julia') return 'financeiro';
  // documentos (notas e comprovantes) servem o Financeiro e o Estoque
  if (raiz === 'arquivos') return 'arquivos';
  return null;
}

export function rotaLiberada(caminho: string, modulos: Modulo[]): boolean {
  const dono = moduloDaRota(caminho);
  if (dono === null) return true;
  if (dono === 'arquivos') return modulos.includes('financeiro') || modulos.includes('estoque');
  // a conferência de compras do Estoque lê as categorias e os fornecedores do Financeiro (o backend libera ao operador)
  if (/^financeiro\/(categorias|fornecedores)(\/|$)/.test(caminho)) return modulos.includes('financeiro') || modulos.includes('estoque');
  return modulos.includes(dono);
}
