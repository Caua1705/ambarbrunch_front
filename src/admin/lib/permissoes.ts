// Permissões do painel: ESPELHO da matriz do backend (app/modulos/usuarios/permissoes.py — quem decide: toda rota
// confere e devolve 403). O painel só usa isto para não mostrar o que a pessoa não pode usar.
// Três perfis: Proprietário (admin), Gerente (gerente), Atendente (operador). Docs: PERFIS-E-PERMISSOES.md no backend.
import type { Papel } from './sessao';

// 13/12/2026: o Atendimento (caixa de conversas do WhatsApp, Conversas no tablet) saiu do painel — a caixa comercial é o
// Rapidex. Mesmo com "atendimento" em PAINEL_MODULOS, o painel não o oferece (servidor/liberacao.ts). Clientes ficam no
// Marketing (aba Clientes) e os cadastros duplicados em Configurações → Clientes (clientes.visualizar/editar).
export type Modulo = 'visao-geral' | 'reservas' | 'clube' | 'financeiro' | 'estoque' | 'equipe' | 'marketing';
export type Area = Modulo | 'configuracoes';

const TODOS: Papel[] = ['admin', 'gerente', 'operador'];
const GERENCIA: Papel[] = ['admin', 'gerente'];
const ADMIN: Papel[] = ['admin'];

// O Atendente vive no Modo Operação (Reservas | Ponto): o middleware leva qualquer página do painel para lá.
const MODULOS: Record<Area, Papel[]> = {
  'visao-geral': GERENCIA,
  reservas: TODOS,
  clube: GERENCIA,
  financeiro: GERENCIA,
  estoque: GERENCIA,
  equipe: GERENCIA,
  // Marketing (05/12/2026, backend 0046): Gerente vê números e lista mascarada; contato, exportação, públicos e campanhas,
  // só o Proprietário (marketing.* em app/modulos/usuarios/permissoes.py).
  marketing: GERENCIA,
  configuracoes: GERENCIA,
};

const ACOES = {
  // Reservas: o Atendente consulta a agenda (sem contato do cliente) e registra a chegada no dia.
  'reservas.criar': GERENCIA,
  'reservas.alterar': GERENCIA,
  'reservas.mudar_status': GERENCIA,
  'reservas.registrar_chegada': TODOS,
  'reservas.ver_contato': GERENCIA,
  // Capacidade, política e grade semanal: regra da casa (Proprietário).
  'reservas.configurar': ADMIN,
  'usuarios.gerenciar': ADMIN,
  'clientes.visualizar': GERENCIA,
  'clientes.editar': GERENCIA,
  // Trocar o PDF do cardápio (Configurações → Cardápio): o backend ainda chama a permissão de atendimento.conhecimento.
  'atendimento.conhecimento': GERENCIA,
  'clube.suspender': GERENCIA,
  'clube.revogar_sessoes': GERENCIA,
  'clube.confirmar_telefone': GERENCIA,
  'clube.reativar': ADMIN,
  'financeiro.ver': GERENCIA,
  'financeiro.conciliar_mes': GERENCIA,
  'financeiro.reabrir_mes': ADMIN,
  'financeiro.fechar_apuracao': ADMIN,
  // Parâmetros críticos e retiradas dos sócios: só o Proprietário (o backend omite os campos para o Gerente).
  'financeiro.configurar': ADMIN,
  'financeiro.ver_societario': ADMIN,
  'visao.financeiro': GERENCIA,
  'visao.radar': GERENCIA,
  'estoque.catalogo': GERENCIA,
  'estoque.fichas': GERENCIA,
  'estoque.analises_custo': GERENCIA,
  'estoque.cancelar_compra': GERENCIA,
  'estoque.estornar_producao': GERENCIA,
  'julia.monitoramento': GERENCIA,
  // Equipe e ponto: gerência cuida do dia a dia; rosto, tablets e auditoria só com o Proprietário.
  'equipe.gerenciar': GERENCIA,
  'ponto.ajustar': GERENCIA,
  'ponto.biometria': ADMIN,
  'ponto.dispositivos': ADMIN,
  'auditoria.visualizar': ADMIN,
  // Missão 3 (0075): chave Pix, relação de pagamentos e atestados: só o Proprietário.
  'equipe.dados_financeiros': ADMIN,
  'equipe.documentos_restritos': ADMIN,
  // Checklist de abertura: a equipe preenche no tablet (Modo Operação); a gerência consulta em Equipe → Abertura e conclui
  // sem vídeo num defeito técnico; tarefas do modelo e reenvio do vídeo ao WhatsApp, só o Proprietário.
  'abertura.consultar': GERENCIA,
  'abertura.configurar': ADMIN,
  'marketing.ver_contato': ADMIN,
  'marketing.exportar': ADMIN,
  'marketing.permissoes': ADMIN,
  'marketing.campanhas': ADMIN,
  'marketing.importar': ADMIN,
} satisfies Record<string, Papel[]>;

export type Acao = keyof typeof ACOES;

export const podeVer = (papel: Papel, area: Area) => MODULOS[area].includes(papel);
/** Primeira tela de cada perfil: o Atendente começa no Modo Operação (o painel do tablet: Reservas | Ponto). */
export const inicioDo = (papel: Papel) => (podeVer(papel, 'visao-geral') ? '/admin' : '/admin/operacao');
/** "Abrir o painel completo" a partir do Modo Operação: Visão Geral, ou Reservas para o Atendente. */
export const painelCompletoDo = (papel: Papel) => (podeVer(papel, 'visao-geral') ? '/admin' : '/admin/reservas');
/** Terminal de ponto do tablet: `ponto.terminal` do backend (sem a lista: Atendente, Gerente e Proprietário). */
export const podeTerminalPonto = (usuario: { papel: Papel; permissoes?: string[] }) =>
  usuario.permissoes ? usuario.permissoes.includes('ponto.terminal') : true;
/** Estoque no tablet: `estoque.operar` do backend (0088). Backend anterior não manda a permissão: a seção não aparece. */
export const podeOperarEstoque = (usuario: { permissoes?: string[] }) => !!usuario.permissoes?.includes('estoque.operar');
export const pode = (papel: Papel, acao: Acao) => (ACOES[acao] as Papel[]).includes(papel);
