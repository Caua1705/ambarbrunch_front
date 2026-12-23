// Seções do Modo Operação (tablet do café) — o painel do Atendente: Reservas | Ponto | Estoque. Cada seção diz quando existe para a
// pessoa logada; a navegação entre seções só aparece quando há mais de uma.
// 13/12/2026: a seção Conversas (o antigo Atendimento) saiu — a caixa comercial do WhatsApp é o Rapidex.
//
// Todas abrem DENTRO do Modo Operação (sem outra aba, sem novo login):
//  - Reservas: a agenda do dia.
//  - Ponto: registrar ponto pelo rosto e o checklist de abertura, com a permissão `ponto.terminal`. A conta logada abre o
//    terminal; quem marca é o rosto do funcionário identificado no backend, nunca a conta.
//  - Estoque (22/12/2026): registrar produção, perda e contagem, com `estoque.operar`; sem custo nem saldo na tela.
import type { ContextoPainel } from '../../lib/sessao';
import { podeVer, podeOperarEstoque, podeTerminalPonto, type Modulo } from '../../lib/permissoes';

export type IdSecao = 'reservas' | 'ponto' | 'estoque';

export interface SecaoOperacao {
  id: IdSecao;
  rotulo: string;
  disponivel: (c: ContextoPainel) => boolean;
}

const liberado = (c: ContextoPainel, m: Modulo) => c.modulos.includes(m) && podeVer(c.usuario.papel, m);

export const SECOES: SecaoOperacao[] = [
  { id: 'reservas', rotulo: 'Reservas', disponivel: (c) => liberado(c, 'reservas') },
  { id: 'ponto', rotulo: 'Ponto', disponivel: (c) => c.modulos.includes('equipe') && podeTerminalPonto(c.usuario) },
  { id: 'estoque', rotulo: 'Estoque', disponivel: (c) => c.modulos.includes('estoque') && podeOperarEstoque(c.usuario) },
];

export const secoesDe = (c: ContextoPainel) => SECOES.filter((s) => s.disponivel(c));
