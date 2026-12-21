// Muse (assistente do dono): a mensagem que ele propôs e a decisão do dono. Só o Proprietário (`muse.aprovar`) vê e
// decide; o backend confere a permissão, a validade, o uso único e a impressão digital (destino + texto exatos).
import { pedir } from './cliente';

export type SituacaoAcao = 'aguardando' | 'aprovada' | 'recusada' | 'cancelada' | 'expirada' | 'substituida';

export interface AcaoMuse {
  acao_id: string;
  status: SituacaoAcao;
  destino: string;
  conteudo: string;
  impressao: string;
  motivo: string;
  resumo: string;
  caso: string | null;
  criada_em: string;
  expira_em: string;
  decidida_em: string | null;
  editada: boolean;
  lote?: string | null;
}

export interface Decisao {
  acao_id: string;
  status: 'aprovada' | 'recusada';
  editada?: boolean;
  sai_a_partir_de?: string | null;
}

const P = 'muse/acoes';
const caminho = (token: string) => `${P}/${encodeURIComponent(token)}`;

const porId = (id: string) => `muse/propostas/${encodeURIComponent(id)}`;

export const muse = {
  acao: (token: string) => pedir<AcaoMuse>(caminho(token)),
  // Revisão do lote (D6): cada mensagem com a própria impressão; decisão uma a uma (por id, com login).
  lote: (lote: string) => pedir<{ lote: string; propostas: AcaoMuse[] }>(`muse/lotes/${encodeURIComponent(lote)}`),
  aprovarPorId: (id: string, impressao: string, conteudo?: string) =>
    pedir<Decisao>(`${porId(id)}/aprovar`, { metodo: 'POST', corpo: conteudo === undefined ? { impressao } : { impressao, conteudo } }),
  recusarPorId: (id: string, impressao: string) => pedir<Decisao>(`${porId(id)}/recusar`, { metodo: 'POST', corpo: { impressao } }),
  aprovar: (token: string, impressao: string, conteudo?: string) =>
    pedir<Decisao>(`${caminho(token)}/aprovar`, { metodo: 'POST', corpo: conteudo === undefined ? { impressao } : { impressao, conteudo } }),
  recusar: (token: string, impressao: string) => pedir<Decisao>(`${caminho(token)}/recusar`, { metodo: 'POST', corpo: { impressao } }),
};

// --- operações administrativas propostas pelo Muse (0074, Missão 3) -----------------------------------------------
export type SituacaoOperacao = 'aguardando' | 'executando' | 'executada' | 'falhou' | 'recusada' | 'cancelada' | 'expirada' | 'substituida';

export interface LinhaResumo { campo: string; valor: string }

export interface OperacaoMuse {
  operacao_id: string;
  tipo: string;
  titulo: string;
  status: SituacaoOperacao;
  resumo: LinhaResumo[];
  avisos: string[];
  motivo: string;
  impressao: string;
  criada_em: string;
  expira_em: string;
  decidida_em: string | null;
  executada_em: string | null;
  resultado: Record<string, unknown> | null;
  erro: string | null;
  caso: string | null;
  arquivo_id: string | null;
  aceita_documento: boolean;
  pode_aprovar: boolean;
  permissao_exigida: string | null;
}

export interface OperacaoResumo {
  operacao_id: string;
  tipo: string;
  titulo: string;
  status: SituacaoOperacao;
  resumo: LinhaResumo[];
  criada_em: string;
  expira_em: string;
  erro: string | null;
}

export interface DecisaoOperacao {
  operacao_id: string;
  status: 'executada' | 'recusada';
  resultado?: Record<string, unknown>;
}

const op = (token: string) => `muse/operacoes/${encodeURIComponent(token)}`;
const opId = (id: string) => `muse/operacoes/id/${encodeURIComponent(id)}`;

export const operacoesMuse = {
  listar: () => pedir<{ operacoes: OperacaoResumo[] }>('muse/operacoes'),
  porToken: (token: string) => pedir<OperacaoMuse>(op(token)),
  porId: (id: string) => pedir<OperacaoMuse>(opId(id)),
  aprovar: (alvo: { token?: string; id?: string }, corpo: { impressao: string; ciente_duplicidade?: boolean; arquivo_id?: string }) =>
    pedir<DecisaoOperacao>(`${alvo.token ? op(alvo.token) : opId(alvo.id ?? '')}/aprovar`, { metodo: 'POST', corpo }),
  recusar: (alvo: { token?: string; id?: string }, impressao: string) =>
    pedir<DecisaoOperacao>(`${alvo.token ? op(alvo.token) : opId(alvo.id ?? '')}/recusar`, { metodo: 'POST', corpo: { impressao } }),
};

// --- central de acompanhamento (0067) -------------------------------------------------------------------------------
export type TipoCaso = 'investigacao' | 'ocorrencia' | 'tarefa' | 'decisao' | 'projeto' | 'objetivo';
export type StatusCaso = 'aberto' | 'aguardando_resposta' | 'monitorando' | 'resolvido' | 'descartado';
export type TipoImpacto = 'perda_comprovada' | 'custo_incorrido' | 'economia_potencial' | 'economia_realizada' | 'receita_potencial' | 'hipotese';
export type Setor = 'compras' | 'financeiro' | 'estoque' | 'bar' | 'cozinha' | 'atendimento' | 'salao' | 'equipe' | 'marketing' | 'projetos' | 'administrativo' | 'socios';
export type Prioridade = 'baixa' | 'normal' | 'alta' | 'urgente';
export type Andamento = 'nao_iniciado' | 'iniciado' | 'conclusao_informada' | 'evidencia_verificada';
export type EtapaMensagem = 'proposta_criada' | 'aprovada' | 'enviada' | 'entregue' | 'respondida' | 'recusada' | 'cancelada' | 'expirada' | 'substituida';

export interface Caso {
  id: number;
  chave: string;
  titulo: string;
  tipo: TipoCaso;
  severidade: 'info' | 'atencao' | 'critico';
  status: StatusCaso;
  prazo: string | null;
  revisar_em: string | null;
  pai_id: number | null;
  impacto_tipo: TipoImpacto | null;
  impacto_valor: string | null;
  responsavel: string | null;
  responsavel_funcionario_id: string | null;
  responsavel_usuario_id: string | null;
  atrasado: boolean;
  atualizado_em: string;
  origem: 'muse' | 'painel' | 'julia' | 'sistema';
  setor: Setor | null;
  prioridade: Prioridade;
  andamento: Andamento;
  dependencias: number[];
  dependencias_abertas: number;
  indicador: string | null;
  linha_base: string | null;
  meta: string | null;
  valor_atual: string | null;
  progresso: { percentual: string; atingido: boolean } | null;
}

export interface EventoCaso { ocorreu_em: string; autor: string; tipo: string; texto: string; dados: Record<string, unknown> }
export interface DetalheCaso {
  caso: Caso & { problema: string; evidencias: string; acao_sugerida: string; impacto_base: string; evidencia_exigida: string; resultado: string; restricoes: string };
  eventos: EventoCaso[];
  filhos: Caso[];
  acoes: { id: string; status: string; destino: string; lote: string | null; criada_em: string; etapa: EtapaMensagem }[];
  dependencias: { id: number; titulo: string; status: StatusCaso }[];
  responsaveis_do_setor: { funcao: FuncaoResponsavel; nome: string }[];
}
export type FuncaoResponsavel = 'responsavel' | 'socio' | 'apoio';
export interface Responsavel { id: number; setor: Setor; funcao: FuncaoResponsavel; tipo: 'funcionario' | 'usuario'; pessoa: string; nome: string; inativo: boolean; observacao: string }

export type EmpresaContato = 'ambar' | 'roll' | 'ambarxroll' | 'outra';
export type PapelContato = 'socio' | 'responsavel' | 'prestador';
export type GrupoWhatsapp = 'financeiro' | 'operacoes' | 'adm';
export interface ContatoEntrada {
  nome: string; telefone: string | null; empresa: EmpresaContato; papel: PapelContato; areas: Setor[]; responsabilidade: string;
  grupos: GrupoWhatsapp[]; recebe_julia: boolean; usuario_id: string | null;
}
export interface Contato extends ContatoEntrada { id: string; usuario: string | null; versao: number }

export interface CasoEntrada {
  titulo: string; problema: string; tipo: TipoCaso; prazo?: string; setor?: Setor; prioridade?: Prioridade;
  evidencia_exigida?: string; indicador?: string; linha_base?: string; meta?: string; responsavel?: string;
}
export interface CasoAlteracao {
  status?: StatusCaso; nota?: string; evidencia?: string; prazo?: string | null; andamento?: Andamento; resultado?: string;
  setor?: Setor | null; prioridade?: Prioridade; responsavel?: string | null; valor_atual?: string | null; evidencia_exigida?: string;
}
export interface Radar { por_tipo: Record<TipoImpacto, { abertos: { casos: number; valor: string }; resolvidos: { casos: number; valor: string } }>; aviso: string }

export const acompanhamento = {
  listar: (q: { tipo?: TipoCaso; encerrados?: boolean; atrasados?: boolean; setor?: Setor } = {}) => pedir<{ casos: Caso[]; radar: Radar }>('muse/casos', { query: q }),
  detalhe: (id: number) => pedir<DetalheCaso>(`muse/casos/${id}`),
  criar: (corpo: CasoEntrada) => pedir<{ caso_id: number }>('muse/casos', { metodo: 'POST', corpo }),
  alterar: (id: number, corpo: CasoAlteracao) => pedir<{ id: number }>(`muse/casos/${id}`, { metodo: 'PATCH', corpo }),
  // Responsáveis por setor e sócios (D4): só o Proprietário cadastra; não habilita mensagem.
  responsaveis: () => pedir<{ responsaveis: Responsavel[] }>('muse/responsaveis'),
  definirResponsavel: (corpo: { setor: Setor; funcao: FuncaoResponsavel; pessoa: string; observacao?: string }) =>
    pedir<{ id: number }>('muse/responsaveis', { metodo: 'POST', corpo }),
  cancelarResponsavel: (id: number) => pedir<{ id: number }>(`muse/responsaveis/${id}`, { metodo: 'DELETE' }),
  // Sócios e responsáveis fora da equipe (0085): cadastro próprio, sem login nem permissão.
  contatos: () => pedir<{ contatos: Contato[] }>('muse/contatos'),
  criarContato: (corpo: ContatoEntrada) => pedir<{ id: string }>('muse/contatos', { metodo: 'POST', corpo }),
  alterarContato: (id: string, corpo: ContatoEntrada & { versao: number }) => pedir<{ id: string }>(`muse/contatos/${id}`, { metodo: 'PUT', corpo }),
  cancelarContato: (id: string) => pedir<{ id: string }>(`muse/contatos/${id}`, { metodo: 'DELETE' }),
};
