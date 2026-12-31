// DEMONSTRAÇÃO — Estoque fictício (insumos, compras, fichas, contagens, cancelamentos e análises inventados; o cadastro
// real vem do backend). Formatos IGUAIS aos do backend (app/modulos/estoque/api_*.py): insumos-sugestoes devolve UM objeto,
// 409 inventario_aberto traz dados.inventario_id, 409 nome_ja_existe traz dados.insumo_id, fechar a contagem devolve
// {inventario_id, ajustes, valor_total, nao_contados}, problemas da nota são {codigo, texto}. Regras imitadas: baixa
// automática DESLIGADA (saldos não confiáveis), etapas reais da leitura de nota, `versao` em item e compra (409
// conflito_versao), 422 conversao_ambigua, 409 despesa_ja_registrada com candidata forte. Os perfis seguem a matriz do
// backend: Estoque inteiro só para Gerente e Proprietário. Nada sai daqui.
import type { Rota } from './roteador';
import { TODOS, GERENCIA, ErroDemo, dia, instante, agoraMenos, uuid, resposta, exigirMotivo, hojeFortaleza } from './roteador';
import type { CustoHistorico, PendenciaFicha, RendimentoReal, PreparoLista, ProducaoFeita, Setor, SituacaoFicha, UnidadeCusto, UsoDoInsumo,
  Insumo, InsumoCadastro, CompraDetalhe, ItemCompra, MovimentoEstoque, FichaLista, FichaDetalhe, FichaSalva, UnidadeBase, Inventario, InventarioResumo,
  CancelamentoEstoque, EtapaCompra, TipoMovimento, DecisaoCancelamento, FechamentoInventario, SugestaoInsumo, CandidataDespesa,
  EstoqueOperacao, FaseDoPedido, ItemReposicao, PedidoCompra, PedidoCompraEntrada, Reposicao,
} from '../../lib/tipos/estoque';

const d2 = (v: number) => v.toFixed(2);
const d4 = (v: number) => v.toFixed(4);
const d6 = (v: number) => v.toFixed(6);

// Insumos ---------------------------------------------------------------------------------------------------------------

interface InsumoDemo extends Insumo {
  prazo_reposicao_dias: number | null;
  movimentos: MovimentoEstoque[];
  precos: { ocorreu_em: string; custo_unitario: string | null; quantidade: string; compra_item_id: string | null }[];
}

let seqMov = 5000;
// Como o backend (insumos.quem): 'usuario:<id>' — o painel troca pelo nome. Gerente da demonstração.
const GERENTE_DEMO = 'usuario:00000000-0000-4000-8000-000000000002';
const NOME_GERENTE_DEMO = 'Gabriela Gerente (demo)';
/** Movimento do livro no formato de _movimento_saida (vínculos nulos quando não se aplicam). */
function mov(p: Pick<MovimentoEstoque, 'tipo' | 'quantidade' | 'custo_unitario' | 'valor' | 'saldo_apos' | 'custo_medio_apos' | 'ocorreu_em' | 'motivo'> & Partial<MovimentoEstoque>): MovimentoEstoque {
  return {
    id: ++seqMov, custo_desconhecido: p.custo_unitario === null, dia: p.ocorreu_em.slice(0, 10), venda_id: null, eye_product_id: null, compra_item_id: null, producao_id: null,
    inventario_item_id: null, estorna_movimento_id: null, registrado_por: GERENTE_DEMO, registrado_por_nome: NOME_GERENTE_DEMO, ...p,
  };
}

const BASE: [string, string, UnidadeBase, number, number | null, number | null, string | null][] = [
  // nome, categoria, unidade, saldo, custo médio (por unidade-base), mínimo, motivo não confiável
  ['Café em grãos', 'Cafeteria', 'g', 6200, 0.118, 3000, 'baixa_desligada'],
  ['Leite integral', 'Laticínios', 'ml', 42000, 0.0059, 24000, 'baixa_desligada'],
  ['Manteiga sem sal', 'Laticínios', 'g', 3800, 0.0412, 2000, 'baixa_desligada'],
  ['Farinha de trigo', 'Secos', 'g', 18000, 0.0052, 10000, 'baixa_desligada'],
  ['Açúcar refinado', 'Secos', 'g', 9000, 0.0049, 5000, 'baixa_desligada'],
  ['Ovos', 'Hortifruti', 'un', 96, 0.78, 60, 'baixa_desligada'],
  ['Canela em pó', 'Secos', 'g', 420, 0.092, 300, 'nunca_contado'],
  ['Cream cheese', 'Laticínios', 'g', 1500, 0.0385, 2000, 'baixa_desligada'],
  ['Pistache sem casca', 'Secos', 'g', 650, 0.21, 500, 'nunca_contado'],
  ['Muçarela', 'Laticínios', 'g', 2400, 0.0418, 2000, 'baixa_desligada'],
  ['Tomate italiano', 'Hortifruti', 'g', -300, 0.0089, 2000, 'ficou_negativo'],
  ['Pão de fermentação natural', 'Padaria', 'un', 18, 6.5, 12, 'baixa_desligada'],
  ['Chocolate 70%', 'Confeitaria', 'g', 2100, 0.089, 1000, 'baixa_desligada'],
  ['Morango', 'Hortifruti', 'g', 1200, 0.026, 1500, 'baixa_desligada'],
  ['Cogumelo paris', 'Hortifruti', 'g', 0, null, 800, 'sem_movimento'],
  ['Creme de cream cheese (preparo)', 'Preparos', 'g', 0, null, null, 'sem_movimento'],
];

const insumos: InsumoDemo[] = BASE.map(([nome, categoria, unidade_base, saldo, custo, minimo, motivo], i) => {
  const id = `e1000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
  const compra = custo !== null ? agoraMenos(60 * 24 * (2 + (i % 9))) : null;
  const precos = custo === null ? [] : [0.92, 0.97, 1, 1.03].map((f, k) => ({ ocorreu_em: agoraMenos(60 * 24 * (40 - k * 11 + (i % 5))), custo_unitario: d6(custo * f), quantidade: d4(unidade_base === 'un' ? 30 : 5000), compra_item_id: null }));
  const movimentos: MovimentoEstoque[] = [];
  if (custo !== null) {
    let s = 0;
    const entradas = 3 + (i % 3);
    for (let k = 0; k < entradas; k++) {
      const q = unidade_base === 'un' ? 30 : unidade_base === 'ml' ? 12000 : 2000;
      s += q;
      movimentos.unshift(mov({ tipo: 'entrada_compra', quantidade: d4(q), custo_unitario: d6(custo), valor: d2(q * custo), saldo_apos: d4(s), custo_medio_apos: d6(custo), ocorreu_em: agoraMenos(60 * 24 * (30 - k * 7)), motivo: null, compra_item_id: uuid() }));
    }
    if (i % 4 === 1) movimentos.unshift(mov({ tipo: 'perda', quantidade: d4(-(unidade_base === 'un' ? 6 : 300)), custo_unitario: d6(custo), valor: d2(-(unidade_base === 'un' ? 6 : 300) * custo), saldo_apos: d4(s - 300), custo_medio_apos: d6(custo), ocorreu_em: agoraMenos(60 * 30), motivo: 'vencido' }));
  }
  const preparo = nome.endsWith('(preparo)');
  return {
    id, codigo: `INS-${String(i + 1).padStart(3, '0')}`, nome, categoria, unidade_base, tipo: preparo ? 'preparo' : 'comprado', controle_preparo: preparo ? 'explodir' : null,
    estoque_minimo: minimo === null ? null : d4(minimo), ativo: true, versao: 1, saldo: d4(saldo), custo_medio: custo === null ? null : d6(custo),
    ultimo_custo_compra: custo === null ? null : d6(custo * 1.03), ultima_compra_em: compra, ultima_contagem_em: motivo === 'nunca_contado' || motivo === 'sem_movimento' ? null : agoraMenos(60 * 24 * 12),
    cobertura_dias: null, saldo_confiavel: motivo === null, motivo_nao_confiavel: motivo as Insumo['motivo_nao_confiavel'],
    abaixo_minimo: minimo !== null && saldo < minimo, prazo_reposicao_dias: i % 3 === 0 ? 3 : null, movimentos, precos,
  };
});

// Estoque ideal (0028): alguns já definidos; o resto null (não informado).
insumos.forEach((i) => (i.estoque_ideal = i.nome === 'Café em grãos' ? '8000.0000' : i.nome === 'Leite integral' ? '60000.0000' : null));

const insumoPorNome = (n: string) => insumos.find((x) => x.nome === n)!;
/** Linha da lista (insumos.listar). `falta_para_ideal` só com saldo confiável (a baixa desligada deixa null). */
const linhaInsumo = ({ movimentos: _m, precos: _p, prazo_reposicao_dias: _r, ...i }: InsumoDemo): Insumo => {
  void _m; void _p; void _r;
  const ideal = i.estoque_ideal == null ? null : Number(i.estoque_ideal);
  return {
    ...i, estoque_ideal: i.estoque_ideal ?? null, abaixo_minimo: i.estoque_minimo !== null && Number(i.saldo) < Number(i.estoque_minimo),
    falta_para_ideal: ideal !== null && i.saldo_confiavel && Number(i.saldo) < ideal ? d4(ideal - Number(i.saldo)) : null,
  };
};
/** Campos da reposição (0087): null = não informado; mandar null limpa. */
const CAMPOS_REPOSICAO = ['estoque_seguranca', 'perfil_reposicao', 'validade_dias', 'dias_entrega', 'frequencia_entrega_dias', 'fornecedor_id', 'unidade_compra', 'fator_compra', 'compra_minima'] as const;
/** Cadastro (_insumo_saida): o que POST e PATCH devolvem. */
const cadastroInsumo = (i: InsumoDemo): InsumoCadastro => ({ id: i.id, codigo: i.codigo, nome: i.nome, categoria: i.categoria, unidade_base: i.unidade_base, tipo: i.tipo, controle_preparo: i.controle_preparo, estoque_minimo: i.estoque_minimo, estoque_ideal: i.estoque_ideal ?? null, prazo_reposicao_dias: i.prazo_reposicao_dias, ativo: i.ativo, versao: i.versao, ...Object.fromEntries(CAMPOS_REPOSICAO.map((c) => [c, i[c] ?? null])) });
// Reposição e pedidos (0087) ---------------------------------------------------------------------------------------------
type PedidoDemo = Omit<PedidoCompra, 'fase'>;
const LATICINIOS = 'f9000000-0000-4000-8000-000000000001';
const FORNECEDOR_DEMO: Record<string, string> = { [LATICINIOS]: 'Laticínios Serra Azul' };
const pedidosDemo: PedidoDemo[] = [{
  id: 'ea000000-0000-4000-8000-000000000001', status: 'solicitado', fornecedor_id: null, fornecedor: 'Empório Grão Fino', previsto_para: dia(0), observacao: '', origem: 'muse',
  criado_em: agoraMenos(60 * 24 * 3), recebido_em: null, cancelado_motivo: null, versao: 1,
  itens: [{ insumo_id: insumos[0].id, insumo: 'Café em grãos', unidade_base: 'g', quantidade_base: '6000.0000', descricao_compra: '6 × pacote (1 kg)', quantidade_recebida: '0.0000', conferida: '0.0000' }],
}];
function pedidoSaida(p: PedidoDemo): PedidoCompra {
  const fase: FaseDoPedido = p.status === 'cancelado' ? 'cancelado' : p.status === 'recebido' ? 'aguardando_conferencia' : p.status === 'recebido_parcial' || (p.previsto_para !== null && p.previsto_para <= hojeFortaleza()) ? 'aguardando_recebimento' : 'solicitado';
  return { ...p, fase };
}
function acharPedido(id: string, versao: number): PedidoDemo {
  const p = pedidosDemo.find((x) => x.id === id);
  if (!p) throw new ErroDemo(404, 'pedido_inexistente', 'Pedido não encontrado.');
  if (p.versao !== versao) throw new ErroDemo(409, 'conflito_versao', 'O pedido mudou desde que você abriu. Recarregue.');
  if (p.status !== 'solicitado' && p.status !== 'recebido_parcial') throw new ErroDemo(409, 'pedido_encerrado', `Este pedido já está ${p.status}.`);
  return p;
}
function reposicaoDemo(semana: boolean): Reposicao {
  const item = (nome: string, x: Partial<ItemReposicao>): ItemReposicao => {
    const i = insumoPorNome(nome);
    return {
      insumo_id: i.id, insumo: nome, unidade_base: i.unidade_base, perfil: 'minimo', perfil_rotulo: 'Estoque mínimo', perfil_sugerido: true, saldo: i.saldo, saldo_fonte: 'estimado',
      contado_em: i.ultima_contagem_em, ultima_entrada: dia(-4), a_caminho: '0.0000', previsto_para: null, consumo_diario: null, consumo_fonte: null, dura_dias: null, acaba_em: null,
      estoque_minimo: i.estoque_minimo, estoque_ideal: i.estoque_ideal ?? null, proxima_entrega: null, entrega_seguinte: null, quantidade: null, embalagens: null, custo_estimado: null,
      fornecedor_id: null, fornecedor: null, ultimo_preco: null, nota_aguardando_conferencia: 0, ja_solicitado: false, alertas: [], faltam: [], observacoes: [], ...x,
    };
  };
  const pedido = new Set(pedidosDemo.filter((p) => p.status !== 'cancelado').flatMap((p) => p.itens.map((i) => i.insumo_id)));
  const comprar = [
    item('Leite integral', { perfil: 'frequente', saldo: '9000.0000', consumo_diario: '6000.0000', consumo_fonte: 'contagens', dura_dias: 1, acaba_em: dia(1), proxima_entrega: dia(2), entrega_seguinte: dia(6), quantidade: semana ? '60000.0000' : '36000.0000', embalagens: semana ? '5 × caixa (12 L)' : '3 × caixa (12 L)', custo_estimado: semana ? '354.00' : '212.40', fornecedor_id: LATICINIOS, fornecedor: 'Laticínios Serra Azul',
      alertas: [{ tipo: 'falta', rotulo: 'Risco de falta', tom: 'perigo', motivo: 'Estoque de 9 L cobre cerca de 1 dia (6 L por dia). Pedindo hoje, chega em 2 dias.' }] }),
    item('Cream cheese', { perfil: 'refrigerado', saldo: '1500.0000', saldo_fonte: 'contagem', quantidade: '2500.0000', custo_estimado: '96.25', fornecedor_id: LATICINIOS, fornecedor: 'Laticínios Serra Azul',
      alertas: [{ tipo: 'repor', rotulo: 'Repor', tom: 'atencao', motivo: '1,5 kg em estoque, abaixo do mínimo de 2 kg. Ainda não há consumo medido.' }] }),
    item('Morango', { perfil: 'frequente', saldo: '1200.0000', saldo_fonte: 'contagem', quantidade: '2000.0000',
      alertas: [{ tipo: 'repor', rotulo: 'Repor', tom: 'atencao', motivo: '1,2 kg em estoque, abaixo do mínimo de 1,5 kg. Ainda não há consumo medido.' }] }),
  ].filter((i) => !pedido.has(i.insumo_id));
  const outros = [item('Manteiga sem sal', { alertas: [{ tipo: 'preco', rotulo: 'Preço subiu', tom: 'atencao', motivo: 'A última compra (Laticínios Serra Azul) saiu 18% acima da mediana das 3 anteriores.' }] })];
  const grupos = new Map<string, ItemReposicao[]>();
  for (const i of comprar) grupos.set(i.fornecedor ?? '', [...(grupos.get(i.fornecedor ?? '') ?? []), i]);
  return {
    dia: hojeFortaleza(), cobrir_dias: semana ? 7 : 0, disponivel: true, alertas: [...comprar, ...outros], comprar,
    produzir: [item('Creme de cream cheese (preparo)', { saldo: '400.0000', saldo_fonte: 'contagem', quantidade: '1600.0000', alertas: [{ tipo: 'repor', rotulo: 'Repor', tom: 'atencao', motivo: '400 g em estoque, abaixo do mínimo de 2 kg.' }] })],
    por_fornecedor: [...grupos].map(([nome, l]) => {
      const custos = l.filter((i) => i.custo_estimado !== null);
      return { fornecedor_id: l[0].fornecedor_id, fornecedor: nome || null, itens: l.length, insumos: l.map((i) => i.insumo_id), custo_estimado: custos.length ? d2(custos.reduce((s, i) => s + Number(i.custo_estimado), 0)) : null, sem_preco: l.length - custos.length, texto: l.map((i) => `• ${i.insumo}: ${i.embalagens ?? `${Number(i.quantidade)} ${i.unidade_base}`}`).join('\n') };
    }),
    ja_solicitado: [],
    avisos_da_equipe: [{ dia: dia(-1), checklist: 'Checklist da tarde', tarefa: 'Conferir produtos em falta', aviso: 'Papel toalha e água com gás', produtos: [{ produto: 'Papel toalha' }, { produto: 'Água com gás' }] }],
    pendencias: [
      { codigo: 'contagem', texto: 'Contar o estoque (nunca contado ou contagem antiga)', total: 2, insumos: ['Canela em pó', 'Pistache sem casca'] },
      { codigo: 'prazo', texto: 'Informar o prazo ou os dias de entrega do fornecedor', total: 2, insumos: ['Cream cheese', 'Morango'] },
    ],
    resumo: { insumos: insumos.length - 1, avaliados: 1, comprar: comprar.length, risco_de_falta: comprar.filter((i) => i.alertas[0].tipo === 'falta').length, custo_estimado: d2(comprar.reduce((s, i) => s + Number(i.custo_estimado ?? 0), 0)) },
    cobertura_fichas: '0.16', premissas: ['Saldo estimado = última contagem + entradas conferidas − consumo médio dos dias desde então.', 'Dia da semana pesa pelo movimento das vendas das últimas 8 semanas.'],
    aviso: 'Recomendação para revisão: nenhum pedido é feito, nada é enviado a fornecedor e nada é pago.', pedidos: pedidosDemo.map(pedidoSaida),
  };
}

/** Sem acento e sem caixa (textos.normalizar). */
const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Textos de nota já confirmados (aliases) → insumo: o combobox acha "LEITE UHT" em Leite integral. */
const ALIASES: [string, string][] = [['leite uht integral cx 12x1l', 'Leite integral'], ['manteiga s/sal tablete 500g', 'Manteiga sem sal'], ['ovos brancos grandes bdj 30', 'Ovos']];
/** Parecidos por palavras (correspondencia.semelhantes, simplificado): mesma unidade-base, ativos, sem o próprio nome. */
function parecidos(nome: string, base: UnidadeBase | null) {
  const palavras = normalizar(nome).split(' ').filter((p) => p.length > 3);
  return insumos
    .filter((i) => i.ativo && (!base || i.unidade_base === base) && normalizar(i.nome) !== normalizar(nome))
    .map((i) => ({ i, n: palavras.filter((p) => normalizar(i.nome).includes(p)).length }))
    .filter((x) => x.n > 0)
    .map((x) => ({ i: x.i, score: Math.min(99, 60 + x.n * 20) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
function conferirIdeal(minimo: string | null | undefined, ideal: string | null | undefined) {
  if (ideal == null || minimo == null) return;
  if (Number(ideal) < Number(minimo)) throw new ErroDemo(422, 'ideal_abaixo_do_minimo', 'O estoque ideal não pode ficar abaixo do mínimo.');
}
function acharInsumo(id: string) {
  const i = insumos.find((x) => x.id === id);
  if (!i) throw new ErroDemo(404, 'nao_encontrado', 'Insumo não encontrado.');
  return i;
}
function criarInsumoDemo(e: { nome: string; unidade_base: UnidadeBase; categoria?: string | null; tipo?: 'comprado' | 'preparo'; controle_preparo?: 'explodir' | 'lote' | null; estoque_minimo?: string | null; estoque_ideal?: string | null }): InsumoDemo {
  const tipo = e.tipo ?? 'comprado';
  conferirIdeal(e.estoque_minimo, e.estoque_ideal);
  const novo: InsumoDemo = {
    id: uuid(), codigo: `INS-${String(insumos.length + 1).padStart(3, '0')}`, nome: e.nome.trim(), categoria: e.categoria?.trim() || null, unidade_base: e.unidade_base, tipo,
    controle_preparo: tipo === 'preparo' ? e.controle_preparo ?? 'explodir' : null, estoque_minimo: e.estoque_minimo ? d4(Number(e.estoque_minimo)) : null,
    estoque_ideal: e.estoque_ideal != null && e.estoque_ideal !== '' ? d4(Number(e.estoque_ideal)) : null, ativo: true, versao: 1,
    saldo: '0.0000', custo_medio: null, ultimo_custo_compra: null, ultima_compra_em: null, ultima_contagem_em: null, cobertura_dias: null, saldo_confiavel: false,
    motivo_nao_confiavel: 'sem_movimento', abaixo_minimo: false, prazo_reposicao_dias: null, movimentos: [], precos: [],
  };
  insumos.push(novo);
  return novo;
}
/** operacoes.ajustar_saldo: contagem/correção; a primeira vira "abertura" e pode trazer o custo (0028). */
function ajustarDemo(i: InsumoDemo, e: { quantidade: string; motivo: string; observacao?: string | null; custo_unitario?: string | null }) {
  if (!['contagem_fisica', 'erro_de_registro', 'outro'].includes(e.motivo)) throw new ErroDemo(422, 'regra_violada', 'Motivo: contagem_fisica, erro_de_registro ou outro.');
  const obs = String(e.observacao ?? '').trim();
  if (e.motivo === 'outro' && obs.length < 5) throw new ErroDemo(422, 'regra_violada', 'Explique o ajuste (pelo menos 5 caracteres).');
  const real = Number(e.quantidade);
  if (!(real >= 0)) throw new ErroDemo(422, 'regra_violada', 'A quantidade real não pode ser negativa.');
  const anterior = Number(i.saldo);
  const abertura = !i.ultima_contagem_em;
  const custo = e.custo_unitario != null && e.custo_unitario !== '' ? Number(e.custo_unitario) : null;
  if (custo !== null) {
    if (!abertura) throw new ErroDemo(409, 'custo_so_na_abertura', 'Custo só na primeira contagem do insumo.');
    if (i.custo_medio !== null) throw new ErroDemo(409, 'custo_ja_conhecido', 'O insumo já tem custo médio de compras.');
    if (!(real > anterior)) throw new ErroDemo(409, 'custo_sem_entrada', 'Custo só com entrada (quantidade maior que a registrada).');
  }
  const texto = custo !== null ? 'abertura · custo informado' : `${abertura ? 'abertura: ' : ''}${obs ? `${e.motivo}: ${obs}` : e.motivo}`;
  const m = real !== anterior ? movimentar(i, 'ajuste_inventario', real - anterior, custo, texto) : null;
  if (custo !== null) i.custo_medio = d6(custo);
  i.ultima_contagem_em = new Date().toISOString();
  if (['nunca_contado', 'ficou_negativo', 'sem_movimento'].includes(i.motivo_nao_confiavel ?? '')) i.motivo_nao_confiavel = 'baixa_desligada';
  return {
    insumo_id: i.id, saldo_anterior: d4(anterior), saldo_novo: d4(real), diferenca: d4(real - anterior), motivo: m?.motivo ?? texto,
    movimento: m, registrado_por: GERENTE_DEMO, registrado_por_nome: NOME_GERENTE_DEMO, ocorreu_em: m?.ocorreu_em ?? new Date().toISOString(),
  };
}
function movimentar(i: InsumoDemo, tipo: TipoMovimento, qtd: number, custo: number | null, motivo: string | null): MovimentoEstoque {
  const saldo = Number(i.saldo) + qtd;
  let medio = i.custo_medio === null ? null : Number(i.custo_medio);
  if (qtd > 0 && custo !== null && tipo === 'entrada_compra') {
    const anterior = Math.max(0, Number(i.saldo));
    medio = medio === null || anterior <= 0 ? custo : (anterior * medio + qtd * custo) / (anterior + qtd);
    i.precos.push({ ocorreu_em: new Date().toISOString(), custo_unitario: d6(custo), quantidade: d4(qtd), compra_item_id: null });
    i.ultima_compra_em = new Date().toISOString();
    i.ultimo_custo_compra = d6(custo);
  }
  const unit = custo ?? medio;
  const m = mov({ tipo, quantidade: d4(qtd), custo_unitario: unit === null ? null : d6(unit), valor: unit === null ? null : d2(qtd * unit), saldo_apos: d4(saldo), custo_medio_apos: medio === null ? null : d6(medio), ocorreu_em: new Date().toISOString(), dia: hojeFortaleza(), motivo });
  i.movimentos.unshift(m);
  i.saldo = d4(saldo);
  i.custo_medio = medio === null ? null : d6(medio);
  if (i.motivo_nao_confiavel === 'sem_movimento') i.motivo_nao_confiavel = 'nunca_contado';
  if (saldo < 0) {
    i.saldo_confiavel = false;
    i.motivo_nao_confiavel = 'ficou_negativo';
  }
  return m;
}

// Compras ---------------------------------------------------------------------------------------------------------------

const ETAPAS: EtapaCompra[] = ['recebida', 'processando', 'itens_extraidos', 'associacoes_sugeridas', 'aguardando_conferencia'];
const DETALHE: Partial<Record<EtapaCompra, string>> = { recebida: 'Documento recebido', processando: 'lendo o documento', itens_extraidos: '3 itens lidos', associacoes_sugeridas: 'associando aos insumos' };

interface CompraDemo extends CompraDetalhe {
  arquivo_mime: string | null;
  /** Valor do pagamento no Financeiro que a compra confere (despesa_origem_id): os produtos têm de somá-lo. */
  valor_pagamento?: number;
  /** Avança uma etapa a cada consulta enquanto lê (o backend lê em segundo plano). */
  leitura?: { proximos: ItemCompra[]; fonte: CompraDetalhe['fonte_leitura']; fornecedor: string };
}

function item(ordem: number, descricao: string, quantidade: number, unidade: string, valor: number, sug: { nome?: string; confianca?: 'alta' | 'media' | 'baixa' | 'nenhuma'; fator?: number; motivo?: string } = {}, alertas: string[] = []): ItemCompra {
  const ins = sug.nome ? insumoPorNome(sug.nome) : null;
  const fator = sug.fator ?? null;
  const qb = fator !== null ? quantidade * fator : null;
  const confianca = sug.confianca ?? (ins ? 'alta' : 'nenhuma');
  const situacao: ItemCompra['situacao'] = ins && confianca === 'alta' && !alertas.length && fator !== null ? 'sugerido' : 'pendente';
  return {
    id: uuid(), ordem, versao: 1, descricao, codigo_produto: null, gtin: null, quantidade: d4(quantidade), unidade, valor_unitario: d2(valor / quantidade), valor_bruto: d2(valor), desconto: '0.00', encargos: '0.00', valor_liquido: d2(valor), situacao, categoria_despesa: null,
    // O backend sempre manda a `sugestao`; sem insumo, os campos vêm nulos.
    sugestao: { insumo_id: ins?.id ?? null, insumo: ins?.nome ?? null, unidade_base: ins?.unidade_base ?? null, confianca, motivo: ins ? sug.motivo ?? (confianca === 'alta' ? 'mesmo_produto_da_ultima_compra' : 'nome_parecido (0.71)') : null, fator: fator === null ? null : d4(fator), quantidade_base: qb === null ? null : d4(qb), custo_unitario_base: qb ? d6(valor / qb) : null },
    alertas,
  };
}

const DESPESA_JULIA_LATICINIOS = 'f1000000-0000-4000-8000-000000000101';
const DESPESA_JULIA_HORTI = 'f1000000-0000-4000-8000-000000000102';
const DESPESA_JULIA_PADARIA = 'f1000000-0000-4000-8000-000000000104';

function compraBase(p: Partial<CompraDemo> & Pick<CompraDemo, 'id' | 'etapa' | 'origem' | 'fonte_leitura'>): CompraDemo {
  return {
    etapa_painel: p.etapa, etapa_detalhe: null, erro_codigo: null, etapas: [{ etapa: 'recebida', em: agoraMenos(180) }], arquivo_id: null, arquivo_mime: null,
    fornecedor: null, fornecedor_lido: { documento: null, nome: null }, modelo: null, chave_acesso: null, numero: null, serie: null, emitida_em: null, totais: { produtos: null, desconto: '0.00', frete: '0.00', outros: '0.00', total: null },
    conferencia: { ok: true, problemas: [] }, duplicatas: [], observacoes: [], divergencia_aceita: null, itens: [], despesa: { despesa_id: null, candidatas: [] },
    despesa_origem_id: null, aviso: null, pendencias: [], pode_confirmar: false, versao: 1, confirmada_em: null, cancelada_em: null, cancelada_motivo: null, criado_em: agoraMenos(180),
    ...p,
  } as CompraDemo;
}

const compras: CompraDemo[] = [];
function montarCompras() {
  if (compras.length) return;
  const hoje = hojeFortaleza();
  // 1. XML pronto para confirmar, com o Pix da Júlia como candidata forte
  const xmlItens = [
    item(1, 'LEITE UHT INTEGRAL CX 12X1L', 3, 'CX', 239.0, { nome: 'Leite integral', fator: 12000 }),
    item(2, 'MANTEIGA S/SAL TABLETE 500G', 4, 'UN', 82.4, { nome: 'Manteiga sem sal', fator: 500 }),
    item(3, 'CREAM CHEESE BISNAGA 1,2KG', 1, 'UN', 16.8, { nome: 'Cream cheese', fator: 1200 }),
  ];
  compras.push(compraBase({
    id: 'e2000000-0000-4000-8000-000000000001', etapa: 'aguardando_conferencia', etapa_painel: 'pronta', origem: 'painel', fonte_leitura: 'xml', arquivo_id: 'demo-doc-1', arquivo_mime: 'application/xml', modelo: '55',
    fornecedor: { id: 'e4000000-0000-4000-8000-000000000001', nome: 'Laticínios Serra Azul Ltda', documento: '12.345.678/0001-90' }, fornecedor_lido: { documento: '12345678000190', nome: 'LATICINIOS SERRA AZUL LTDA' },
    numero: '18452', serie: '1', emitida_em: instante(dia(-1, hoje), '09:12'), totais: { produtos: '338.20', desconto: '0.00', frete: '0.00', outros: '0.00', total: '338.20' },
    duplicatas: [{ numero: '001', vencimento: dia(14, hoje), valor: '338.20' }], itens: xmlItens,
    despesa: { despesa_id: null, candidatas: [{ despesa_id: DESPESA_JULIA_LATICINIOS, descricao: 'Pix Laticínios Serra Azul', valor: '338.20', competencia: dia(-1, hoje), origem: 'julia', paga: true, forca: 'forte' }] },
    pode_confirmar: true, versao: 4, criado_em: agoraMenos(60 * 20),
    etapas: ['recebida', 'processando', 'itens_extraidos', 'associacoes_sugeridas', 'aguardando_conferencia'].map((e, k) => ({ etapa: e, em: agoraMenos(60 * 20 - k) })),
  }));
  // 2. Foto de NFC-e lida por IA: um item de confiança média com preço fora do padrão e um sem insumo
  compras.push(compraBase({
    id: 'e2000000-0000-4000-8000-000000000002', etapa: 'aguardando_conferencia', origem: 'julia', fonte_leitura: 'foto_ia', arquivo_id: 'demo-doc-2', arquivo_mime: 'image/svg+xml',
    fornecedor: { id: 'e4000000-0000-4000-8000-000000000002', nome: 'Mercadinho São Luiz', documento: '98.765.432/0001-10' }, fornecedor_lido: { documento: '98765432000110', nome: 'MERCADINHO SAO LUIZ' }, numero: '7731', emitida_em: instante(hoje, '07:40'),
    totais: { produtos: '214.70', desconto: '0.00', frete: '0.00', outros: '0.00', total: '214.70' },
    itens: [
      item(1, 'OVOS BRANCOS GRANDES BDJ 30', 2, 'BDJ', 46.0, { nome: 'Ovos', fator: 30 }),
      item(2, 'MORANGO BANDEJA', 4, 'UN', 39.6, { nome: 'Morango', confianca: 'media', fator: 250 }, ['preco_fora_do_padrao']),
      item(3, 'CHOC 70% CACAU 1KG', 1, 'UN', 89.9, { nome: 'Chocolate 70%', fator: 1000 }),
      item(4, 'DETERGENTE NEUTRO 500ML', 3, 'UN', 39.2, {}),
    ],
    observacoes: ['sem_qr'], pendencias: ['item_2_sem_insumo', 'item_4_sem_insumo'], versao: 2, criado_em: agoraMenos(95),
    etapas: ['recebida', 'processando', 'itens_extraidos', 'associacoes_sugeridas', 'aguardando_conferencia'].map((e, k) => ({ etapa: e, em: agoraMenos(95 - k) })),
  }));
  // 3. Só o comprovante do Pix (Júlia): sem produtos
  compras.push(compraBase({
    id: 'e2000000-0000-4000-8000-000000000003', etapa: 'aguardando_conferencia', origem: 'julia', fonte_leitura: 'comprovante', arquivo_id: 'demo-doc-3', arquivo_mime: 'image/svg+xml',
    fornecedor: { id: 'e4000000-0000-4000-8000-000000000003', nome: 'Hortifruti Bom Preço', documento: null }, fornecedor_lido: { documento: null, nome: 'Hortifruti Bom Preço' }, emitida_em: instante(hoje, '06:55'),
    totais: { produtos: null, desconto: '0.00', frete: '0.00', outros: '0.00', total: '186.40' }, despesa_origem_id: DESPESA_JULIA_HORTI, valor_pagamento: 186.4, conferencia: { ok: false, motivo: 'sem_itens' },
    aviso: 'Só há o comprovante do pagamento: informe os produtos e as quantidades (ou envie a nota). O documento já está aqui; não precisa mandar de novo.', pendencias: ['sem_itens'], versao: 1, criado_em: agoraMenos(140),
  }));
  // 4. Nota sendo lida agora (avança a cada consulta)
  compras.push(compraBase({
    id: 'e2000000-0000-4000-8000-000000000004', etapa: 'processando', origem: 'painel', fonte_leitura: null, etapa_detalhe: 'lendo o documento', arquivo_id: 'demo-doc-4', arquivo_mime: 'image/svg+xml', criado_em: agoraMenos(2),
    etapas: [{ etapa: 'recebida', em: agoraMenos(2) }, { etapa: 'processando', em: agoraMenos(1), detalhe: 'lendo o documento' }],
    leitura: { fonte: 'sefaz_qr', fornecedor: 'Empório Grão Fino', proximos: [item(1, 'CAFE GRAOS ESPECIAL 1KG', 3, 'PCT', 354.0, { nome: 'Café em grãos', fator: 1000 }), item(2, 'CANELA EM PO 500G', 1, 'PCT', 46.0, { nome: 'Canela em pó', fator: 500 }), item(3, 'PISTACHE SEM CASCA 1KG', 1, 'PCT', 219.0, { nome: 'Pistache sem casca', confianca: 'media' })] },
  }));
  // 5. Falhou: a nota já estava registrada
  compras.push(compraBase({
    id: 'e2000000-0000-4000-8000-000000000005', etapa: 'falhou', origem: 'julia', fonte_leitura: 'xml', erro_codigo: 'nota_ja_registrada', etapa_detalhe: 'Esta nota (Laticínios Serra Azul nº 18452) já foi registrada.', arquivo_id: 'demo-doc-5', arquivo_mime: 'application/xml',
    fornecedor: { id: 'e4000000-0000-4000-8000-000000000001', nome: 'Laticínios Serra Azul Ltda', documento: '12.345.678/0001-90' }, numero: '18452', totais: { produtos: '338.20', desconto: '0.00', frete: '0.00', outros: '0.00', total: '338.20' }, criado_em: agoraMenos(60 * 8),
  }));
  // 6. Já confirmada
  compras.push(compraBase({
    id: 'e2000000-0000-4000-8000-000000000006', etapa: 'confirmada', origem: 'painel', fonte_leitura: 'xml', arquivo_id: 'demo-doc-6', arquivo_mime: 'application/xml',
    fornecedor: { id: 'e4000000-0000-4000-8000-000000000004', nome: 'Distribuidora Fortaleza de Alimentos', documento: '45.678.901/0001-22' }, fornecedor_lido: { documento: '45678901000122', nome: 'DISTRIBUIDORA FORTALEZA DE ALIMENTOS' }, numero: '99310', emitida_em: instante(dia(-3, hoje), '10:00'),
    totais: { produtos: '412.00', desconto: '12.00', frete: '0.00', outros: '0.00', total: '400.00' },
    itens: [item(1, 'FARINHA TRIGO T1 25KG', 1, 'SC', 128.0, { nome: 'Farinha de trigo', fator: 25000 }), item(2, 'ACUCAR REFINADO 5KG', 4, 'PCT', 120.0, { nome: 'Açúcar refinado', fator: 5000 }), item(3, 'MUCARELA PECA KG', 4, 'KG', 152.0, { nome: 'Muçarela', fator: 1000 })].map((x) => ({ ...x, situacao: 'confirmado' as const })),
    despesa: { despesa_id: 'f1000000-0000-4000-8000-000000000103', candidatas: [] }, confirmada_em: agoraMenos(60 * 24 * 3), criado_em: agoraMenos(60 * 24 * 3 + 30), versao: 9,
  }));
  // 7 e 8 (B3). Pix de R$ 150,00 da padaria só com o comprovante, esperando conferência; e a nota da mesma padaria enviada
  // no painel com R$ 152,40: parecida (até 2%), mas não vinculável, e não pode virar "outra compra".
  compras.push(compraBase({
    id: 'e2000000-0000-4000-8000-000000000008', etapa: 'aguardando_conferencia', origem: 'julia', fonte_leitura: 'comprovante', arquivo_id: 'demo-doc-8', arquivo_mime: 'image/svg+xml',
    fornecedor: { id: 'e4000000-0000-4000-8000-000000000005', nome: 'Padaria Trigo de Ouro', documento: null }, fornecedor_lido: { documento: null, nome: 'Padaria Trigo de Ouro' }, emitida_em: instante(hoje, '07:05'),
    totais: { produtos: null, desconto: '0.00', frete: '0.00', outros: '0.00', total: '150.00' }, despesa_origem_id: DESPESA_JULIA_PADARIA, valor_pagamento: 150, conferencia: { ok: false, motivo: 'sem_itens' },
    aviso: 'Só há o comprovante do pagamento: informe os produtos e as quantidades (ou envie a nota). O documento já está aqui; não precisa mandar de novo.', pendencias: ['sem_itens'], versao: 1, criado_em: agoraMenos(120),
  }));
  compras.push(compraBase({
    id: 'e2000000-0000-4000-8000-000000000007', etapa: 'aguardando_conferencia', etapa_painel: 'pronta', origem: 'painel', fonte_leitura: 'foto_ia', arquivo_id: 'demo-doc-7', arquivo_mime: 'image/svg+xml',
    fornecedor: { id: 'e4000000-0000-4000-8000-000000000005', nome: 'Padaria Trigo de Ouro', documento: null }, fornecedor_lido: { documento: null, nome: 'PADARIA TRIGO DE OURO' }, numero: '5120', emitida_em: instante(hoje, '07:00'),
    totais: { produtos: '152.40', desconto: '0.00', frete: '0.00', outros: '0.00', total: '152.40' },
    itens: [item(1, 'PAO FERMENTACAO NATURAL', 24, 'UN', 152.4, { nome: 'Pão de fermentação natural', fator: 1 })],
    despesa: { despesa_id: null, candidatas: [{ despesa_id: DESPESA_JULIA_PADARIA, descricao: 'Pix Padaria Trigo de Ouro', valor: '150.00', competencia: hoje, origem: 'julia', paga: true, forca: 'fraca' }] },
    pode_confirmar: true, versao: 2, criado_em: agoraMenos(100),
    etapas: ['recebida', 'processando', 'itens_extraidos', 'associacoes_sugeridas', 'aguardando_conferencia'].map((e, k) => ({ etapa: e, em: agoraMenos(100 - k) })),
  }));
  // Pendências reais desde o início (como compras.pendencias): sugestão da leitura também espera uma pessoa.
  compras.filter((c) => c.etapa === 'aguardando_conferencia' && c.itens.length).forEach(recalcular);
}

function recalcular(c: CompraDemo) {
  const pend: string[] = [];
  if (c.etapa !== 'aguardando_conferencia') pend.push(`etapa_${c.etapa}`);
  c.itens.forEach((i) => {
    if (i.situacao === 'pendente') pend.push(`item_${i.ordem}_sem_insumo`);
    // Backend e78d36a: sugestão automática não é confirmação — alguém confirma cada item.
    if (i.situacao === 'sugerido') pend.push(`item_${i.ordem}_sugestao_nao_confirmada`);
    i.aguarda_confirmacao = i.situacao === 'sugerido';
  });
  if (!c.itens.length) pend.push('sem_itens');
  if (c.itens.length && c.conferencia && !c.conferencia.ok && !c.divergencia_aceita) pend.push('conferencia_aritmetica');
  // Produtos × pagamento do Financeiro (compras.divergencia_financeira): fora do centavo, não confirma.
  c.financeiro = null;
  if (c.despesa_origem_id && c.valor_pagamento !== undefined && c.itens.length) {
    const total = c.itens.filter((i) => i.situacao !== 'ignorado').reduce((s, i) => s + Number(i.valor_liquido), 0);
    const diferenca = Math.round((total - c.valor_pagamento) * 100) / 100;
    c.financeiro = { despesa_id: c.despesa_origem_id, valor_financeiro: d2(c.valor_pagamento), total_itens: d2(total), diferenca: d2(diferenca), confere: Math.abs(diferenca) <= 0.01 };
    if (!c.financeiro.confere) pend.push('total_diverge_do_financeiro');
  }
  c.pendencias = pend;
  c.pode_confirmar = !pend.length;
  c.etapa_painel = c.etapa === 'aguardando_conferencia' && !pend.length ? 'pronta' : c.etapa;
  const soma = c.itens.reduce((s, i) => s + Number(i.valor_liquido), 0);
  if (c.itens.length) c.totais.produtos = d2(soma);
}

function avancar(c: CompraDemo) {
  if (!c.leitura) return;
  const i = ETAPAS.indexOf(c.etapa);
  const prox = ETAPAS[Math.min(i + 1, ETAPAS.length - 1)];
  c.etapa = prox;
  c.etapa_painel = prox;
  c.etapa_detalhe = DETALHE[prox] ?? null;
  c.etapas.push({ etapa: prox, em: new Date().toISOString(), ...(DETALHE[prox] ? { detalhe: DETALHE[prox] } : {}) });
  if (prox === 'itens_extraidos') c.etapa_detalhe = `${c.leitura.proximos.length} itens lidos`;
  if (prox === 'aguardando_conferencia') {
    c.itens = c.leitura.proximos;
    c.fonte_leitura = c.leitura.fonte;
    c.fornecedor = { id: uuid(), nome: c.leitura.fornecedor, documento: null };
    c.fornecedor_lido = { documento: null, nome: c.leitura.fornecedor.toUpperCase() };
    c.numero = String(30000 + Math.floor(Math.random() * 9999));
    c.emitida_em = new Date().toISOString();
    c.totais.total = d2(c.itens.reduce((s, x) => s + Number(x.valor_liquido), 0));
    c.leitura = undefined;
    c.versao++;
    recalcular(c);
  }
}

function acharCompra(id: string) {
  montarCompras();
  const c = compras.find((x) => x.id === id);
  if (!c) throw new ErroDemo(404, 'nao_encontrado', 'Compra não encontrada.');
  return c;
}
/** Candidatas como em compras.candidatas_de_despesa (B3): diferença (despesa − compra), vinculável só ao centavo e se o
 *  pagamento já tem uma compra viva esperando conferência. */
function candidatasDe(c: CompraDemo): CandidataDespesa[] {
  const total = Number(c.totais.total ?? 0);
  return c.despesa.candidatas.map((d) => {
    const diferenca = Math.round((Number(d.valor) - total) * 100) / 100;
    const aguarda = compras.some((o) => o.id !== c.id && o.despesa_origem_id === d.despesa_id && ETAPAS.includes(o.etapa));
    return { ...d, diferenca: d2(diferenca), vinculavel: Math.abs(diferenca) <= 0.01, aguarda_conferencia: aguarda };
  });
}
/** Detalhe (api_compras.detalhe): candidatas de despesa só aparecem em conferência. */
const saidaCompra = ({ leitura: _l, arquivo_mime: _m, valor_pagamento: _v, ...c }: CompraDemo): CompraDetalhe => {
  void _l; void _m; void _v;
  return { ...c, despesa: { ...c.despesa, candidatas: c.etapa === 'aguardando_conferencia' ? candidatasDe(c as CompraDemo) : [] } };
};
// Espelha COMPROVANTES_HISTORICO_ATE do backend (17/12/2026 00h em Fortaleza).
/** Como o backend (0088): Histórico = conferida, cancelada ou arquivada; o resto é Pendentes. */
const noHistorico = (c: CompraDemo) => c.etapa === 'confirmada' || c.etapa === 'cancelada' || !!c.arquivada_em;
const historicoFinanceiro = (c: CompraDemo) => c.etapa === 'aguardando_conferencia' && !c.itens.length && c.criado_em < '2026-12-17T03:00:00Z';

function listaCompra(c: CompraDemo) {
  return {
    id: c.id, etapa: c.etapa, etapa_painel: c.etapa_painel, fornecedor: c.fornecedor_lido.nome ?? c.fornecedor?.nome ?? null, numero: c.numero, emitida_em: c.emitida_em,
    valor_total: c.totais.total, itens: c.itens.length, pendentes: c.itens.filter((i) => i.situacao === 'pendente').length, fonte_leitura: c.fonte_leitura, origem: c.origem,
    criado_em: c.criado_em, sem_itens: !c.itens.length, arquivada_em: c.arquivada_em ?? null, arquivada_motivo: c.arquivada_motivo ?? null, historico_financeiro: historicoFinanceiro(c), despesa_origem_id: c.despesa_origem_id,
  };
}
function novaLeitura(origem: 'painel' | 'julia', arquivo?: { id: string | null; mime: string | null }): CompraDemo {
  const c = compraBase({
    id: uuid(), etapa: 'recebida', origem, fonte_leitura: null, etapa_detalhe: 'Documento recebido', arquivo_id: arquivo?.id ?? `demo-doc-${uuid()}`, arquivo_mime: arquivo?.mime ?? 'image/svg+xml', criado_em: new Date().toISOString(),
    etapas: [{ etapa: 'recebida', em: new Date().toISOString() }],
    leitura: { fonte: 'foto_ia', fornecedor: 'Padaria e Confeitaria Aurora', proximos: [item(1, 'PAO FERMENTACAO NATURAL', 10, 'UN', 65.0, { nome: 'Pão de fermentação natural', fator: 1 }), item(2, 'TOMATE ITALIANO KG', 3, 'KG', 26.7, { nome: 'Tomate italiano', confianca: 'media', fator: 1000 })] },
  });
  compras.unshift(c);
  return c;
}

/** Itens digitados (preenchimento manual / compra sem nota) com a sugestão de insumo pelo nome. */
function itensManuais(lista: { descricao: string; quantidade: string | number; unidade: string; valor_total: string | number; insumo_id?: string | null }[]): ItemCompra[] {
  if (!Array.isArray(lista) || !lista.length) throw new ErroDemo(422, 'regra_violada', 'Informe pelo menos um item.');
  return lista.map((x, k) => {
    const nome = String(x.descricao ?? '').trim();
    if (!nome) throw new ErroDemo(422, 'regra_violada', `Informe a descrição do item ${k + 1}.`);
    if (!(Number(x.quantidade) > 0)) throw new ErroDemo(422, 'regra_violada', `Quantidade inválida no item ${k + 1}.`);
    if (!(Number(x.valor_total) >= 0)) throw new ErroDemo(422, 'regra_violada', `Valor inválido no item ${k + 1}.`);
    const ins = x.insumo_id ? acharInsumo(x.insumo_id) : insumos.find((i) => i.tipo === 'comprado' && i.nome.toLowerCase().split(' ')[0] && nome.toLowerCase().includes(i.nome.toLowerCase().split(' ')[0]));
    const un = String(x.unidade ?? 'UN').toUpperCase();
    const fator = ins ? (un === 'KG' && ins.unidade_base === 'g' ? 1000 : un === 'L' && ins.unidade_base === 'ml' ? 1000 : un === 'G' || un === 'ML' ? 1 : un === 'UN' && ins.unidade_base === 'un' ? 1 : undefined) : undefined;
    const linha = item(k + 1, nome.toUpperCase(), Number(x.quantidade), un, Number(x.valor_total), ins ? { nome: ins.nome, confianca: fator ? 'alta' : 'media', fator, motivo: x.insumo_id ? 'confirmado_pela_equipe' : 'nome_parecido' } : {});
    // Insumo escolhido no seletor do painel: a linha nasce conferida pela pessoa (compras._associar_escolhidos); sem
    // conversão automática, fica pendente só da conversão. Sem escolha, é só uma sugestão pelo nome.
    if (x.insumo_id && fator) linha.situacao = 'confirmado';
    return linha;
  });
}
type PreenchimentoDemo = { emitida_em: string; valor_total: string; desconto?: string; fornecedor_nome?: string | null; itens: { descricao: string; quantidade: string; unidade: string; valor_total: string; insumo_id?: string | null }[] };
function preencher(c: CompraDemo, e: PreenchimentoDemo) {
  c.itens = itensManuais(e.itens);
  if (e.fornecedor_nome && !c.fornecedor) c.fornecedor = { id: uuid(), nome: e.fornecedor_nome, documento: null };
  if (e.emitida_em) c.emitida_em = instante(e.emitida_em);
  conferirTotais(c, Number(e.valor_total || c.totais.total), Number(e.desconto ?? 0));
  c.fonte_leitura = 'manual';
  c.aviso = null;
  c.versao++;
  recalcular(c);
  return saidaCompra(c);
}
/** Conferência aritmética da nota digitada: {ok, problemas: [{codigo, texto}]}. */
function conferirTotais(c: CompraDemo, total: number, desconto: number) {
  const soma = c.itens.reduce((s, i) => s + Number(i.valor_liquido), 0) - desconto;
  c.totais.desconto = d2(desconto);
  c.totais.total = d2(total);
  c.conferencia = Math.abs(soma - total) > 0.05 ? { ok: false, problemas: [{ codigo: 'soma_nao_fecha', texto: `A soma dos itens (R$ ${d2(soma)}) não fecha com o total (R$ ${d2(total)}).` }] } : { ok: true, problemas: [] };
}

// Cancelamentos (venda cancelada depois da baixa) ----------------------------------------------------------------------

const cancelamentos: CancelamentoEstoque[] = [
  { id: 'e5000000-0000-4000-8000-000000000001', venda_id: uuid(), dia: dia(-1), motivo: 'venda_cancelada', baixa_lancada: true, situacao: 'pendente', observacao: null, resolvido_por: null, resolvido_em: null, versao: 1, criado_em: agoraMenos(60 * 20), itens: [{ insumo_id: insumos[1].id, quantidade: '150.0000', custo_unitario: '0.005900' }, { insumo_id: insumos[0].id, quantidade: '18.0000', custo_unitario: '0.118000' }] },
  { id: 'e5000000-0000-4000-8000-000000000002', venda_id: uuid(), dia: dia(0), motivo: 'venda_corrigida', baixa_lancada: true, situacao: 'pendente', observacao: null, resolvido_por: null, resolvido_em: null, versao: 1, criado_em: agoraMenos(90), itens: [{ insumo_id: insumos[3].id, quantidade: '83.3333', custo_unitario: '0.005200' }, { insumo_id: insumos[2].id, quantidade: '20.8333', custo_unitario: '0.041200' }] },
  { id: 'e5000000-0000-4000-8000-000000000003', venda_id: uuid(), dia: dia(-4), motivo: 'venda_cancelada', baixa_lancada: false, situacao: 'nao_produzido', observacao: 'Cliente desistiu antes do preparo.', resolvido_por: 'usuario:gerente', resolvido_em: agoraMenos(60 * 24 * 4 - 30), versao: 2, criado_em: agoraMenos(60 * 24 * 4), itens: [{ insumo_id: insumos[12].id, quantidade: '25.0000', custo_unitario: null }] },
];

// Fichas técnicas -----------------------------------------------------------------------------------------------------

interface FichaDemo {
  incompleta?: boolean;
  versao: number;
  /** null = produção sem rendimento previsto (0098). */
  rendimento: number | null;
  itens: { insumo: string; quantidade: number; perda: number; opcional: boolean }[];
  versoes: FichaDetalhe['versoes'];
  observacao: string | null;
  vigente_de: string;
}
interface ProdutoDemo {
  eye_product_id: string;
  produto: string;
  grupo: string;
  preco: number;
  qtd: number;
  ficha: FichaDemo | null;
  /** Item do catálogo oficial ligado (0028); null = sem vínculo. */
  catalogo?: string | null;
  /** Está no cardápio da loja na Eyemobile (lido do /menus). */
  cardapio?: boolean;
}
/** Parte do catálogo oficial do site (chaves reais, as mesmas das fotos do cardápio). */
const CATALOGO_DEMO = [
  { catalogo_item_id: 'croissants.classico', nome: 'Croissant Clássico', tipo: 'produto', categoria: 'Croissants' },
  { catalogo_item_id: 'croissants.brie_e_geleia', nome: 'Croissant Brie e Geleia', tipo: 'produto', categoria: 'Croissants' },
  { catalogo_item_id: 'sanduiches.brie_blueberry', nome: 'Sanduíche Brie Blueberry', tipo: 'produto', categoria: 'Sanduíches' },
  { catalogo_item_id: 'sanduiches.ragu', nome: 'Sanduíche Ragù', tipo: 'produto', categoria: 'Sanduíches' },
  { catalogo_item_id: 'brunches.american_brunch', nome: 'American Brunch', tipo: 'produto', categoria: 'Brunches' },
];
/** Edições do cardápio comercial na demo (por chave). */
const cardapioDemo = new Map<string, Record<string, unknown>>();
const fd = (versao: number, rendimento: number | null, itens: [string, number, number?, boolean?][], observacao: string | null = null): FichaDemo => ({ versao, rendimento, itens: itens.map(([insumo, quantidade, perda = 0, opcional = false]) => ({ insumo, quantidade, perda, opcional })), versoes: [], observacao, vigente_de: '' });
const produtos: ProdutoDemo[] = [
  { eye_product_id: '4001', produto: 'Cappuccino', grupo: 'CAFÉS', preco: 14, qtd: 312, ficha: fd(2, 1, [['Café em grãos', 18], ['Leite integral', 150, 5], ['Canela em pó', 1, 0, true]]) },
  { eye_product_id: '4002', produto: 'Espresso', grupo: 'CAFÉS', preco: 8, qtd: 268, ficha: fd(1, 1, [['Café em grãos', 9]]) },
  { eye_product_id: '4003', produto: 'Latte de pistache', grupo: 'CAFÉS', preco: 19, qtd: 141, ficha: fd(1, 1, [['Café em grãos', 18], ['Leite integral', 200, 5], ['Pistache sem casca', 15]]) },
  { eye_product_id: '5001', produto: 'Cinnamon roll tradicional', grupo: 'ROLLS', preco: 18, qtd: 420, ficha: fd(3, 12, [['Farinha de trigo', 1000, 2], ['Manteiga sem sal', 250], ['Açúcar refinado', 200], ['Ovos', 3], ['Canela em pó', 25], ['Cream cheese', 300]], 'Massa da noite anterior') },
  { eye_product_id: '5002', produto: 'Roll de pistache', grupo: 'ROLLS', preco: 24, qtd: 198, ficha: fd(1, 12, [['Farinha de trigo', 1000, 2], ['Manteiga sem sal', 250], ['Pistache sem casca', 240], ['Cogumelo paris', 0.001]]) },
  { eye_product_id: '5003', produto: 'Roll de chocolate', grupo: 'ROLLS', preco: 22, qtd: 156, ficha: null },
  { eye_product_id: '6001', produto: 'Bruschetta caprese', grupo: 'SALGADOS', preco: 36, qtd: 74, ficha: fd(1, 1, [['Pão de fermentação natural', 0.25], ['Tomate italiano', 120, 10], ['Muçarela', 80]]) },
  { eye_product_id: '6002', produto: 'Sanduíche de brie', grupo: 'SALGADOS', preco: 42, qtd: 61, ficha: null },
  { eye_product_id: '7001', produto: 'Cheesecake de morango', grupo: 'DOCES', preco: 26, qtd: 88, ficha: null },
  { eye_product_id: '7002', produto: 'Brownie', grupo: 'DOCES', preco: 16, qtd: 133, ficha: fd(1, 16, [['Chocolate 70%', 400], ['Manteiga sem sal', 250], ['Açúcar refinado', 300], ['Ovos', 5], ['Farinha de trigo', 120]]) },
  // Novo no cardápio da loja, ainda sem venda: só aparece com incluir_sem_venda=true (0028).
  { eye_product_id: '7003', produto: 'Croissant clássico', grupo: 'CROISSANTS', preco: 14, qtd: 0, ficha: null, cardapio: true },
];
produtos.forEach((p) => {
  p.catalogo ??= null;
  p.cardapio ??= true;
});
/** As análises e o resumo contam só o que vendeu (como o backend: vendas do período). */
const vendidos = () => produtos.filter((p) => p.qtd > 0);
/** Fichas de preparo (alvo "preparo"), pelo id do insumo de tipo preparo. */
const fichasPreparo = new Map<string, FichaDemo>([[insumoPorNome('Creme de cream cheese (preparo)').id, fd(1, 1100, [['Cream cheese', 1000], ['Açúcar refinado', 120], ['Manteiga sem sal', 50]])]]);
const rende4 = (r: number | null) => (r === null ? null : d4(r));
/** Média real por receita dos lotes feitos (fichas.rendimentos). */
function realDemo(id: string): RendimentoReal | null {
  const l = producoesDemo.filter((p) => p.preparo_id === id && p.receitas && !p.estornada_em).map((p) => ({ q: Number(p.quantidade_produzida), r: Number(p.receitas) }));
  if (!l.length) return null;
  const por = l.map((x) => x.q / x.r);
  return { lotes: l.length, media: d4(l.reduce((s, x) => s + x.q, 0) / l.reduce((s, x) => s + x.r, 0)), menor: d4(Math.min(...por)), maior: d4(Math.max(...por)) };
}
function datarVersoes(f: FichaDemo) {
  f.versoes = Array.from({ length: f.versao }, (_, k) => ({ versao: f.versao - k, vigente_de: agoraMenos(60 * 24 * (20 + k * 25)), vigente_ate: k === 0 ? null : agoraMenos(60 * 24 * (20 + (k - 1) * 25)), rendimento: rende4(f.rendimento), criada_por: 'usuario:gerente' }));
  f.vigente_de = f.versoes[0].vigente_de;
}
produtos.forEach((p) => p.ficha && datarVersoes(p.ficha));
fichasPreparo.forEach(datarVersoes);

/** Custo da ficha a preço de hoje (fichas.custo_da_ficha): opcional não entra; sem custo → ids em `sem_custo`. */
function custoFicha(f: FichaDemo, real: number | null = null) {
  let total = 0;
  const sem: string[] = [];
  const itens = f.itens.map((x) => {
    const ins = insumoPorNome(x.insumo);
    const cu = ins.custo_medio === null ? null : Number(ins.custo_medio);
    const custo = cu === null ? null : (x.quantidade / (1 - x.perda / 100)) * cu;
    if (!x.opcional) {
      if (custo === null) sem.push(ins.id);
      else total += custo;
    }
    return { insumo_id: ins.id, insumo: ins.nome, unidade_base: ins.unidade_base, quantidade: d4(x.quantidade), perda_percentual: d2(x.perda), opcional: x.opcional, custo_unitario: cu === null ? null : d6(cu), custo: custo === null ? null : d2(custo) };
  });
  return { itens, sem, total, porcao: sem.length || !(f.rendimento ?? real) ? null : total / (f.rendimento ?? real)! };
}
function fichaSaida(alvo: 'produto' | 'preparo', id: string, f: FichaDemo): FichaSalva {
  const real = alvo === 'preparo' ? realDemo(id) : null;
  const c = custoFicha(f, real && Number(real.media));
  return { id: `f9000000-0000-4000-8000-${String(Number(id.replace(/\D/g, '').slice(-6)) * 10 + f.versao).padStart(12, '0')}`, alvo, eye_product_id: alvo === 'produto' ? id : null, preparo_id: alvo === 'preparo' ? id : null, versao: f.versao, rendimento: rende4(f.rendimento), rendimento_real: real, vigente_de: f.vigente_de, vigente_ate: null, origem: 'painel', observacao: f.observacao, custo_receita: d2(c.total), custo_porcao: c.porcao === null ? null : d6(c.porcao), insumos_sem_custo: c.sem, itens: c.itens, ...diagnosticoDemo(f), incompleta: !!f.incompleta };
}

const SETOR_DEMO: Record<string, Setor> = { 'CAFÉS': 'bar', ROLLS: 'confeitaria', DOCES: 'confeitaria', SALGADOS: 'cozinha', CROISSANTS: 'cozinha' };
/** Situação (fichas.diagnostico): produção sem receita antes de ingrediente sem custo. */
function diagnosticoDemo(f: FichaDemo | null): { situacao: SituacaoFicha; pendencias: PendenciaFicha[] } {
  if (!f) return { situacao: 'sem_ficha', pendencias: [] };
  const pendencias: PendenciaFicha[] = [];
  for (const x of f.itens.filter((y) => !y.opcional)) {
    const i = insumoPorNome(x.insumo);
    if (i.tipo === 'preparo' && !fichasPreparo.has(i.id)) pendencias.push({ tipo: 'producao_sem_receita', insumo_id: i.id, nome: i.nome });
    else if (i.custo_medio === null) pendencias.push({ tipo: 'sem_custo', insumo_id: i.id, nome: i.nome });
  }
  return { situacao: f.incompleta ? 'incompleta' : pendencias.some((p) => p.tipo === 'producao_sem_receita') ? 'producao_sem_receita' : pendencias.length ? 'sem_custo' : 'completa', pendencias };
}
const usosDemo = (i: InsumoDemo): UsoDoInsumo[] => [
  ...produtos.filter((p) => p.ficha?.itens.some((x) => x.insumo === i.nome)).map((p) => ({ alvo: 'produto' as const, eye_product_id: p.eye_product_id, preparo_id: null, nome: p.produto, quantidade: d4(p.ficha!.itens.find((x) => x.insumo === i.nome)!.quantidade), via: null })),
  ...[...fichasPreparo].filter(([, f]) => f.itens.some((x) => x.insumo === i.nome)).map(([id, f]) => ({ alvo: 'preparo' as const, eye_product_id: null, preparo_id: id, nome: acharInsumo(id).nome, quantidade: d4(f.itens.find((x) => x.insumo === i.nome)!.quantidade), via: null })),
];
const custosDemo = new Map<string, CustoHistorico[]>();
const producoesDemo: (ProducaoFeita & { preparo_id: string })[] = [];

function fichaLista(p: ProdutoDemo, dias = 30): FichaLista {
  const c = p.ficha ? custoFicha(p.ficha) : null;
  const qtd = Math.round((p.qtd * dias) / 30);
  return {
    eye_product_id: p.eye_product_id, produto: p.produto, grupo: p.grupo, preco_pdv: d2(p.preco), receita_periodo: d2(p.preco * qtd), quantidade_periodo: d4(qtd),
    // 0028
    preco_cardapio_pdv: p.cardapio ? d2(p.preco) : null, ultimo_preco_vendido: qtd > 0 ? d2(p.preco) : null, vendido_no_periodo: qtd > 0, no_cardapio_pdv: !!p.cardapio,
    setor: SETOR_DEMO[p.grupo] ?? null, tem_receita: true, ...diagnosticoDemo(p.ficha),
    disponivel_pdv: p.cardapio ? true : null, ativo_pdv: true, origem_cadastro: qtd > 0 ? 'venda' : 'cardapio', catalogo_item_id: p.catalogo ?? null,
    ficha: p.ficha && c ? { versao: p.ficha.versao, custo_porcao_hoje: c.porcao === null ? null : d6(c.porcao), margem_hoje_pct: c.porcao === null ? null : ((1 - c.porcao / p.preco) * 100).toFixed(1), custo_incompleto: c.sem.length > 0 } : null,
  };
}
function acharFicha(alvo: string, id: string): { f: FichaDemo | null; definir: (f: FichaDemo) => void } {
  if (alvo === 'preparo') {
    const ins = acharInsumo(id);
    if (ins.tipo !== 'preparo') throw new ErroDemo(422, 'insumo_nao_e_preparo', 'Este insumo não é um preparo.');
    return { f: fichasPreparo.get(id) ?? null, definir: (f) => fichasPreparo.set(id, f) };
  }
  const p = produtos.find((x) => x.eye_product_id === id);
  if (!p) throw new ErroDemo(404, 'nao_encontrado', 'Produto não encontrado.');
  return { f: p.ficha, definir: (f) => (p.ficha = f) };
}

// Contagem --------------------------------------------------------------------------------------------------------------

interface InventarioDemo extends Inventario {
  aberto_por: string;
}
const inventarios: InventarioDemo[] = [];
// Uma contagem antiga já fechada, para o histórico.
(() => {
  const alvo = insumos.slice(0, 5);
  inventarios.push({
    id: 'e6000000-0000-4000-8000-000000000001', escopo: 'sugerido', status: 'fechado', aberto_por: GERENTE_DEMO, aberto_em: agoraMenos(60 * 24 * 12 + 40), fechado_em: agoraMenos(60 * 24 * 12), versao: 2,
    itens: alvo.map((i, k) => {
      const sistema = Number(i.saldo) + (k % 2 ? 120 : -60);
      return { insumo_id: i.id, insumo: i.nome, unidade_base: i.unidade_base, quantidade_contada: i.saldo, quantidade_sistema: d4(sistema), diferenca: d4(Number(i.saldo) - sistema), valor_diferenca: i.custo_medio ? d2((Number(i.saldo) - sistema) * Number(i.custo_medio)) : null, contado_em: agoraMenos(60 * 24 * 12 + 10) };
    }),
  });
})();
const areasDemo = (i: InsumoDemo): ('bar' | 'cozinha')[] => (i.categoria === 'Cafeteria' ? ['bar'] : i.categoria === 'Laticínios' ? ['bar', 'cozinha'] : ['cozinha']);
function acharInventario(id: string) {
  const i = inventarios.find((x) => x.id === id);
  if (!i) throw new ErroDemo(404, 'nao_encontrado', 'Contagem não encontrada.');
  return i;
}
const saidaInventario = ({ aberto_por: _a, ...i }: InventarioDemo): Inventario => {
  void _a;
  return i;
};
/** operacoes.sugestao: negativos, nunca contados e os mais usados (só comprados ativos). */
function sugestaoContagem() {
  const curvaA = ['Café em grãos', 'Leite integral', 'Manteiga sem sal', 'Pistache sem casca', 'Chocolate 70%'];
  const peso = (i: InsumoDemo) => [Number(i.saldo) < 0 ? 0 : 1, i.ultima_contagem_em ? 1 : 0, curvaA.includes(i.nome) ? 0 : 1];
  return insumos
    .filter((i) => i.ativo && i.tipo === 'comprado')
    .sort((a, b) => String(peso(a)).localeCompare(String(peso(b))))
    .slice(0, 12)
    .map((i) => ({ insumo_id: i.id, insumo: i.nome, unidade_base: i.unidade_base, motivo: Number(i.saldo) < 0 ? ('negativo' as const) : !i.ultima_contagem_em ? ('nunca_contado' as const) : ('curva_a' as const), ultima_contagem_em: i.ultima_contagem_em, saldo_sistema: i.saldo }));
}

// Visão Geral -----------------------------------------------------------------------------------------------------------

export function blocoEstoqueVisaoDemo() {
  montarCompras();
  const fichas = vendidos().map((p) => fichaLista(p));
  const receita = fichas.reduce((s, f) => s + Number(f.receita_periodo), 0);
  const coberta = fichas.filter((f) => f.ficha).reduce((s, f) => s + Number(f.receita_periodo), 0);
  return {
    abaixo_minimo: insumos.filter((i) => i.estoque_minimo !== null && Number(i.saldo) < Number(i.estoque_minimo)).length,
    compras_em_conferencia: compras.filter((c) => c.etapa === 'aguardando_conferencia').length,
    produtos_sem_ficha: fichas.filter((f) => !f.ficha).length,
    cobertura_fichas_30d: (coberta / receita).toFixed(4),
  };
}

// Rotas -----------------------------------------------------------------------------------------------------------------

const U = '([0-9a-f-]{36})';
const pagina = <T,>(l: T[], query: URLSearchParams, padrao = 50) => {
  const lim = Number(query.get('limite') ?? padrao);
  const desl = Number(query.get('deslocamento') ?? 0);
  return { total: l.length, itens: l.slice(desl, desl + lim) };
};

// Estoque inteiro: Gerente e Proprietário (estoque.visualizar/conferir/editar na matriz do backend).
// Estoque no tablet (0088): sem custo nem saldo; a mesma chave não grava duas vezes. Na demonstração o ragù é o preparo.
const CREME = insumos[insumos.length - 1];
const operacaoHoje: EstoqueOperacao['hoje'] = [];
const EQUIPE_TABLET = ['Alice (demo)', 'Bento (demo)'];
const RECEITA_TABLET: EstoqueOperacao['receitas'][string] = { origem: 'receita', rendimento: '1000.0000', itens: [{ insumo_id: insumos[7].id, quantidade: '800.0000' }, { insumo_id: insumos[4].id, quantidade: '200.0000' }] };
const registrarHoje = (tipo: 'producao' | 'perda' | 'contagem', nome: string, i: InsumoDemo | null, quantidade: string | null, responsavel: string) =>
  operacaoHoje.unshift({ tipo, nome, unidade_base: i?.unidade_base ?? null, quantidade, responsavel, em: new Date().toISOString() });

export const ROTAS_ESTOQUE: Rota[] = [
  ['GET', /^estoque\/operacao$/, TODOS, (): EstoqueOperacao => ({
    insumos: insumos.filter((i) => i.ativo).map((i) => ({ id: i.id, nome: i.nome, unidade_base: i.unidade_base, tipo: i === CREME ? 'preparo' : i.tipo, controle_preparo: i === CREME ? 'lote' : i.controle_preparo, categoria: i.categoria, areas: areasDemo(i) })),
    receitas: { [CREME.id]: RECEITA_TABLET, ...Object.fromEntries([...fichasPreparo].filter(([id]) => id !== CREME.id).map(([id, f]) => [id, { origem: 'receita' as const, rendimento: rende4(f.rendimento), rendimento_real: realDemo(id), itens: f.itens.map((x) => ({ insumo_id: insumoPorNome(x.insumo).id, quantidade: d4(x.quantidade) })) }])) },
    equipe: EQUIPE_TABLET,
    hoje: operacaoHoje,
  })],
  ['POST', /^estoque\/operacao\/producoes$/, TODOS, async ({ corpo }) => {
    const p = await corpo<{ preparo_id: string; receitas?: string; rendeu: string; ingredientes: { insumo_id: string; quantidade: string }[]; responsavel: string; ciente_repetida?: boolean }>();
    if (!p.ciente_repetida && operacaoHoje.some((h) => h.tipo === 'producao' && h.quantidade === p.rendeu)) throw new ErroDemo(409, 'producao_repetida', 'Uma produção igual acabou de ser registrada.');
    for (const x of p.ingredientes) movimentar(acharInsumo(x.insumo_id), 'producao_saida', -Number(x.quantidade), null, null);
    const feito = acharInsumo(p.preparo_id);
    const prevista = feito === CREME ? Number(RECEITA_TABLET.rendimento) : fichasPreparo.get(feito.id)?.rendimento ?? null;
    movimentar(feito, 'producao_entrada', Number(p.rendeu), null, null);
    const esperado = p.receitas && prevista ? Number(p.receitas) * prevista : null;
    const dif = esperado === null ? null : Number(p.rendeu) - esperado;
    producoesDemo.unshift({ preparo_id: feito.id, id: uuid(), receitas: p.receitas ?? null, rendimento_esperado: esperado === null ? null : d4(esperado), quantidade_produzida: d4(Number(p.rendeu)), divergencia: dif === null ? null : d4(dif), divergencia_pct: dif === null ? null : ((dif / esperado!) * 100).toFixed(1), custo_total: null, custo_unitario: null, responsavel: p.responsavel, produzido_em: new Date().toISOString(), estornada_em: null });
    registrarHoje('producao', feito.nome, feito, p.rendeu, p.responsavel);
    return resposta(201, { id: uuid() });
  }],
  ['POST', /^estoque\/operacao\/perdas$/, TODOS, async ({ corpo }) => {
    const p = await corpo<{ insumo_id: string; quantidade: string; motivo: string; responsavel: string }>();
    const i = acharInsumo(p.insumo_id);
    const m = movimentar(i, 'perda', -Number(p.quantidade), null, p.motivo);
    registrarHoje('perda', i.nome, i, p.quantidade, p.responsavel);
    return resposta(201, { id: m.id });
  }],
  ['POST', /^estoque\/operacao\/contagens$/, TODOS, async ({ corpo }) => {
    const p = await corpo<{ itens: { insumo_id: string; quantidade: string }[]; responsavel: string }>();
    for (const x of p.itens) {
      const i = acharInsumo(x.insumo_id);
      const dif = Number(x.quantidade) - Number(i.saldo);
      if (dif) movimentar(i, 'ajuste_inventario', dif, null, 'contagem');
      i.ultima_contagem_em = new Date().toISOString();
    }
    registrarHoje('contagem', `${p.itens.length} ${p.itens.length === 1 ? 'item' : 'itens'}`, null, null, p.responsavel);
    return resposta(201, { id: uuid(), itens: p.itens.length });
  }],
  ['GET', /^estoque\/resumo$/, GERENCIA, () => {
    montarCompras();
    const conferir = compras.filter((c) => c.etapa === 'aguardando_conferencia');
    const fichas = vendidos().map((p) => fichaLista(p));
    const receita = fichas.reduce((s, f) => s + Number(f.receita_periodo), 0);
    const coberta = fichas.filter((f) => f.ficha).reduce((s, f) => s + Number(f.receita_periodo), 0);
    const ativos = insumos.filter((i) => i.ativo);
    return {
      abaixo_minimo: ativos.filter((i) => i.estoque_minimo !== null && Number(i.saldo) < Number(i.estoque_minimo)).map((i) => ({ insumo_id: i.id, insumo: i.nome, unidade_base: i.unidade_base, saldo: i.saldo, estoque_minimo: i.estoque_minimo, saldo_confiavel: i.saldo_confiavel })),
      compras_em_conferencia: { qtd: conferir.length, mais_antiga_em: conferir.map((c) => c.criado_em).sort()[0] ?? null },
      cancelamentos_pendentes: cancelamentos.filter((c) => c.situacao === 'pendente').length,
      sem_ficha_mais_vendidos: fichas.filter((f) => !f.ficha).sort((a, b) => Number(b.receita_periodo) - Number(a.receita_periodo)).slice(0, 10).map((f) => ({ eye_product_id: f.eye_product_id, produto: f.produto, receita: f.receita_periodo })),
      cobertura_fichas_30d: (coberta / receita).toFixed(4),
      altas_de_custo_90d: [
        { insumo_id: insumos[8].id, insumo: 'Pistache sem casca', unidade_base: 'g', custo_inicio: '0.172000', custo_fim: '0.214000', compras: 3, menor: '0.172000', maior: '0.214000', variacao_pct: '24.4' },
        { insumo_id: insumos[0].id, insumo: 'Café em grãos', unidade_base: 'g', custo_inicio: '0.104000', custo_fim: '0.121000', compras: 4, menor: '0.104000', maior: '0.121000', variacao_pct: '16.3' },
      ],
      saldo_confiavel: { insumos: ativos.filter((i) => i.saldo_confiavel).length, total: ativos.length },
      baixa_automatica: false,
      inicio_controle: dia(-21),
      trocas_a_conferir: [{ venda_id: uuid(), data_hora: agoraMenos(90), comanda: '12', troca: 'Adicional leite de aveia', itens: 'Cappuccino, Latte de pistache' }],
      unidade: { codigo: 'ambar', nome: 'Âmbar Brunch', teste: false },
    };
  }],
  // Insumos
  ['GET', /^estoque\/insumos$/, GERENCIA, ({ query }) => {
    const b = query.get('busca')?.toLowerCase();
    const s = query.get('situacao');
    const t = query.get('tipo');
    const c = query.get('categoria');
    const l = insumos
      .map(linhaInsumo)
      .filter((i) => (!b || i.nome.toLowerCase().includes(b) || i.codigo.toLowerCase().includes(b)) && (s === 'inativo' ? !i.ativo : i.ativo) && (s !== 'abaixo_minimo' || i.abaixo_minimo) && (s !== 'negativo' || Number(i.saldo) < 0) && (!t || i.tipo === t) && (!c || i.categoria === c))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return pagina(l, query);
  }],
  // 0028: quantidade e custo inicial gravados NA MESMA transação (abertura); `semelhantes` só avisa.
  ['POST', /^estoque\/insumos$/, GERENCIA, async ({ corpo }) => {
    const e = await corpo<{ nome: string; unidade_base: UnidadeBase; categoria?: string | null; tipo?: 'comprado' | 'preparo'; controle_preparo?: 'explodir' | 'lote' | null; estoque_minimo?: string | null; estoque_ideal?: string | null; quantidade_inicial?: string | null; custo_unitario_inicial?: string | null }>();
    if (!e.nome?.trim()) throw new ErroDemo(422, 'regra_violada', 'Informe o nome.');
    if (e.custo_unitario_inicial != null && !(Number(e.quantidade_inicial) > 0)) throw new ErroDemo(422, 'custo_sem_entrada', 'Custo inicial precisa de quantidade inicial maior que zero.');
    const igual = insumos.find((i) => i.nome.toLowerCase() === e.nome.trim().toLowerCase());
    if (igual) throw new ErroDemo(409, 'nome_ja_existe', `Já existe o insumo "${igual.nome}".`, { insumo_id: igual.id });
    const semelhantes = parecidos(e.nome, e.unidade_base).map(({ i, score }) => ({ insumo_id: i.id, nome: i.nome, score }));
    const novo = criarInsumoDemo(e);
    let abertura = null;
    if (e.quantidade_inicial != null) {
      const r = ajustarDemo(novo, { quantidade: e.quantidade_inicial, motivo: 'contagem_fisica', observacao: 'quantidade inicial do cadastro', custo_unitario: e.custo_unitario_inicial });
      abertura = { saldo_novo: r.saldo_novo, motivo: r.motivo, custo_unitario: r.movimento?.custo_unitario ?? null };
    }
    return resposta(201, { ...cadastroInsumo(novo), abertura, semelhantes });
  }],
  // UM objeto: o que o sistema sugeriria para a descrição (associacao.sugerir). Sem candidato: insumo_id null.
  ['GET', /^estoque\/insumos-sugestoes$/, GERENCIA, ({ query }): SugestaoInsumo => {
    const t = (query.get('texto') ?? '').toLowerCase().trim();
    if (t.length < 2) throw new ErroDemo(422, 'regra_violada', 'O texto precisa de pelo menos 2 caracteres.');
    const palavras = t.split(/\s+/).filter((p) => p.length > 2);
    const melhor = insumos
      .filter((i) => i.ativo)
      .map((i) => ({ i, n: palavras.filter((p) => i.nome.toLowerCase().includes(p)).length }))
      .filter((x) => x.n > 0 || x.i.nome.toLowerCase().includes(t))
      .sort((a, b) => b.n - a.n)[0];
    if (!melhor) return { insumo_id: null, insumo: null, unidade_base: null, confianca: 'nenhuma', motivo: null, fator: null, alertas: [] };
    return { insumo_id: melhor.i.id, insumo: melhor.i.nome, unidade_base: melhor.i.unidade_base, confianca: melhor.n >= 2 ? 'alta' : 'media', motivo: `nome_parecido (${(0.6 + melhor.n * 0.15).toFixed(2)})`, fator: null, alertas: [] };
  }],
  ['GET', new RegExp(`^estoque/insumos/${U}$`), GERENCIA, ({ params }) => {
    const i = acharInsumo(params[0]);
    return { ...cadastroInsumo(i), saldo: i.saldo, custo_medio: i.custo_medio, saldo_confiavel: i.saldo_confiavel, motivo_nao_confiavel: i.motivo_nao_confiavel, precos: [...i.precos].reverse().slice(0, 12), usado_em: usosDemo(i),
      setor: null, custos: custosDemo.get(i.id) ?? [], custo_origem: custosDemo.has(i.id) ? 'manual' : i.custo_medio ? 'compra' : null, custo_em: custosDemo.get(i.id)?.[0].valido_em ?? null, producoes: producoesDemo.filter((p) => p.preparo_id === i.id) };
  }],
  // 0098
  ['GET', /^estoque\/preparos$/, GERENCIA, (): PreparoLista[] => insumos.filter((i) => i.ativo && i.tipo === 'preparo').map((i) => {
    const f = fichasPreparo.get(i.id) ?? null;
    const real = realDemo(i.id);
    const porcao = f ? custoFicha(f, real && Number(real.media)).porcao : null;
    return { id: i.id, nome: i.nome, unidade_base: i.unidade_base, versao: i.versao, controle_preparo: i.controle_preparo, setor: 'confeitaria', setor_escolhido: false, rendimento: f ? rende4(f.rendimento) : null, rendimento_real: real, custo_unitario: porcao === null ? null : d6(porcao), contado: !!i.ultima_contagem_em, usado_em: usosDemo(i), ...diagnosticoDemo(f) };
  })],
  ['POST', new RegExp(`^estoque/insumos/${U}/custo$`), GERENCIA, async ({ params, corpo }) => {
    const i = acharInsumo(params[0]);
    const e = await corpo<{ preco: string; quantidade: string; unidade: UnidadeCusto }>();
    i.custo_medio = d6(Number(e.preco) / (Number(e.quantidade) * { g: 1, kg: 1000, ml: 1, l: 1000, un: 1, dz: 12 }[e.unidade]));
    custosDemo.set(i.id, [{ custo_unitario: i.custo_medio, valido_em: new Date().toISOString(), origem: 'manual', descricao: `R$ ${e.preco} por ${e.quantidade} ${e.unidade}`, observacao: null, aplicado: true, por: 'Gabriela Gerente (demo)' }, ...(custosDemo.get(i.id) ?? [])]);
    return resposta(201, { id: uuid(), custo_unitario: i.custo_medio });
  }],
  ['POST', new RegExp(`^estoque/insumos/${U}/tipo$`), GERENCIA, async ({ params, corpo }) => {
    const i = acharInsumo(params[0]);
    i.tipo = (await corpo<{ tipo: 'comprado' | 'preparo' }>()).tipo;
    i.controle_preparo = i.tipo === 'preparo' ? 'lote' : null;
    i.versao++;
    return cadastroInsumo(i);
  }],
  ['POST', new RegExp(`^estoque/compras/${U}/aproveitar-custo$`), GERENCIA, ({ params }) => {
    const c = acharCompra(params[0]);
    const feitos = c.itens.filter((x) => x.situacao === 'confirmado');
    if (!feitos.length) throw new ErroDemo(409, 'sem_itens_conferidos', 'Ligue ao menos um item ao insumo dele antes de usar o custo.');
    const abertos = c.itens.filter((x) => x.situacao === 'pendente' || x.situacao === 'sugerido').length;
    if (!abertos) c.arquivada_em = new Date().toISOString();
    c.versao++;
    return { custos: feitos.length, aplicados: feitos.length, itens_abertos: abertos, arquivada: !abertos };
  }],
  ['PATCH', new RegExp(`^estoque/insumos/${U}$`), GERENCIA, async (c) => {
    const i = acharInsumo(c.params[0]);
    const e = await c.corpo<Record<string, unknown> & { versao: number }>();
    if (Number(e.versao) !== i.versao) throw new ErroDemo(409, 'conflito_versao', 'Outra pessoa alterou este insumo.', { versao: i.versao });
    if (typeof e.nome === 'string') {
      const outro = insumos.find((x) => x.id !== i.id && x.nome.toLowerCase() === String(e.nome).trim().toLowerCase());
      if (outro) throw new ErroDemo(409, 'nome_ja_existe', `Já existe o insumo "${outro.nome}".`, { insumo_id: outro.id });
    }
    // Como o backend: campos nulos são descartados (não apagam o valor) — menos o estoque ideal, em que null LIMPA (0028).
    const minimo = e.estoque_minimo != null ? d4(Number(e.estoque_minimo)) : i.estoque_minimo;
    if ('estoque_ideal' in e) conferirIdeal(minimo, e.estoque_ideal == null ? null : String(e.estoque_ideal));
    else conferirIdeal(minimo, i.estoque_ideal);
    for (const k of ['nome', 'categoria', 'estoque_minimo', 'prazo_reposicao_dias', 'ativo', 'controle_preparo'] as const) if (e[k] !== undefined && e[k] !== null) (i as unknown as Record<string, unknown>)[k] = k === 'estoque_minimo' ? d4(Number(e[k])) : e[k];
    if ('estoque_ideal' in e) i.estoque_ideal = e.estoque_ideal == null ? null : d4(Number(e.estoque_ideal));
    for (const k of CAMPOS_REPOSICAO) if (k in e) (i as unknown as Record<string, unknown>)[k] = e[k];
    i.versao++;
    return cadastroInsumo(i);
  }],
  ['GET', new RegExp(`^estoque/insumos/${U}/movimentos$`), GERENCIA, ({ params, query }) => {
    const i = acharInsumo(params[0]);
    const antes = query.get('antes_de') ? Number(query.get('antes_de')) : Infinity;
    const lim = Number(query.get('limite') ?? 50);
    const l = i.movimentos.filter((m) => m.id < antes);
    return { itens: l.slice(0, lim), proximo: l.length > lim ? l[lim - 1].id : null };
  }],
  ['POST', /^estoque\/perdas$/, GERENCIA, async ({ corpo }) => {
    const e = await corpo<{ insumo_id: string; quantidade: string; motivo: string; observacao?: string }>();
    if (!['vencido', 'quebra', 'preparo', 'uso_interno', 'outro'].includes(e.motivo)) throw new ErroDemo(422, 'regra_violada', 'Motivo: vencido, quebra, preparo, uso_interno ou outro.');
    const i = acharInsumo(e.insumo_id);
    const q = Number(e.quantidade);
    if (!(q > 0)) throw new ErroDemo(422, 'regra_violada', 'Informe uma quantidade maior que zero.');
    // Como operacoes.registrar_perda: o motivo guarda a observação junto ("outro: Uso interno: café").
    return resposta(201, movimentar(i, 'perda', -q, null, e.observacao ? `${e.motivo}: ${e.observacao}` : e.motivo));
  }],
  // Ajuste avulso (operacoes.ajustar_saldo): a primeira contagem vira "abertura"; devolve saldo anterior e novo.
  // 0028: `custo_unitario` só na abertura, com entrada e sem custo médio de compras (valoriza; não é despesa).
  ['POST', /^estoque\/ajustes$/, GERENCIA, async ({ corpo }) => {
    const e = await corpo<{ insumo_id: string; quantidade: string; motivo: string; observacao?: string | null; custo_unitario?: string | null }>();
    return resposta(201, ajustarDemo(acharInsumo(e.insumo_id), e));
  }],
  // Combobox (insumos.opcoes): começa-com primeiro, depois contém; acha também pelos textos de nota já confirmados.
  ['GET', /^estoque\/insumos\/opcoes$/, GERENCIA, ({ query }) => {
    const t = normalizar(query.get('busca') ?? '');
    const limite = Math.min(50, Number(query.get('limite') ?? 20));
    const inativos = query.get('incluir_inativos') === 'true';
    const porAlias = new Set(ALIASES.filter(([texto]) => t && texto.includes(t)).map(([, nome]) => nome));
    return insumos
      .filter((i) => (i.ativo || inativos) && (!t || normalizar(i.nome).includes(t) || porAlias.has(i.nome)))
      .map((i) => ({ i, comeca: normalizar(i.nome).startsWith(t) ? 0 : normalizar(i.nome).includes(t) ? 1 : 2 }))
      .sort((a, b) => a.comeca - b.comeca || a.i.nome.localeCompare(b.i.nome, 'pt-BR'))
      .slice(0, limite)
      .map(({ i }) => ({ id: i.id, nome: i.nome, unidade_base: i.unidade_base, tipo: i.tipo, categoria: i.categoria, ativo: i.ativo, custo_medio: i.custo_medio, achado_por: !t || normalizar(i.nome).includes(t) ? 'nome' : 'alias' }));
  }],
  ['GET', /^estoque\/insumos\/semelhantes$/, GERENCIA, ({ query }) => {
    const nome = query.get('nome') ?? '';
    if (nome.trim().length < 2) throw new ErroDemo(422, 'regra_violada', 'Nome curto demais.');
    return parecidos(nome, (query.get('unidade_base') as UnidadeBase) || null).map(({ i, score }) => ({ insumo_id: i.id, nome: i.nome, score }));
  }],
  // Contagem
  ['GET', /^estoque\/inventarios\/sugestao$/, GERENCIA, () => sugestaoContagem()],
  ['GET', /^estoque\/inventarios$/, GERENCIA, ({ query }): InventarioResumo[] => {
    const s = query.get('status');
    return inventarios
      .filter((i) => !s || i.status === s)
      .sort((a, b) => b.aberto_em.localeCompare(a.aberto_em))
      .slice(0, Number(query.get('limite') ?? 20))
      .map((i) => ({ id: i.id, escopo: i.escopo, status: i.status, aberto_por: i.aberto_por, aberto_por_nome: NOME_GERENTE_DEMO, aberto_em: i.aberto_em, fechado_em: i.fechado_em, itens: i.itens.length }));
  }],
  ['POST', /^estoque\/inventarios$/, GERENCIA, async ({ corpo }) => {
    const e = await corpo<{ escopo?: 'sugerido' | 'lista' | 'total'; insumos?: string[] | null }>();
    const aberto = inventarios.find((x) => x.status === 'aberto');
    if (aberto) throw new ErroDemo(409, 'inventario_aberto', 'Já existe uma contagem aberta: termine ou cancele antes.', { inventario_id: aberto.id });
    const escopo = e.escopo ?? 'sugerido';
    if (escopo === 'lista' && !e.insumos?.length) throw new ErroDemo(422, 'regra_violada', 'Escolha os insumos a contar.');
    const ids = escopo === 'total' ? insumos.filter((i) => i.ativo).map((i) => i.id) : escopo === 'lista' ? [...new Set(e.insumos!)] : sugestaoContagem().map((s) => s.insumo_id);
    const inv: InventarioDemo = {
      id: uuid(), escopo, status: 'aberto', aberto_por: GERENTE_DEMO, aberto_em: new Date().toISOString(), fechado_em: null, versao: 1,
      itens: ids.map((id) => acharInsumo(id)).map((i) => ({ insumo_id: i.id, insumo: i.nome, unidade_base: i.unidade_base, areas: areasDemo(i), quantidade_contada: null, quantidade_sistema: null, diferenca: null, valor_diferenca: null, contado_em: null })),
    };
    inventarios.push(inv);
    return resposta(201, saidaInventario(inv));
  }],
  ['GET', new RegExp(`^estoque/inventarios/${U}$`), GERENCIA, ({ params }) => saidaInventario(acharInventario(params[0]))],
  ['PUT', new RegExp(`^estoque/inventarios/${U}/itens/${U}$`), GERENCIA, async ({ params, corpo }) => {
    const inv = acharInventario(params[0]);
    if (inv.status !== 'aberto') throw new ErroDemo(409, 'inventario_fechado', 'Contagem já fechada.');
    const e = await corpo<{ quantidade: string | null; visto?: string | null }>();
    const q = e.quantidade === null ? null : Number(e.quantidade);
    if (q !== null && !(q >= 0)) throw new ErroDemo(422, 'regra_violada', 'Quantidade contada não pode ser negativa.');
    let it = inv.itens.find((x) => x.insumo_id === params[1]);
    // Como o backend: insumo fora da lista entra na contagem ao ser contado.
    if (!it) {
      const ins = acharInsumo(params[1]);
      it = { insumo_id: ins.id, insumo: ins.nome, unidade_base: ins.unidade_base, quantidade_contada: null, quantidade_sistema: null, diferenca: null, valor_diferenca: null, contado_em: null };
      inv.itens.push(it);
    }
    const nova = q === null ? null : d4(q);
    if (e.visto !== undefined && it.quantidade_contada !== nova && it.quantidade_contada !== (e.visto === null ? null : d4(Number(e.visto)))) throw new ErroDemo(409, 'contado_em_outro_aparelho', 'Este item foi mudado em outro aparelho.', { quantidade_contada: it.quantidade_contada });
    it.quantidade_contada = nova;
    it.contado_em = q === null ? null : new Date().toISOString();
    return { insumo_id: it.insumo_id, quantidade_contada: it.quantidade_contada, contado_em: it.contado_em };
  }],
  ['POST', new RegExp(`^estoque/inventarios/${U}/fechar$`), GERENCIA, ({ params }): FechamentoInventario => {
    const inv = acharInventario(params[0]);
    if (inv.status === 'fechado') throw new ErroDemo(409, 'inventario_fechado', 'Contagem já fechada.');
    if (inv.status !== 'aberto') throw new ErroDemo(409, 'inventario_cancelado', 'Contagem cancelada.');
    const contados = inv.itens.filter((i) => i.quantidade_contada !== null);
    if (!contados.length) throw new ErroDemo(422, 'nada_contado', 'Nenhum item foi contado.');
    let total = 0;
    const ajustes = contados.map((it) => {
      const ins = acharInsumo(it.insumo_id);
      const sistema = Number(ins.saldo);
      const dif = Number(it.quantidade_contada) - sistema;
      const medio = ins.custo_medio === null ? null : Number(ins.custo_medio);
      if (dif) movimentar(ins, 'ajuste_inventario', dif, null, ins.ultima_contagem_em ? 'contagem física' : 'abertura');
      ins.ultima_contagem_em = new Date().toISOString();
      if (ins.motivo_nao_confiavel === 'nunca_contado' || ins.motivo_nao_confiavel === 'ficou_negativo' || ins.motivo_nao_confiavel === 'sem_movimento') ins.motivo_nao_confiavel = 'baixa_desligada';
      const valor = medio === null ? null : d2(dif * medio);
      if (valor !== null) total += Number(valor);
      Object.assign(it, { quantidade_sistema: d4(sistema), diferenca: d4(dif), valor_diferenca: valor });
      return { insumo_id: it.insumo_id, insumo: it.insumo, unidade_base: it.unidade_base, sistema: d4(sistema), contado: it.quantidade_contada!, diferenca: d4(dif), valor };
    });
    inv.status = 'fechado';
    inv.fechado_em = new Date().toISOString();
    inv.versao++;
    return { inventario_id: inv.id, ajustes, valor_total: d2(total), nao_contados: inv.itens.length - contados.length };
  }],
  ['POST', new RegExp(`^estoque/inventarios/${U}/cancelar$`), GERENCIA, ({ params }) => {
    const inv = acharInventario(params[0]);
    if (inv.status !== 'aberto') throw new ErroDemo(409, 'inventario_fechado', 'Só uma contagem aberta pode ser cancelada.');
    inv.status = 'cancelado';
    inv.versao++;
    return { id: inv.id, status: inv.status };
  }],
  // Compras
  ['GET', /^estoque\/compras$/, GERENCIA, ({ query }) => {
    montarCompras();
    const etapa = query.get('etapa');
    const historico = query.get('historico');
    const fila = query.get('fila');
    const l = compras.filter((c) => (!etapa || c.etapa === etapa) && (!fila || (fila === 'historico') === noHistorico(c)) && (historico === null || (historico === 'true') === historicoFinanceiro(c))).sort((a, b) => b.criado_em.localeCompare(a.criado_em)).map(listaCompra);
    return pagina(l, query);
  }],
  ['POST', /^estoque\/compras$/, GERENCIA, () => {
    montarCompras();
    const c = novaLeitura('painel');
    return resposta(202, { id: c.id, etapa: c.etapa, ja_existia: false });
  }],
  ['POST', /^estoque\/compras\/manual$/, GERENCIA, async ({ corpo }) => {
    montarCompras();
    const e = await corpo<{ fornecedor_nome?: string | null; fornecedor_documento?: string | null; emitida_em: string; valor_total: string; desconto?: string; itens: { descricao: string; quantidade: string; unidade: string; valor_total: string }[] }>();
    if (!(Number(e.valor_total) > 0)) throw new ErroDemo(422, 'regra_violada', 'Informe o valor total.');
    const c = compraBase({
      id: uuid(), etapa: 'aguardando_conferencia', origem: 'painel', fonte_leitura: 'manual', fornecedor: e.fornecedor_nome ? { id: uuid(), nome: e.fornecedor_nome, documento: e.fornecedor_documento ?? null } : null,
      fornecedor_lido: { documento: e.fornecedor_documento ?? null, nome: e.fornecedor_nome ?? null }, emitida_em: instante(e.emitida_em || hojeFortaleza()), itens: itensManuais(e.itens), criado_em: new Date().toISOString(), etapas: [{ etapa: 'aguardando_conferencia', em: new Date().toISOString() }],
    });
    conferirTotais(c, Number(e.valor_total), Number(e.desconto ?? 0));
    recalcular(c);
    compras.unshift(c);
    return resposta(201, saidaCompra(c));
  }],
  ['GET', new RegExp(`^estoque/compras/${U}$`), GERENCIA, ({ params }) => {
    const c = acharCompra(params[0]);
    avancar(c);
    return saidaCompra(c);
  }],
  ['PATCH', new RegExp(`^estoque/compras/${U}/itens/${U}$`), GERENCIA, async ({ params, corpo }) => {
    const c = acharCompra(params[0]);
    if (c.etapa !== 'aguardando_conferencia') throw new ErroDemo(409, 'compra_fora_de_conferencia', 'A compra não está em conferência.');
    const it = c.itens.find((x) => x.id === params[1]);
    if (!it) throw new ErroDemo(404, 'nao_encontrado', 'Item não encontrado.');
    const e = await corpo<{ versao: number; insumo_id?: string; novo_insumo?: { nome: string; unidade_base: UnidadeBase; categoria?: string | null }; fator?: string; quantidade_base?: string; nao_estoque?: string; ignorar?: boolean }>();
    if (Number(e.versao) !== it.versao) throw new ErroDemo(409, 'conflito_versao', 'O item mudou. Recarregue.', { versao: it.versao });
    if (e.ignorar) it.situacao = 'ignorado';
    else if (e.nao_estoque) {
      it.situacao = 'nao_estoque';
      it.categoria_despesa = e.nao_estoque;
    } else {
      let ins: InsumoDemo | undefined;
      // Backend e78d36a: confirmar exige o insumo explícito no corpo (a sugestão sozinha não vale).
      if (!e.novo_insumo && !e.insumo_id) throw new ErroDemo(422, 'insumo_nao_informado', 'Escolha o insumo para confirmar o item.');
      if (e.novo_insumo) ins = insumos.find((i) => i.nome.toLowerCase() === e.novo_insumo!.nome.trim().toLowerCase()) ?? criarInsumoDemo(e.novo_insumo);
      else ins = acharInsumo(String(e.insumo_id));
      const mesmo = it.sugestao?.insumo_id === ins.id;
      const q = Number(it.quantidade);
      let fator = e.fator !== undefined && e.fator !== null ? Number(e.fator) : e.quantidade_base ? Number(e.quantidade_base) / q : mesmo && it.sugestao?.fator ? Number(it.sugestao.fator) : null;
      if (fator === null) {
        const un = it.unidade.toUpperCase();
        if (un === 'KG' && ins.unidade_base === 'g') fator = 1000;
        else if (un === 'L' && ins.unidade_base === 'ml') fator = 1000;
        else if (un === 'UN' && ins.unidade_base === 'un') fator = 1;
        else throw new ErroDemo(422, 'conversao_ambigua', `Informe quanto vem em 1 ${it.unidade} (em ${ins.unidade_base}).`, { unidade: it.unidade, unidade_base: ins.unidade_base });
      }
      if (!(fator > 0)) throw new ErroDemo(422, 'regra_violada', 'A conversão precisa ser maior que zero.');
      const qb = q * fator;
      it.sugestao = { insumo_id: ins.id, insumo: ins.nome, unidade_base: ins.unidade_base, confianca: 'alta', motivo: 'confirmado_pela_equipe', fator: d4(fator), quantidade_base: d4(qb), custo_unitario_base: d6(Number(it.valor_liquido) / qb) };
      it.situacao = 'confirmado';
      it.alertas = it.alertas.filter((a) => a !== 'preco_fora_do_padrao' || !e.fator);
    }
    it.versao++;
    c.versao++;
    recalcular(c);
    return saidaCompra(c);
  }],
  // Motor de correspondência (0028) para um item lido: candidatos por palavras do texto; nada é confirmado sozinho.
  ['GET', new RegExp(`^estoque/compras/${U}/itens/${U}/candidatos$`), GERENCIA, ({ params }) => {
    const c = acharCompra(params[0]);
    const it = c.itens.find((x) => x.id === params[1]);
    if (!it) throw new ErroDemo(404, 'nao_encontrado', 'Item não encontrado.');
    const candidatos = parecidos(it.descricao, null)
      .filter(({ i }) => i.tipo === 'comprado')
      .map(({ i, score }) => ({ insumo_id: i.id, nome: i.nome, nome_original: null, unidade_base: i.unidade_base, nivel: 'texto', motivo: `nome_parecido (${(score / 100).toFixed(2)})`, score, status: score >= 88 ? 'sugerido' : 'revisar', fator: null, associacao_id: null, alertas: [] }));
    const status = candidatos[0]?.status ?? 'sem_correspondencia';
    return { descricao: it.descricao, normalizada: normalizar(it.descricao), status, revisao_humana: true, candidatos, item_id: it.id, situacao: it.situacao, insumo_escolhido: it.sugestao?.insumo_id ?? null };
  }],
  ['PUT', new RegExp(`^estoque/compras/${U}/manual$`), GERENCIA, async ({ params, corpo }) => {
    const c = acharCompra(params[0]);
    const e = await corpo<PreenchimentoDemo & { versao: number }>();
    if (Number(e.versao) !== c.versao) throw new ErroDemo(409, 'conflito_versao', 'A compra mudou. Recarregue.', { versao: c.versao });
    if (c.etapa !== 'aguardando_conferencia' || (c.itens.length && c.fonte_leitura !== 'manual')) throw new ErroDemo(409, 'compra_ja_lida', 'Só uma compra sem itens lidos da nota aceita preenchimento manual.');
    if (c.itens.length) {
      // Rascunho digitado corrigido: nova compra (mesmo pagamento), a antiga cancelada (compras._refazer).
      const nova = compraBase({ ...c, id: uuid(), itens: [], versao: 1, etapas: [{ etapa: 'aguardando_conferencia', em: new Date().toISOString() }], criado_em: new Date().toISOString() });
      c.etapa = 'cancelada';
      c.etapa_painel = 'cancelada';
      c.cancelada_em = new Date().toISOString();
      c.cancelada_motivo = 'itens corrigidos na conferência';
      compras.unshift(nova);
      return preencher(nova, e);
    }
    return preencher(c, e);
  }],
  ['POST', new RegExp(`^estoque/compras/${U}/nota$`), GERENCIA, ({ params }) => {
    const c = acharCompra(params[0]);
    if (c.etapa !== 'aguardando_conferencia' || !c.despesa_origem_id) throw new ErroDemo(409, 'compra_sem_pagamento', 'Só a conferência de um pagamento ainda não confirmada recebe a nota.');
    if (c.fonte_leitura !== 'comprovante' && c.fonte_leitura !== 'manual') throw new ErroDemo(409, 'compra_ja_lida', 'Esta compra já tem a nota lida.');
    const nota = novaLeitura('painel');
    nota.despesa_origem_id = c.despesa_origem_id;
    nota.valor_pagamento = c.valor_pagamento;
    c.etapa = 'cancelada';
    c.etapa_painel = 'cancelada';
    c.cancelada_em = new Date().toISOString();
    c.cancelada_motivo = `substituída pela nota da compra ${nota.id}`;
    return resposta(202, { id: nota.id, etapa: nota.etapa, substitui: c.id, ja_existia: false });
  }],
  ['POST', new RegExp(`^estoque/compras/${U}/confirmar$`), GERENCIA, async ({ params, corpo }) => {
    const c = acharCompra(params[0]);
    const resultado = (ja: boolean) => ({ compra_id: c.id, etapa: c.etapa, despesa_id: c.despesa.despesa_id, movimentos: c.itens.filter((i) => i.situacao === 'confirmado').length, ja_estava_confirmada: ja });
    if (c.etapa === 'confirmada') return resultado(true);
    const e = await corpo<{ versao: number; despesa?: { vincular_despesa_id?: string | null; paga_em?: string | null; forma?: string | null; parcelas?: unknown[] | null; criar_nova?: boolean; motivo_nova?: string | null }; motivo_divergencia?: string | null; diferenca_financeira?: { motivo: string; observacao: string } | null }>();
    if (c.etapa !== 'aguardando_conferencia') throw new ErroDemo(409, 'compra_fora_de_conferencia', 'A compra não está em conferência.', { etapa: c.etapa });
    if (Number(e.versao) !== c.versao) throw new ErroDemo(409, 'conflito_versao', 'A compra mudou. Recarregue.', { versao: c.versao });
    // Demo só com Gerente/Proprietário (estoque.editar): podem aceitar a nota que não fecha, com motivo.
    if (e.motivo_divergencia && c.conferencia && !c.conferencia.ok) {
      exigirMotivo(e.motivo_divergencia);
      c.divergencia_aceita = String(e.motivo_divergencia);
      recalcular(c);
    }
    // Produtos × pagamento: só passa justificado (motivo coerente com o sentido + explicação). Nada é rateado.
    const fin = c.financeiro && !c.financeiro.confere ? c.financeiro : null;
    let justificada: CompraDetalhe['diferenca_justificada'] = null;
    if (fin && e.diferenca_financeira) {
      const acima = Number(fin.diferenca) > 0;
      const permitidos = acima ? ['desconto', 'pagamento_parcial', 'outro'] : ['frete', 'itens_fora_do_estoque', 'outro'];
      if (!permitidos.includes(e.diferenca_financeira.motivo)) throw new ErroDemo(422, 'motivo_incoerente_com_a_diferenca', `Com os produtos ${acima ? 'acima' : 'abaixo'} do pagamento, o motivo é ${permitidos.join(', ')}.`);
      if (String(e.diferenca_financeira.observacao ?? '').trim().length < 5) throw new ErroDemo(422, 'regra_violada', 'Explique a diferença (pelo menos 5 caracteres).');
      const parcial = e.diferenca_financeira.motivo === 'pagamento_parcial';
      justificada = {
        motivo: e.diferenca_financeira.motivo as NonNullable<CompraDetalhe['diferenca_justificada']>['motivo'], observacao: e.diferenca_financeira.observacao.trim(),
        diferenca: fin.diferenca, total_itens: fin.total_itens, valor_financeiro: fin.valor_financeiro, por: GERENTE_DEMO, em: new Date().toISOString(),
        despesa_valor_final: parcial ? fin.total_itens : fin.valor_financeiro, restante_em_aberto: parcial ? d2(Number(fin.diferenca)) : '0.00',
      };
    }
    const pendentes = c.pendencias.filter((x) => !(justificada && x === 'total_diverge_do_financeiro'));
    if (pendentes.length) {
      if (pendentes.length === 1 && pendentes[0] === 'total_diverge_do_financeiro' && fin) throw new ErroDemo(409, 'total_diverge_do_financeiro', `Os produtos somam ${fin.total_itens}, mas o pagamento no Financeiro é ${fin.valor_financeiro}. Corrija os itens ou o lançamento, ou justifique a diferença (gerência).`, { ...fin, diferenca: fin.diferenca, confere: 'False' });
      throw new ErroDemo(409, 'pendencias', 'Ainda há pendências na conferência.', { pendencias: pendentes });
    }
    const d = e.despesa ?? {};
    // compras.confirmar: qualquer candidata pede uma decisão; "outra compra" nunca passa por cima de um pagamento que espera
    // a conferência (B3); vincular exige o total ao centavo.
    const possiveis = candidatasDe(c);
    if (!c.despesa_origem_id && !d.vincular_despesa_id) {
      if (possiveis.length && !d.criar_nova) throw new ErroDemo(409, 'despesa_ja_registrada', 'Já existe uma despesa registrada que parece ser esta compra. Vincule a ela, ou confirme que é outra compra (com motivo).', { candidatas: possiveis });
      if (d.criar_nova) exigirMotivo(d.motivo_nova);
      const esperando = possiveis.filter((x) => x.aguarda_conferencia);
      if (esperando.length) throw new ErroDemo(409, 'pagamento_aguarda_conferencia', 'Este pagamento já espera a conferência desta compra. Anexe a nota à pendência dele ou corrija os itens; não crie outra despesa.', { candidatas: esperando });
    }
    const vinculada = d.vincular_despesa_id ? possiveis.find((x) => x.despesa_id === d.vincular_despesa_id) : undefined;
    if (vinculada && !vinculada.vinculavel) throw new ErroDemo(409, 'total_diverge_do_financeiro', `Os produtos somam ${c.totais.total}, mas o pagamento no Financeiro é ${vinculada.valor}. Corrija os itens ou o lançamento antes de confirmar.`);
    for (const it of c.itens) {
      if ((it.situacao === 'confirmado' || it.situacao === 'sugerido') && it.sugestao?.insumo_id && it.sugestao.quantidade_base) {
        movimentar(acharInsumo(it.sugestao.insumo_id), 'entrada_compra', Number(it.sugestao.quantidade_base), Number(it.sugestao.custo_unitario_base), null);
        it.situacao = 'confirmado';
      }
    }
    c.despesa.despesa_id = d.vincular_despesa_id ?? c.despesa_origem_id ?? uuid();
    if (justificada) c.diferenca_justificada = justificada;
    c.etapa = 'confirmada';
    c.etapa_painel = 'confirmada';
    c.confirmada_em = new Date().toISOString();
    c.etapas.push({ etapa: 'confirmada', em: c.confirmada_em });
    c.versao++;
    recalcular(c);
    return resultado(false);
  }],
  ['POST', new RegExp(`^estoque/compras/${U}/arquivar$`), GERENCIA, async ({ params, corpo }) => {
    const c = acharCompra(params[0]);
    const { motivo } = await corpo<{ motivo: string }>();
    exigirMotivo(motivo);
    if (noHistorico(c)) throw new ErroDemo(409, 'compra_encerrada', 'Esta compra já saiu de Pendentes.');
    c.arquivada_em = new Date().toISOString();
    c.arquivada_motivo = motivo;
    c.versao++;
    return saidaCompra(c);
  }],
  ['POST', new RegExp(`^estoque/compras/${U}/reabrir$`), GERENCIA, ({ params }) => {
    const c = acharCompra(params[0]);
    c.arquivada_em = null;
    c.arquivada_motivo = null;
    c.versao++;
    return saidaCompra(c);
  }],
  ['POST', new RegExp(`^estoque/compras/${U}/cancelar$`), GERENCIA, async ({ params, corpo }) => {
    const c = acharCompra(params[0]);
    const { motivo } = await corpo<{ motivo: string }>();
    exigirMotivo(motivo);
    if (c.etapa === 'cancelada') throw new ErroDemo(409, 'compra_cancelada', 'A compra já está cancelada.');
    if (c.etapa === 'confirmada' && c.despesa.despesa_id === DESPESA_JULIA_LATICINIOS) throw new ErroDemo(409, 'despesa_paga', 'A despesa desta compra já foi paga: estorne o pagamento no Financeiro antes de cancelar.');
    if (c.etapa === 'confirmada') for (const it of c.itens) if (it.situacao === 'confirmado' && it.sugestao?.insumo_id && it.sugestao.quantidade_base) movimentar(acharInsumo(it.sugestao.insumo_id), 'estorno', -Number(it.sugestao.quantidade_base), Number(it.sugestao.custo_unitario_base), 'compra cancelada');
    c.etapa = 'cancelada';
    c.etapa_painel = 'cancelada';
    c.etapa_detalhe = motivo;
    c.cancelada_em = new Date().toISOString();
    c.cancelada_motivo = motivo;
    c.etapas.push({ etapa: 'cancelada', em: c.cancelada_em, detalhe: motivo });
    c.versao++;
    recalcular(c);
    return saidaCompra(c);
  }],
  // Ler de novo: só falhou ou em conferência sem itens; nasce uma compra nova do mesmo arquivo (a antiga é cancelada).
  ['POST', new RegExp(`^estoque/compras/${U}/reprocessar$`), GERENCIA, ({ params }) => {
    const c = acharCompra(params[0]);
    if (!(c.etapa === 'falhou' || c.etapa === 'aguardando_conferencia') || c.itens.length) throw new ErroDemo(409, 'nao_reprocessavel', 'Só compra que falhou ou ficou sem itens pode ser lida de novo.');
    if (c.etapa !== 'falhou') {
      c.etapa = 'cancelada';
      c.etapa_painel = 'cancelada';
      c.cancelada_em = new Date().toISOString();
      c.cancelada_motivo = 'reprocessada';
      c.etapas.push({ etapa: 'cancelada', em: c.cancelada_em, detalhe: 'reprocessada' });
      c.versao++;
    }
    const nova = novaLeitura(c.origem, { id: c.arquivo_id, mime: c.arquivo_mime });
    return resposta(202, { id: nova.id, etapa: nova.etapa, substitui: c.id });
  }],
  // Cancelamentos de venda depois da baixa (sem `situacao`, o backend usa "pendente")
  ['GET', /^estoque\/cancelamentos$/, GERENCIA, ({ query }) => {
    const s = query.get('situacao') ?? 'pendente';
    return pagina(cancelamentos.filter((c) => c.situacao === s).sort((a, b) => a.criado_em.localeCompare(b.criado_em)), query);
  }],
  ['POST', new RegExp(`^estoque/cancelamentos/${U}/resolver$`), GERENCIA, async ({ params, corpo }) => {
    const c = cancelamentos.find((x) => x.id === params[0]);
    if (!c) throw new ErroDemo(404, 'nao_encontrado', 'Pendência de cancelamento não encontrada.');
    const e = await corpo<{ versao: number; decisao: DecisaoCancelamento; observacao?: string }>();
    if (!['nao_produzido', 'produzido_descartado', 'produzido_aproveitado', 'nao_apurado'].includes(e.decisao)) throw new ErroDemo(422, 'regra_violada', 'Decisão inválida.');
    if (c.situacao === e.decisao) return c;
    if (c.situacao !== 'pendente') throw new ErroDemo(409, 'ja_resolvido', 'Esta pendência já foi resolvida.', { situacao: c.situacao });
    if (Number(e.versao) !== c.versao) throw new ErroDemo(409, 'conflito_versao', 'A pendência mudou (a venda foi alterada no PDV). Recarregue.', { versao: c.versao });
    // Mesma tabela do backend: com baixa, não produzido/aproveitado = estorno; descartado = estorno + perda; não apurado = nada.
    if (e.decisao !== 'nao_apurado') {
      for (const it of c.itens) {
        const ins = acharInsumo(it.insumo_id);
        const custo = it.custo_unitario === null ? null : Number(it.custo_unitario);
        if (c.baixa_lancada) movimentar(ins, 'estorno_consumo', Number(it.quantidade), custo, 'venda cancelada');
        if (e.decisao === 'produzido_descartado') movimentar(ins, 'perda', -Number(it.quantidade), custo, 'produzido e descartado');
      }
    }
    c.situacao = e.decisao;
    c.observacao = e.observacao ?? null;
    c.resolvido_por = 'usuario:demo';
    c.resolvido_em = new Date().toISOString();
    c.versao++;
    return c;
  }],
  // Arquivos da demonstração (notas e comprovantes desenhados em SVG): só os ids das compras fictícias acima.
  // Ids fora do formato UUID de propósito: não colidem com a rota de arquivos da demo do Financeiro.
  ['GET', /^arquivos\/(demo-doc-[\w-]+)\/url$/, TODOS, ({ params }) => {
    montarCompras();
    const c = compras.find((x) => x.arquivo_id === params[0]);
    const mime = c?.arquivo_mime ?? 'image/svg+xml';
    return { url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(desenharDocumento(c))}`, expira_em: new Date(Date.now() + 300_000).toISOString(), mime: mime === 'application/xml' ? 'application/xml' : 'image/svg+xml' };
  }],
  // Fichas técnicas
  // Padrão: só os vendidos no período (como antes). incluir_sem_venda=true (0028): também os do cardápio da loja e os que
  // já têm ficha.
  ['GET', /^estoque\/fichas$/, GERENCIA, ({ query }) => {
    const s = query.get('situacao') ?? 'todas';
    const dias = Number(query.get('dias') ?? 30);
    const todos = query.get('incluir_sem_venda') === 'true';
    return produtos
      .filter((p) => p.qtd > 0 || (todos && (p.cardapio || !!p.ficha)))
      .map((p) => fichaLista(p, dias))
      .filter((f) => s === 'todas' || (s === 'sem_ficha' ? !f.ficha : !!f.ficha))
      .sort((a, b) => Number(b.receita_periodo) - Number(a.receita_periodo) || a.produto.localeCompare(b.produto, 'pt-BR'));
  }],
  // Produto do PDV × catálogo oficial (vinculos.painel): vínculo por id ou até 3 sugestões por nome, nunca aplicadas.
  // 0057 — Configurações → Cardápio (demo: o catálogo de exemplo; sincronização desligada como em produção hoje).
  ['GET', /^estoque\/cardapio-comercial$/, GERENCIA, ({ query }) => {
    const termo = normalizar(query.get('busca') ?? '');
    const itens = CATALOGO_DEMO.map((c, k) => {
      const p = produtos.find((x) => x.catalogo === c.catalogo_item_id) ?? null;
      const extra = cardapioDemo.get(c.catalogo_item_id) ?? {};
      const item = { chave: c.catalogo_item_id, tipo: c.tipo as 'produto', categoria: c.categoria, nome: c.nome, descricao: null as string | null, imagem: null as string | null, ordem: k + 1, visivel: true, preco_centavos: 3000 + k * 200, preco_fonte: 'catalogo' as const, preco_sincronizado_em: null, ...extra };
      return {
        ...item,
        vinculo: p ? { eye_product_id: p.eye_product_id, nome_eyemobile: p.produto, preco_loja: null, disponivel: p.cardapio ? true : null, identidade: { nome: p.produto, suspensa_em: null, motivo: null, nome_detectado: null } } : null,
        situacao: p ? [] : ['sem_vinculo' as const],
      };
    }).filter((i) => !termo || normalizar(`${i.categoria} ${i.nome}`).includes(termo));
    return { itens, sincronizacao: { ultima_ok_em: null, ultima_tentativa_em: null, ultima_status: null, ultima_erro: null, ativa: false }, visiveis: itens.filter((i) => i.visivel).length, total: itens.length,
      fotos_novas: 0, fotos: { copiadas: 0, com_falha: 0 }, rascunhos: [], descartados: [], categorias: [] };
  }],
  ['PATCH', /^estoque\/cardapio-comercial\/([\w.]+)$/, GERENCIA, async ({ params, corpo }) => {
    if (!CATALOGO_DEMO.some((c) => c.catalogo_item_id === params[0])) throw new ErroDemo(404, 'nao_encontrado', 'Item do cardápio não encontrado.');
    const e = await corpo<Record<string, unknown>>();
    const campos = Object.keys(e).filter((k) => ['nome', 'descricao', 'imagem', 'categoria', 'ordem', 'visivel'].includes(k));
    cardapioDemo.set(params[0], { ...(cardapioDemo.get(params[0]) ?? {}), ...Object.fromEntries(campos.map((k) => [k, e[k]])) });
    return { chave: params[0], mudou: campos.length > 0, campos };
  }],
  ['POST', /^estoque\/cardapio-comercial\/sincronizar$/, GERENCIA, () => {
    throw new ErroDemo(409, 'sincronizacao_desligada', 'A sincronização do cardápio está desligada.');
  }],
  ['GET', /^estoque\/vinculos-cardapio$/, GERENCIA, () => {
    const ocupados = new Set(produtos.map((p) => p.catalogo).filter(Boolean));
    return {
      produtos: produtos.map((p) => {
        const item = CATALOGO_DEMO.find((c) => c.catalogo_item_id === p.catalogo) ?? null;
        const palavras = normalizar(p.produto).split(' ').filter((w) => w.length > 3);
        return {
          eye_product_id: p.eye_product_id, produto: p.produto, grupo: p.grupo, no_cardapio_pdv: !!p.cardapio, disponivel_pdv: p.cardapio ? true : null, ativo_pdv: true,
          catalogo_item_id: p.catalogo, catalogo_item: item ? { nome: item.nome, tipo: item.tipo, categoria: item.categoria, imagem: null } : null, vinculado_em: p.catalogo ? agoraMenos(60 * 24) : null,
          sugestoes: p.catalogo ? [] : CATALOGO_DEMO.filter((c) => !ocupados.has(c.catalogo_item_id) && palavras.some((w) => normalizar(c.nome).includes(w))).slice(0, 3).map((c) => ({ ...c, preco: null, score: 0.9, status: 'sugestao_nao_confirmada' as const })),
        };
      }),
      catalogo_sem_produto: CATALOGO_DEMO.filter((c) => !ocupados.has(c.catalogo_item_id)),
      vinculados: ocupados.size,
      total_catalogo: CATALOGO_DEMO.length,
    };
  }],
  ['PUT', /^estoque\/fichas\/produto\/([\w-]+)\/catalogo$/, GERENCIA, async ({ params, corpo }) => {
    const p = produtos.find((x) => x.eye_product_id === params[0]);
    if (!p) throw new ErroDemo(404, 'nao_encontrado', 'Produto não encontrado.');
    const e = await corpo<{ catalogo_item_id?: string | null }>();
    const alvo = e.catalogo_item_id ?? null;
    if (alvo !== null) {
      if (!CATALOGO_DEMO.some((c) => c.catalogo_item_id === alvo)) throw new ErroDemo(422, 'catalogo_item_inexistente', 'Este item não está no cardápio vigente.');
      const outro = produtos.find((x) => x.catalogo === alvo && x.eye_product_id !== p.eye_product_id);
      if (outro) throw new ErroDemo(409, 'catalogo_ja_vinculado', `Este item do cardápio já está ligado a "${outro.produto}".`);
    }
    p.catalogo = alvo;
    return { eye_product_id: p.eye_product_id, catalogo_item_id: alvo, vinculado_em: alvo ? new Date().toISOString() : null };
  }],
  ['GET', /^estoque\/fichas\/(produto|preparo)\/([\w-]+)$/, GERENCIA, ({ params }): FichaDetalhe => {
    const { f } = acharFicha(params[0], params[1]);
    if (!f) throw new ErroDemo(404, 'sem_ficha', 'Sem ficha técnica.');
    return { ...fichaSaida(params[0] as 'produto' | 'preparo', params[1], f), versoes: f.versoes };
  }],
  ['PUT', /^estoque\/fichas\/(produto|preparo)\/([\w-]+)$/, GERENCIA, async ({ params, corpo }): Promise<FichaSalva> => {
    const alvo = params[0] as 'produto' | 'preparo';
    const { f: atual, definir } = acharFicha(alvo, params[1]);
    const e = await corpo<{ rendimento: string | null; itens: { insumo_id: string; quantidade: string; perda_percentual?: string; opcional?: boolean }[]; observacao?: string; incompleta?: boolean }>();
    const vazio = alvo === 'preparo' && e.rendimento == null;
    if (!vazio && !(Number(e.rendimento) > 0)) throw new ErroDemo(422, 'regra_violada', 'O rendimento precisa ser maior que zero.');
    if (!e.itens?.length) throw new ErroDemo(422, 'regra_violada', 'Informe pelo menos um ingrediente.');
    if (new Set(e.itens.map((i) => i.insumo_id)).size !== e.itens.length) throw new ErroDemo(422, 'ingrediente_repetido', 'Ingrediente repetido na ficha.');
    if (alvo === 'preparo' && e.itens.some((i) => i.insumo_id === params[1])) throw new ErroDemo(422, 'ciclo_na_ficha', 'O preparo não pode entrar na própria ficha.');
    const versao = (atual?.versao ?? 0) + 1;
    const agora = new Date().toISOString();
    const versoes = [{ versao, vigente_de: agora, vigente_ate: null, rendimento: vazio ? null : d4(Number(e.rendimento)), criada_por: 'usuario:demo' }, ...(atual?.versoes ?? []).map((v, k) => (k === 0 ? { ...v, vigente_ate: agora } : v))];
    const nova: FichaDemo = { versao, rendimento: vazio ? null : Number(e.rendimento), itens: e.itens.map((x) => ({ insumo: acharInsumo(x.insumo_id).nome, quantidade: Number(x.quantidade), perda: Number(x.perda_percentual ?? 0), opcional: !!x.opcional })), versoes, observacao: e.observacao ?? null, vigente_de: agora, incompleta: e.incompleta ?? atual?.incompleta };
    definir(nova);
    return fichaSaida(alvo, params[1], nova);
  }],
  // Análises
  ['GET', /^estoque\/analises\/produtos$/, GERENCIA, ({ query }) => {
    const ord = query.get('ordenar') ?? 'receita';
    const l = vendidos().map((p) => {
      const f = fichaLista(p);
      const custo = f.ficha?.custo_porcao_hoje ? Number(f.ficha.custo_porcao_hoje) : null;
      const receita = p.preco * p.qtd * 0.97;
      return { eye_product_id: p.eye_product_id, produto: p.produto, grupo: p.grupo, quantidade: d4(p.qtd), receita_liquida: d2(receita), custo_realizado: custo === null ? null : d2(custo * p.qtd), margem_realizada_pct: custo === null ? null : ((1 - (custo * p.qtd) / receita) * 100).toFixed(1), contribuicao: custo === null ? null : d2(receita - custo * p.qtd), tem_ficha: !!p.ficha, preco_pdv: d2(p.preco), custo_porcao_hoje: f.ficha?.custo_porcao_hoje ?? null, margem_hoje_pct: f.ficha?.margem_hoje_pct ?? null };
    });
    const chave = (x: (typeof l)[number]) => Number(ord === 'quantidade' ? x.quantidade : ord === 'contribuicao' ? x.contribuicao ?? -1e12 : ord === 'margem' ? x.margem_realizada_pct ?? -1e12 : x.receita_liquida);
    return l.sort((a, b) => chave(b) - chave(a));
  }],
  ['GET', /^estoque\/analises\/cmv$/, GERENCIA, () => ({
    fonte: 'indisponivel', valor: null,
    motivos_indisponivel: [
      { fonte: 'por_inventario', codigo: 'sem_inventario', texto: 'Sem contagem total fechada (com custo conhecido) perto do início e do fim do mês.' },
      { fonte: 'teorico', codigo: 'cobertura_insuficiente', texto: 'Fichas técnicas cobrem 61% da receita (mínimo 90%).' },
    ],
    alternativas: { por_inventario: null, teorico: null },
    cobertura_fichas: blocoEstoqueVisaoDemo().cobertura_fichas_30d, vendas_validas: 1834, vendas_processadas: 0, teorico_incompleto: true,
    indicadores: { compras_estoque_mes: '9284.30', compras_estoque_sobre_receita_pct: '19.3', aviso: 'Compras do mês não são CMV: compra não é consumo.' },
    receita_produtos: '48210.00', divergencia_inventario_teorico: null, cmv_pct: null,
  })],
  ['GET', /^estoque\/analises\/cardapio$/, GERENCIA, ({ query }) => {
    const de = query.get('de') ?? dia(-29);
    const ate = query.get('ate') ?? hojeFortaleza();
    const n = Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000) + 1;
    const itens = vendidos().map((p) => {
      const f = fichaLista(p);
      const custo = f.ficha?.custo_porcao_hoje ? Number(f.ficha.custo_porcao_hoje) : null;
      const completo = !!f.ficha && !f.ficha.custo_incompleto;
      const margemU = custo === null ? null : p.preco - custo;
      return {
        eye_product_id: p.eye_product_id, produto: p.produto, grupo: p.grupo, quantidade: d4(p.qtd), receita: d2(p.preco * p.qtd), preco_medio_efetivo: d2(p.preco), custo_estimado_unitario: custo === null ? null : d6(custo),
        margem_estimada_unitaria: margemU === null ? null : d2(margemU), margem_estimada_pct: margemU === null ? null : ((margemU / p.preco) * 100).toFixed(1), contribuicao_estimada_total: margemU === null ? null : d2(margemU * p.qtd),
        custo_completo: completo, dias_com_venda: Math.min(n, 26), tem_ficha: !!p.ficha, motivo_sem_classificacao: (!p.ficha ? 'sem_ficha' : !completo ? 'custo_incompleto' : null) as string | null,
        evolucao: { quantidade_anterior: d4(Math.round(p.qtd * 0.9)), quantidade_variacao_pct: '11.1', custo_unitario_anterior: custo === null ? null : d6(custo * 0.96), custo_variacao_pct: custo === null ? null : '4.2', margem_pct_anterior: margemU === null ? null : (((margemU + custo! * 0.04) / p.preco) * 100).toFixed(1), preco_variacao_pct: '0.0' },
        classificacao: null as string | null, sugestao: null as string | null,
      };
    });
    const grupos: Record<string, { produtos: number; limiar_quantidade: string; limiar_margem_unitaria: string }> = {};
    for (const g of new Set(itens.map((i) => i.grupo))) {
      const doGrupo = itens.filter((i) => i.grupo === g && !i.motivo_sem_classificacao);
      if (doGrupo.length < 2) {
        doGrupo.forEach((i) => (i.motivo_sem_classificacao = 'sem_comparacao_no_grupo'));
        continue;
      }
      const tq = doGrupo.reduce((s, i) => s + Number(i.quantidade), 0);
      const lq = (tq / doGrupo.length) * 0.7;
      const lm = doGrupo.reduce((s, i) => s + Number(i.contribuicao_estimada_total), 0) / tq;
      grupos[g] = { produtos: doGrupo.length, limiar_quantidade: d4(lq), limiar_margem_unitaria: d2(lm) };
      for (const i of doGrupo) {
        const pop = Number(i.quantidade) >= lq;
        const mar = Number(i.margem_estimada_unitaria) >= lm;
        i.classificacao = pop ? (mar ? 'alta_venda_alta_margem' : 'alta_venda_margem_baixa') : mar ? 'baixa_venda_margem_alta' : 'baixa_venda_margem_baixa';
        i.sugestao = pop && mar ? 'Manter: proteger a ficha e a disponibilidade dos insumos.' : pop ? 'Investigar custo e porcionamento; avaliar o preço (simulação).' : mar ? 'Investigar exposição e posição no cardápio; a margem é boa.' : 'Investigar se vale manter no cardápio (vende pouco e margem baixa).';
      }
    }
    itens.sort((a, b) => Number(b.receita) - Number(a.receita));
    const resumo: Record<string, number> = {};
    for (const i of itens) {
      const k = i.classificacao ?? `sem_classificacao:${i.motivo_sem_classificacao}`;
      resumo[k] = (resumo[k] ?? 0) + 1;
    }
    return {
      periodo: { de, ate }, periodo_comparado: { de: dia(-n, de), ate: dia(-1, de) },
      criterio: { popularidade: 'quantidade ≥ 70% da média do grupo', margem: 'contribuição unitária ≥ média ponderada do grupo', minimo_vendas: Number(query.get('minimo_vendas') ?? 10), grupos, aviso: 'Margem de contribuição ESTIMADA (preço − ingredientes da ficha de hoje), não lucro. Nenhum preço é alterado.' },
      resumo, itens,
    };
  }],
  ['GET', /^estoque\/analises\/fornecedores$/, GERENCIA, ({ query }) => {
    const forn = (fornecedor: string, compras: number, medio: string, menor: string, ultimo: string, ultima: string, qb: string) => ({ fornecedor_id: uuid(), fornecedor, compras, quantidade_base: qb, preco_medio: medio, menor_preco: menor, ultimo_preco: ultimo, ultima_compra: ultima, embalagens: ['UN × 500.0000'], com_desconto: false, frete_na_nota_sem_rateio: false });
    return {
      periodo: { de: query.get('de'), ate: query.get('ate') },
      itens: [
        { insumo_id: insumos[2].id, insumo: 'Manteiga sem sal', unidade_base: 'g', compras: 3, compras_sem_preco_normalizado: 0, comparavel: true, motivo: null, ultimo_preco: '0.041200', menor_preco_recente: '0.038000', variacao_ultima_compra_pct: '8.4', menor_preco_medio: { fornecedor: 'Laticínios Serra Azul', preco_medio: '0.039600' }, economia_ilustrativa: '10.60', evolucao: [{ dia: dia(-12), fornecedor: 'Mercadinho São Luiz', preco: '0.044900' }, { dia: dia(-6), fornecedor: 'Laticínios Serra Azul', preco: '0.038000' }, { dia: dia(-1), fornecedor: 'Laticínios Serra Azul', preco: '0.041200' }], fornecedores: [forn('Laticínios Serra Azul', 2, '0.039600', '0.038000', '0.041200', dia(-1), '4000.0000'), forn('Mercadinho São Luiz', 1, '0.044900', '0.044900', '0.044900', dia(-12), '2000.0000')] },
        { insumo_id: insumos[0].id, insumo: 'Café em grãos', unidade_base: 'g', compras: 4, compras_sem_preco_normalizado: 0, comparavel: true, motivo: null, ultimo_preco: '0.121000', menor_preco_recente: '0.112000', variacao_ultima_compra_pct: '3.4', menor_preco_medio: { fornecedor: 'Empório Grão Fino', preco_medio: '0.116500' }, economia_ilustrativa: '11.50', evolucao: [], fornecedores: [forn('Empório Grão Fino', 3, '0.116500', '0.112000', '0.121000', dia(-4), '9000.0000'), forn('Torrefação Sertão', 1, '0.128000', '0.128000', '0.128000', dia(-25), '1000.0000')] },
        { insumo_id: insumos[8].id, insumo: 'Pistache sem casca', unidade_base: 'g', compras: 2, compras_sem_preco_normalizado: 0, comparavel: false, motivo: 'um_fornecedor_so', ultimo_preco: '0.219000', menor_preco_recente: '0.214000', variacao_ultima_compra_pct: '2.3', menor_preco_medio: null, economia_ilustrativa: null, evolucao: [], fornecedores: [forn('Empório Grão Fino', 2, '0.216500', '0.214000', '0.219000', dia(-4), '2000.0000')] },
        { insumo_id: insumos[13].id, insumo: 'Morango', unidade_base: 'g', compras: 1, compras_sem_preco_normalizado: 1, comparavel: false, motivo: 'sem_preco_normalizado', fornecedores: [] },
      ],
      aviso: 'Preço por unidade-base do MESMO insumo confirmado (embalagens convertidas). Menor preço não é melhor fornecedor: qualidade, prazo e frete não entram na conta.',
    };
  }],
  ['GET', /^estoque\/analises\/consumo-interno$/, GERENCIA, ({ query }) => ({
    de: query.get('de') ?? hojeFortaleza(), ate: query.get('ate') ?? hojeFortaleza(),
    alimentacao_equipe: null, uso_interno: null, perdas: [], perdas_custo_total: null, consumo_nao_comercial: [],
    desconto_referencia_pct: 15,
    observacoes: ['Alimentação fornecida pela empresa e uso interno não são perda.',
      'Consumo de funcionário: valor do PDV e referência com 15% de desconto; nenhum desconto financeiro ou em salário é lançado automaticamente.'],
  })],
  ['GET', /^estoque\/analises\/ruptura$/, GERENCIA, () => ({
    disponivel: false, tipo: 'previsao', dia: hojeFortaleza(), itens: [],
    motivos: [
      { codigo: 'baixa_real_desligada', texto: 'A baixa automática pelas vendas está desligada: o saldo não desconta o que foi vendido.' },
      { codigo: 'historico_curto', texto: 'Menos de 14 dias de consumo controlado.' },
    ],
  })],
  // Reposição e pedidos (0087): recomendação montada com insumos da demonstração; pedido registrado sai de "Comprar".
  ['GET', /^estoque\/reposicao$/, GERENCIA, ({ query }) => reposicaoDemo(query.get('semana') === 'true')],
  ['GET', /^estoque\/pedidos$/, GERENCIA, () => pedidosDemo.map(pedidoSaida)],
  ['POST', /^estoque\/pedidos$/, GERENCIA, async ({ corpo }) => {
    const e = await corpo<PedidoCompraEntrada>();
    if (!e.itens?.length) throw new ErroDemo(422, 'sem_itens', 'Escolha ao menos um insumo.');
    const p: PedidoDemo = {
      id: uuid(), status: 'solicitado', fornecedor_id: e.fornecedor_id, fornecedor: e.fornecedor_id ? FORNECEDOR_DEMO[e.fornecedor_id] ?? 'Fornecedor' : e.fornecedor_nome,
      previsto_para: e.previsto_para, observacao: e.observacao ?? '', origem: 'painel', criado_em: agoraMenos(0), recebido_em: null, cancelado_motivo: null, versao: 1,
      itens: e.itens.map((i) => ({ insumo_id: i.insumo_id, insumo: acharInsumo(i.insumo_id).nome, unidade_base: acharInsumo(i.insumo_id).unidade_base, quantidade_base: d4(Number(i.quantidade_base)), descricao_compra: i.descricao_compra ?? null, quantidade_recebida: '0.0000', conferida: '0.0000' })),
    };
    pedidosDemo.unshift(p);
    return resposta(201, pedidoSaida(p));
  }],
  ['POST', new RegExp(`^estoque/pedidos/${U}/receber$`), GERENCIA, async ({ params, corpo }) => {
    const e = await corpo<{ versao: number; itens?: { insumo_id: string; quantidade_recebida: string }[] }>();
    const p = acharPedido(params[0], e.versao);
    for (const i of p.itens) i.quantidade_recebida = d4(e.itens ? Number(e.itens.find((x) => x.insumo_id === i.insumo_id)?.quantidade_recebida ?? i.quantidade_recebida) : Number(i.quantidade_base));
    if (!p.itens.some((i) => Number(i.quantidade_recebida) > 0)) throw new ErroDemo(422, 'nada_recebido', 'Informe o que chegou.');
    p.status = p.itens.every((i) => Number(i.quantidade_recebida) >= Number(i.quantidade_base)) ? 'recebido' : 'recebido_parcial';
    p.recebido_em = agoraMenos(0);
    p.versao++;
    return pedidoSaida(p);
  }],
  ['POST', new RegExp(`^estoque/pedidos/${U}/cancelar$`), GERENCIA, async ({ params, corpo }) => {
    const e = await corpo<{ versao: number; motivo: string }>();
    const p = acharPedido(params[0], e.versao);
    p.status = 'cancelado';
    p.cancelado_motivo = e.motivo;
    p.versao++;
    return pedidoSaida(p);
  }],
];

/** Desenho simples de um cupom/comprovante para a área "documento original" da conferência (só na demonstração). */
function desenharDocumento(c: CompraDemo | undefined): string {
  const linhas = c?.fonte_leitura === 'comprovante' || (!c?.itens.length && c?.despesa_origem_id)
    ? ['COMPROVANTE DE PIX', '', `Valor: R$ ${c?.totais.total ?? '—'}`, `Para: ${c?.fornecedor?.nome ?? '—'}`, 'Tipo: Pix', `Data: ${new Date(c?.emitida_em ?? Date.now()).toLocaleString('pt-BR', { timeZone: 'America/Fortaleza' })}`, '', 'ID: E1234567820261028DEMO']
    : [c?.fornecedor?.nome?.toUpperCase() ?? 'CUPOM FISCAL', 'NFC-e — DOCUMENTO AUXILIAR', '', ...(c?.leitura?.proximos ?? c?.itens ?? []).map((i) => `${i.descricao.slice(0, 26).padEnd(26, ' ')} ${Number(i.valor_liquido).toFixed(2).padStart(8, ' ')}`), '', `TOTAL R$ ${c?.totais.total ?? '—'}`];
  const corpo = linhas.map((l, k) => `<text x="24" y="${70 + k * 22}" font-family="monospace" font-size="14" fill="#333">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('');
  const h = Math.max(360, 120 + linhas.length * 22);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="${h}" viewBox="0 0 380 ${h}"><rect width="100%" height="100%" fill="#fffdf8"/><rect x="8" y="8" width="364" height="${h - 16}" fill="none" stroke="#ddd"/><text x="24" y="36" font-family="sans-serif" font-size="12" fill="#a05a14">DEMONSTRAÇÃO — documento fictício</text>${corpo}</svg>`;
}
