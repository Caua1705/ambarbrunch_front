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
}

export interface Decisao {
  acao_id: string;
  status: 'aprovada' | 'recusada';
  editada?: boolean;
  sai_a_partir_de?: string | null;
}

const P = 'muse/acoes';
const caminho = (token: string) => `${P}/${encodeURIComponent(token)}`;

export const muse = {
  acao: (token: string) => pedir<AcaoMuse>(caminho(token)),
  aprovar: (token: string, impressao: string, conteudo?: string) =>
    pedir<Decisao>(`${caminho(token)}/aprovar`, { metodo: 'POST', corpo: conteudo === undefined ? { impressao } : { impressao, conteudo } }),
  recusar: (token: string, impressao: string) => pedir<Decisao>(`${caminho(token)}/recusar`, { metodo: 'POST', corpo: { impressao } }),
};

// --- central de acompanhamento (0067) -------------------------------------------------------------------------------
export type TipoCaso = 'investigacao' | 'ocorrencia' | 'tarefa' | 'decisao' | 'projeto' | 'objetivo';
export type StatusCaso = 'aberto' | 'aguardando_resposta' | 'monitorando' | 'resolvido' | 'descartado';
export type TipoImpacto = 'perda_comprovada' | 'custo_incorrido' | 'economia_potencial' | 'economia_realizada' | 'receita_potencial' | 'hipotese';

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
  atrasado: boolean;
  atualizado_em: string;
}

export interface EventoCaso { ocorreu_em: string; autor: string; tipo: string; texto: string; dados: Record<string, unknown> }
export interface DetalheCaso {
  caso: Caso & { problema: string; evidencias: string; acao_sugerida: string; impacto_base: string };
  eventos: EventoCaso[];
  filhos: Caso[];
  acoes: { id: string; status: string; destino: string; criada_em: string }[];
}
export interface Radar { por_tipo: Record<TipoImpacto, { abertos: { casos: number; valor: string }; resolvidos: { casos: number; valor: string } }>; aviso: string }

export const acompanhamento = {
  listar: (q: { tipo?: TipoCaso; encerrados?: boolean; atrasados?: boolean } = {}) => pedir<{ casos: Caso[]; radar: Radar }>('muse/casos', { query: q }),
  detalhe: (id: number) => pedir<DetalheCaso>(`muse/casos/${id}`),
  criar: (corpo: { titulo: string; problema: string; tipo: TipoCaso; prazo?: string }) => pedir<{ caso_id: number }>('muse/casos', { metodo: 'POST', corpo }),
  alterar: (id: number, corpo: { status?: StatusCaso; nota?: string; evidencia?: string; prazo?: string | null }) => pedir<{ id: number }>(`muse/casos/${id}`, { metodo: 'PATCH', corpo }),
};
