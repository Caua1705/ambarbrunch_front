// Marketing — rotas /admin/marketing/* do backend (app/modulos/marketing/api.py, migrações 0046, 0047 e 0052).
// Um Marketing só (07/12/2026): a base é ÚNICA — um contato por telefone canônico, com todas as marcas, origens e
// canais; marca é coluna e filtro opcional (sem ela, tudo consolidado). Duas classes: "Cliente" e "Cliente Comprador"
// (ao menos uma compra confirmada, ou marcado como comprador na base histórica — essa não cria valor nem data).
// Interesses (delivery, reservas, eventos, atendimento geral) são outra dimensão, separada dos resultados (pedido pago,
// reserva confirmada, evento fechado). Sem `marketing.ver_contato`, telefone mascarado e nome abreviado.
import type { Data, Dec, Instante } from './comum';
import type { FonteFaturamento, SomaFaturamento } from './financeiro';

export type Marca = 'ambar' | 'roll';
export type Classificacao = 'cliente' | 'cliente_comprador';
export type OrigemContato = 'cadastro' | 'historico_giardini' | 'reserva' | 'eyemobile' | 'rapidex' | 'whatsapp_antigo_roll' | 'whatsapp' | 'evento';
export type Interesse = 'delivery' | 'reservas' | 'eventos' | 'atendimento_geral';
export type FiltroInteresse = Interesse | 'nao_identificado';
export type CanalCompra = 'presencial' | 'delivery' | 'retirada';
export type OrdemClientes = 'recente' | 'ultima_compra' | 'compras' | 'valor' | 'nome' | 'primeiro_registro';
export type FiltroPermissao = 'whatsapp_marketing' | 'publicidade' | 'sem_permissao';

export interface ContatoMarketing {
  /** Telefone completo (chave da ficha) — só com marketing.ver_contato. */
  chave: string | null;
  telefone: string;
  telefone_mascarado: string;
  nome: string | null;
  /** Marcas em que o contato aparece; `marca` só quando é uma só. */
  marcas: Marca[];
  marca: Marca | null;
  classificacao: Classificacao;
  /** compra_registrada (pedido/venda) | historico (base antiga: classifica, sem valor) | null */
  comprador_por: 'compra_registrada' | 'historico' | null;
  origens: OrigemContato[];
  /** Interesse comercial (vazio = não identificado). Não é resultado nem classificação. */
  interesses: Interesse[];
  /** O que de fato aconteceu — cada um pela sua fonte, nunca somados numa "conversão". */
  resultados: { pedidos_pagos: number; reservas_confirmadas: number; eventos_fechados: number };
  canais_compra: CanalCompra[];
  conversou: boolean;
  eventos: number;
  compras: number;
  valor_compras: Dec;
  primeira_compra: Data | null;
  ultima_compra: Data | null;
  recorrente: boolean;
  reservas: number;
  nono_digito_inferido: boolean;
  conflitos: ('varios_cadastros' | 'vinculo_por_nono_digito_inferido')[];
  permissoes: { whatsapp_marketing: boolean; publicidade_personalizada: boolean };
  primeiro_registro: Instante | null;
  ultimo_registro: Instante | null;
}

export interface ListaContatos { marca: Marca | null; total: number; itens: ContatoMarketing[] }

export interface FichaContato extends ContatoMarketing {
  fontes: { fonte: string; id_externo: string; telefone_original: string | null; telefone_regra: string; comprador_declarado: boolean; evidencias: string[] | null; origem_detalhe: string | null; criado_em: Instante; atualizado_em: Instante }[];
  cadastros: { id: string; nome: string | null; origem_inicial: string; legado_origem: string | null; criado_em: Instante }[];
  compras_registradas: { fonte: 'rapidex' | 'eyemobile'; marca: Marca; dia: Data; canal: string; valor: Dec; situacao_pedido: string; situacao_pagamento: string | null; fatura: boolean }[];
  reservas_registradas: { codigo: string; marca: Marca; data: Data; hora: string; pessoas: number; status: string; comparecimento: string | null }[];
  eventos_registrados: { id: number; marca: Marca; tipo: string | null; data_pretendida: Data | null; convidados: number | null; status: string; criado_em: Instante; concluida_em: Instante | null }[];
  interesses_historico: { interesse: Interesse; acao: 'detectado' | 'adicionado' | 'removido'; origem: 'mensagem_whatsapp' | 'manual'; marca: Marca | null; evidencia: { mensagem_id?: number; regra?: string }; motivo: string | null; registrado_por: string; registrado_em: Instante }[];
  permissoes_detalhe: Record<string, { acao: 'concedida' | 'revogada'; origem: string; em: Instante | null }>;
  permissoes_historico: { id: number; canal: string; finalidade: string; acao: string; origem: string; texto_versao: string | null; registrado_por: string; registrado_em: Instante }[];
}

export interface FaturamentoMarketing {
  disponivel: boolean;
  totais?: SomaFaturamento;
  canais?: Partial<Record<'salao' | 'delivery' | 'retirada', { faturamento: Dec; vendas: number; ticket_medio: Dec | null }>>;
  fontes?: FonteFaturamento[];
  completo?: boolean;
  /** F4 (17/12): % do faturamento com cliente identificado (telefone/CPF no caixa ou vínculo; delivery com telefone).
   *  Ausente em backend anterior; `pct_identificado` null = sem faturamento no período (não é 0%). */
  identificacao?: {
    faturamento: Dec;
    identificado: Dec;
    pct_identificado: Dec | null;
    por_grupo: Partial<Record<'presencial' | 'delivery', { faturamento: Dec; identificado: Dec; no_cadastro: Dec; pct_identificado: Dec | null }>>;
    definicao: string;
  };
}

export interface VisaoMarketing {
  marca: Marca | null;
  de: Data;
  ate: Data;
  contatos: number;
  compradores: number;
  nao_compradores: number;
  conversaram_sem_comprar: number;
  interesse_nao_identificado: number;
  novos_no_periodo: number;
  compradores_so_historico: number;
  recorrentes: number;
  com_whatsapp_marketing: number;
  com_publicidade: number;
  com_conflito: number;
  com_nono_digito_inferido: number;
  compras_registradas: number;
  valor_registrado: Dec;
  /** Parcela da base que já comprou — NÃO é conversão de campanha. */
  pct_compradores: number | null;
  por_origem: { origem: OrigemContato; contatos: number }[];
  por_interesse: { interesse: Interesse; contatos: number }[];
  resultados_periodo: { reservas: { confirmadas: number; compareceram: number; total: number }; eventos: { fechados: number; novos: number } } | null;
  /** Mesma apuração do Financeiro (faturamento com taxa; fonte sem sincronização nunca vira R$ 0,00). */
  faturamento: FaturamentoMarketing;
  campanhas: Record<StatusCampanha, number>;
  publicos: number;
  ultimas_exportacoes: ExportacaoPublico[];
  ve_contato: boolean;
}

export interface FiltrosPublico {
  classificacao?: Classificacao | null;
  origem?: OrigemContato | null;
  interesse?: FiltroInteresse | null;
  canal_compra?: CanalCompra | null;
  conversou_sem_comprar?: boolean;
  reservou?: boolean;
  evento?: boolean;
  novos_desde?: Data | null;
  recorrente?: boolean;
  compra_de?: Data | null;
  compra_ate?: Data | null;
  sem_compra_desde?: Data | null;
  conflito?: boolean | null;
  permissao?: FiltroPermissao | null;
}

export interface TamanhoPublico { contatos: number; compradores: number; com_publicidade: number; com_whatsapp_marketing: number }

export interface PublicoMarketing extends TamanhoPublico {
  id: number;
  nome: string;
  descricao: string | null;
  /** null = todas as marcas. */
  marca: Marca | null;
  filtros: FiltrosPublico;
  criado_por: string;
  criado_em: Instante;
  atualizado_em: Instante;
  ultima_exportacao: Instante | null;
}

export interface ExportacaoPublico {
  id: number;
  publico_id: number;
  publico: string;
  marca: Marca;
  destino: 'meta_csv';
  filtros: FiltrosPublico;
  elegiveis: number;
  exportados: number;
  excluidos: Record<string, number>;
  arquivo_sha256: string;
  gerado_por: string;
  gerado_em: Instante;
}

export type CanalCampanha = 'whatsapp' | 'meta_ads' | 'instagram' | 'google_ads' | 'email' | 'presencial' | 'outro';
export type StatusCampanha = 'rascunho' | 'planejada' | 'ativa' | 'encerrada' | 'cancelada';
export type ChaveResultado = 'alcance' | 'impressoes' | 'cliques' | 'conversas' | 'reservas' | 'pedidos' | 'eventos' | 'faturamento_atribuido' | 'custo';
export type TipoObjetivo = 'vendas_delivery' | 'reservas' | 'eventos' | 'remarketing' | 'reconhecimento' | 'outro';
export interface IndicadoresCampanha {
  custo_por_resultado: { resultado: ChaveResultado; valor: Dec; fonte: FonteResultado } | null;
  roas: { valor: Dec; fonte: FonteResultado } | null;
  /** O que limita a leitura (ex.: receita informada à mão). Sempre mostrado junto. */
  limitacoes: string[];
}
export type FonteResultado = 'informado' | 'meta_ads_manager' | 'ga4' | 'sistema';

export interface CampanhaMarketing {
  id: number;
  nome: string;
  marca: Marca | null;
  canal: CanalCampanha;
  publico_id: number | null;
  publico: string | null;
  objetivo: string | null;
  tipo_objetivo: TipoObjetivo | null;
  orcamento: Dec | null;
  conteudo: string | null;
  template_nome: string | null;
  investimento: Dec | null;
  inicio: Data | null;
  fim: Data | null;
  status: StatusCampanha;
  resultados: Partial<Record<ChaveResultado, { valor: Dec; fonte: FonteResultado; em?: Data }>>;
  indicadores: IndicadoresCampanha;
  criado_por: string;
  criado_em: Instante;
  atualizado_em: Instante;
}

export interface CampanhaEntrada {
  nome?: string;
  marca?: Marca | null;
  canal?: CanalCampanha;
  publico_id?: number | null;
  objetivo?: string | null;
  tipo_objetivo?: TipoObjetivo | null;
  orcamento?: string | null;
  conteudo?: string | null;
  template_nome?: string | null;
  investimento?: string | null;
  inicio?: Data | null;
  fim?: Data | null;
  status?: StatusCampanha;
  resultados?: CampanhaMarketing['resultados'];
}

/** Pedidos faturados do Rapidex (Roll) pela origem gravada no próprio pedido (10/12/2026). `sem_dado` = sem origem gravada. */
export interface PedidosPorOrigem {
  de: Data;
  ate: Data;
  total: number;
  por_origem: Record<string, number>;
  itens: { origem: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; pedidos: number; faturado: string | number }[];
}

export interface ReservasPorOrigem {
  de: Data;
  ate: Data;
  total: number;
  por_origem: Record<string, number>;
  itens: { origem_sessao: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; reservas: number; confirmadas: number; compareceram: number; pessoas: number }[];
}
