// Que módulo do painel é dono de cada rota da API (sem astro:env: testável direto, tests-painel/liberacao.spec.ts).
import type { Modulo } from '../lib/permissoes';

export const TODOS_OS_MODULOS: Modulo[] = ['visao-geral', 'reservas', 'atendimento', 'clube', 'financeiro', 'estoque', 'equipe', 'marketing'];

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
  // o PDF do cardápio (Configurações → Cardápio, desde 08/12/2026) continua com o Atendimento oculto (PAINEL_MODULOS sem atendimento)
  if (/^atendimento\/cardapio(\/|$)/.test(caminho)) return modulos.includes('atendimento') || modulos.includes('estoque');
  return modulos.includes(dono);
}
