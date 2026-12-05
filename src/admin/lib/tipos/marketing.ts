// Marketing — rotas /admin/marketing/* do backend (app/modulos/marketing/api.py, migração 0046; origem das reservas 0047).
// Clientes por marca (Âmbar × Roll), sem fusão de cadastro: o contato é o telefone canônico. Duas classes: "Cliente" e
// "Cliente Comprador" (ao menos uma compra confirmada na marca, ou marcada como comprador na base histórica — essa não
// cria valor nem data). Sem `marketing.ver_contato`, o backend já devolve telefone mascarado e nome abreviado.
import type { Data, Dec, Instante } from './comum';

export type Marca = 'ambar' | 'roll';
export type Classificacao = 'cliente' | 'cliente_comprador';
export type OrigemContato = 'cadastro' | 'historico_giardini' | 'reserva' | 'eyemobile' | 'rapidex' | 'whatsapp_antigo_roll';
export type OrdemClientes = 'recente' | 'ultima_compra' | 'compras' | 'valor' | 'nome' | 'primeiro_registro';
export type FiltroPermissao = 'whatsapp_marketing' | 'publicidade' | 'sem_permissao';

export interface ContatoMarketing {
  /** Telefone completo (chave da ficha) — só com marketing.ver_contato. */
  chave: string | null;
  telefone: string;
  telefone_mascarado: string;
  nome: string | null;
  marca: Marca;
  classificacao: Classificacao;
  /** compra_registrada (pedido/venda) | historico (base antiga: classifica, sem valor) | null */
  comprador_por: 'compra_registrada' | 'historico' | null;
  origens: OrigemContato[];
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

export interface ListaContatos { marca: Marca; total: number; itens: ContatoMarketing[] }

export interface FichaContato extends ContatoMarketing {
  fontes: { fonte: string; id_externo: string; telefone_original: string | null; telefone_regra: string; comprador_declarado: boolean; evidencias: string[] | null; origem_detalhe: string | null; criado_em: Instante; atualizado_em: Instante }[];
  cadastros: { id: string; nome: string | null; origem_inicial: string; legado_origem: string | null; criado_em: Instante }[];
  compras_registradas: { fonte: 'rapidex' | 'eyemobile'; dia: Data; canal: string; valor: Dec; situacao_pedido: string; situacao_pagamento: string | null; fatura: boolean }[];
  permissoes_detalhe: Record<string, { acao: 'concedida' | 'revogada'; origem: string; em: Instante | null }>;
  permissoes_historico: { id: number; canal: string; finalidade: string; acao: string; origem: string; texto_versao: string | null; registrado_por: string; registrado_em: Instante }[];
}

export interface VisaoMarketing {
  marca: Marca;
  contatos: number;
  compradores: number;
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
  campanhas: Record<StatusCampanha, number>;
  publicos: number;
  ultimas_exportacoes: ExportacaoPublico[];
  ve_contato: boolean;
}

export interface FiltrosPublico {
  classificacao?: Classificacao | null;
  origem?: OrigemContato | null;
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
  marca: Marca;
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
export type ChaveResultado = 'alcance' | 'impressoes' | 'cliques' | 'conversas' | 'reservas' | 'pedidos' | 'faturamento_atribuido' | 'custo';
export type FonteResultado = 'informado' | 'meta_ads_manager' | 'ga4' | 'sistema';

export interface CampanhaMarketing {
  id: number;
  nome: string;
  marca: Marca;
  canal: CanalCampanha;
  publico_id: number | null;
  publico: string | null;
  objetivo: string | null;
  conteudo: string | null;
  template_nome: string | null;
  investimento: Dec | null;
  inicio: Data | null;
  fim: Data | null;
  status: StatusCampanha;
  resultados: Partial<Record<ChaveResultado, { valor: Dec; fonte: FonteResultado; em?: Data }>>;
  criado_por: string;
  criado_em: Instante;
  atualizado_em: Instante;
}

export interface CampanhaEntrada {
  nome?: string;
  marca?: Marca;
  canal?: CanalCampanha;
  publico_id?: number | null;
  objetivo?: string | null;
  conteudo?: string | null;
  template_nome?: string | null;
  investimento?: string | null;
  inicio?: Data | null;
  fim?: Data | null;
  status?: StatusCampanha;
  resultados?: CampanhaMarketing['resultados'];
}

export interface ReservasPorOrigem {
  de: Data;
  ate: Data;
  total: number;
  por_origem: Record<string, number>;
  itens: { origem_sessao: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; reservas: number; confirmadas: number; compareceram: number; pessoas: number }[];
}
