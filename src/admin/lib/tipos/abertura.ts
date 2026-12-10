// Checklist de abertura e terminal de ponto do Modo Operação: contrato do backend (app/modulos/equipe/api_abertura.py e
// api_terminal.py). Campos exatamente como a API devolve.
import type { ConfiguracaoQuiosque, ResultadoCaptura, SessaoAberta } from '../../../lib/ponto/contrato';

export type SituacaoItem = 'feito' | 'nao_feito';

/** Os três checklists do dia (0061, 10/12/2026): abertura (manhã), reabertura (13h) e fechamento. */
export type TipoChecklist = 'abertura' | 'reabertura' | 'fechamento';
export const TIPOS_CHECKLIST: { valor: TipoChecklist; rotulo: string }[] = [
  { valor: 'abertura', rotulo: 'Abertura' },
  { valor: 'reabertura', rotulo: 'Reabertura' },
  { valor: 'fechamento', rotulo: 'Fechamento' },
];
export const NOME_CHECKLIST: Record<TipoChecklist, string> = { abertura: 'Abertura', reabertura: 'Reabertura', fechamento: 'Fechamento' };
/** Sugestão pelo horário de Fortaleza: manhã = abertura; 12h–16h = reabertura; depois, fechamento. */
export function tipoPelaHora(agora = new Date()): TipoChecklist {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', hour: '2-digit', hourCycle: 'h23' }).format(agora));
  return h < 12 ? 'abertura' : h < 16 ? 'reabertura' : 'fechamento';
}

export interface ItemChecklist {
  id: string;
  ordem: number;
  titulo: string;
  situacao: SituacaoItem | null;
  observacao: string | null;
  marcado_em: string | null;
}

export interface Responsavel {
  funcionario_id: string;
  nome_exibicao: string | null;
  /** `declarada`: a pessoa tocou no próprio nome no tablet (não é biometria). `facial`: registros antigos, pelo rosto. */
  metodo: 'facial' | 'declarada';
  verificada: boolean;
  confirmado_por: string | null;
  confirmado_em: string | null;
}

export interface VideoAbertura {
  mime: string;
  tamanho_bytes: number;
  duracao_s: number | null;
  enviado_em: string;
}

/** O vídeo da abertura no WhatsApp (fila da Júlia). "aceita" = a Z-API recebeu; só "entregue"/"lida" confirmam a chegada. */
export interface WhatsappAbertura {
  status: 'aguardando_midia' | 'pendente' | 'enviando' | 'aceita' | 'entregue' | 'lida' | 'falhou' | 'bloqueada' | 'cancelada' | null;
  modo: 'desligado' | 'teste' | 'adm';
  envios: number;
  pode_reenviar: boolean;
  motivo?: string | null;
  grupo?: 'teste' | 'adm';
  envio_id?: number;
  tentativas?: number;
  zapi_message_id?: string | null;
  ultimo_erro?: string | null;
  criado_em?: string;
  aceito_em?: string | null;
  entregue_em?: string | null;
  lido_em?: string | null;
}

export interface ChecklistAbertura {
  id: string;
  data: string;
  tipo: TipoChecklist;
  estado: 'em_andamento' | 'concluido';
  responsavel: Responsavel;
  assumido_em: string;
  concluido_em: string | null;
  observacao: string | null;
  sem_video_motivo: string | null;
  resumo: { total: number; feitos: number; nao_feitos: number; pendentes: number };
  nao_feitos: { titulo: string; observacao: string | null }[];
  video: VideoAbertura | null;
  /** Só nas telas da gerência. */
  whatsapp?: WhatsappAbertura;
  /** Só no detalhe (a lista não traz as tarefas). */
  itens?: ItemChecklist[];
}

export interface AberturaHoje {
  data: string;
  tipo: TipoChecklist;
  horario_servidor: string;
  biometria_disponivel: boolean;
  video: { max_mb: number; max_segundos: number };
  checklist: ChecklistAbertura | null;
  /** Só antes de alguém assumir. */
  tarefas?: string[];
  /** Sempre (o "Voltar" do checklist volta para os nomes). */
  funcionarios?: { id: string; nome_exibicao: string; ponto_hoje: boolean }[];
}

export interface TarefaModelo {
  id: string;
  tipo: TipoChecklist;
  ordem: number;
  titulo: string;
  ativo: boolean;
}

export interface EnvioVideo {
  caminho: string;
  metodo: 'PUT';
  token: string;
  expira_em: string;
  max_mb: number;
  max_segundos: number;
}

export interface PaginaAberturas {
  itens: ChecklistAbertura[];
  total: number;
  limite: number;
  deslocamento: number;
}

/** Sessão de identificação do terminal: a do quiosque + o token curto para mandar os quadros direto à API. */
export interface SessaoTerminal extends SessaoAberta {
  captura_token?: string | null;
}

export type { ConfiguracaoQuiosque, ResultadoCaptura };
