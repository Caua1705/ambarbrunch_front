// Estoque — formatos conferidos campo a campo no código do backend (app/modulos/estoque/api_*.py e os módulos que elas
// chamam). Dinheiro e quantidades em string decimal; o painel só formata, nunca calcula regra.
import type { Data, Dec, Instante, Uuid } from './comum';

export type UnidadeBase = 'g' | 'ml' | 'un';
export type MotivoNaoConfiavel = 'sem_movimento' | 'baixa_desligada' | 'nunca_contado' | 'ficou_negativo' | 'contagem_parcial';

/** GET /admin/estoque/analises/consumo-interno (E4, 17/12): saídas que não são venda comercial, sem misturar. */
export interface SaidaInterna { motivo: string; registros: number; custo: Dec | null }
export interface ConsumoInterno {
  de: string;
  ate: string;
  alimentacao_equipe: SaidaInterna | null;
  uso_interno: SaidaInterna | null;
  perdas: SaidaInterna[];
  perdas_custo_total: Dec | null;
  consumo_nao_comercial: { forma: string; vendas: number; valor_pdv: Dec; referencia_com_desconto: Dec }[];
  desconto_referencia_pct: number;
  observacoes: string[];
}

/** GET /admin/estoque/resumo (analises.resumo + identificação da unidade). */
export interface ResumoEstoque {
  abaixo_minimo: { insumo_id: Uuid; insumo: string; unidade_base: UnidadeBase; saldo: Dec; estoque_minimo: Dec; saldo_confiavel: boolean }[];
  /** E2 (17/12): `qtd` sem os comprovantes antigos sem itens (histórico); `sem_itens` = novos sem itens; ausentes em backend anterior. */
  compras_em_conferencia: { qtd: number; mais_antiga_em: Instante | null; sem_itens?: number; historico?: number };
  cancelamentos_pendentes: number;
  sem_ficha_mais_vendidos: { eye_product_id: string; produto: string; receita: Dec }[];
  /** Fração 0–1 (ex.: "0.6123"). */
  cobertura_fichas_30d: Dec | null;
  altas_de_custo_90d: { insumo_id: Uuid; insumo: string; unidade_base: UnidadeBase; custo_inicio: Dec; custo_fim: Dec; compras: number; menor: Dec; maior: Dec; variacao_pct: Dec | null }[];
  saldo_confiavel: { insumos: number; total: number };
  baixa_automatica: boolean;
  inicio_controle: Data | null;
  /** 0088: vendido desde que a baixa vale e ainda sem ficha (o saldo pode estar acima do real). */
  vendas_sem_ficha?: { desde: Data; produtos: number; quantidade: Dec } | null;
  /** 0098: trocas (leite, pão) vendidas sem dar para saber em qual item: nada foi trocado no estoque. */
  trocas_a_conferir?: { venda_id: Uuid; data_hora: Instante; comanda: string | null; troca: string | null; itens: string | null }[];
  /** Unidade de negócio da consulta (`teste`: unidade de ensaio). Opcional: respostas antigas não traziam. */
  unidade?: { codigo: string; nome: string; teste: boolean };
}

/** Cadastro do insumo como o backend devolve ao criar/alterar (sem saldo). */
export interface InsumoCadastro {
  id: Uuid;
  codigo: string;
  nome: string;
  categoria: string | null;
  unidade_base: UnidadeBase;
  tipo: 'comprado' | 'preparo';
  controle_preparo: 'explodir' | 'lote' | null;
  estoque_minimo: Dec | null;
  prazo_reposicao_dias: number | null;
  ativo: boolean;
  versao: number;
  /** Quantidade ideal (até onde repor), na unidade-base. Backend 0028 (c17ea15): a chave vem sempre (null = não
   *  informado); sem a chave (backend anterior), o painel deixa o campo desligado. */
  estoque_ideal?: Dec | null;
  /** Reposição (0087): as chaves vêm sempre; ausentes = backend anterior (o painel esconde os campos). */
  estoque_seguranca?: Dec | null;
  perfil_reposicao?: PerfilReposicao | null;
  validade_dias?: number | null;
  /** 1 = segunda … 7 = domingo. */
  dias_entrega?: number[] | null;
  frequencia_entrega_dias?: number | null;
  fornecedor_id?: Uuid | null;
  unidade_compra?: string | null;
  fator_compra?: Dec | null;
  compra_minima?: Dec | null;
}

/** Resposta de POST /admin/estoque/insumos (0028): o cadastro, a abertura gravada na MESMA transação (quando houve
 *  quantidade inicial) e insumos que parecem o mesmo (só aviso). Backend anterior: sem `abertura` nem `semelhantes`. */
export interface InsumoCriado extends InsumoCadastro {
  abertura?: { saldo_novo: Dec; motivo: string; custo_unitario: Dec | null } | null;
  semelhantes?: InsumoSemelhante[];
}
/** GET /admin/estoque/insumos/semelhantes e `semelhantes` do cadastro. */
export interface InsumoSemelhante {
  insumo_id: Uuid;
  nome: string;
  unidade_base?: UnidadeBase;
  score?: number;
  [k: string]: unknown;
}
/** GET /admin/estoque/insumos/opcoes (combobox, 0028). */
export interface OpcaoInsumo {
  id: Uuid;
  nome: string;
  unidade_base: UnidadeBase;
  tipo: 'comprado' | 'preparo';
  categoria: string | null;
  ativo: boolean;
  custo_medio: Dec | null;
  /** Achado pelo nome ou por um texto de nota já confirmado (alias). */
  achado_por: 'nome' | 'alias';
}
/** Candidato do motor de correspondência (GET …/compras/{id}/itens/{item}/candidatos e /correspondencias). */
export interface CandidatoCorrespondencia {
  insumo_id: Uuid;
  nome: string;
  nome_original: string | null;
  unidade_base: UnidadeBase;
  nivel: string;
  motivo: string;
  score: number | null;
  status: 'confirmado' | 'sugerido' | 'revisar';
  fator: Dec | null;
  associacao_id: Uuid | null;
  alertas: string[];
}
export interface Correspondencia {
  descricao: string;
  normalizada: string;
  status: 'confirmado' | 'sugerido' | 'revisar' | 'sem_correspondencia';
  revisao_humana: boolean;
  candidatos: CandidatoCorrespondencia[];
  item_id?: Uuid;
  situacao?: SituacaoItem;
  insumo_escolhido?: Uuid | null;
}
/** GET /admin/estoque/vinculos-cardapio (0028): produto do PDV × catálogo oficial. */
export interface VinculosCardapio {
  produtos: {
    eye_product_id: string;
    produto: string;
    grupo: string | null;
    no_cardapio_pdv: boolean;
    disponivel_pdv: boolean | null;
    ativo_pdv: boolean | null;
    catalogo_item_id: string | null;
    catalogo_item: { nome: string; tipo: string; categoria: string; imagem: string | null } | null;
    vinculado_em: Instante | null;
    sugestoes: { catalogo_item_id: string; nome: string; tipo: string; categoria: string; preco: Dec | null; score: number; status: 'sugestao_nao_confirmada' }[];
  }[];
  catalogo_sem_produto: { catalogo_item_id: string; nome: string; tipo: string; categoria: string }[];
  vinculados: number;
  total_catalogo: number;
}

/** Linha de GET /admin/estoque/insumos (insumos.listar). */
export interface Insumo extends Omit<InsumoCadastro, 'prazo_reposicao_dias'> {
  saldo: Dec;
  custo_medio: Dec | null;
  ultimo_custo_compra: Dec | null;
  ultima_compra_em: Instante | null;
  ultima_contagem_em: Instante | null;
  cobertura_dias: Dec | null;
  saldo_confiavel: boolean;
  motivo_nao_confiavel: MotivoNaoConfiavel | null;
  abaixo_minimo: boolean;
  /** Ideal − saldo (0028), só com saldo confiável e abaixo do ideal; com a baixa desligada vem null. */
  falta_para_ideal?: Dec | null;
}

/** GET /admin/estoque/insumos/{id}. */
export interface InsumoDetalhe extends InsumoCadastro {
  /** Nome do fornecedor cadastrado e o perfil deduzido pela categoria (0087). */
  fornecedor?: string | null;
  perfil_sugerido?: PerfilReposicao;
  saldo: Dec;
  custo_medio: Dec | null;
  saldo_confiavel: boolean;
  motivo_nao_confiavel: MotivoNaoConfiavel | null;
  precos: { ocorreu_em: Instante; custo_unitario: Dec | null; quantidade: Dec; compra_item_id: Uuid | null }[];
  usado_em: UsoDoInsumo[];
  /** 0098 (ausentes no backend anterior). */
  setor?: Setor | null;
  custo_em?: Instante | null;
  custo_origem?: OrigemCusto | null;
  custos?: CustoHistorico[];
  producoes?: ProducaoFeita[];
  /** 0088: a última contagem fechada que incluiu este insumo. */
  ultima_contagem?: { contado_em: Instante | null; quantidade_contada: Dec; diferenca: Dec | null; origem: OrigemContagem; responsavel: string | null } | null;
}

export type TipoMovimento = 'saldo_inicial' | 'entrada_compra' | 'consumo_venda' | 'estorno_consumo' | 'producao_saida' | 'producao_entrada' | 'perda' | 'ajuste_inventario' | 'estorno';
/** Movimento do livro (GET …/insumos/{id}/movimentos e resposta de POST …/perdas). */
export interface MovimentoEstoque {
  id: number;
  tipo: TipoMovimento;
  quantidade: Dec;
  custo_unitario: Dec | null;
  valor: Dec | null;
  custo_desconhecido: boolean;
  saldo_apos: Dec | null;
  custo_medio_apos: Dec | null;
  ocorreu_em: Instante;
  dia: Data;
  venda_id: Uuid | null;
  eye_product_id: string | null;
  compra_item_id: Uuid | null;
  producao_id: Uuid | null;
  inventario_item_id: Uuid | null;
  estorna_movimento_id: number | null;
  motivo: string | null;
  registrado_por: string | null;
  /** Nome de quem registrou (backend 02/11); ausente no backend anterior. */
  registrado_por_nome?: string | null;
}

export type EtapaCompra = 'recebida' | 'processando' | 'itens_extraidos' | 'associacoes_sugeridas' | 'aguardando_conferencia' | 'confirmada' | 'cancelada' | 'falhou';
export type FonteLeitura = 'xml' | 'sefaz_qr' | 'pdf_texto' | 'foto_ia' | 'manual' | 'comprovante';

export interface CompraLista {
  id: Uuid;
  etapa: EtapaCompra;
  etapa_painel: EtapaCompra | 'pronta';
  fornecedor: string | null;
  numero: string | null;
  emitida_em: Instante | null;
  valor_total: Dec | null;
  itens: number;
  pendentes: number;
  fonte_leitura: FonteLeitura | null;
  origem: 'painel' | 'julia';
  criado_em: Instante;
  /** Veio só do comprovante do pagamento: faltam produtos e quantidades. */
  sem_itens: boolean;
  /** Comprovante sem itens recebido antes de 17/12/2026: histórico financeiro, fora das pendências (o backend decide). */
  historico_financeiro?: boolean;
  despesa_origem_id: Uuid | null;
  /** 0088: fora da fila sem cancelar (já estava na contagem); continua no Histórico. */
  arquivada_em?: Instante | null;
  arquivada_motivo?: string | null;
  recebida_em?: Instante | null;
  /** 0083: parte de INSUMOS da compra (compra mista: 170 de um mercado de 250). Backend antigo: ausente. */
  valor_insumos?: Dec | null;
}

/** 0083: a nota inteira por categoria (insumos = o que entra no estoque) e o total financeiro (uma despesa só). */
export interface SubtotaisCompra {
  insumos: Dec;
  total_financeiro: Dec | null;
  categorias: { categoria: string; nome: string; valor: Dec }[];
}

export type SituacaoItem = 'pendente' | 'sugerido' | 'confirmado' | 'nao_estoque' | 'ignorado';
export type Confianca = 'alta' | 'media' | 'baixa' | 'nenhuma';

export interface ItemCompra {
  id: Uuid;
  ordem: number;
  versao: number;
  descricao: string;
  codigo_produto: string | null;
  gtin: string | null;
  quantidade: Dec;
  unidade: string;
  valor_unitario: Dec | null;
  valor_bruto: Dec | null;
  desconto: Dec | null;
  encargos: Dec | null;
  valor_liquido: Dec;
  situacao: SituacaoItem;
  categoria_despesa: string | null;
  /** Sempre presente; `insumo_id` null quando não há sugestão. */
  sugestao: {
    insumo_id: Uuid | null;
    insumo: string | null;
    unidade_base: UnidadeBase | null;
    confianca: Confianca | null;
    motivo: string | null;
    fator: Dec | null;
    quantidade_base: Dec | null;
    custo_unitario_base: Dec | null;
  } | null;
  alertas: string[];
  /** Backend e78d36a (0028): sugestão automática esperando a pessoa (= situação "sugerido"), e quem confirmou e quando. */
  aguarda_confirmacao?: boolean;
  resolvido_por?: string | null;
  resolvido_em?: Instante | null;
}

export interface CandidataDespesa {
  despesa_id: Uuid;
  descricao: string;
  valor: Dec;
  competencia: Data;
  origem: string;
  paga: boolean;
  forca: 'forte' | 'fraca';
  /** Despesa − compra (aparece com até 2% de diferença). Ausente no backend anterior ao B3 (1f38f88). */
  diferenca?: Dec;
  /** Total ao centavo: só estas podem ser vinculadas. A que não bate se resolve corrigindo itens/desconto (ou o valor no
   *  Financeiro), nunca com outra despesa. */
  vinculavel?: boolean;
  /** O pagamento já tem uma compra pendente de conferência (Pix de insumos): "outra compra" → 409
   *  pagamento_aguarda_conferencia; o caminho é anexar esta nota à pendência dele. */
  aguarda_conferencia?: boolean;
}

/** Problema da conferência aritmética da nota (extracao/nota.py: {codigo, texto, ordem?}). */
export interface ProblemaConferencia {
  codigo: string;
  texto?: string;
  ordem?: number;
}

/** GET /admin/estoque/compras/{id} (api_compras.detalhe) — também a resposta de PATCH item, PUT manual, cancelar e POST manual. */
export interface CompraDetalhe {
  recebida_em?: Instante | null;
  arquivada_em?: Instante | null;
  arquivada_motivo?: string | null;
  /** 19/12: linhas iguais da nota resolvidas junto com a escolhida (só na resposta do PATCH do item). */
  iguais_resolvidos?: number;
  id: Uuid;
  etapa: EtapaCompra;
  etapa_painel: EtapaCompra | 'pronta';
  etapa_detalhe: string | null;
  erro_codigo: string | null;
  etapas: { etapa: string; em: Instante; detalhe?: string }[];
  fonte_leitura: FonteLeitura | null;
  origem: 'painel' | 'julia';
  arquivo_id: Uuid | null;
  fornecedor: { id: Uuid; nome: string; documento: string | null } | null;
  fornecedor_lido: { documento: string | null; nome: string | null };
  modelo: string | null;
  chave_acesso: string | null;
  numero: string | null;
  serie: string | null;
  emitida_em: Instante | null;
  totais: { produtos: Dec | null; desconto: Dec | null; frete: Dec | null; outros: Dec | null; total: Dec | null };
  /** 0083: subtotais por categoria (backend novo). */
  subtotais?: SubtotaisCompra;
  /** `{ok, problemas}` da leitura; compra só do comprovante: `{ok: false, motivo: "sem_itens"}`. */
  conferencia: { ok: boolean; problemas?: ProblemaConferencia[]; motivo?: string } | null;
  duplicatas: { numero: string | null; vencimento: Data; valor: Dec }[] | null;
  observacoes: string[];
  divergencia_aceita: string | null;
  itens: ItemCompra[];
  despesa: { despesa_id: Uuid | null; candidatas: CandidataDespesa[] };
  despesa_origem_id: Uuid | null;
  /** Produtos × pagamento do Financeiro que a compra confere (null: não confere nenhum ou ainda sem itens). Com
   *  `confere: false` a confirmação é recusada (pendência `total_diverge_do_financeiro`). */
  financeiro?: { despesa_id: Uuid; valor_financeiro: Dec; total_itens: Dec; diferenca: Dec; confere: boolean } | null;
  /** Diferença produtos × pagamento justificada na confirmação (backend 02/11). */
  diferenca_justificada?: DiferencaJustificada | null;
  aviso: string | null;
  /** Notas fiscais que chegaram pelo grupo Financeiro e conferem com esta pendência (mesmo dia e total), quando a
   *  ligação automática não foi possível (duas compras iguais, nota antes do comprovante). Backend 0077. */
  notas_guardadas?: NotaGuardada[];
  /** A nota do grupo ligada a esta compra (em silêncio, sem mensagem). Backend 0077. */
  nota_do_grupo?: { comprovante_id: Uuid; arquivo_id: Uuid | null; recebida_em: Instante; motivos: string[]; pode_desligar: boolean } | null;
  /** Sugestões confiáveis (insumo e conversão conhecidos, sem alerta) que podem ser confirmadas de uma vez. */
  sugestoes_confiaveis?: number;
  pendencias: string[];
  pode_confirmar: boolean;
  versao: number;
  confirmada_em: Instante | null;
  cancelada_em: Instante | null;
  cancelada_motivo: string | null;
  criado_em: Instante;
}

export interface NotaGuardada {
  comprovante_id: Uuid;
  valor: Dec | null;
  dia: Data | null;
  fornecedor: string | null;
  arquivo_id: Uuid;
  recebida_em: Instante;
  /** 19/12/2026: nota antiga presa ao MESMO pagamento desta conferência (chegou antes de 18/12). */
  do_pagamento?: boolean;
}

export type MotivoDiferenca = 'desconto' | 'pagamento_parcial' | 'frete' | 'itens_fora_do_estoque' | 'outro';
export interface DiferencaJustificada {
  motivo: MotivoDiferenca;
  observacao: string;
  /** Produtos − pagamento. */
  diferenca: Dec;
  total_itens: Dec;
  valor_financeiro: Dec;
  por?: string;
  em?: Instante;
  despesa_valor_final?: Dec;
  restante_em_aberto?: Dec;
}

export type MotivoAjuste = 'contagem_fisica' | 'erro_de_registro' | 'outro';
/** POST /admin/estoque/ajustes (backend 02/11). */
export interface AjusteSaldo {
  insumo_id: Uuid;
  saldo_anterior: Dec;
  saldo_novo: Dec;
  diferenca: Dec;
  motivo: string;
  movimento: MovimentoEstoque | null;
  registrado_por: string;
  registrado_por_nome: string | null;
  ocorreu_em: Instante;
}

/** POST /admin/estoque/compras/{id}/confirmar. */
export interface ConfirmacaoCompra {
  compra_id: Uuid;
  etapa: EtapaCompra;
  despesa_id: Uuid | null;
  movimentos: number;
  ja_estava_confirmada: boolean;
}

export interface ItemManual {
  descricao: string;
  quantidade: Dec;
  unidade: string;
  valor_total: Dec;
  codigo?: string | null;
  /** Insumo escolhido no seletor (cadastro de insumos e materiais): a linha já nasce associada. */
  insumo_id?: Uuid | null;
}

export interface CompraManualEntrada {
  fornecedor_nome?: string | null;
  fornecedor_documento?: string | null;
  emitida_em: Data;
  valor_total: Dec;
  desconto?: Dec;
  itens: ItemManual[];
}

export interface ResolucaoItem {
  versao: number;
  insumo_id?: Uuid | null;
  novo_insumo?: { nome: string; unidade_base: UnidadeBase; categoria?: string | null } | null;
  fator?: Dec | null;
  quantidade_base?: Dec | null;
  nao_estoque?: string | null;
  ignorar?: boolean;
}

export interface DespesaDaCompra {
  vincular_despesa_id?: Uuid | null;
  paga_em?: Data | null;
  forma?: 'pix' | 'boleto' | 'cartao' | 'dinheiro' | 'transferencia' | 'debito_automatico' | 'outro' | null;
  parcelas?: { vencimento: Data; valor: Dec }[] | null;
  criar_nova?: boolean;
  motivo_nova?: string | null;
}

/** GET /admin/estoque/insumos-sugestoes: UM objeto (o que o sistema sugeriria para a descrição), não uma lista. */
export interface SugestaoInsumo {
  insumo_id: Uuid | null;
  insumo: string | null;
  unidade_base: UnidadeBase | null;
  confianca: Confianca;
  motivo: string | null;
  fator: Dec | null;
  alertas: string[];
}

export type Setor = 'bar' | 'confeitaria' | 'cozinha';
/** 0098: da mais grave para a mais leve. */
export type SituacaoFicha = 'sem_ficha' | 'incompleta' | 'producao_sem_receita' | 'sem_custo' | 'completa';
export interface PendenciaFicha { tipo: 'ingrediente_inativo' | 'producao_sem_receita' | 'sem_custo' | 'aguarda_producao'; insumo_id: Uuid; nome: string }
/** Rendimento por receita medido nos lotes já feitos. */
export interface RendimentoReal { lotes: number; media: Dec; menor: Dec; maior: Dec }
export interface UsoDoInsumo { alvo: 'produto' | 'preparo'; eye_product_id: string | null; preparo_id: Uuid | null; nome: string | null; quantidade: Dec; via?: string | null }
/** 0098: o que é feito na casa (GET /admin/estoque/preparos). */
export interface PreparoLista {
  id: Uuid;
  nome: string;
  unidade_base: UnidadeBase;
  versao: number;
  controle_preparo: 'explodir' | 'lote' | null;
  setor: Setor | null;
  setor_escolhido: boolean;
  rendimento: Dec | null;
  rendimento_real?: RendimentoReal | null;
  custo_unitario: Dec | null;
  contado: boolean;
  situacao: SituacaoFicha;
  pendencias: PendenciaFicha[];
  usado_em: UsoDoInsumo[];
}
export type OrigemCusto = 'compra' | 'nota_historica' | 'manual' | 'producao';
export type UnidadeCusto = 'g' | 'kg' | 'ml' | 'l' | 'un' | 'dz';
export interface CustoHistorico { custo_unitario: Dec; valido_em: Instante; origem: OrigemCusto; descricao: string | null; observacao: string | null; aplicado: boolean; por: string | null }
export interface ProducaoFeita {
  id: Uuid;
  receitas: Dec | null;
  rendimento_esperado: Dec | null;
  quantidade_produzida: Dec;
  divergencia: Dec | null;
  divergencia_pct: Dec | null;
  custo_total: Dec | null;
  custo_unitario: Dec | null;
  responsavel: string | null;
  produzido_em: Instante;
  estornada_em: Instante | null;
}

export interface FichaLista {
  /** 0098 (ausentes no backend anterior). */
  setor?: Setor | null;
  tem_receita?: boolean;
  situacao?: SituacaoFicha;
  eye_product_id: string;
  produto: string;
  grupo: string | null;
  preco_pdv: Dec | null;
  receita_periodo: Dec;
  quantidade_periodo: Dec;
  /** 19/12: divisão balcão (PDV) × delivery do Rapidex vinculado. Backend antigo: ausentes. */
  quantidade_pdv?: Dec;
  quantidade_rapidex?: Dec;
  ficha: null | { versao: number; custo_porcao_hoje: Dec | null; margem_hoje_pct: Dec | null; custo_incompleto: boolean };
  /** Produto do catálogo oficial (id estável, ex.: "sucos.antioxidant") ligado a este produto da Eyemobile (0028).
   *  Sem a chave (backend anterior), o vínculo não é mostrado nem editável. */
  catalogo_item_id?: string | null;
  // 0028, com incluir_sem_venda=true (ausentes no backend anterior):
  vendido_no_periodo?: boolean;
  no_cardapio_pdv?: boolean;
  disponivel_pdv?: boolean | null;
  ativo_pdv?: boolean | null;
  origem_cadastro?: string | null;
  preco_cardapio_pdv?: Dec | null;
  /** Cardápios da loja com preços diferentes: a margem usa o menor. */
  precos_divergentes?: Dec[];
  ultimo_preco_vendido?: Dec | null;
}

export interface ItemFichaDetalhe {
  insumo_id: Uuid;
  insumo: string;
  unidade_base: UnidadeBase;
  quantidade: Dec;
  perda_percentual: Dec;
  opcional: boolean;
  /** 0069 (E5): troca — entra no lugar deste insumo de outro item da mesma venda. Ausente em backend anterior. */
  substitui_insumo_id?: Uuid | null;
  substitui_insumo?: string | null;
  /** 0098: entra o mesmo tanto que deixou de sair; a `quantidade` não vale. */
  mesma_quantidade?: boolean;
  custo_unitario: Dec | null;
  custo: Dec | null;
}

/** PUT /admin/estoque/fichas/{alvo}/{id} (sem `versoes`). */
export interface FichaSalva {
  id: Uuid;
  alvo: 'produto' | 'preparo';
  eye_product_id: string | null;
  preparo_id: Uuid | null;
  versao: number;
  /** null = produção em lote sem rendimento previsto (0098). */
  rendimento: Dec | null;
  rendimento_real?: RendimentoReal | null;
  vigente_de: Instante;
  vigente_ate: Instante | null;
  origem: string;
  observacao: string | null;
  custo_receita: Dec | null;
  custo_porcao: Dec | null;
  /** IDs dos insumos (não nomes) sem custo conhecido. */
  insumos_sem_custo: Uuid[];
  /** 0098 (ausentes no backend anterior). */
  incompleta?: boolean;
  pendencias?: PendenciaFicha[];
  itens: ItemFichaDetalhe[];
}

/** GET /admin/estoque/fichas/{alvo}/{id}; 404 `sem_ficha` quando ainda não existe. */
export interface FichaDetalhe extends FichaSalva {
  versoes: { versao: number; vigente_de: Instante; vigente_ate: Instante | null; rendimento: Dec | null; criada_por: string | null }[];
}

export interface ProdutoAnalise {
  /** null nos itens do Rapidex (consolidado=true): sem vínculo confiável com o produto da Eyemobile. */
  eye_product_id: string | null;
  /** Ausente em backend anterior à 0055 (só Eyemobile). */
  /** 0056: `consolidado` = produto interno com o produto do Rapidex vinculado (presencial + delivery numa linha). */
  fonte?: 'eyemobile' | 'rapidex' | 'consolidado';
  /** 0080: sabor/produto ANTERIOR vendido num id reaproveitado da Eyemobile (linha própria, sem ficha). */
  historico?: boolean;
  produto_chave?: string;
  quantidade_rapidex?: string;
  chave?: string;
  produto: string;
  grupo: string | null;
  quantidade: Dec;
  receita_liquida: Dec;
  custo_realizado: Dec | null;
  margem_realizada_pct: Dec | null;
  contribuicao: Dec | null;
  tem_ficha: boolean;
  preco_pdv: Dec | null;
  custo_porcao_hoje: Dec | null;
  margem_hoje_pct: Dec | null;
}

export type EstadoRuptura = 'ruptura_prevista' | 'atencao' | 'ok' | 'sem_consumo' | 'indisponivel';
export interface ItemRuptura {
  insumo_id: Uuid;
  insumo: string;
  unidade_base: UnidadeBase;
  saldo: Dec;
  estoque_minimo: Dec | null;
  prazo_reposicao_dias: number | null;
  estado: EstadoRuptura;
  /** Motivo de `indisponivel` (motivo do saldo não confiável ou `cancelamento_pendente`). */
  motivo: string | null;
  consumo_diario_medio?: Dec | null;
  janela_dias?: number;
  cobertura_dias?: Dec | null;
  ruptura_estimada_em?: Data | null;
}

/** GET /admin/estoque/analises/ruptura (inteligencia.previsao). */
export interface Ruptura {
  disponivel: boolean;
  tipo: 'previsao';
  dia: Data;
  base?: string;
  motivos: { codigo: string; texto: string }[];
  itens: ItemRuptura[];
}

/** Reposição (0087, app/modulos/estoque/reposicao.py): recomendação com o motivo; nunca compra nem envia nada. */
export type PerfilReposicao = 'fresco' | 'frequente' | 'refrigerado' | 'antecipado' | 'minimo' | 'periodico';
export type TipoAlertaEstoque = 'esgotado' | 'negativo' | 'falta' | 'repor' | 'vencimento' | 'excesso' | 'preco' | 'consumo_incompativel' | 'divergencia';
export interface ItemReposicao {
  insumo_id: Uuid;
  insumo: string;
  unidade_base: UnidadeBase;
  perfil: PerfilReposicao;
  perfil_rotulo: string;
  perfil_sugerido: boolean;
  /** null = não dá para sustentar um saldo (nunca contado ou contagem velha para o perfil). */
  saldo: Dec | null;
  saldo_fonte: 'sistema' | 'contagem' | 'estimado' | 'ausente';
  contado_em: Instante | null;
  ultima_entrada: Data | null;
  a_caminho: Dec;
  previsto_para: Data | null;
  consumo_diario: Dec | null;
  consumo_fonte: 'baixa' | 'contagens' | 'fichas' | null;
  dura_dias: number | null;
  acaba_em: Data | null;
  estoque_minimo: Dec | null;
  estoque_ideal: Dec | null;
  proxima_entrega: Data | null;
  entrega_seguinte: Data | null;
  quantidade: Dec | null;
  /** "3 × caixa (12 L)" quando a embalagem está no cadastro. */
  embalagens: string | null;
  custo_estimado: Dec | null;
  fornecedor_id: Uuid | null;
  fornecedor: string | null;
  ultimo_preco: Dec | null;
  nota_aguardando_conferencia: number;
  ja_solicitado: boolean;
  alertas: { tipo: TipoAlertaEstoque; rotulo: string; tom: 'perigo' | 'atencao' | 'info'; motivo: string }[];
  faltam: string[];
  observacoes: string[];
}
export type FaseDoPedido = 'solicitado' | 'aguardando_recebimento' | 'aguardando_conferencia' | 'concluido' | 'cancelado';
export interface PedidoCompra {
  id: Uuid;
  status: 'solicitado' | 'recebido_parcial' | 'recebido' | 'cancelado';
  fase: FaseDoPedido;
  fornecedor_id: Uuid | null;
  fornecedor: string | null;
  previsto_para: Data | null;
  observacao: string;
  origem: 'painel' | 'muse';
  criado_em: Instante;
  recebido_em: Instante | null;
  cancelado_motivo: string | null;
  versao: number;
  itens: { insumo_id: Uuid; insumo: string; unidade_base: UnidadeBase; quantidade_base: Dec; descricao_compra: string | null; quantidade_recebida: Dec; conferida: Dec }[];
}
export interface PedidoCompraEntrada {
  itens: { insumo_id: Uuid; quantidade_base: Dec; descricao_compra?: string }[];
  fornecedor_id: Uuid | null;
  fornecedor_nome: string | null;
  previsto_para: Data | null;
  observacao: string;
}
/** GET /admin/estoque/reposicao?semana=. */
export interface Reposicao {
  dia: Data;
  cobrir_dias: number;
  /** false = nenhum insumo tem saldo que se possa usar (falta contagem). */
  disponivel: boolean;
  alertas: ItemReposicao[];
  comprar: ItemReposicao[];
  /** 0098: o que a casa faz (ausente no backend anterior). */
  produzir?: ItemReposicao[];
  por_fornecedor: { fornecedor_id: Uuid | null; fornecedor: string | null; itens: number; insumos: Uuid[]; custo_estimado: Dec | null; sem_preco: number; texto: string }[];
  ja_solicitado: ItemReposicao[];
  /** Falta escrita pela equipe no checklist (3 dias): relato, não saldo. */
  /** Relato da equipe, não contagem. `produtos` (23/12/2026): cada item escrito, com o insumo do cadastro quando só há um. */
  avisos_da_equipe: { dia: Data; checklist: string; tarefa: string; aviso: string; produtos?: { produto: string; insumo?: string | null }[] }[];
  pendencias: { codigo: string; texto: string; total: number; insumos: string[] }[];
  resumo: { insumos: number; avaliados: number; comprar: number; risco_de_falta: number; esgotados?: number; negativos?: number; custo_estimado: Dec };
  cobertura_fichas: Dec | null;
  premissas: string[];
  aviso: string;
  pedidos: PedidoCompra[];
}

export type ClasseCardapio = 'alta_venda_alta_margem' | 'alta_venda_margem_baixa' | 'baixa_venda_margem_alta' | 'baixa_venda_margem_baixa';
export interface ItemCardapio {
  eye_product_id: string;
  produto: string;
  /** "sem grupo" quando o PDV não informa. */
  grupo: string;
  quantidade: Dec;
  receita: Dec;
  preco_medio_efetivo: Dec | null;
  custo_estimado_unitario: Dec | null;
  margem_estimada_unitaria: Dec | null;
  margem_estimada_pct: Dec | null;
  contribuicao_estimada_total: Dec | null;
  custo_completo: boolean;
  dias_com_venda: number;
  tem_ficha: boolean;
  motivo_sem_classificacao: 'sem_ficha' | 'custo_incompleto' | 'poucas_vendas' | 'sem_comparacao_no_grupo' | null;
  evolucao: {
    quantidade_anterior: Dec | null;
    quantidade_variacao_pct: Dec | null;
    custo_unitario_anterior: Dec | null;
    custo_variacao_pct: Dec | null;
    margem_pct_anterior: Dec | null;
    preco_variacao_pct: Dec | null;
  };
  classificacao: ClasseCardapio | null;
  sugestao: string | null;
}

export interface Cardapio {
  periodo: { de: Data; ate: Data };
  periodo_comparado: { de: Data; ate: Data };
  criterio: { popularidade: string; margem: string; minimo_vendas: number; grupos: Record<string, { produtos: number; limiar_quantidade: Dec; limiar_margem_unitaria: Dec }>; aviso: string };
  /** Contagem por classificação (ou `sem_classificacao:<motivo>`). */
  resumo: Record<string, number>;
  itens: ItemCardapio[];
}

export interface FornecedorPreco {
  fornecedor_id: Uuid | null;
  fornecedor: string;
  compras: number;
  quantidade_base: Dec;
  preco_medio: Dec;
  menor_preco: Dec;
  ultimo_preco: Dec;
  ultima_compra: Data;
  embalagens: string[];
  com_desconto: boolean;
  frete_na_nota_sem_rateio: boolean;
}

export interface FornecedoresAnalise {
  periodo: { de: Data; ate: Data };
  itens: {
    insumo_id: Uuid;
    insumo: string;
    unidade_base: UnidadeBase;
    compras: number;
    compras_sem_preco_normalizado: number;
    comparavel: boolean;
    motivo: 'sem_preco_normalizado' | 'um_fornecedor_so' | null;
    // Ausentes quando `motivo` = sem_preco_normalizado.
    ultimo_preco?: Dec | null;
    menor_preco_recente?: Dec | null;
    variacao_ultima_compra_pct?: Dec | null;
    menor_preco_medio?: { fornecedor: string; preco_medio: Dec } | null;
    economia_ilustrativa?: Dec | null;
    evolucao?: { dia: Data; fornecedor: string; preco: Dec }[];
    fornecedores: FornecedorPreco[];
  }[];
  aviso: string;
}

/** GET /admin/estoque/analises/cmv (resultado.cmv_mes + receita, divergência e % — financeiro/resultado.py). */
export interface CmvAnalise {
  fonte: 'por_inventario' | 'teorico' | 'indisponivel';
  valor: Dec | null;
  cmv_pct: Dec | null;
  receita_produtos: Dec | null;
  motivos_indisponivel: { fonte: string; codigo: string; texto: string }[];
  alternativas: { por_inventario: Dec | null; teorico: Dec | null };
  /** Fração 0–1. */
  cobertura_fichas: Dec | null;
  vendas_validas: number;
  vendas_processadas: number;
  teorico_incompleto: boolean;
  divergencia_inventario_teorico: { valor: Dec; pct: Dec | null } | null;
  indicadores: { compras_estoque_mes: Dec; compras_estoque_sobre_receita_pct: Dec | null; aviso: string };
}

/** GET /admin/estoque/inventarios/sugestao (lista de 10 a 15 itens). */
export interface SugestaoInventario {
  insumo_id: Uuid;
  insumo: string;
  unidade_base: UnidadeBase;
  motivo: 'negativo' | 'nunca_contado' | 'curva_a';
  ultima_contagem_em: Instante | null;
  saldo_sistema: Dec | null;
}

export type EscopoInventario = 'sugerido' | 'lista' | 'total';
export type StatusInventario = 'aberto' | 'fechado' | 'cancelado';

/** Linha de GET /admin/estoque/inventarios (sem os itens: `itens` é a quantidade). */
/** 0088: GET /admin/estoque/operacao — a tela do tablet inteira, sem custo nem saldo. */
export interface EstoqueOperacao {
  insumos: { id: Uuid; nome: string; unidade_base: UnidadeBase; tipo: 'comprado' | 'preparo'; controle_preparo: 'explodir' | 'lote' | null; categoria: string | null; areas: ('bar' | 'cozinha')[] | null }[];
  /** Por preparo: os ingredientes da receita ou, sem ela, os da última produção registrada. */
  receitas: Record<Uuid, { origem: 'receita' | 'ultima_producao'; rendimento: Dec | null; rendimento_real?: RendimentoReal | null; itens: { insumo_id: Uuid; quantidade: Dec | number }[] }>;
  equipe: string[];
  hoje: { tipo: 'producao' | 'perda' | 'contagem'; nome: string; unidade_base: UnidadeBase | null; quantidade: Dec | null; responsavel: string | null; em: Instante }[];
}

/** 0088: de onde veio a contagem. */
export type OrigemContagem = 'painel' | 'tablet' | 'planilha';
export interface InventarioResumo {
  origem?: OrigemContagem;
  contado_em?: Instante | null;
  responsavel?: string | null;
  contados?: number;
  divergencias?: number;
  id: Uuid;
  escopo: EscopoInventario;
  status: StatusInventario;
  aberto_por: string | null;
  /** Nomes (backend 02/11); ausentes no backend anterior. */
  aberto_por_nome?: string | null;
  fechado_por_nome?: string | null;
  aberto_em: Instante;
  fechado_em: Instante | null;
  itens: number;
}

/** GET/POST /admin/estoque/inventarios[/{id}]. `quantidade_sistema`, `diferenca` e `valor_diferenca` só depois de fechar. */
export interface Inventario {
  id: Uuid;
  escopo: EscopoInventario;
  status: StatusInventario;
  aberto_em: Instante;
  fechado_em: Instante | null;
  versao: number;
  itens: { insumo_id: Uuid; insumo: string; unidade_base: UnidadeBase; areas?: ('bar' | 'cozinha')[] | null; quantidade_contada: Dec | null; quantidade_sistema: Dec | null; diferenca: Dec | null; valor_diferenca: Dec | null; contado_em: Instante | null }[];
}

/** PUT /admin/estoque/inventarios/{id}/itens/{insumo}. */
export interface ContagemItem {
  insumo_id: Uuid;
  quantidade_contada: Dec | null;
  contado_em: Instante | null;
}

/** POST /admin/estoque/inventarios/{id}/fechar (operacoes.fechar_inventario). */
export interface FechamentoInventario {
  inventario_id: Uuid;
  ajustes: { insumo_id: Uuid; insumo: string; unidade_base: UnidadeBase; sistema: Dec; contado: Dec; diferenca: Dec; valor: Dec | null }[];
  valor_total: Dec;
  nao_contados: number;
  /** Insumos ajustados por outra pessoa depois de contados aqui: ficou o mais novo. */
  superados?: string[];
}

export type SituacaoCancelamento = 'pendente' | 'nao_produzido' | 'produzido_descartado' | 'produzido_aproveitado' | 'nao_apurado' | 'sem_efeito';
export type DecisaoCancelamento = 'nao_produzido' | 'produzido_descartado' | 'produzido_aproveitado' | 'nao_apurado';

/** Venda cancelada (ou corrigida para menos) depois da baixa (consumo.saida_cancelamento). Os itens vêm sem nome do insumo. */
export interface CancelamentoEstoque {
  id: Uuid;
  venda_id: Uuid;
  dia: Data;
  motivo: 'venda_cancelada' | 'venda_corrigida';
  baixa_lancada: boolean;
  itens: { insumo_id: Uuid; quantidade: Dec; custo_unitario: Dec | null }[];
  situacao: SituacaoCancelamento;
  observacao: string | null;
  resolvido_por: string | null;
  resolvido_em: Instante | null;
  versao: number;
  criado_em: Instante;
}

/** 0057 — Configurações → Cardápio (GET /admin/estoque/cardapio-comercial). */
export type SituacaoCardapio = 'sem_vinculo' | 'identidade_suspensa' | 'identidade_nao_validada' | 'nao_lido_no_cardapio'
  | 'fora_do_cardapio_da_loja' | 'indisponivel_na_loja' | 'preco_diferente';
export interface ItemCardapioComercial {
  chave: string;
  tipo: 'produto' | 'adicional';
  categoria: string;
  nome: string;
  descricao: string | null;
  imagem: string | null;
  /** 0059: de onde vem a foto do site. `catalogo` = a do site (build); nunca muda sozinha. */
  imagem_fonte?: 'catalogo' | 'eyemobile' | 'personalizada';
  /** 0059: a cópia (WebP, no Storage do Âmbar) da foto deste produto na Eyemobile. `nova` = ainda sem decisão. */
  foto_eyemobile?: FotoEyemobile | null;
  ordem: number;
  visivel: boolean;
  preco_centavos: number;
  preco_fonte: 'catalogo' | 'eyemobile';
  preco_sincronizado_em: Instante | null;
  vinculo: {
    eye_product_id: string;
    nome_eyemobile: string | null;
    preco_loja: Dec | null;
    /** null = ainda não lido no cardápio da loja. */
    disponivel: boolean | null;
    identidade: { nome: string | null; suspensa_em: Instante | null; motivo: string | null; nome_detectado: string | null };
  } | null;
  situacao: SituacaoCardapio[];
}
export interface SincronizacaoCardapio {
  ultima_ok_em: Instante | null;
  ultima_tentativa_em: Instante | null;
  ultima_status: string | null;
  ultima_erro: string | null;
  /** AMBAR_EYEMOBILE_CARDAPIO_ATIVO: desligada, "Sincronizar agora" responde 409. */
  ativa: boolean;
}
export interface FotoEyemobile { id: string; miniatura: string; ampliada: string; nova?: boolean; em_uso?: boolean }
/** 0059: produto do cardápio da loja sem item no catálogo (um por id da Eyemobile; não é gravado, é calculado). */
export interface RascunhoCardapio {
  eye_product_id: string;
  nome: string;
  descricao_eyemobile: string | null;
  preco: number | null;
  disponivel: boolean;
  no_cardapio_desde: Instante | null;
  grupo: string | null;
  /** categoria do catálogo onde estão os produtos do mesmo grupo da Eyemobile. */
  categoria_sugerida: string | null;
  identidade_suspensa: boolean;
  foto: FotoEyemobile | null;
  /** itens do catálogo com nome parecido: vincular em vez de criar outro. */
  sugestoes: { catalogo_item_id: string; nome: string; categoria: string; score: number }[];
}
export interface CardapioComercial {
  itens: ItemCardapioComercial[];
  sincronizacao: SincronizacaoCardapio;
  visiveis: number;
  total: number;
  fotos_novas?: number;
  fotos?: { copiadas: number; com_falha: number };
  rascunhos?: RascunhoCardapio[];
  descartados?: { eye_product_id: string; nome: string; descartado_em: Instante; descartado_por: string | null }[];
  categorias?: { id: string; nome: string; tipo: 'produto' | 'adicional' }[];
}
export interface EdicaoCardapio {
  nome?: string;
  descricao?: string | null;
  imagem?: string | null;
  categoria?: string;
  ordem?: number;
  visivel?: boolean;
}
