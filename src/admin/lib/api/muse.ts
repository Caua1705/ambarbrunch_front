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
