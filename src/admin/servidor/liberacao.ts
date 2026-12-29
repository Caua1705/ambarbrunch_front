// Que módulo do painel é dono de cada rota da API (sem astro:env: testável direto, tests-painel/liberacao.spec.ts).
import type { Modulo } from '../lib/permissoes';

// 13/12/2026: sem 'atendimento' — o painel não oferece mais o Atendimento, mesmo que PAINEL_MODULOS o liste.
export const TODOS_OS_MODULOS: Modulo[] = ['visao-geral', 'reservas', 'clube', 'financeiro', 'estoque', 'equipe', 'marketing'];

/** Módulo dono de uma rota da API do backend (`reservas/…` → reservas). `null` = rota comum (sessão, unidades). */
export function moduloDaRota(caminho: string): Modulo | 'arquivos' | 'atendimento' | null {
  const raiz = caminho.split('/')[0];
  // clientes/* continua no backend (sem página no painel desde 02/11/2026): segue a liberação de Reservas, como antes.
  // atendimento/*: só o que outras telas ainda usam (rotaLiberada); conversas, campanhas e base de conhecimento, não.
  if (raiz === 'reservas' || raiz === 'clientes') return 'reservas';
  if (raiz === 'atendimento') return 'atendimento';
  if (raiz === 'clube') return 'clube';
  if (raiz === 'financeiro' || raiz === 'consumo-interno') return 'financeiro';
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
  if (dono === 'atendimento') {
    // o PDF do cardápio e as capacidades (Configurações → Cardápio, desde 08/12/2026), com o Estoque
    if (/^atendimento\/(cardapio|capacidades)(\/|$)/.test(caminho)) return modulos.includes('estoque');
    // cadastros duplicados e vínculos (Configurações → Clientes), com Reservas — como clientes/*
    if (/^atendimento\/(duplicidades|vinculos)(\/|$)/.test(caminho)) return modulos.includes('reservas');
    // pedidos de evento (Reservas → Eventos, Missão 2 — 17/12/2026): só a lista e a ficha, com Reservas. As conversas
    // continuam fechadas (o comercial segue manual no WhatsApp Business).
    if (/^atendimento\/eventos(\/|$)/.test(caminho)) return modulos.includes('reservas');
    // conversas, campanhas e base de conhecimento: o Atendimento saiu do painel (13/12/2026)
    return false;
  }
  return modulos.includes(dono);
}
