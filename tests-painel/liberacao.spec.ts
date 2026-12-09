// Liberação por módulo (PAINEL_MODULOS) sem servidor: a regra da ponte da API (src/admin/servidor/liberacao.ts).
// Finalização 08/12/2026: o Atendimento do Âmbar fica oculto na Roll (PAINEL_MODULOS sem `atendimento`), e o que ainda é usado
// fora dele — o PDF do cardápio em Configurações → Cardápio — continua com o Estoque.
import { test, expect } from '@playwright/test';
import { rotaLiberada, TODOS_OS_MODULOS } from '../src/admin/servidor/liberacao';

const SEM_ATENDIMENTO = TODOS_OS_MODULOS.filter((m) => m !== 'atendimento');

test('sem atendimento: conversas, resumo e templates ficam fechados', () => {
  for (const r of ['atendimento/conversas', 'atendimento/resumo', 'atendimento/templates', 'atendimento/eventos']) {
    expect(rotaLiberada(r, SEM_ATENDIMENTO), r).toBe(false);
  }
});

test('sem atendimento: o PDF do cardápio segue com o Estoque; Ponto, Reservas e o resto seguem', () => {
  expect(rotaLiberada('atendimento/cardapio', SEM_ATENDIMENTO)).toBe(true);
  expect(rotaLiberada('atendimento/cardapio/pdf', SEM_ATENDIMENTO)).toBe(true);
  for (const r of ['reservas/ambientes', 'ponto/registros', 'abertura/hoje', 'estoque/cardapio-comercial', 'marketing/crm', 'financeiro/resumo']) {
    expect(rotaLiberada(r, SEM_ATENDIMENTO), r).toBe(true);
  }
  // sem Estoque nem Atendimento, o PDF também fecha
  expect(rotaLiberada('atendimento/cardapio', ['visao-geral', 'reservas'])).toBe(false);
  expect(rotaLiberada('atendimento/cardapiox', SEM_ATENDIMENTO)).toBe(false);
});
