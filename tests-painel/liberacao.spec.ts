// Liberação por módulo (PAINEL_MODULOS) sem servidor: a regra da ponte da API (src/admin/servidor/liberacao.ts).
// 13/12/2026: o Atendimento saiu do painel. Mesmo que PAINEL_MODULOS ainda liste `atendimento`, ele não é um módulo do
// painel (fica fora de TODOS_OS_MODULOS) e a ponte fecha conversas, resumo, templates, campanhas, eventos e base de
// conhecimento. O que outras telas usam segue: o PDF do cardápio e as capacidades (com o Estoque) e os cadastros
// duplicados (com Reservas, como clientes/*).
import { test, expect } from '@playwright/test';
import type { Modulo } from '../src/admin/lib/permissoes';
import { rotaLiberada, TODOS_OS_MODULOS } from '../src/admin/servidor/liberacao';

test('atendimento não é mais um módulo do painel', () => {
  expect(TODOS_OS_MODULOS as string[]).not.toContain('atendimento');
});

test('conversas, resumo, templates, campanhas, eventos e base de conhecimento ficam fechados — mesmo com "atendimento" pedido', () => {
  const comAtendimento = [...TODOS_OS_MODULOS, 'atendimento'] as Modulo[];
  for (const r of ['atendimento/conversas', 'atendimento/resumo', 'atendimento/templates', 'atendimento/campanhas', 'atendimento/conhecimento', 'atendimento/contatos/x']) {
    expect(rotaLiberada(r, comAtendimento), r).toBe(false);
  }
});

test('o PDF do cardápio segue com o Estoque; duplicidades com Reservas; Ponto, Reservas e o resto seguem', () => {
  expect(rotaLiberada('atendimento/cardapio', TODOS_OS_MODULOS)).toBe(true);
  expect(rotaLiberada('atendimento/cardapio/pdf', TODOS_OS_MODULOS)).toBe(true);
  expect(rotaLiberada('atendimento/capacidades', TODOS_OS_MODULOS)).toBe(true);
  expect(rotaLiberada('atendimento/duplicidades', TODOS_OS_MODULOS)).toBe(true);
  expect(rotaLiberada('atendimento/vinculos', TODOS_OS_MODULOS)).toBe(true);
  for (const r of ['reservas/ambientes', 'ponto/registros', 'abertura/hoje', 'estoque/cardapio-comercial', 'marketing/crm', 'financeiro/resumo']) {
    expect(rotaLiberada(r, TODOS_OS_MODULOS), r).toBe(true);
  }
  // sem Estoque, o PDF fecha; sem Reservas, as duplicidades fecham
  expect(rotaLiberada('atendimento/cardapio', ['visao-geral', 'reservas'])).toBe(false);
  expect(rotaLiberada('atendimento/duplicidades', ['visao-geral', 'estoque'])).toBe(false);
  expect(rotaLiberada('atendimento/cardapiox', TODOS_OS_MODULOS)).toBe(false);
});

test('pedidos de evento (Reservas → Eventos) abrem só com Reservas; a conversa do evento continua fechada', () => {
  expect(rotaLiberada('atendimento/eventos', ['reservas'])).toBe(true);
  expect(rotaLiberada('atendimento/eventos/12', ['reservas'])).toBe(true);
  expect(rotaLiberada('atendimento/eventos', ['financeiro'])).toBe(false);
  expect(rotaLiberada('atendimento/conversas/x/evento', ['reservas'])).toBe(false);
});
