// DEMONSTRAÇÃO — Financeiro fictício (vendas, despesas, outras receitas, contas fixas, taxas, comprovantes da Júlia,
// banco e conciliação, participação simulada). Formatos das rotas /admin/financeiro* e /admin/arquivos* do backend;
// papéis como lá (gerência; categorias e fornecedores também para a operação; retiradas de sócios e participação só
// para o Proprietário — sigilo.py). Nada daqui é real nem sai do servidor de desenvolvimento.
//
// Atenção: este arquivo e roteador.ts se importam mutuamente. Tudo que vem do roteador é usado só DENTRO de funções
// (o estado é montado na primeira requisição) e os papéis são constantes locais — no import circular, as constantes
// do roteador ainda não existem quando este módulo é avaliado.
import type { Rota, Contexto } from './roteador';
import { ErroDemo, hojeFortaleza, dia, instante, sorteio, resposta, exigirMotivo, paginar } from './roteador';
import type { Papel } from '../../lib/sessao';
import type {
  Categoria, DespesaSaida, ParcelaSaida, PagamentoSaida, Recorrencia, ContaDaExclusao, DocumentoRevisao, ContaBancaria, Importacao,
  MovimentoBancario, NivelConciliacao, ContaPagar, Lancamento, MesEvolucao, ResultadoMes, Qualidade,
  NivelQualidade, ItemFechamento, EstadoConciliacao, EstadoContaMes, FormaPagamento, TaxaPagamento, MeioPdv,
  AgrupamentoVendas, PeriodoVendas, SimulacaoParticipacao, MovimentoBancario as Mov, TipoDocumento,
  ContaPagadoraCadastro, Pendencia, Responsavel, Tratamento, MovimentoAcerto, ItemDetalhe, Regime,
  ExtratoPagamento, PendenciasBanco, TipoPendenciaBanco, EstadoContasBancarias, PreviaQuitacao, QuitacaoDefinitiva, TipoQuitacao } from '../../lib/tipos/financeiro';
import type { RadarInsight, VisaoGeral } from '../../lib/tipos/visao-geral';

const TODOS: Papel[] = ['admin', 'gerente', 'operador'];
const GERENCIA: Papel[] = ['admin', 'gerente'];
const ADMIN: Papel[] = ['admin'];

// Categorias como no banco depois da 0019 (§5.7): as 7 do Âmbar ativas nas duas unidades; as antigas continuam no
// cadastro (lançamentos as usam) mas não valem em unidade nenhuma; "Sem categoria" é o estado pendente.
interface CategoriaDemo extends Categoria { ativas: Set<string> }
const UNIDADES: Record<string, number> = { ambar_cafe: 1, ambar_teste: 11 };
const AMBAS = () => new Set(Object.keys(UNIDADES));
const C = (codigo: string, nome: string, grupo: Categoria['grupo'], extra: Partial<CategoriaDemo> = {}): CategoriaDemo =>
  ({ codigo, nome, grupo, aliases: [], ativo: true, descricao: null, padrao: false, ordem: 200, pendencia: false, ativas: new Set<string>(), ...extra });
const CATEGORIAS: CategoriaDemo[] = [
  C('compras_insumos', 'Insumos', 'compras_estoque', { ordem: 10, padrao: true, ativas: AMBAS(), descricao: 'Alimentos e bebidas que viram produto: hortifruti, laticínios, café, farinhas.', aliases: ['insumo', 'insumos', 'hortifruti', 'mercado', 'atacado', 'feira'] }),
  C('embalagens', 'Embalagens', 'compras_estoque', { ordem: 20, padrao: true, ativas: AMBAS(), descricao: 'Descartáveis e embalagens de entrega.', aliases: ['embalagem', 'descartavel', 'copo', 'sacola', 'guardanapo'] }),
  C('folha', 'Folha', 'pessoal', { ordem: 30, padrao: true, ativas: AMBAS(), descricao: 'Salários, diárias, encargos e benefícios da equipe.', aliases: ['salario', 'folha', 'diaria', 'vale transporte', 'fgts', 'inss'] }),
  C('fixo', 'Fixo', 'ocupacao', { ordem: 35, padrao: true, ativas: AMBAS(), descricao: 'Aluguel, energia, água, gás, internet e sistemas.', aliases: ['aluguel', 'energia', 'luz', 'agua', 'gas', 'internet', 'condominio', 'iptu'] }),
  C('operacional', 'Operacional', 'operacional', { ordem: 40, padrao: true, ativas: AMBAS(), descricao: 'Xerox, papelaria, limpeza, transporte, manutenção, marketing e despesas gerais.', aliases: ['xerox', 'papelaria', 'limpeza', 'transporte', 'uber', 'manutencao', 'conserto', 'marketing'] }),
  C('obras_e_equipamentos', 'Obras e equipamentos', 'investimento', { ordem: 50, padrao: true, ativas: AMBAS(), descricao: 'Aquisição de equipamento e obra (fora do resultado). Conserto e manutenção são Operacional.', aliases: ['obra', 'reforma', 'equipamento', 'freezer', 'forno'] }),
  C('impostos', 'Tributos', 'impostos', { ordem: 60, padrao: true, ativas: AMBAS(), descricao: 'DAS, ISS, taxas e impostos.', aliases: ['imposto', 'das', 'simples', 'iss', 'tributo'] }),
  // antigas (antes da 0019): no cadastro, fora de uso nas unidades
  C('bebidas_revenda', 'Bebidas para revenda', 'compras_estoque'), C('encargos', 'Encargos (INSS, FGTS)', 'pessoal'), C('diarias_extras', 'Extras', 'pessoal'), C('beneficios', 'Benefícios (VT, alimentação)', 'pessoal'), C('pro_labore', 'Pró-labore', 'pessoal'),
  C('aluguel', 'Aluguel', 'ocupacao'), C('condominio_iptu', 'Condomínio e IPTU', 'ocupacao'), C('energia', 'Energia', 'ocupacao'), C('agua', 'Água', 'ocupacao'), C('gas', 'Gás', 'ocupacao'),
  C('limpeza_higiene', 'Limpeza e higiene', 'operacional'), C('manutencao', 'Manutenção', 'operacional'), C('transporte', 'Transporte', 'operacional'), C('sistemas_assinaturas', 'Sistemas e assinaturas', 'operacional'), C('servicos_terceiros', 'Serviços de terceiros', 'operacional'), C('utensilios', 'Utensílios', 'operacional'), C('outras_operacionais', 'Outras despesas operacionais', 'operacional'),
  C('marketing', 'Marketing', 'marketing'), C('tarifas_bancarias', 'Tarifas bancárias', 'financeiro'), C('taxas_cartao', 'Taxas de cartão', 'financeiro'), C('juros', 'Juros e multas', 'financeiro'),
  C('obras_reformas', 'Obras e reformas', 'investimento'), C('equipamentos', 'Equipamentos', 'investimento'), C('distribuicao_socios', 'Distribuição aos sócios', 'retirada'), C('repasse_taxa_servico', 'Repasse da taxa de serviço', 'repasse'),
  C('a_classificar', 'Sem categoria', 'pendente', { ordem: 999, pendencia: true }),
];
const grupoDe = (cat: string) => CATEGORIAS.find((c) => c.codigo === cat)?.grupo ?? 'operacional';

/** Unidade da consulta (a ponte manda ?unidade= do topo). */
function unidadeDa(q: URLSearchParams): string {
  const u = q.get('unidade') ?? 'ambar_cafe';
  if (!(u in UNIDADES)) throw new ErroDemo(403, 'acesso_negado', 'Você não tem acesso a esta unidade.');
  return u;
}
const idUnidade = (q: URLSearchParams) => UNIDADES[unidadeDa(q)];
const codigoUnidade = (id: number) => Object.entries(UNIDADES).find(([, v]) => v === id)?.[0] ?? 'ambar_cafe';
const valeNa = (c: CategoriaDemo, unidade: string) => c.ativo && !c.pendencia && c.ativas.has(unidade);
function saidaCategoria(c: CategoriaDemo, unidade: string | null): Categoria {
  const { ativas, ...resto } = c;
  const em_uso = E.despesas.filter((d) => d.categoria_codigo === c.codigo).length + E.recorrencias.filter((r) => r.categoria_codigo === c.codigo).length;
  return { ...resto, aliases: [...c.aliases], ativa_na_unidade: unidade === null ? null : c.pendencia || ativas.has(unidade), unidades: [...ativas], em_uso };
}
/** Lançamento novo só com categoria ativa na unidade (a pendência sempre vale): senão 422, como o backend. */
function exigirCategoria(codigo: string | undefined | null, unidade: string) {
  if (!codigo || codigo === 'a_classificar') return;
  const c = CATEGORIAS.find((x) => x.codigo === codigo);
  if (!c) throw new ErroDemo(422, 'categoria_inexistente', 'Categoria inexistente.');
  if (!valeNa(c, unidade)) throw new ErroDemo(422, 'categoria_inativa_na_unidade', `A categoria “${c.nome}” não está ativa nesta unidade.`);
}

interface Fornecedor { id: string; nome: string; documento: string | null; ativo?: boolean; origem?: string }
interface Despesa extends DespesaSaida { historico: NonNullable<DespesaSaida['historico']> }
interface Venda { dia: string; total: number; vendas: number }
interface Vinculo { id: string; movimento_id: string; acao: string; tipo: string; valor: string; descricao: string; situacao: 'ativa' | 'desfeita'; criado_em: string; desfeito_em: string | null; motivo: string | null; pagamento_id?: string; pagamento_criado?: string; despesa_criada?: string }
interface Arquivo { id: string; mime: string; titulo: string; linhas: string[] }

const E: {
  pronto: boolean;
  seq: number;
  fornecedores: Fornecedor[];
  despesas: Despesa[];
  vendas: Venda[];
  receitas: ReceitaDemo[];
  taxas: TaxaPagamento[];
  recorrencias: Recorrencia[];
  documentos: DocDemo[];
  contas: ContaBancaria[];
  importacoes: Importacao[];
  movimentos: MovimentoBancario[];
  vinculos: Vinculo[];
  arquivos: Map<string, Arquivo>;
  apuracoes: Map<string, { status: 'rascunho' | 'conferida' | 'fechada'; excecao: { motivo: string; por: string } | null }>;
  mesesConciliados: Set<string>;
} = { pronto: false, seq: 0, fornecedores: [], despesas: [], vendas: [], receitas: [], taxas: [], recorrencias: [], documentos: [], contas: [], importacoes: [], movimentos: [], vinculos: [], arquivos: new Map(), apuracoes: new Map(), mesesConciliados: new Set() };

// Outras receitas (como o backend, 0027): só as categorias operacionais entram na receita.
interface ReceitaDemo {
  id: string; descricao: string; valor: string; competencia: string; recebido_em: string | null; status: 'confirmada' | 'cancelada';
  chave?: string | null; categoria: string; forma_recebimento: string | null; origem: string | null; observacao: string | null; versao: number;
}
const CATEGORIAS_RECEITA: [string, string, boolean][] = [
  ['locacao_espaco', 'Locação do espaço', true], ['evento', 'Evento faturado', true], ['servico', 'Serviço prestado', true],
  ['outra_operacional', 'Outra receita operacional', true], ['reembolso', 'Reembolso', false], ['rendimento', 'Rendimento financeiro', false],
  ['emprestimo', 'Empréstimo recebido', false], ['aporte_socio', 'Aporte de sócio', false],
  ['transferencia_entre_contas', 'Transferência entre contas', false], ['outra_nao_operacional', 'Outra entrada fora do faturamento', false],
];
const FORMAS_RECEBIMENTO: [string, string][] = [['pix', 'PIX'], ['dinheiro', 'Dinheiro'], ['cartao_credito', 'Cartão de crédito'], ['cartao_debito', 'Cartão de débito'], ['transferencia', 'Transferência'], ['boleto', 'Boleto'], ['outro', 'Outro']];
const receitaOperacional = (c: string) => CATEGORIAS_RECEITA.some(([k, , op]) => k === c && op);
const saidaReceita = (r: ReceitaDemo) => ({
  id: r.id, unidade_negocio_id: 1, descricao: r.descricao, valor: r.valor, competencia: r.competencia, recebido_em: r.recebido_em,
  situacao_recebimento: r.recebido_em ? 'recebida' : 'pendente', categoria: r.categoria, operacional: receitaOperacional(r.categoria),
  forma_recebimento: r.forma_recebimento, origem: r.origem, observacao: r.observacao, arquivo_id: null, status: r.status, versao: r.versao,
  criado_por: 'Demonstração', criado_em: agora(), atualizado_por: null, atualizado_em: null, cancelado_em: null, cancelado_motivo: null,
});
interface ReceitaCorpo { descricao?: string; valor?: string; competencia?: string; recebido_em?: string | null; categoria?: string; forma_recebimento?: string | null; origem?: string | null; observacao?: string | null; ciente_duplicidade?: boolean; versao?: number; motivo?: string; marcar_pendente?: boolean }
function duplicidadeReceita(valor: string, competencia: string, exceto?: string) {
  const venda = E.vendas.find((v) => v.dia === competencia && d2(v.total) === valor);
  if (venda) throw new ErroDemo(409, 'possivel_venda_pdv', 'Há venda do PDV com este valor no mesmo dia. Venda de balcão já entra pela Eyemobile: confirme só se for outro dinheiro.');
  const igual = E.receitas.find((r) => r.id !== exceto && r.status === 'confirmada' && r.valor === valor && r.competencia === competencia);
  if (igual) throw new ErroDemo(409, 'receita_parecida', 'Já existe uma receita com este valor nesta data. Confirme só se for outra.');
}

const id = () => `f${String(++E.seq).padStart(7, '0')}-0000-4000-8000-00000000demo`;
const d2 = (n: number) => n.toFixed(2);
const mesDe = (iso: string) => iso.slice(0, 7);
const ultimoDia = (mes: string) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m, 0, 12)).toISOString().slice(0, 10); };
const mesMais = (mes: string, n: number) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1, 12)).toISOString().slice(0, 7); };
const diaNoMes = (mes: string, d: number) => `${mes}-${String(Math.min(d, Number(ultimoDia(mes).slice(8)))).padStart(2, '0')}`;
const agora = () => new Date().toISOString();

function arquivoFalso(titulo: string, linhas: string[]): string {
  const a: Arquivo = { id: id(), mime: 'image/svg+xml', titulo, linhas };
  E.arquivos.set(a.id, a);
  return a.id;
}

/** Documento do grupo como a Júlia grava (§5.2), pendente na unidade dada. `resolvido` = situação depois de resolver. */
type DocDemo = DocumentoRevisao & { resolvido?: string; unidade: string };
function docJulia(o: Partial<DocumentoRevisao> & Pick<DocumentoRevisao, 'tipo_documento' | 'extraido' | 'arquivo_id' | 'criado_em'>, unidade = 'ambar_cafe'): DocDemo {
  const d: DocDemo = {
    id: id(), unidade_negocio_id: UNIDADES[unidade], situacao: 'pendente', legenda: null, autor_nome: null, extraido_original: null, corrigido_por: null, corrigido_em: null, versao: 1,
    motivos: [], candidatas: [], contas_candidatas: [], pagamentos_candidatos: [], despesas_candidatas: [], despesa_id: null, pagamento_id: null, compra_id: null,
    categoria_codigo: null, classificacao: {}, ...o, unidade,
  };
  E.documentos.push(d);
  return d;
}

function fornecedor(nome: string, documento: string | null = null): Fornecedor {
  let f = E.fornecedores.find((x) => x.nome === nome);
  if (!f) E.fornecedores.push((f = { id: id(), nome, documento }));
  return f;
}

function novaDespesa(o: { descricao: string; valor: number; competencia: string; categoria: string; fornecedor?: Fornecedor | null; origem: string; status?: Despesa['status']; motivos?: string[]; recorrencia_id?: string | null; valor_previsto?: number; valor_a_confirmar?: boolean; parcelas: { vencimento: string; valor: number; paga_em?: string | null; forma?: FormaPagamento; parcial?: number }[]; arquivo_id?: string | null; compra_id?: string | null }): Despesa {
  const parcelas: ParcelaSaida[] = o.parcelas.map((p, i) => {
    const pagamentos: PagamentoSaida[] = [];
    const pago = p.paga_em ? (p.parcial ?? p.valor) : 0;
    if (p.paga_em) pagamentos.push({ id: id(), valor: d2(pago), pago_em: p.paga_em, forma: p.forma ?? 'pix', identificador_transacao: null, arquivo_id: null, origem: o.origem === 'recorrencia' ? 'painel' : o.origem, conciliacao: 'manual', registrado_por: 'Gabriela (demo)', criado_em: instante(p.paga_em, '10:00'), estornado_em: null, estorno_motivo: null });
    return { id: id(), numero: i + 1, vencimento: p.vencimento, valor: d2(p.valor), valor_pago: d2(pago), saldo: d2(p.valor - pago), situacao: p.valor - pago < 0.005 ? 'paga' : 'aberta', pagamentos };
  });
  const d: Despesa = {
    id: id(), unidade_negocio_id: 1, descricao: o.descricao, valor: d2(o.valor), competencia: o.competencia, categoria_codigo: o.categoria, grupo: grupoDe(o.categoria),
    fornecedor: o.fornecedor ? { id: o.fornecedor.id, nome: o.fornecedor.nome, documento: o.fornecedor.documento ? `${o.fornecedor.documento.slice(0, 2)}.***.***/****-${o.fornecedor.documento.slice(-2)}` : null } : null,
    origem: o.origem, status: o.status ?? 'confirmada', motivos_revisao: o.motivos ?? [], valor_a_confirmar: o.valor_a_confirmar ?? false, compra_id: o.compra_id ?? null, recorrencia_id: o.recorrencia_id ?? null,
    arquivo_id: o.arquivo_id ?? null, versao: 1, criado_por: o.origem === 'julia' ? 'Júlia (grupo da equipe)' : 'Gabriela (demo)', criado_em: instante(o.competencia, '09:30'), confirmado_em: o.status === 'em_revisao' ? null : instante(o.competencia, '09:31'),
    cancelado_em: null, cancelado_motivo: null, parcelas, rateio: [], valor_previsto: o.valor_previsto !== undefined ? d2(o.valor_previsto) : null, historico: [{ em: instante(o.competencia, '09:30'), acao: 'criar', ator: o.origem === 'julia' ? 'Júlia' : 'Gabriela (demo)', ator_tipo: o.origem === 'julia' ? 'integracao' : 'usuario', dados: null }],
  };
  E.despesas.push(d);
  return d;
}

/** 0043: como o backend — tira espaços sobrando; vazio = sem observação. */
const obsDemo = (t?: string | null) => (t ?? '').trim().slice(0, 1000) || null;

/** Geradas pela recorrência (só por recorrencia_id), como o backend separa na exclusão. */
function classificarGeradas(recorrenciaId: string) {
  const hoje = hojeFortaleza();
  const g: { remover: ContaDaExclusao[]; vencidas: ContaDaExclusao[]; preservadas: ContaDaExclusao[] } = { remover: [], vencidas: [], preservadas: [] };
  for (const d of E.despesas.filter((x) => x.recorrencia_id === recorrenciaId && x.status !== 'cancelada').sort((a, b) => a.competencia.localeCompare(b.competencia))) {
    const vencimento = d.parcelas.map((p) => p.vencimento).sort()[0] ?? null;
    const pago = d.parcelas.reduce((t, p) => t + Number(p.valor_pago), 0);
    const linha: ContaDaExclusao = { despesa_id: d.id, descricao: d.descricao, competencia: d.competencia, vencimento, valor: d.valor, valor_pago: d2(pago), status: d.status };
    if (pago > 0 || d.parcelas.some((p) => p.pagamentos.length)) g.preservadas.push({ ...linha, motivo: 'tem pagamento' });
    else if (d.compra_id) g.preservadas.push({ ...linha, motivo: 'ligada a uma compra' });
    else if (vencimento && vencimento < hoje) g.vencidas.push(linha);
    else g.remover.push(linha);
  }
  return g;
}

function montar() {
  if (E.pronto) return;
  E.pronto = true;
  const rnd = sorteio(7);
  const hoje = hojeFortaleza();
  const mesAtual = mesDe(hoje);
  // Vendas do PDV: os últimos ~6 meses (o Âmbar fictício abriu há meio ano). Segunda fechado.
  for (let i = 185; i >= 0; i--) {
    const d = dia(-i, hoje);
    const sem = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (sem === 1) continue;
    const base = sem === 0 || sem === 6 ? 6200 : 3400;
    const crescimento = 0.75 + (185 - i) / 185 * 0.35;
    const total = Math.round(base * crescimento * (0.82 + rnd() * 0.36) * 100) / 100;
    E.vendas.push({ dia: d, total, vendas: Math.round(total / (44 + rnd() * 10)) });
  }
  // Contas fixas
  const rec = (descricao: string, categoria: string, valor: number, diaV: number, variavel: boolean, forn: Fornecedor): Recorrencia => {
    const r: Recorrencia = { id: id(), descricao, categoria_codigo: categoria, fornecedor: { id: forn.id, nome: forn.nome }, valor_previsto: d2(valor), valor_variavel: variavel, dia_vencimento: diaV, intervalo_meses: 1, inicio: `${mesMais(mesAtual, -6)}-01`, fim: null, antecedencia_dias: 10, ativo: true, versao: 1, proximas: [] };
    E.recorrencias.push(r);
    return r;
  };
  const enel = fornecedor('Enel Distribuição Ceará', '07047251000170');
  const fixas = [
    rec('Aluguel da loja', 'aluguel', 14500, 5, false, fornecedor('Imobiliária Aldeota', '12345678000190')),
    rec('Energia elétrica', 'energia', 2600, 18, true, enel),
    rec('Internet e telefone', 'sistemas_assinaturas', 289.9, 10, false, fornecedor('Brisanet', '04601397000128')),
    rec('Sistema do PDV', 'sistemas_assinaturas', 349, 12, false, fornecedor('Eyemobile', '11222333000144')),
    rec('Contabilidade', 'servicos_terceiros', 1350, 20, false, fornecedor('Contábil Fortaleza', '22333444000155')),
    rec('Folha de pagamento', 'folha', 31800, 5, true, fornecedor('Equipe Âmbar', null)),
    rec('Vale-transporte', 'beneficios', 1900, 1, true, fornecedor('Sindiônibus', '05666777000188')),
  ];
  for (let m = -5; m <= 0; m++) {
    const mes = mesMais(mesAtual, m);
    for (const r of fixas) {
      const venc = diaNoMes(mes, r.dia_vencimento);
      const variacao = r.valor_variavel ? 0.88 + rnd() * 0.24 : 1;
      const valor = Number(r.valor_previsto) * variacao;
      const futuro = venc > hoje;
      const paga = !futuro && !(m === 0 && r.categoria_codigo === 'energia') && !(m === 0 && r.categoria_codigo === 'servicos_terceiros' && venc < hoje);
      novaDespesa({ descricao: `${r.descricao} — ${mes.split('-').reverse().join('/')}`, valor: paga || !r.valor_variavel ? valor : Number(r.valor_previsto), competencia: venc, categoria: r.categoria_codigo, fornecedor: E.fornecedores.find((f) => f.id === r.fornecedor!.id), origem: 'recorrencia', recorrencia_id: r.id, valor_previsto: Number(r.valor_previsto), valor_a_confirmar: r.valor_variavel && !paga, parcelas: [{ vencimento: venc, valor: paga || !r.valor_variavel ? valor : Number(r.valor_previsto), paga_em: paga ? venc : null, forma: r.categoria_codigo === 'folha' ? 'transferencia' : r.categoria_codigo === 'aluguel' ? 'boleto' : 'pix' }] });
    }
    // Compras de insumos e despesas avulsas do mês
    const sups = [fornecedor('Atacadão Fortaleza', '75315333000109'), fornecedor('Laticínios Serra Azul', '33444555000166'), fornecedor('Hortifruti Mucuripe', '44555666000177'), fornecedor('Café Pilão Distribuidora', '55666777000188')];
    for (let k = 0; k < 9; k++) {
      const dd = diaNoMes(mes, 2 + Math.floor(rnd() * 26));
      if (dd > hoje) continue;
      const f = sups[Math.floor(rnd() * sups.length)];
      const v = 380 + rnd() * 2600;
      novaDespesa({ descricao: `Compra ${f.nome.split(' ')[0]}`, valor: v, competencia: dd, categoria: 'compras_insumos', fornecedor: f, origem: rnd() < 0.6 ? 'compra' : 'julia', parcelas: [{ vencimento: dd, valor: v, paga_em: dd, forma: 'pix' }], compra_id: id() });
    }
    const avulsas: [string, string, number][] = [['Material de limpeza', 'limpeza_higiene', 410], ['Gás de cozinha', 'gas', 640], ['Impulsionamento Instagram', 'marketing', 800], ['Conserto da máquina de café', 'manutencao', 520], ['DAS — Simples Nacional', 'impostos', 0.06], ['Tarifas bancárias', 'tarifas_bancarias', 89.9]];
    for (const [desc, cat, v] of avulsas) {
      const dd = diaNoMes(mes, cat === 'impostos' ? 20 : 3 + Math.floor(rnd() * 24));
      if (dd > hoje) continue;
      const receitaAnterior = E.vendas.filter((x) => mesDe(x.dia) === mesMais(mes, -1)).reduce((s, x) => s + x.total, 0);
      const valor = cat === 'impostos' ? Math.max(1200, receitaAnterior * v) : v * (0.8 + rnd() * 0.4);
      novaDespesa({ descricao: desc, valor, competencia: dd, categoria: cat, origem: rnd() < 0.5 ? 'julia' : 'painel', parcelas: [{ vencimento: dd, valor, paga_em: dd, forma: 'pix' }] });
    }
  }
  // Mês atual: uma compra parcelada (freezer) e duas despesas para revisar
  const freezer = novaDespesa({ descricao: 'Freezer horizontal 2 portas', valor: 5400, competencia: dia(-20, hoje), categoria: 'equipamentos', fornecedor: fornecedor('Refrigeração Nordeste', '66777888000199'), origem: 'painel', parcelas: [0, 1, 2].map((i) => ({ vencimento: dia(-20 + i * 30, hoje), valor: 1800, paga_em: i === 0 ? dia(-20, hoje) : null, forma: 'boleto' as FormaPagamento })) });
  void freezer;
  novaDespesa({ descricao: 'Pix — Distribuidora Bom Preço', valor: 236.4, competencia: dia(-2, hoje), categoria: 'a_classificar', origem: 'julia', status: 'em_revisao', motivos: ['categoria_a_classificar'], parcelas: [{ vencimento: dia(-2, hoje), valor: 236.4, paga_em: dia(-2, hoje) }], arquivo_id: arquivoFalso('Comprovante Pix', ['Pix enviado', 'R$ 236,40', 'Distribuidora Bom Preço', `${dia(-2, hoje)} 10:42`]) });
  // 0097: passagens pagas por menos que o previsto (R$ 175,80 × R$ 166,20): a pessoa confirma o valor definitivo.
  const vt = novaDespesa({ descricao: 'Passagens da equipe (semana passada)', valor: 175.8, competencia: dia(-7, hoje), categoria: 'operacional', origem: 'painel', parcelas: [{ vencimento: dia(-3, hoje), valor: 175.8 }] });
  vt.itens = [['Sônia', '57.60'], ['Vitoriano', '60.60'], ['Rita', '57.60']].map(([descricao, v]) => ({ id: id(), descricao, valor_base: v, total: v }));
  for (const [n, v] of [48, 60.6, 57.6].entries()) pagarParcela(vt.parcelas[0].id, v, dia(-3, hoje), 'pix', 'painel', null, 0, vt.itens[n].id!);
  novaDespesa({ descricao: 'Reforma do toldo do jardim', valor: 7900, competencia: dia(-1, hoje), categoria: 'manutencao', origem: 'julia', status: 'em_revisao', motivos: ['acima_do_limite'], fornecedor: fornecedor('Toldos Ceará', '77888999000100'), parcelas: [{ vencimento: dia(9, hoje), valor: 7900 }], arquivo_id: arquivoFalso('Orçamento aprovado', ['Toldos Ceará', 'Reforma toldo', 'R$ 7.900,00']) });
  E.receitas.push({ id: id(), descricao: 'Evento corporativo — café da manhã (faturado)', valor: '4800.00', competencia: dia(-9, hoje), recebido_em: dia(-2, hoje), status: 'confirmada', categoria: 'evento', forma_recebimento: 'transferencia', origem: null, observacao: null, versao: 1 });
  // Taxas do contrato da adquirente: uma vigência antiga do crédito e as atuais.
  const taxa = (meio: MeioPdv, t: string, prazo: number, desde: string) => E.taxas.push({ id: E.taxas.length + 1, meio, taxa_percentual: t, prazo_dias: prazo, vigente_de: desde });
  taxa('credito', '3.490', 30, `${mesMais(mesAtual, -6)}-01`);
  taxa('credito', '3.150', 30, `${mesMais(mesAtual, -2)}-01`);
  taxa('debito', '1.390', 1, `${mesMais(mesAtual, -6)}-01`);
  taxa('pix', '0.990', 0, `${mesMais(mesAtual, -6)}-01`);

  // Comprovantes da Júlia pendentes
  const energiaAberta = E.despesas.find((d) => d.categoria_codigo === 'energia' && d.parcelas[0].situacao === 'aberta')!;
  const contab = E.despesas.find((d) => d.categoria_codigo === 'servicos_terceiros' && d.parcelas[0].situacao === 'aberta');
  void contab;
  const minutos = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  // Comprovante que paga a conta de energia em aberto (pagar_parcela).
  docJulia({
    tipo_documento: 'comprovante_pagamento', legenda: 'paguei a luz', autor_nome: 'Otávio (equipe)', motivos: ['conta_compativel', 'valor_a_confirmar'],
    extraido: { valor: '2481.37', data: dia(0, hoje), recebedor_nome: 'ENEL DISTRIBUICAO CEARA', recebedor_documento: '07.047.251/0001-70', identificador_transacao: 'E00416968202610281342abcdEF12', forma: 'pix', categoria_sugerida: 'fixo' },
    categoria_codigo: 'fixo', classificacao: { codigo: 'fixo', origem: 'legenda', confianca: 'alta', opcoes: [] },
    candidatas: [{ parcela_id: energiaAberta.parcelas[0].id, despesa_id: energiaAberta.id, vencimento: energiaAberta.parcelas[0].vencimento, saldo: energiaAberta.parcelas[0].saldo, descricao: energiaAberta.descricao, fornecedor: 'Enel Distribuição Ceará', forca: 'forte', evidencias: ['mesmo_beneficiario', 'identificador_da_transacao'], faltando: ['valor_exato', 'obrigacao_definida'] }],
    arquivo_id: arquivoFalso('Comprovante Pix', ['Pix enviado', 'R$ 2.481,37', 'ENEL DISTRIBUICAO CEARA', 'CNPJ 07.047.251/0001-70']), criado_em: minutos(50),
  });
  // Boleto que pode ser uma conta já lançada (vincular_despesa; nunca "marcar como paga").
  const honorarios = novaDespesa({ descricao: 'Honorários contábeis', valor: 1350, competencia: dia(-2, hoje), categoria: 'operacional', fornecedor: fornecedor('Contábil Fortaleza', '22333444000155'), origem: 'painel', parcelas: [{ vencimento: dia(3, hoje), valor: 1350 }] });
  docJulia({
    tipo_documento: 'boleto', legenda: 'boleto da contabilidade', autor_nome: 'Gabriela (demo)', motivos: ['pode_ser_conta_lancada'],
    extraido: { valor: '1350.00', vencimento: dia(3, hoje), recebedor_nome: 'CONTABIL FORTALEZA LTDA', linha_digitavel: '23793.38128 60000.000003 00000.000400 1 98760000135000', categoria_sugerida: 'operacional' },
    categoria_codigo: 'operacional', classificacao: { codigo: 'operacional', origem: 'fornecedor', confianca: 'alta', opcoes: [] },
    contas_candidatas: [{ parcela_id: honorarios.parcelas[0].id, despesa_id: honorarios.id, descricao: honorarios.descricao, fornecedor: 'Contábil Fortaleza', saldo: honorarios.parcelas[0].saldo, vencimento: honorarios.parcelas[0].vencimento, valor_a_confirmar: false }],
    arquivo_id: arquivoFalso('Boleto', ['Boleto bancário', 'Contábil Fortaleza', 'R$ 1.350,00']), criado_em: minutos(26 * 60),
  });
  // Nota fiscal: vira conta a pagar (nunca paga sozinha).
  docJulia({
    tipo_documento: 'nota_compra', legenda: 'nota do hortifruti', autor_nome: 'Otávio (equipe)', motivos: ['nota_sem_sinal_objetivo'],
    extraido: { valor: '418.90', data: dia(-1, hoje), vencimento: dia(14, hoje), recebedor_nome: 'HORTIFRUTI MUCURIPE', descricao: 'NFC-e 004512', categoria_sugerida: 'compras_insumos' },
    categoria_codigo: 'compras_insumos', classificacao: { codigo: 'compras_insumos', origem: 'fornecedor', confianca: 'alta', opcoes: [] },
    arquivo_id: arquivoFalso('NFC-e', ['Hortifruti Mucuripe', 'NFC-e 004512', 'Banana, morango, hortelã…', 'Total R$ 418,90']), criado_em: minutos(4 * 60),
  });
  // Xerox: a legenda decide a categoria (Operacional); a data lida veio errada (ano trocado).
  docJulia({
    tipo_documento: 'comprovante_pagamento', legenda: 'xerox dos cardápios', autor_nome: 'Otávio (equipe)', motivos: ['data_suspeita'],
    extraido: { valor: '18.50', data: dia(-730, hoje), recebedor_nome: 'COPIADORA CENTRAL', forma: 'pix', categoria_sugerida: 'operacional' },
    categoria_codigo: 'operacional', classificacao: { codigo: 'operacional', origem: 'legenda', confianca: 'alta', opcoes: [], ia: { codigo: 'operacional', sugeriu: 'operacional', confianca: 'alta', alternativas: [], natureza: 'despesa' } },
    arquivo_id: arquivoFalso('Comprovante Pix', ['Pix enviado', 'R$ 18,50', 'Copiadora Central', 'xerox']), criado_em: minutos(35),
  });
  // Comprovante sem data: fica pendente até a gerência dizer quando foi pago.
  docJulia({
    tipo_documento: 'comprovante_pagamento', legenda: 'produtos de limpeza', autor_nome: 'Gabriela (demo)', motivos: ['sem_data'],
    extraido: { valor: '64.00', recebedor_nome: 'LIMPEZA TOTAL DISTRIBUIDORA', forma: 'pix', categoria_sugerida: 'operacional' },
    categoria_codigo: 'operacional', classificacao: { codigo: 'operacional', origem: 'legenda_ia', confianca: 'alta', opcoes: [] },
    arquivo_id: arquivoFalso('Comprovante Pix', ['Pix enviado', 'R$ 64,00', 'Limpeza Total', 'data ilegível']), criado_em: minutos(80),
  });
  // Comprovante de um pagamento já lançado à mão (vincular_pagamento).
  const gas = novaDespesa({ descricao: 'Gás de cozinha — botijões', valor: 180, competencia: dia(-1, hoje), categoria: 'fixo', fornecedor: fornecedor('Gás do Bairro', null), origem: 'painel', parcelas: [{ vencimento: dia(-1, hoje), valor: 180, paga_em: dia(-1, hoje), forma: 'pix' }] });
  const pgGas = gas.parcelas[0].pagamentos[0];
  docJulia({
    tipo_documento: 'comprovante_pagamento', legenda: 'pix do gás', autor_nome: 'Otávio (equipe)', motivos: ['pode_ser_pagamento_registrado'],
    extraido: { valor: '180.00', data: dia(-1, hoje), recebedor_nome: 'GAS DO BAIRRO', identificador_transacao: 'E00416968202610291200gasGAS1', forma: 'pix', categoria_sugerida: 'fixo' },
    categoria_codigo: 'fixo', classificacao: { codigo: 'fixo', origem: 'legenda', confianca: 'alta', opcoes: [] },
    pagamentos_candidatos: [{ pagamento_id: pgGas.id, parcela_id: gas.parcelas[0].id, despesa_id: gas.id, pago_em: pgGas.pago_em, valor: pgGas.valor, forma: pgGas.forma, descricao: gas.descricao, fornecedor: 'Gás do Bairro' }],
    arquivo_id: arquivoFalso('Comprovante Pix', ['Pix enviado', 'R$ 180,00', 'Gás do Bairro']), criado_em: minutos(20),
  });
  // Documento ambíguo: a legenda fala de boleto, a IA leu um Pix. Ninguém sabe se está pago: a gerência diz.
  docJulia({
    tipo_documento: 'ambiguo', legenda: 'boleto do toldo', autor_nome: 'Gabriela (demo)', motivos: ['tipo_em_conflito', 'documento_ambiguo'],
    extraido: { valor: '350.00', data: dia(-1, hoje), recebedor_nome: 'TOLDOS CEARA' },
    categoria_codigo: null, classificacao: { codigo: null, origem: 'ambigua', confianca: 'baixa', opcoes: ['operacional', 'obras_e_equipamentos'] },
    arquivo_id: arquivoFalso('Documento', ['Toldos Ceará', 'R$ 350,00', 'boleto? pix?']), criado_em: minutos(15),
  });
  // Teste que entrou na unidade real sem #teste: a gerência leva para a unidade de testes.
  docJulia({
    tipo_documento: 'comprovante_pagamento', legenda: 'teste de envio da Júlia', autor_nome: 'Gabriela (demo)', motivos: ['documento_ambiguo'],
    extraido: { valor: '1.00', data: dia(0, hoje), recebedor_nome: 'TESTE JULIA', forma: 'pix' },
    categoria_codigo: null, classificacao: { codigo: null, origem: 'sem_evidencia', confianca: 'baixa', opcoes: [] },
    arquivo_id: arquivoFalso('Comprovante Pix', ['Pix enviado', 'R$ 1,00', 'teste']), criado_em: minutos(5),
  });
  // Despesa de teste lançada na unidade real (para "Mudar unidade").
  novaDespesa({ descricao: 'Teste lançado sem #teste', valor: 1, competencia: dia(0, hoje), categoria: 'operacional', origem: 'julia', parcelas: [{ vencimento: dia(0, hoje), valor: 1, paga_em: dia(0, hoje) }] });

  // Banco
  const conta: ContaBancaria = { id: id(), unidade_negocio_id: 1, instituicao: 'Itaú', codigo_banco: '341', apelido: 'Itaú principal', agencia: '…0421', conta: '…5520', reconhece_ofx: true, escopo: 'operacional', status: 'ativa', versao: 1, criado_em: instante(dia(-90, hoje)) };
  E.contas.push(conta);
  const reserva: ContaBancaria = { ...conta, id: id(), apelido: 'Itaú reserva', conta: '…9031', escopo: 'reserva', reconhece_ofx: false };
  E.contas.push(reserva);
  const mesAnterior = mesMais(mesAtual, -1);
  const imp = novaImportacao(conta, 'ofx', `${mesAnterior}-01`, ultimoDia(mesAnterior), 'arquivo');
  const impAtual = novaImportacao(conta, 'ofx', `${mesAtual}-01`, dia(-3, hoje) < `${mesAtual}-01` ? `${mesAtual}-01` : dia(-3, hoje), 'arquivo');
  // Mês anterior: tudo conciliado exceto 3 itens
  const pagos = E.despesas.filter((d) => mesDe(d.competencia) === mesAnterior && d.parcelas[0].pagamentos.length).slice(0, 12);
  for (const d of pagos) {
    const pg = d.parcelas[0].pagamentos[0];
    const m = mov(conta, imp.id, pg.pago_em, 'debito', Number(pg.valor), `PIX ENVIADO ${(d.fornecedor?.nome ?? d.descricao).toUpperCase()}`, 'vinculo_confirmado');
    m.situacao = 'conciliado';
    m.valor_conciliado = m.valor;
    m.saldo_a_conciliar = '0.00';
    E.vinculos.push({ id: id(), movimento_id: m.id, acao: 'vincular_pagamento', tipo: 'pagamento', valor: m.valor, descricao: d.descricao, situacao: 'ativa', criado_em: instante(pg.pago_em, '18:00'), desfeito_em: null, motivo: null, pagamento_id: pg.id });
  }
  mov(conta, imp.id, diaNoMes(mesAnterior, 14), 'debito', 45.9, 'TAR PACOTE SERVICOS', 'classificacao_pendente').classificacao_sugerida = null;
  const rep = mov(conta, imp.id, diaNoMes(mesAnterior, 16), 'credito', 18342.55, 'GETNET CREDITO VENDAS', 'possivel');
  rep.candidatos = [{ tipo: 'vendas', acao: 'liquidar_vendas', referencia: 'vendas-cartao', valor: '18712.40', data: diaNoMes(mesAnterior, 15), descricao: 'Vendas no cartão (dias 8 a 14)', pontuacao: 60, valor_exato: false, evidencias: [{ codigo: 'descricao_adquirente', texto: 'Descrição indica repasse da maquininha (Getnet).' }], alertas: ['periodo_e_taxa_a_conferir'], parametros: { meio: 'cartao', de: diaNoMes(mesAnterior, 8), ate: diaNoMes(mesAnterior, 14) } }];
  mov(conta, imp.id, diaNoMes(mesAnterior, 22), 'credito', 15000, 'TED RECEBIDA MARIANA SOCIA', 'sem_correspondencia');
  // Mês atual: propostas variadas
  const pagAtual = E.despesas.filter((d) => mesDe(d.competencia) === mesAtual && d.parcelas[0].pagamentos.length && d.origem !== 'julia').slice(0, 2);
  for (const d of pagAtual) {
    const pg = d.parcelas[0].pagamentos[0];
    const m = mov(conta, impAtual.id, pg.pago_em, 'debito', Number(pg.valor), `PIX ENVIADO ${(d.fornecedor?.nome ?? d.descricao).toUpperCase()}`, 'forte');
    m.candidatos = [{ tipo: 'pagamento', acao: 'vincular_pagamento', referencia: pg.id, valor: pg.valor, data: pg.pago_em, descricao: d.descricao, pontuacao: 95, valor_exato: true, evidencias: [{ codigo: 'data', texto: 'Pagamento registrado: mesmo dia.' }, { codigo: 'valor_exato', texto: `Mesmo valor (R$ ${pg.valor}).` }, { codigo: 'beneficiario', texto: 'Nome do fornecedor na descrição do banco.' }], alertas: [], parametros: { pagamento_id: pg.id } }];
  }
  const aluguelAberto = E.despesas.find((d) => d.categoria_codigo === 'aluguel' && mesDe(d.competencia) === mesAtual);
  if (aluguelAberto) {
    const p = aluguelAberto.parcelas[0];
    const m = mov(conta, impAtual.id, p.vencimento, 'debito', Number(p.valor), 'PAG BOLETO IMOBILIARIA ALDEOTA', p.situacao === 'paga' ? 'forte' : 'possivel');
    if (p.situacao === 'paga') m.candidatos = [{ tipo: 'pagamento', acao: 'vincular_pagamento', referencia: p.pagamentos[0].id, valor: p.valor, data: p.vencimento, descricao: aluguelAberto.descricao, pontuacao: 92, valor_exato: true, evidencias: [{ codigo: 'valor_exato', texto: 'Mesmo valor.' }, { codigo: 'beneficiario', texto: 'Imobiliária na descrição.' }], alertas: [], parametros: { pagamento_id: p.pagamentos[0].id } }];
  }
  const amb = mov(conta, impAtual.id, dia(-5, hoje) < `${mesAtual}-01` ? `${mesAtual}-01` : dia(-5, hoje), 'debito', 350, 'PIX ENVIADO 350,00', 'ambigua');
  amb.candidatos = [
    { tipo: 'parcela', acao: 'pagar_parcela', referencia: 'a', valor: '350.00', data: amb.data, descricao: 'Diária de garçom — sábado', pontuacao: 55, valor_exato: true, evidencias: [{ codigo: 'valor_exato', texto: 'Mesmo valor (R$ 350.00).' }], alertas: [], parametros: { parcela_id: id() } },
    { tipo: 'parcela', acao: 'pagar_parcela', referencia: 'b', valor: '350.00', data: amb.data, descricao: 'Diária de cozinha — domingo', pontuacao: 55, valor_exato: true, evidencias: [{ codigo: 'valor_exato', texto: 'Mesmo valor (R$ 350.00).' }], alertas: [], parametros: { parcela_id: id() } },
  ];
  mov(conta, impAtual.id, dia(-4, hoje) < `${mesAtual}-01` ? `${mesAtual}-01` : dia(-4, hoje), 'debito', 127.5, 'PIX ENVIADO PAPELARIA CENTRAL', 'sem_correspondencia');
  // 0042: saída de 574,96 para a conta de 500,00 (pago com juros).
  const diaMaquina = dia(-2, hoje) < `${mesAtual}-01` ? `${mesAtual}-01` : dia(-2, hoje);
  const maquina = novaDespesa({ descricao: 'Aluguel de Máquina de Café (extrato)', valor: 500, competencia: `${mesAtual}-01`, categoria: 'aluguel', origem: 'painel', parcelas: [{ vencimento: diaMaquina, valor: 500 }] });
  const saidaMaquina = mov(conta, impAtual.id, diaMaquina, 'debito', 574.96, 'PIX ENVIADO MAQUINA DE CAFE', 'possivel');
  saidaMaquina.candidatos = [{ tipo: 'parcela', acao: 'pagar_parcela', referencia: maquina.parcelas[0].id, valor: '500.00', data: diaMaquina, descricao: maquina.descricao, pontuacao: 32, valor_exato: false, evidencias: [{ codigo: 'vencimento', texto: 'Vence/venceu no mesmo dia.' }, { codigo: 'valor_menor', texto: 'O lançamento (R$ 500.00) é só parte desta movimentação (R$ 574.96).' }], alertas: ['cobre_so_parte'], parametros: { parcela_id: maquina.parcelas[0].id } }];
  const tarifa = mov(conta, impAtual.id, `${mesAtual}-01`, 'debito', 45.9, 'TAR PACOTE SERVICOS', 'classificacao_pendente');
  tarifa.classificacao_sugerida = { acao: 'registrar_despesa', categoria: 'tarifas_bancarias', texto: 'Parece tarifa bancária: registrar como despesa (categoria tarifas).' };
  const transf = mov(conta, impAtual.id, `${mesAtual}-02` > hoje ? `${mesAtual}-01` : `${mesAtual}-02`, 'debito', 10000, 'TED MESMA TITULARIDADE ITAU RESERVA', 'classificacao_pendente');
  transf.classificacao_sugerida = { acao: 'classificar', classificacao: 'transferencia_propria', texto: 'A descrição indica aplicação/resgate (dinheiro da própria empresa).' };
  const dup = mov(conta, impAtual.id, dia(-6, hoje) < `${mesAtual}-01` ? `${mesAtual}-01` : dia(-6, hoje), 'debito', 89.9, 'DEB AUTOMATICO BRISANET', 'conflito');
  dup.conflito = { tipo: 'possivel_duplicidade', com: null, decisao: null };
  E.mesesConciliados.clear();
}

function novaImportacao(conta: ContaBancaria, formato: 'ofx' | 'csv', de: string, ate: string, origem: 'arquivo' | 'confirmada' | null): Importacao {
  const i: Importacao = { id: id(), conta: { id: conta.id, apelido: conta.apelido, instituicao: conta.instituicao }, formato, status: 'processada', periodo: { de, ate }, cobertura: { de: origem ? de : null, ate: origem ? ate : null, origem, confirmada_por: origem === 'confirmada' ? 'Gabriela (demo)' : null }, saldo_final: null, saldo_final_em: null, contagem: { linhas: 0, movimentos: 0, novos: 0, ja_existentes: 0, conflitos: 0, ignoradas: 0, erros: 0 }, erros: [], ignoradas_por_motivo: {}, criado_em: agora() };
  E.importacoes.unshift(i);
  return i;
}

function mov(conta: ContaBancaria, importacao: string, data: string, direcao: 'credito' | 'debito', valor: number, descricao: string, nivel: NivelConciliacao): MovimentoBancario {
  const m: MovimentoBancario = { id: id(), conta: { id: conta.id, apelido: conta.apelido }, data, direcao, valor: d2(valor), descricao, tipo_banco: direcao === 'credito' ? 'CREDIT' : 'DEBIT', fitid: `F${E.seq}`, identificador_pix: null, situacao: 'pendente', valor_conciliado: '0.00', saldo_a_conciliar: d2(valor), conflito: null, nivel, candidatos: [], classificacao_sugerida: null, acoes_possiveis: direcao === 'debito' ? ['vincular_pagamento', 'pagar_parcela', 'registrar_despesa', 'classificar:transferencia_propria', 'classificar:emprestimo', 'classificar:reembolso', 'classificar:estorno', 'classificar:nao_operacional'] : ['vincular_receita', 'registrar_receita', 'liquidar_vendas', 'classificar:transferencia_propria', 'classificar:aporte_socio', 'classificar:emprestimo', 'classificar:estorno', 'classificar:nao_operacional'], versao: 1, importacao_id: importacao };
  E.movimentos.push(m);
  const imp = E.importacoes.find((x) => x.id === importacao);
  if (imp) {
    imp.contagem.movimentos++;
    imp.contagem.novos++;
    imp.contagem.linhas++;
  }
  return m;
}

// Cálculos -------------------------------------------------------------------------------------------------------------

const vivas = () => E.despesas.filter((d) => d.status !== 'cancelada');

// --- 0029 (demonstração): contas pagadoras fictícias, pagador de cada pagamento, responsável e acertos -----------------
interface PagadorDemo { conta_id: string | null; metodo: 'automatico' | 'manual' | 'nao_identificado'; tratamento: Tratamento; valor_reembolso: string | null; versao: number }
const PAG: { pronto: boolean; contas: ContaPagadoraCadastro[]; pagadores: Map<string, PagadorDemo>; responsavel: Map<string, Responsavel>; movimentos: MovimentoAcerto[] } =
  { pronto: false, contas: [], pagadores: new Map(), responsavel: new Map(), movimentos: [] };
function contaDemo(apelido: string, parte: 'ambar' | 'roll' | 'conjunta', natureza: 'pessoal' | 'empresarial', instituicao: string, finais: string, padrao = false): ContaPagadoraCadastro {
  return { id: id(), apelido, parte, natureza, instituicao, conta: `…${finais}`, padrao, status: 'ativa', titular_nome: `${apelido} (fictício)`, titular_tipo: natureza === 'empresarial' ? 'pj' : 'pf', documento: natureza === 'empresarial' ? '00.000.000/0001-91' : '***.000.000-**', codigo_banco: null, agencia: '0001', chave_pix: null, versao: 1, atualizado_em: new Date().toISOString() };
}
const tratamentoInicial = (c: ContaPagadoraCadastro | undefined): Tratamento => (c && c.parte !== 'conjunta' && c.natureza === 'pessoal' ? 'a_definir' : 'nao_se_aplica');
function montarPagadores() {
  montar();
  if (PAG.pronto) return;
  PAG.pronto = true;
  const empresa = contaDemo('ÂmbarRoll — Empresa', 'conjunta', 'empresarial', 'Stone', '0001', true);
  PAG.contas.push(contaDemo('Giardini — Antiga', 'ambar', 'empresarial', 'Santander', '3333'));
  const socio = contaDemo('Sócio Âmbar', 'ambar', 'pessoal', 'Banco fictício', '1111');
  const roll = contaDemo('Sócio Roll', 'roll', 'pessoal', 'Banco fictício', '2222');
  PAG.contas.push(empresa, socio, roll);
  // Pagamentos do painel e das contas fixas: pela conta da empresa. Os da Júlia ficam sem pagador (vão às Pendências).
  for (const d of E.despesas) for (const pa of d.parcelas) for (const pg of pa.pagamentos) {
    if (pg.origem === 'julia') continue;
    PAG.pagadores.set(pg.id, { conta_id: empresa.id, metodo: 'manual', tratamento: 'nao_se_aplica', valor_reembolso: null, versao: 1 });
  }
}
const CONFIG = { responsavel_padrao: 'conjunto' as 'conjunto' | 'ambar' | 'roll', versao: 0 };
const responsavelDe = (id: string): Responsavel => PAG.responsavel.get(id) ?? 'conjunto';
const contaCurta = (c: ContaPagadoraCadastro | undefined | null) => (c ? { id: c.id, apelido: c.apelido, parte: c.parte, natureza: c.natureza, instituicao: c.instituicao, conta: c.conta, padrao: c.padrao, status: c.status } : null);
const contaPorId = (i: string | null | undefined) => PAG.contas.find((c) => c.id === i);
const pagamentosVivos = (d: DespesaSaida) => d.parcelas.flatMap((pa) => pa.pagamentos).filter((pg) => !pg.estornado_em);
function pendenciaDe(d: DespesaSaida): Pendencia | null {
  const vivos = pagamentosVivos(d);
  const semPagador = vivos.filter((pg) => !PAG.pagadores.get(pg.id)?.conta_id);
  const semCategoria = d.categoria_codigo === 'a_classificar';
  if (!semCategoria && !semPagador.length) return null;
  const comConta = vivos.map((pg) => PAG.pagadores.get(pg.id)?.conta_id).find(Boolean);
  const cat = CATEGORIAS.find((c) => c.codigo === d.categoria_codigo);
  return {
    despesa_id: d.id, descricao: d.descricao, valor: d.valor, data: vivos[0]?.pago_em ?? d.competencia, competencia: d.competencia,
    categoria: semCategoria ? null : { codigo: d.categoria_codigo, nome: cat?.nome ?? d.categoria_codigo },
    pagador: semPagador.length ? null : contaCurta(contaPorId(comConta)), sugestao_pagador: null,
    falta: [...(semCategoria ? ['categoria' as const] : []), ...(semPagador.length ? ['pagador' as const] : [])],
    responsavel: responsavelDe(d.id),
    status: d.status === 'em_revisao' ? 'em_revisao' : 'confirmada', origem: d.origem, fornecedor: d.fornecedor?.nome ?? null, tem_comprovante: !!d.arquivo_id, versao: d.versao,
  };
}
function pendenciasDemo(unidade: number) {
  montarPagadores();
  return vivas().filter((d) => d.unidade_negocio_id === unidade).map(pendenciaDe).filter((x): x is Pendencia => !!x).sort((a, b) => b.data.localeCompare(a.data));
}
function saidaPagador(pagamentoId: string) {
  const x = PAG.pagadores.get(pagamentoId);
  if (!x) return { pagamento_id: pagamentoId, conta: null, sugestao: null, metodo: 'nao_identificado', tratamento: 'nao_se_aplica', valor_reembolso: null, versao: null };
  return { pagamento_id: pagamentoId, conta: contaCurta(contaPorId(x.conta_id)), sugestao: null, metodo: x.metodo, tratamento: x.tratamento, valor_reembolso: x.valor_reembolso, definido_por: 'demo', definido_em: new Date().toISOString(), versao: x.versao };
}
function definirPagadorDemo(pagamentoId: string, contaId: string, podeCorrigir: boolean) {
  const conta = contaPorId(contaId);
  if (!conta || conta.status !== 'ativa') throw new ErroDemo(422, 'conta_pagadora_invalida', 'Escolha uma das contas pagadoras cadastradas.');
  const atual = PAG.pagadores.get(pagamentoId);
  if (atual?.conta_id && atual.conta_id !== contaId && !podeCorrigir) throw new ErroDemo(409, 'pagador_ja_definido', 'O pagador já está definido; só um administrador corrige.');
  PAG.pagadores.set(pagamentoId, { conta_id: contaId, metodo: 'manual', tratamento: tratamentoInicial(conta), valor_reembolso: null, versao: (atual?.versao ?? 0) + 1 });
}
function acertosDemo() {
  montarPagadores();
  const parteAmbar: Record<Responsavel, number> = { ambar: 1, roll: 0, compartilhada: 0.5, conjunto: 0 };
  let rollDeve = 0;
  let ambarDeve = 0;
  let semQtd = 0;
  let empresaPago = 0;
  const empresaPor: Record<Responsavel, number> = { ambar: 0, roll: 0, compartilhada: 0, conjunto: 0 };
  let semValor = 0;
  const socios = new Map<string, { conta: ReturnType<typeof contaCurta>; pago: number; a_definir: number; a_definir_quantidade: number; reembolsar: number; aporte: number; sem_reembolso: number; reembolsado: number }>();
  const itens = [];
  for (const d of vivas()) for (const pg of pagamentosVivos(d)) {
    const x = PAG.pagadores.get(pg.id);
    const conta = contaPorId(x?.conta_id);
    if (!conta || !x) { semQtd += 1; semValor += Number(pg.valor); continue; }
    const resp = responsavelDe(d.id);
    const v = Number(pg.valor);
    if (conta.parte === 'conjunta') { empresaPago += v; empresaPor[resp] += v; continue; }
    const adiantou = resp === 'conjunto' ? 0 : conta.parte === 'ambar' ? v * (1 - parteAmbar[resp]) : v * parteAmbar[resp];
    if (conta.parte === 'ambar') rollDeve += adiantou; else ambarDeve += adiantou;
    const pessoal = conta.natureza === 'pessoal';
    if (pessoal) {
      const so = socios.get(conta.id) ?? { conta: contaCurta(conta), pago: 0, a_definir: 0, a_definir_quantidade: 0, reembolsar: 0, aporte: 0, sem_reembolso: 0, reembolsado: 0 };
      so.pago += v;
      if (x.tratamento === 'reembolsar') so.reembolsar += Number(x.valor_reembolso ?? 0);
      else if (x.tratamento === 'aporte') so.aporte += v;
      else if (x.tratamento === 'sem_reembolso') so.sem_reembolso += v;
      else { so.a_definir += v; so.a_definir_quantidade += 1; }
      socios.set(conta.id, so);
    }
    if (adiantou || pessoal || resp !== 'ambar') itens.push({ pagamento_id: pg.id, despesa_id: d.id, descricao: d.descricao, pago_em: pg.pago_em, valor: pg.valor, responsavel: resp, pagador: contaCurta(conta), adiantou_pelo_outro: d2(adiantou), tratamento: pessoal ? x.tratamento : null, valor_reembolso: x.valor_reembolso, versao: x.versao });
  }
  const vivosMov = PAG.movimentos.filter((m) => !m.cancelado_em);
  const soma = (sentido: string) => vivosMov.filter((m) => m.sentido === sentido).reduce((t, m) => t + Number(m.valor), 0);
  for (const m of vivosMov.filter((m) => m.sentido === 'ambar_para_socio' && m.conta)) { const so = socios.get(m.conta!.id); if (so) so.reembolsado += Number(m.valor); }
  const saldo = (rollDeve - soma('roll_para_ambar')) - (ambarDeve - soma('ambar_para_roll'));
  return {
    roll: { ambar_adiantou_pela_roll: d2(rollDeve), roll_adiantou_pelo_ambar: d2(ambarDeve), compensado_roll_para_ambar: d2(soma('roll_para_ambar')), compensado_ambar_para_roll: d2(soma('ambar_para_roll')), saldo: d2(saldo), situacao: saldo > 0.004 ? 'roll_deve' : saldo < -0.004 ? 'ambar_deve' : 'zerado', valor: d2(Math.abs(saldo)) },
    socios: [...socios.values()].map((so) => ({ ...so, pago: d2(so.pago), a_definir: d2(so.a_definir), reembolsar: d2(so.reembolsar), aporte: d2(so.aporte), sem_reembolso: d2(so.sem_reembolso), reembolsado: d2(so.reembolsado), a_reembolsar: d2(so.reembolsar - so.reembolsado) })),
    aportes: { registrados: d2(E.receitas.filter((r) => r.status === 'confirmada' && r.categoria === 'aporte_socio').reduce((t, r) => t + Number(r.valor), 0)), por_pagamento_pessoal: d2([...socios.values()].reduce((t, so) => t + so.aporte, 0)) },
    sem_pagador: { quantidade: semQtd, valor: d2(semValor) },
    empresa: { pago: d2(empresaPago), quantidade: 0, por_responsavel: { ambar: d2(empresaPor.ambar), roll: d2(empresaPor.roll), compartilhada: d2(empresaPor.compartilhada), conjunto: d2(empresaPor.conjunto) }, assumido_de_socios: '0.00' },
    decisoes_pendentes: [...socios.values()].reduce((t, so) => t + so.a_definir_quantidade, 0),
    itens: itens.slice(-200),
    movimentos: PAG.movimentos.slice(-100),
    completo: semQtd === 0,
  };
}
/** B2 (api_admin._arquivo_livre): o arquivo já está numa despesa viva, num pagamento não estornado ou num documento da
 *  Júlia → 409 arquivo_ja_registrado. `excetoDespesa`: o boleto da própria conta pode ir no pagamento dela. */
function exigirArquivoLivre(arquivoIds: (string | null | undefined)[], excetoDespesa?: string) {
  for (const a of new Set(arquivoIds.filter(Boolean) as string[])) {
    const naDespesa = vivas().some((d) => d.id !== excetoDespesa && (d.arquivo_id === a || d.parcelas.some((p) => p.pagamentos.some((pg) => !pg.estornado_em && pg.arquivo_id === a))));
    const noDocumento = E.documentos.some((doc) => doc.arquivo_id === a && (!excetoDespesa || doc.despesa_id !== excetoDespesa));
    if (naDespesa || noDocumento) throw new ErroDemo(409, 'arquivo_ja_registrado', 'Este arquivo já está registrado em outro lançamento (ou na Revisão de documentos). Abra o lançamento existente em vez de criar outro.', { arquivo_id: a, desde: agora() });
  }
}
const receitaPdv = (de: string, ate: string) => E.vendas.filter((v) => v.dia >= de && v.dia <= ate).reduce((s, v) => s + v.total, 0);
const temVendas = (de: string, ate: string) => E.vendas.some((v) => v.dia >= de && v.dia <= ate);

function situacaoPainel(p: ParcelaSaida): ContaPagar['situacao_painel'] {
  const hoje = hojeFortaleza();
  if (p.situacao === 'paga') return 'paga';
  if (p.vencimento < hoje) return 'vencida';
  if (p.vencimento === hoje) return 'vence_hoje';
  if (Number(p.valor_pago) > 0) return 'parcial';
  return 'a_vencer';
}

/** Despesas que já nasceram pagas pelo painel (+ Despesa "Já foi paga"): como `so_contas` do backend, não são conta a pagar. */
const nasceramPagas = new Set<string>();

function contasAPagar(): ContaPagar[] {
  return vivas().flatMap((d) =>
    d.parcelas.filter((p) => p.situacao !== 'cancelada').map((p) => ({
      parcela_id: p.id, despesa_id: d.id, unidade_negocio_id: d.unidade_negocio_id, descricao: d.descricao, categoria: d.categoria_codigo, grupo: d.grupo, fornecedor_id: d.fornecedor?.id ?? null, fornecedor: d.fornecedor?.nome ?? null,
      numero: p.numero, vencimento: p.vencimento, valor: p.valor, valor_pago: p.valor_pago, saldo: p.saldo, situacao: p.situacao === 'paga' ? 'paga' : 'aberta', status_despesa: d.status === 'em_revisao' ? 'em_revisao' : 'confirmada',
      valor_a_confirmar: d.valor_a_confirmar, recorrencia_id: d.recorrencia_id, compra_id: d.compra_id, situacao_painel: situacaoPainel(p),
      parcelas_total: d.parcelas.filter((x) => x.situacao !== 'cancelada').length,
      tipo_conta: d.recorrencia_id ? 'recorrente' : d.parcelas.filter((x) => x.situacao !== 'cancelada').length > 1 ? 'parcelada' : 'avulsa',
    } as ContaPagar)),
  );
}

function resumoContas() {
  const hoje = hojeFortaleza();
  const abertas = contasAPagar().filter((c) => c.situacao === 'aberta');
  const g = (f: (c: ContaPagar) => boolean) => { const l = abertas.filter(f); return { qtd: l.length, valor: d2(l.reduce((s, c) => s + Number(c.saldo), 0)) }; };
  return { vencidas: g((c) => c.vencimento < hoje), hoje: g((c) => c.vencimento === hoje), proximas: g((c) => c.vencimento > hoje && c.vencimento <= dia(7, hoje)) };
}

const pendentesRevisao = (un = 'ambar_cafe') => ({ despesas: vivas().filter((d) => d.status === 'em_revisao' && d.unidade_negocio_id === UNIDADES[un]).length, documentos: E.documentos.filter((d) => !d.resolvido && d.unidade === un).length });

function calcularMes(mes: string): ResultadoMes {
  const hoje = hojeFortaleza();
  const de = `${mes}-01`;
  const ate = ultimoDia(mes) > hoje ? hoje : ultimoDia(mes);
  // Para no 7º mês para trás (ou antes dele): a Evolução pede 12 meses, e com `===` os mais antigos desciam sem fim.
  const mesAnteriorInfo = mes <= mesMais(mesDe(hoje), -7) ? null : evolucaoMes(mesMais(mes, -1));
  const anterior = { mes: `${mesMais(mes, -1)}-01`, receita_liquida: mesAnteriorInfo?.receita_liquida ?? null, resultado_gerencial: mesAnteriorInfo?.resultado_gerencial ?? null, qualidade: mesAnteriorInfo?.qualidade ?? 'indisponivel' };
  if (!temVendas(de, ate)) return { mes: de, unidade_negocio_id: 1, disponivel: false, qualidade: { nivel: 'indisponivel', motivos: [{ nivel: 'indisponivel', codigo: 'vendas_nao_sincronizadas', texto: 'Não há vendas do PDV sincronizadas neste mês.' }] }, mes_anterior: anterior };
  const vendas = E.vendas.filter((v) => v.dia >= de && v.dia <= ate);
  const liquida = vendas.reduce((s, v) => s + v.total, 0);
  const outras = E.receitas.filter((r) => r.status === 'confirmada' && mesDe(r.competencia) === mes).reduce((s, r) => s + Number(r.valor), 0);
  const desp = vivas().filter((d) => d.status === 'confirmada' && mesDe(d.competencia) === mes);
  const soma = (g: string) => desp.filter((d) => d.grupo === g).reduce((s, d) => s + Number(d.valor), 0);
  const idade = (Number(mesDe(hoje).slice(0, 4)) * 12 + Number(mesDe(hoje).slice(5))) - (Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5)));
  // O controle de estoque (fichas) começou há 3 meses: antes disso o CMV é indisponível.
  const cmvDisponivel = idade <= 3;
  const cmv = cmvDisponivel ? liquida * (0.29 + (idade % 2) * 0.02) : null;
  const receitaLiq = liquida + outras;
  const ops = { pessoal: soma('pessoal'), ocupacao: soma('ocupacao'), operacional: soma('operacional'), marketing: soma('marketing') };
  const totalOps = ops.pessoal + ops.ocupacao + ops.operacional + ops.marketing;
  const taxas = liquida * 0.021;
  const margem = cmv === null ? null : receitaLiq - cmv;
  const operacional = margem === null ? null : margem - totalOps - taxas;
  const gerencial = operacional === null ? null : operacional - soma('impostos') - soma('financeiro');
  const motivos: Qualidade['motivos'] = [];
  if (idade === 0) motivos.push({ nivel: 'parcial', codigo: 'mes_em_andamento', texto: 'O mês ainda está em andamento.' });
  if (!cmvDisponivel) motivos.push({ nivel: 'indisponivel', codigo: 'cmv_indisponivel', texto: 'Sem inventário nem fichas técnicas suficientes: o custo das mercadorias não pode ser calculado.' });
  else motivos.push({ nivel: 'estimado', codigo: 'cmv_teorico', texto: 'O custo das mercadorias é teórico (fichas técnicas × vendas), sem inventário de fechamento.' });
  if (idade === 0 && pendentesRevisao().despesas) motivos.push({ nivel: 'parcial', codigo: 'despesas_em_revisao', texto: `${pendentesRevisao().despesas} despesas em revisão não entram no resultado.` });
  if (idade === 0 && E.despesas.some((d) => d.valor_a_confirmar && mesDe(d.competencia) === mes)) motivos.push({ nivel: 'parcial', codigo: 'valor_a_confirmar', texto: 'Há contas de valor variável ainda não confirmadas (usado o previsto).' });
  const nivel: NivelQualidade = !cmvDisponivel ? 'indisponivel' : idade === 0 ? 'parcial' : 'estimado';
  const compras = soma('compras_estoque');
  return {
    mes: de, unidade_negocio_id: 1, disponivel: true,
    receita: { vendas: vendas.reduce((s, v) => s + v.vendas, 0), faturamento_bruto: d2(liquida * 1.035), descontos: d2(liquida * 0.03), devolucoes: d2(liquida * 0.005), receita_liquida_vendas: d2(liquida), outras_receitas: d2(outras), receita_liquida: d2(receitaLiq), taxa_servico_fora_da_receita: d2(liquida * 0.08) },
    cmv: { fonte: cmvDisponivel ? 'teorico' : 'indisponivel', valor: cmv === null ? null : d2(cmv), motivos_indisponivel: cmvDisponivel ? [] : [{ fonte: 'teorico', codigo: 'controle_nao_iniciado', texto: 'O controle de estoque ainda não tinha começado neste mês.' }, { fonte: 'por_inventario', codigo: 'sem_inventario', texto: 'Não houve inventário de abertura e fechamento.' }], alternativas: { por_inventario: null, teorico: cmv === null ? null : d2(cmv) }, cobertura_fichas: cmvDisponivel ? '0.86' : null, vendas_validas: vendas.length, vendas_processadas: vendas.length, teorico_incompleto: cmvDisponivel && idade === 0, indicadores: { compras_estoque_mes: d2(compras), compras_estoque_sobre_receita_pct: receitaLiq ? d2((compras / receitaLiq) * 100) : null, aviso: 'Compras do mês ÷ receita não é CMV: o estoque pode ter sobrado ou faltado no período.' } },
    margem_bruta: margem === null ? null : d2(margem), margem_bruta_pct: margem === null ? null : d2((margem / receitaLiq) * 100),
    despesas_operacionais: { pessoal: d2(ops.pessoal), ocupacao: d2(ops.ocupacao), operacional: d2(ops.operacional), marketing: d2(ops.marketing), total: d2(totalOps) },
    taxas_cartao_estimadas: { valor: d2(taxas), por_meio: {}, meios_sem_taxa: [] },
    resultado_operacional: operacional === null ? null : d2(operacional), resultado_operacional_pct: operacional === null ? null : d2((operacional / receitaLiq) * 100),
    impostos: d2(soma('impostos')), financeiro: d2(soma('financeiro')),
    resultado_gerencial: gerencial === null ? null : d2(gerencial), resultado_gerencial_pct: gerencial === null ? null : d2((gerencial / receitaLiq) * 100),
    fora_do_resultado: { investimento: d2(soma('investimento')), retirada: d2(soma('retirada')), repasse: d2(soma('repasse')) },
    compras_estoque_no_mes: d2(compras), qualidade: { nivel, motivos },
    observacao: 'DEMONSTRAÇÃO: números fictícios para validar a tela.', mes_anterior: anterior,
  };
}

function evolucaoMes(mes: string): MesEvolucao {
  const r = calcularMes(mes);
  if (!r.disponivel) return { mes: r.mes, receita_liquida: null, cmv: null, cmv_fonte: null, despesas_operacionais: null, resultado_gerencial: null, qualidade: 'indisponivel' };
  return { mes: r.mes, receita_liquida: r.receita.receita_liquida, cmv: r.cmv.valor, cmv_fonte: r.cmv.fonte, despesas_operacionais: r.despesas_operacionais.total, resultado_gerencial: r.resultado_gerencial, qualidade: r.qualidade.nivel };
}

function resumoFinanceiro() {
  montarPagadores();
  const hoje = hojeFortaleza();
  const mes = mesDe(hoje);
  const ini = `${mes}-01`;
  const vHoje = E.vendas.find((v) => v.dia === hoje);
  const anteriorAte = (() => { const a = mesMais(mes, -1); const d = `${a}-${hoje.slice(8)}`; return d > ultimoDia(a) ? ultimoDia(a) : d; })();
  const desp = vivas().filter((d) => d.status === 'confirmada' && mesDe(d.competencia) === mes);
  const pagamentosMes = E.despesas.flatMap((d) => d.parcelas.flatMap((p) => p.pagamentos)).filter((p) => !p.estornado_em && mesDe(p.pago_em) === mes);
  const r = calcularMes(mes);
  const conc = avisoConciliacao();
  return {
    hoje: { dia: hoje, receita: vHoje ? d2(vHoje.total) : null, vendas: vHoje?.vendas ?? 0, ticket_medio: vHoje ? d2(vHoje.total / Math.max(1, vHoje.vendas)) : null },
    mes: { inicio: ini, receita: d2(receitaPdv(ini, hoje)), receita_mes_anterior_ate_o_mesmo_dia: d2(receitaPdv(`${mesMais(mes, -1)}-01`, anteriorAte)), despesas_confirmadas: d2(desp.reduce((s, d) => s + Number(d.valor), 0)), pago: d2(pagamentosMes.reduce((s, p) => s + Number(p.valor), 0)), a_pagar: d2(contasAPagar().filter((c) => c.situacao === 'aberta' && mesDe(c.vencimento) === mes).reduce((s, c) => s + Number(c.saldo), 0)), resultado_parcial: r.disponivel ? r.resultado_gerencial : null, cmv_fonte: r.disponivel ? r.cmv.fonte : 'indisponivel', qualidade: r.qualidade },
    contas: resumoContas(),
    revisao: pendentesRevisao(),
    pendencias: { total: pendenciasDemo(UNIDADES.ambar_cafe).length, documentos: pendentesRevisao().documentos, despesas_em_conferencia: vivas().filter((d) => d.status === 'em_revisao' && d.categoria_codigo !== 'a_classificar').length },
    sincronizacao: { ultimo_sucesso_em: new Date(Date.now() - 18 * 60_000).toISOString(), falhas_seguidas: 0, atrasada: false },
    conciliacao_mes_anterior: conc,
    unidade: { codigo: 'ambar_cafe', nome: 'Âmbar Café (demo)', teste: false },
  };
}

function estadoConta(conta: ContaBancaria, mes: string): EstadoContaMes {
  const hoje = hojeFortaleza();
  const de = `${mes}-01`;
  const ate = ultimoDia(mes);
  const movs = E.movimentos.filter((m) => m.conta.id === conta.id && mesDe(m.data) === mes);
  const imps = E.importacoes.filter((i) => i.conta.id === conta.id && i.cobertura.de && i.cobertura.ate && i.cobertura.de <= ate && i.cobertura.ate! >= de);
  const coberto = imps.reduce((max, i) => (i.cobertura.ate! > max ? i.cobertura.ate! : max), '');
  const lacunas = !imps.length ? [{ de, ate: ate > hoje ? hoje : ate }] : coberto < ate ? [{ de: dia(1, coberto), ate: ate > hoje ? hoje : ate }] : [];
  const pend = movs.filter((m) => m.situacao === 'pendente').length;
  const conflitos = movs.filter((m) => m.nivel === 'conflito').length;
  const integral = !lacunas.length || (ate > hoje && false);
  let estado: EstadoConciliacao = !imps.length ? 'nao_conferido' : !integral ? 'parcial' : pend || conflitos ? 'aguardando_revisao' : 'integral_informado';
  if (E.mesesConciliados.has(`${mes}:${conta.id}`)) estado = 'conciliado';
  const sum = (dir: string, f: (m: MovimentoBancario) => number) => d2(movs.filter((m) => m.direcao === dir && m.situacao !== 'duplicado').reduce((s, m) => s + f(m), 0));
  return { conta: { id: conta.id, apelido: conta.apelido, instituicao: conta.instituicao }, estado, cobertura_integral: integral, lacunas, importacoes: imps.length, movimentos: movs.length, pendentes: pend, parciais: movs.filter((m) => m.situacao === 'parcial').length, conflitos, duplicados: movs.filter((m) => m.situacao === 'duplicado').length, creditos: sum('credito', (m) => Number(m.valor)), debitos: sum('debito', (m) => Number(m.valor)), creditos_a_conciliar: sum('credito', (m) => Number(m.saldo_a_conciliar)), debitos_a_conciliar: sum('debito', (m) => Number(m.saldo_a_conciliar)) };
}

const ORDEM_ESTADO: EstadoConciliacao[] = ['nao_conferido', 'parcial', 'reaberto', 'aguardando_revisao', 'integral_informado', 'conciliado'];
function conciliacaoMes(mes: string) {
  const contas = E.contas.filter((c) => c.status === 'ativa').map((c) => estadoConta(c, mes));
  const estado: EstadoConciliacao = !contas.length ? 'sem_contas' : contas.map((c) => c.estado).sort((a, b) => ORDEM_ESTADO.indexOf(a) - ORDEM_ESTADO.indexOf(b))[0];
  return { mes: `${mes}-01`, estado, conciliado: estado === 'conciliado', contas };
}

function avisoConciliacao() {
  const mes = mesMais(mesDe(hojeFortaleza()), -1);
  const c = conciliacaoMes(mes);
  if (c.estado === 'conciliado' || c.estado === 'sem_contas') return null;
  const pend = c.contas.filter((x) => x.estado !== 'conciliado').map((x) => x.conta.apelido);
  return { mes: `${mes}-01`, estado: c.estado, contas_pendentes: pend, texto: `O extrato de ${pend.join(' e ')} ainda não foi conciliado.`, rota: `/admin/financeiro/fechamento/${mes}` };
}

function fechamento(mes: string) {
  const conc = conciliacaoMes(mes);
  const ate = ultimoDia(mes);
  const vencidas = contasAPagar().filter((c) => c.situacao === 'aberta' && c.vencimento <= ate && c.vencimento < hojeFortaleza());
  const rev = pendentesRevisao();
  const it = (codigo: string, titulo: string, situacao: ItemFechamento['situacao'], quantidade: number | null, valor: string | null, detalhe: string | null, rota: string | null): ItemFechamento => ({ codigo, titulo, situacao, quantidade, valor, detalhe, rota });
  const pendMov = conc.contas.reduce((s, c) => s + c.pendentes, 0);
  const r = calcularMes(mes);
  const itens: ItemFechamento[] = [
    it('vendas_sincronizadas', 'Vendas do PDV sincronizadas', 'ok', null, null, null, null),
    it('contas_vencidas', 'Contas vencidas até o fim do mês', vencidas.length ? 'pendente' : 'ok', vencidas.length, d2(vencidas.reduce((s, c) => s + Number(c.saldo), 0)), null, '/admin/financeiro/contas-a-pagar?situacao=vencidas'),
    it('despesas_em_revisao', 'Despesas e comprovantes em revisão', rev.despesas + rev.documentos ? 'pendente' : 'ok', rev.despesas + rev.documentos, null, null, '/admin/financeiro/revisao'),
    it('cobertura_extrato', 'Extrato do mês inteiro importado', conc.contas.every((c) => c.cobertura_integral) ? 'ok' : 'pendente', conc.contas.filter((c) => !c.cobertura_integral).length, null, null, '/admin/financeiro/extratos'),
    it('debitos_nao_classificados', 'Movimentos do banco para conferir', pendMov ? 'pendente' : 'ok', pendMov, null, null, '/admin/financeiro/conciliacao/movimentos'),
    it('repasses_cartao', 'Repasses de cartão com diferença', 'atencao', null, null, 'Diferença de taxa e prazo da maquininha a conferir', '/admin/financeiro/conciliacao/repasses'),
    it('compras_nao_confirmadas', 'Compras de insumos não conferidas', 'ok', 0, null, null, '/admin/estoque/compras'),
    it('cmv', 'Custo das mercadorias (CMV)', r.disponivel && r.cmv.fonte !== 'indisponivel' ? 'ok' : 'indisponivel', null, null, r.disponivel && r.cmv.fonte !== 'indisponivel' ? null : 'Sem inventário nem fichas suficientes', null),
  ];
  const ap = E.apuracoes.get(mes) ?? { status: 'rascunho' as const, excecao: null };
  const falta = [...(mes >= mesDe(hojeFortaleza()) ? ['O mês ainda não terminou'] : []), ...(itens.some((i) => i.codigo === 'cobertura_extrato' && i.situacao !== 'ok') ? ['Extrato bancário conciliado'] : [])];
  const leitura = {
    situacao: falta.length ? 'incompleto' as const : 'completo' as const, falta, fora_dos_numeros: ['Vendas e taxas do iFood (não entram no sistema)'],
    texto: falta.length ? 'Ainda não dá para afirmar o lucro líquido deste mês. O resultado mostrado é parcial.' : 'Tudo o que forma o resultado está conferido.',
    lucro_liquido: !falta.length && r.disponivel ? r.resultado_gerencial : null, resultado_ate_aqui: r.disponivel ? r.resultado_gerencial : null,
    resultado_operacional: r.disponivel ? r.resultado_operacional : null, fluxo_de_caixa: null,
  };
  return { leitura, mudou_depois_de_fechar: null, mes: `${mes}-01`, concluido: itens.every((i) => i.situacao === 'ok'), pendencias: itens.filter((i) => i.situacao !== 'ok'), itens, conciliacao: conc, apuracao: { status: ap.status, congelada: ap.status !== 'rascunho', qualidade: r.disponivel ? r.qualidade.nivel : 'indisponivel', excecao_conciliacao: ap.excecao } };
}

// Sigilo (sigilo.py): sem financeiro.ver_societario, nada de retiradas de sócios nem participação.
const veSocietario = (papel: Papel) => papel === 'admin';
const ehRetirada = (cat: string | null) => !!cat && grupoDe(cat) === 'retirada';
function semRetirada(r: ResultadoMes, papel: Papel): ResultadoMes {
  if (veSocietario(papel) || !r.disponivel) return r;
  const { retirada, ...fora } = r.fora_do_resultado;
  void retirada;
  return { ...r, fora_do_resultado: fora };
}

/** relatorios/painel (18/12/2026): a mesma forma de financeiro/regimes.painel. Competência = despesas confirmadas pela
 * competência; caixa = pagamentos vivos pela data; realizado = pagamentos vivos de despesas confirmadas, na competência. Resultado por competência sem CMV = "parcial" (o demo não tem CMV). */
function inicioBaldeDemo(d: string, agrupar: AgrupamentoVendas) {
  if (agrupar === 'mes') return `${mesDe(d)}-01`;
  if (agrupar === 'semana') return dia(-((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7), d);
  return d;
}
function baldesDemo(de: string, ate: string, agrupar: AgrupamentoVendas) {
  const lista: string[] = [];
  for (let b = inicioBaldeDemo(de, agrupar); b <= ate; b = agrupar === 'dia' ? dia(1, b) : agrupar === 'semana' ? dia(7, b) : `${mesMais(mesDe(b), 1)}-01`) lista.push(b);
  return lista;
}
function despesasRegime(de: string, ate: string, regime: Regime, papel: Papel, agrupar?: AgrupamentoVendas) {
  const sigilo = (d: DespesaSaida) => veSocietario(papel) || d.grupo !== 'retirada';
  const linhas = regime === 'realizado'
    ? vivas().filter((d) => d.status === 'confirmada' && d.competencia >= de && d.competencia <= ate && sigilo(d)).flatMap((d) => pagamentosVivos(d).map((pg) => ({ cat: d.categoria_codigo, valor: Number(pg.valor), dia: d.competencia, comp: d.competencia, id: d.id })))
    : regime === 'caixa'
    ? vivas().filter(sigilo).flatMap((d) => pagamentosVivos(d).filter((pg) => pg.pago_em >= de && pg.pago_em <= ate).map((pg) => ({ cat: d.categoria_codigo, valor: Number(pg.valor), dia: pg.pago_em, comp: d.competencia, id: d.id })))
    : vivas().filter((d) => d.status === 'confirmada' && d.competencia >= de && d.competencia <= ate && sigilo(d)).map((d) => ({ cat: d.categoria_codigo, valor: Number(d.valor), dia: d.competencia, comp: d.competencia, id: d.id }));
  const total = linhas.reduce((t, x) => t + x.valor, 0);
  const por = new Map<string, { valor: number; ids: Set<string> }>();
  for (const x of linhas) { const c = por.get(x.cat) ?? { valor: 0, ids: new Set<string>() }; c.valor += x.valor; c.ids.add(x.id); por.set(x.cat, c); }
  const porGrupo: Record<string, string> = {};
  for (const [cat, x] of por) porGrupo[grupoDe(cat)] = d2(Number(porGrupo[grupoDe(cat)] ?? 0) + x.valor);
  const itens = [...por].sort(([, a], [, b]) => b.valor - a.valor).map(([cat, x]) => ({ grupo: grupoDe(cat), grupo_relatorio: grupoRelatorioDe(cat), categoria: cat, nome: CATEGORIAS.find((c) => c.codigo === cat)?.nome ?? cat, valor: d2(x.valor), despesas: x.ids.size, pct: total ? d2((x.valor / total) * 100) : null, ressarcido: '0.00' }));
  const periodos = agrupar ? baldesDemo(de, ate, agrupar).map((b) => ({ inicio: b, valor: d2(linhas.filter((x) => inicioBaldeDemo(x.dia, agrupar) === b).reduce((t, x) => t + x.valor, 0)) })) : undefined;
  const soma = (f: (x: (typeof linhas)[number]) => boolean) => d2(linhas.filter(f).reduce((t, x) => t + x.valor, 0));
  const detalhe = regime === 'realizado'
    ? { encargos: '0.00', ressarcido: '0.00', pago_de_despesas_em_revisao: { qtd: 0, valor: '0.00' } }
    : regime === 'caixa'
    ? { pago_bruto: d2(total), ressarcido: '0.00', encargos: '0.00', de_despesas_em_revisao: '0.00', por_competencia: { anterior: soma((x) => x.comp < de), no_periodo: soma((x) => x.comp >= de && x.comp <= ate), posterior: soma((x) => x.comp > ate), sem_competencia: '0.00' } }
    : { pago: d2(total), a_pagar: { qtd: 0, valor: '0.00', vencido: '0.00' }, valor_previsto: { qtd: 0, valor: '0.00' }, em_revisao: { qtd: 0, valor: '0.00' } };
  return { total: d2(total), itens, por_grupo: porGrupo, ...(periodos ? { periodos } : {}), detalhe };
}
function receitasRegime(de: string, ate: string, regime: Regime, agrupar?: AgrupamentoVendas) {
  const v = vendasPorPeriodo(de, ate, agrupar ?? 'dia');
  const total = v.consolidado.receita_consolidada ?? v.consolidado.totais.faturamento;
  const porBalde = new Map(v.periodos.map((x) => [x.inicio, x.faturamento_pdv]));
  return {
    regime, de, ate, disponivel: true, total, faturamento: total, presencial: total, delivery: null, outras: '0.00', vendas: v.totais.vendas, ticket_medio: v.totais.ticket_medio_venda, ticket_presencial: v.totais.ticket_medio_venda, ticket_delivery: null, completo: true,
    ...(agrupar ? { periodos: baldesDemo(de, ate, agrupar).map((b) => ({ inicio: b, valor: porBalde.get(b) ?? '0.00' })) } : {}),
  };
}
/** Grupo do relatório (0078) pelo grupo do resultado, como no backend. */
const GRUPO_RELATORIO_DEMO: Record<string, string> = { pessoal: 'pessoal', compras_estoque: 'estoque', ocupacao: 'fixo', investimento: 'investimentos', operacional: 'operacional', marketing: 'marketing', impostos: 'financeiro', financeiro: 'financeiro', retirada: 'fora', repasse: 'fora', pendente: 'pendente' };
const grupoRelatorioDe = (cat: string) => GRUPO_RELATORIO_DEMO[grupoDe(cat)] ?? 'operacional';
function resultadoRegime(rec: { total: string | null }, desp: { total: string; por_grupo: Record<string, string> }, regime: Regime) {
  const entradas = rec.total === null ? null : Number(rec.total);
  // Visão Geral (realizado): Receitas − Despesas, exatamente os dois números da tela.
  if (regime === 'realizado') return { tipo: 'realizado' as const, rotulo: 'Resultado', completo: entradas !== null, valor: entradas === null ? null : d2(entradas - Number(desp.total)), faltam: [] };
  if (regime === 'caixa') return { tipo: 'caixa' as const, rotulo: 'Saldo de caixa do período', entradas: rec.total, saidas: desp.total, valor: entradas === null ? null : d2(entradas - Number(desp.total)), faltam: [] };
  const fora = ['compras_estoque', 'investimento', 'retirada', 'repasse'].reduce((t, g) => t + Number(desp.por_grupo[g] ?? 0), 0);
  return {
    tipo: 'parcial' as const, rotulo: 'Resultado parcial (sem CMV)', completo: false,
    valor: entradas === null ? null : d2(entradas - (Number(desp.total) - fora)),
    faltam: [{ codigo: 'cmv', texto: 'CMV (custo do que foi vendido): sem contagem de estoque nem fichas técnicas suficientes.' }, { codigo: 'tributos', texto: 'Nenhum tributo lançado no período: o resultado está sem impostos.' }],
  };
}
function painelDemo(query: URLSearchParams, papel: Papel) {
  const de = query.get('de') ?? '';
  const ate = query.get('ate') ?? '';
  const regime = (query.get('regime') ?? 'competencia') as Regime;
  if (!['competencia', 'caixa', 'realizado'].includes(regime)) throw new ErroDemo(422, 'regime_invalido', 'Regime deve ser competencia, caixa ou realizado.');
  const agrupar = (query.get('agrupar') ?? undefined) as AgrupamentoVendas | undefined;
  const n = (new Date(`${ate}T12:00Z`).getTime() - new Date(`${de}T12:00Z`).getTime()) / 86400_000;
  if (!de || !ate || n < 0 || n > 400) throw new ErroDemo(422, 'periodo_invalido', 'Período inválido.');
  const rec = receitasRegime(de, ate, regime, agrupar);
  const desp = despesasRegime(de, ate, regime, papel, agrupar);
  const saida: Record<string, unknown> = {
    regime, de, ate, hoje: hojeFortaleza(), receitas: rec, despesas: desp, resultado: resultadoRegime(rec, desp, regime),
    obrigacoes: { contas: { vencidas: { qtd: 0, valor: '0.00' }, hoje: { qtd: 0, valor: '0.00' }, proximas: { qtd: 0, valor: '0.00' } }, em_aberto: { qtd: 0, valor: '0.00' } },
    qualidade: { despesas_sem_competencia: { qtd: 0, valor: '0.00' } },
  };
  const ad = query.get('anterior_de');
  const aa = query.get('anterior_ate');
  if (ad && aa) {
    const r2 = receitasRegime(ad, aa, regime);
    const d2_ = despesasRegime(ad, aa, regime, papel);
    const res2 = resultadoRegime(r2, d2_, regime);
    saida.anterior = { de: ad, ate: aa, receitas: r2.total, despesas: d2_.total, resultado: res2.valor, resultado_tipo: res2.tipo, ticket_medio: r2.ticket_medio };
  }
  const fim = ultimoDia(mesDe(de));
  if (de.endsWith('-01') && mesDe(ate) === mesDe(de) && ate < fim) {
    const mes = despesasRegime(de, fim, regime, papel);
    saida.mes_completo = { de, ate: fim, despesas: mes.total, despesas_apos_o_periodo: d2(Number(mes.total) - Number(desp.total)), transcorrido_dias: Number(ate.slice(8)), dias_no_mes: Number(fim.slice(8)) };
  }
  return saida;
}

/** relatorios/vendas: os mesmos campos de resultado.vendas_por_periodo (date_trunc: semana começa na segunda). */
function vendasPorPeriodo(de: string, ate: string, agrupar: AgrupamentoVendas, canal = 'todos') {
  const inicioDe = (d: string) => {
    if (agrupar === 'mes') return `${mesDe(d)}-01`;
    if (agrupar === 'semana') return dia(-((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7), d);
    return d;
  };
  const grupos = new Map<string, Venda[]>();
  for (const v of E.vendas.filter((x) => x.dia >= de && x.dia <= ate)) {
    const k = inicioDe(v.dia);
    grupos.set(k, [...(grupos.get(k) ?? []), v]);
  }
  const soma = (vs: Venda[]) => {
    const total = vs.reduce((s2, v) => s2 + v.total, 0);
    const vendas = vs.reduce((s2, v) => s2 + v.vendas, 0);
    return { vendas, faturamento_bruto: d2(total * 1.035), descontos: d2(total * 0.03), receita_liquida_produtos: d2(total), devolucoes: d2(total * 0.005), receita_liquida: d2(total), taxa_servico: d2(total * 0.08), recebido_pdv: d2(total * 1.08), vendas_canceladas: vs.filter((v) => v.vendas % 9 === 0).length, ticket_medio: vendas ? d2(total / vendas) : null,
      faturamento_pdv: d2(total * 1.08), pagamentos: Math.round(vendas * 1.1), ticket_medio_venda: vendas ? d2((total * 1.08) / vendas) : null, ticket_medio_pagamento: vendas ? d2((total * 1.08) / Math.round(vendas * 1.1)) : null };
  };
  const periodos: PeriodoVendas[] = [...grupos].sort(([a], [b]) => a.localeCompare(b)).map(([inicio, vs]) => ({ inicio, primeiro_dia: vs[0].dia, ultimo_dia: vs[vs.length - 1].dia, ...soma(vs) }));
  const todas = [...grupos.values()].flat();
  const t = todas.reduce((s2, v) => s2 + v.total, 0) * 1.08;
  const n = todas.reduce((s2, v) => s2 + v.vendas, 0);
  const meio = (m: string, f: number) => ({ meio: m, pagamentos: Math.round(n * f), valor: d2(t * f) });
  // Consolidado (0045) como a produção hoje: só a Eyemobile; o Rapidex (Delivery) sem integração configurada → "—".
  const sem = { faturamento: null, vendas: null, ticket_medio: null, disponivel: false, configurado: false, dias_faltando: [] };
  const grupo = (s: ReturnType<typeof soma>) => ({ faturamento: s.faturamento_pdv, vendas: s.vendas, ticket_medio: s.ticket_medio_venda, disponivel: true, configurado: true, dias_faltando: [] });
  const bloco = (s: ReturnType<typeof soma>) => canal === 'delivery'
    ? { faturamento: '0.00', vendas: 0, ticket_medio: null, completo: true, faturamento_confirmado: '0.00', delivery: sem }
    : { faturamento: s.faturamento_pdv, vendas: s.vendas, ticket_medio: s.ticket_medio_venda, completo: true, faturamento_confirmado: s.faturamento_pdv, presencial: grupo(s), ...(canal === 'todos' ? { delivery: sem } : {}) };
  const tt = soma(todas);
  const consolidado = {
    de, ate, canal, agrupar, apurado_em: new Date().toISOString(),
    totais: { ...bloco(tt), taxa_entrega: '0.00', taxa_servico: tt.taxa_servico },
    canais: canal === 'delivery' ? {} : { salao: { faturamento: tt.faturamento_pdv, vendas: tt.vendas, ticket_medio: tt.ticket_medio_venda } },
    periodos: periodos.map((p) => ({ inicio: p.inicio, primeiro_dia: p.primeiro_dia, ultimo_dia: p.ultimo_dia, ...bloco(p as unknown as ReturnType<typeof soma>) })),
    fontes: [
      { fonte: 'eyemobile', nome: 'Eyemobile', grupo: 'presencial', configurada: true, em_escopo: true, situacao: 'atualizada', texto: 'atualizada', ultimo_sucesso_em: new Date(Date.now() - 18 * 60_000).toISOString(), falhas_seguidas: 0 },
      { fonte: 'rapidex', nome: 'Rapidex', grupo: 'delivery', configurada: false, em_escopo: false, situacao: 'nao_configurada', texto: 'integração não configurada', ultimo_sucesso_em: null, falhas_seguidas: 0 },
    ],
    completo: true, em_andamento: false, faltando: [],
    definicoes: { faturamento: 'Faturamento = valor integral pago pelo cliente: Eyemobile (vendas concluídas, com taxa de serviço) + Rapidex (pedidos pagos e concluídos, com taxa de entrega). Taxas do Mercado Pago não são descontadas.' },
    ...(canal === 'todos' ? { outras_receitas: { qtd: 0, valor: '0.00' }, receita_consolidada: tt.faturamento_pdv } : {}),
  };
  return {
    disponivel: true, de, ate, agrupar, periodos, totais: soma(todas), consolidado,
    por_meio: todas.length ? [meio('credito', 0.45), meio('debito', 0.26), meio('pix', 0.24), meio('outro', 0.05)] : [],
    sincronizacao: { ultimo_sucesso_em: new Date(Date.now() - 18 * 60_000).toISOString(), falhas_seguidas: 0, atrasada: false },
    conferencia: { situacao: 'conferido', dias_divergentes: [], dias_conferidos: grupos.size, dias_sem_conferencia: [], ultima_em: new Date(Date.now() - 20 * 60_000).toISOString() },
    observacao: 'Faturamento PDV = o total da Eyemobile (produtos − descontos + taxa de serviço). Receita líquida = produtos − descontos − devoluções, SEM a taxa de serviço (repasse à equipe, H2). Recebido por meio é o registrado no PDV, não o crédito no banco.',
  };
}

/** Sem regra aprovada: a simulação nas quatro bases (apuracao.participacoes), como o 409 do backend manda. */
function simulacaoParticipacao(mes: string): SimulacaoParticipacao {
  const r = calcularMes(mes);
  const base = (v: string | null | undefined) => ({ valor_base: v ?? null, valor: v === null || v === undefined ? null : d2(Number(v) * 0.4) });
  return {
    Roll: {
      percentual: '40.000',
      bases: r.disponivel
        ? { receita_liquida: base(r.receita.receita_liquida), margem_bruta: base(r.margem_bruta), resultado_operacional: base(r.resultado_operacional), resultado_gerencial: base(r.resultado_gerencial) }
        : { receita_liquida: base(null), margem_bruta: base(null), resultado_operacional: base(null), resultado_gerencial: base(null) },
    },
  };
}

/** Tipo do vínculo (tabela conciliacoes) a partir da ação usada. */
function tipoVinculo(acao: string, classificacao?: string) {
  if (acao === 'classificar') return classificacao ?? 'nao_operacional';
  if (acao === 'liquidar_vendas') return 'vendas';
  if (acao === 'vincular_receita' || acao === 'registrar_receita') return 'outra_receita';
  return 'pagamento';
}

/** O que o extrato diz do pagamento (situacao_bancaria.py). A demonstração importa só uma parte das saídas, por isso o
 *  que não foi achado fica "sem extrato"; nunca acusa falta de saída. */
function extratoDemo(d: Despesa, pg: PagamentoSaida): ExtratoPagamento {
  const v = E.vinculos.find((x) => x.situacao === 'ativa' && (x.pagamento_id === pg.id || x.pagamento_criado === pg.id || x.despesa_criada === d.id));
  const m = v && E.movimentos.find((x) => x.id === v.movimento_id);
  if (m) return { situacao: 'conferido', saida_em: m.data, saida_descricao: m.descricao, conta: m.conta.apelido, valor_conferido: pg.valor };
  const nada = { saida_em: null, saida_descricao: null, conta: null, valor_conferido: '0.00' };
  if (pg.forma === 'dinheiro') return { ...nada, situacao: 'dinheiro' };
  if (E.movimentos.some((x) => x.situacao === 'pendente' && x.candidatos.some((c) => c.parametros.pagamento_id === pg.id))) return { ...nada, situacao: 'a_confirmar' };
  return { ...nada, situacao: 'sem_extrato' };
}

/** GET pendencias/banco: as saídas do extrato que pedem uma pessoa (sem duplicidades na demonstração). */
function pendenciasBanco(): PendenciasBanco {
  const tipo = (m: Mov): TipoPendenciaBanco => (m.situacao === 'parcial' ? 'saida_em_parte' : m.nivel === 'forte' ? 'saida_a_confirmar' : m.nivel === 'sem_correspondencia' || (m.nivel === 'classificacao_pendente' && !m.classificacao_sugerida) ? 'saida_sem_lancamento' : 'saida_a_decidir');
  const ordem: TipoPendenciaBanco[] = ['saida_sem_lancamento', 'saida_a_decidir', 'saida_a_confirmar', 'saida_em_parte'];
  const itens = E.movimentos.filter((m) => m.direcao === 'debito' && (m.situacao === 'pendente' || m.situacao === 'parcial'))
    .map((m) => ({ chave: `saida:${m.id}`, tipo: tipo(m), data: m.data, valor: m.valor, falta: m.saldo_a_conciliar, descricao: m.descricao, conta: m.conta.apelido, movimento_id: m.id, despesa_id: null, sugestao: m.candidatos[0]?.descricao ?? null }))
    .sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo) || b.data.localeCompare(a.data));
  const contagem: PendenciasBanco['contagem'] = {};
  for (const i of itens) contagem[i.tipo] = (contagem[i.tipo] ?? 0) + 1;
  const hoje = hojeFortaleza();
  return { de: dia(-90, hoje), ate: hoje, tem_extrato: true, itens, contagem, total: itens.length, duplicidades: [] };
}

function estadoContasBancarias(): EstadoContasBancarias {
  return {
    contas: E.contas.map((c) => {
      const imps = E.importacoes.filter((i) => i.conta.id === c.id && i.status === 'processada');
      const cobertura = imps.filter((i) => i.cobertura.de && i.cobertura.ate).map((i) => ({ de: i.cobertura.de!, ate: i.cobertura.ate! })).sort((a, b) => a.de.localeCompare(b.de))
        .reduce<{ de: string; ate: string }[]>((t, p) => { const u = t.at(-1); if (u && p.de <= dia(1, u.ate)) u.ate = p.ate > u.ate ? p.ate : u.ate; else t.push(p); return t; }, []);
      return { ...c, integracao: { tipo: 'arquivo' as const, estado: 'manual' as const }, ultima_sincronizacao: imps[0]?.criado_em ?? null, ultimo_formato: imps[0]?.formato ?? null, cobertura,
        saidas_pendentes: E.movimentos.filter((m) => m.conta.id === c.id && m.direcao === 'debito' && (m.situacao === 'pendente' || m.situacao === 'parcial')).length };
    }),
    historico: E.importacoes.map((i) => ({ via: 'arquivo' as const, id: i.id, em: i.criado_em, conta: i.conta.apelido, formato: i.formato, status: i.status, novos: i.contagem.novos, ja_existentes: i.contagem.ja_existentes, conflitos: i.contagem.conflitos, cobertura_de: i.cobertura.de, cobertura_ate: i.cobertura.ate, erro: null })),
  };
}

/** GET movimento: `saida_movimento` + vínculos (`saida_vinculo`), arquivos e histórico, como api_conciliacao.py. */
function detalheMovimento(m: Mov) {
  return {
    ...m,
    vinculos: E.vinculos.filter((v) => v.movimento_id === m.id).map((v) => ({
      id: v.id, tipo: v.tipo, valor: v.valor, pagamento_id: v.pagamento_criado ?? v.pagamento_id ?? null, outra_receita_id: null, movimento_par_id: null,
      vendas: null, criados: v.despesa_criada ? { despesa_id: v.despesa_criada } : {}, origem: 'painel', evidencias: [], observacao: v.descricao || null,
      status: v.situacao, criado_por: 'Usuário (demo)', criado_em: v.criado_em, desfeita_por: v.situacao === 'desfeita' ? 'Usuário (demo)' : null, desfeita_em: v.desfeito_em, desfeita_motivo: v.motivo,
    })),
    arquivos: [{ importacao_id: m.importacao_id, linha: 1, novo: true }],
    historico: [],
  };
}

// Exportados para a Visão Geral --------------------------------------------------------------------------------------

export function blocoFinanceiroVisaoDemo(): NonNullable<VisaoGeral['financeiro']> {
  montar();
  const r = resumoFinanceiro();
  return { receita_hoje: r.hoje.receita, receita_mes: r.mes.receita, receita_mes_anterior_ate_o_mesmo_dia: r.mes.receita_mes_anterior_ate_o_mesmo_dia, resultado_parcial: r.mes.resultado_parcial, qualidade: r.mes.qualidade.nivel, contas: r.contas, conciliacao_mes_anterior: r.conciliacao_mes_anterior };
}

export function radarDemo(): RadarInsight[] {
  const hoje = hojeFortaleza();
  const periodo = { de: dia(-29, hoje), ate: hoje, comparado_com: { de: dia(-59, hoje), ate: dia(-30, hoje) } };
  const base = { periodo, ocorrencias: 1, criado_em: new Date(Date.now() - 2 * 86400_000).toISOString(), atualizado_em: new Date(Date.now() - 3 * 3600_000).toISOString(), status: 'pendente' as const };
  return [
    { ...base, id: 7, tipo: 'custo_produto_alta', severidade: 'critico', titulo: 'O custo do Cappuccino subiu 38% com a alta do leite integral', problema: 'Custo estimado por unidade foi de R$ 2,10 para R$ 2,90, com o mesmo preço de venda.', acao_sugerida: 'Conferir o preço de compra do leite e a ficha do cappuccino; avaliar o preço de venda.', evidencias: { custo_unitario_antes: '2.100000', custo_unitario_depois: '2.900000', variacao_pct: '38.1', quantidade: '412.000', principal_insumo: { insumo: 'Leite integral', variacao_preco_compra_pct: '41.0' } }, fonte: 'consumo teórico (fichas × vendas da Eyemobile)', qualidade: 'confiavel', rota: `/admin/estoque/analises/cardapio?de=${periodo.de}&ate=${hoje}` },
    { ...base, id: 9, tipo: 'despesa_fora_padrao', severidade: 'atencao', titulo: 'Manutenção 3× acima da média dos últimos 3 meses', problema: 'R$ 1.640 em manutenção no último mês contra média de R$ 520.', acao_sugerida: 'Ver os lançamentos de manutenção e se algum é investimento (equipamento, reforma).', evidencias: { categoria: 'manutencao', mes: '1640.00', media_3_meses: '520.00' }, fonte: 'despesas confirmadas', qualidade: 'confiavel', rota: '/admin/financeiro/lancamentos?categoria=manutencao' },
    { ...base, id: 11, tipo: 'alto_volume_margem_baixa', severidade: 'atencao', titulo: 'Roll de Pistache vende muito com margem abaixo do grupo', problema: 'É o 2º mais vendido dos rolls, com margem estimada de 41% (média do grupo: 58%).', acao_sugerida: 'Revisar a porção de pistache na ficha ou o preço.', evidencias: { margem_estimada_pct: '41.0', media_grupo_pct: '58.0', quantidade: '286.000' }, fonte: 'Cardápio Inteligente (fichas × vendas)', qualidade: 'parcial', rota: '/admin/estoque/analises/cardapio' },
    { ...base, id: 12, tipo: 'compra_fora_historico', severidade: 'info', titulo: 'Compra no Atacadão 2,4× maior que a média', problema: 'Nota de R$ 3.180 contra média de R$ 1.320 nas últimas compras.', acao_sugerida: 'Confirmar se foi estoque para evento ou erro de quantidade.', evidencias: { valor: '3180.00', media: '1320.00' }, fonte: 'compras conferidas', qualidade: 'confiavel', rota: '/admin/estoque/compras' },
  ];
}

// Arquivo fictício (SVG) com o selo DEMONSTRAÇÃO --------------------------------------------------------------------

function svgArquivo(a: Arquivo) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const linhas = a.linhas.map((l, i) => `<text x="40" y="${150 + i * 44}" font-size="${i === 1 ? 34 : 24}" font-weight="${i === 1 ? 700 : 400}" fill="#24150f">${esc(l)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="780" viewBox="0 0 600 780"><rect width="600" height="780" fill="#fffdf8"/><rect x="20" y="20" width="560" height="740" fill="none" stroke="#d5cdc4" stroke-dasharray="6 6"/><text x="40" y="90" font-size="28" font-weight="700" fill="#670d27">${esc(a.titulo)}</text>${linhas}<text x="300" y="640" text-anchor="middle" font-size="40" font-weight="800" fill="#c98a45" opacity=".55" transform="rotate(-18 300 640)">DEMONSTRAÇÃO</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

// Rotas -------------------------------------------------------------------------------------------------------------

const UUID = '([0-9a-zA-Z-]{36})';
const R = (s: string) => new RegExp(`^${s}$`);
const achaDespesa = (i: string) => {
  montar();
  const d = E.despesas.find((x) => x.id === i);
  if (!d) throw new ErroDemo(404, 'nao_encontrado', 'Despesa não encontrada.');
  return d;
};
// 0039: agrupamentos — só apontam para despesas; nada aqui cria ou muda despesa, parcela ou pagamento.
interface AgrupamentoDemo { id: string; unidade: number; titulo: string; observacao: string | null; despesas: { despesa_id: string; adicionado_em: string }[]; criado_em: string; atualizado_em: string; versao: number }
const AGR: AgrupamentoDemo[] = [];
const achaAgrupamento = (i: string) => {
  montar();
  const g = AGR.find((x) => x.id === i);
  if (!g) throw new ErroDemo(404, 'nao_encontrado', 'Agrupamento não encontrado.');
  return g;
};
function vincularAgrupamento(g: AgrupamentoDemo, ids: string[]) {
  for (const i of new Set(ids)) {
    const d = achaDespesa(i);
    if (d.status === 'cancelada') throw new ErroDemo(422, 'despesa_cancelada', 'Despesa cancelada não entra em agrupamento.');
    if (ehRetirada(d.categoria_codigo)) throw new ErroDemo(422, 'despesa_societaria', 'Retirada de sócio não entra em agrupamento.');
    const outro = AGR.find((x) => x.despesas.some((y) => y.despesa_id === i));
    if (outro === g) continue;
    if (outro) throw new ErroDemo(409, 'despesa_em_outro_agrupamento', `“${d.descricao}” já está no agrupamento “${outro.titulo}”.`);
    g.despesas.push({ despesa_id: i, adicionado_em: agora() });
  }
}
function saidaAgrupamento(g: AgrupamentoDemo, detalhe: boolean) {
  const itens = g.despesas.map(({ despesa_id, adicionado_em }) => {
    const d = achaDespesa(despesa_id);
    const pgs = pagamentosVivos(d);
    return { despesa_id, descricao: d.descricao, valor: d.valor, pago: d2(pgs.reduce((t, x) => t + Number(x.valor), 0)), pago_em: pgs.map((x) => x.pago_em).sort().at(-1) ?? null, competencia: d.competencia, status: d.status, categoria: d.categoria_codigo, responsavel: responsavelDe(d.id), adicionado_em };
  });
  const validos = itens.filter((i) => i.status !== 'cancelada');
  const datas = validos.map((i) => i.pago_em).filter((x): x is string => !!x).sort();
  return {
    id: g.id, titulo: g.titulo, observacao: g.observacao, quantidade: validos.length,
    total: d2(validos.reduce((t, i) => t + Number(i.valor), 0)), pago: d2(validos.reduce((t, i) => t + Number(i.pago), 0)),
    primeiro_pagamento: datas[0] ?? null, ultimo_pagamento: datas.at(-1) ?? null,
    criado_por: 'Usuário (demo)', criado_em: g.criado_em, atualizado_em: g.atualizado_em, versao: g.versao,
    ...(detalhe ? { itens } : {}),
  };
}
const conferirVersao = (atual: number, enviada: unknown) => {
  if (typeof enviada === 'number' && enviada !== atual) throw new ErroDemo(409, 'conflito_versao', 'Alguém alterou isto antes de você.', { versao: atual });
};
/** 0034/06-12: itens como o backend (total = base + acréscimos − descontos; ajuste exige o motivo). */
function itensDemo(lista: ItemDetalhe[] | null | undefined, atual?: Despesa): ItemDetalhe[] {
  // 0050: item com id é o mesmo item (os pagamentos por pessoa seguem ligados); quem já recebeu não sai.
  const pagos = atual ? pagosPorItem(atual) : new Map<string, number>();
  const ids = new Set((lista ?? []).map((i) => i.id).filter(Boolean));
  const presos = (atual?.itens ?? []).filter((i) => i.id && !ids.has(i.id) && atual!.parcelas.some((p) => p.pagamentos.some((pg) => pg.item_id === i.id)));
  if (presos.length) throw new ErroDemo(409, 'item_com_pagamento', `${presos.map((i) => i.descricao).join(', ')}: já tem pagamento registrado e não pode sair do detalhamento.`);
  return (lista ?? []).map((i, n) => {
    if (i.id && !atual?.itens?.some((x) => x.id === i.id)) throw new ErroDemo(422, 'item_invalido', `Item ${n + 1}: não é desta despesa.`);
    const aj = [...(i.acrescimos ?? []), ...(i.descontos ?? [])];
    if (!i.descricao?.trim()) throw new ErroDemo(422, 'regra_violada', `Item ${n + 1}: informe a descrição.`, { itens: 'Descrição.' });
    if (aj.some((a) => !a.descricao?.trim())) throw new ErroDemo(422, 'ajuste_sem_motivo', `Item ${n + 1} (${i.descricao}): informe o motivo de cada acréscimo e desconto.`, { itens: 'Motivo.' });
    const soma = (l?: { valor: string }[]) => (l ?? []).reduce((t, a) => t + Number(a.valor), 0);
    const total = Number(i.valor_base) + soma(i.acrescimos) - soma(i.descontos);
    if (total < 0) throw new ErroDemo(422, 'regra_violada', `Item ${n + 1} (${i.descricao}): total negativo.`, { itens: 'Total negativo.' });
    if (i.id && total < (pagos.get(i.id) ?? 0) - 0.005) throw new ErroDemo(422, 'item_abaixo_do_pago', `${i.descricao}: o novo total fica abaixo do que já foi pago para ele. Estorne o pagamento antes.`);
    return { id: i.id ?? id(), descricao: i.descricao.trim(), valor_base: d2(Number(i.valor_base)), observacao: i.observacao ?? null, acrescimos: i.acrescimos ?? [], descontos: i.descontos ?? [], total: d2(total) };
  });
}
/** 0050: pago por pessoa (pagamentos vivos, sem encargos). */
function pagosPorItem(d: Despesa): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of d.parcelas) for (const pg of p.pagamentos) if (pg.item_id && !pg.estornado_em) m.set(pg.item_id, (m.get(pg.item_id) ?? 0) + Number(pg.valor) - Number(pg.encargos ?? 0));
  return m;
}
/** 0050: situação de cada pessoa, como o backend (detalhamento.situacao_dos_itens). */
function itensComSituacao(d: Despesa): ItemDetalhe[] | undefined {
  if (!d.itens?.length) return d.itens;
  for (const i of d.itens) i.id ??= id();      // itens semeados sem id ganham um (fixo daqui em diante)
  const vivos = d.parcelas.flatMap((p) => p.pagamentos).filter((pg) => !pg.estornado_em);
  const vivas = d.parcelas.filter((p) => p.situacao !== 'cancelada');
  const quitada = vivas.length > 0 && vivas.every((p) => p.situacao === 'paga');
  const agrupado = vivos.some((pg) => !pg.item_id);
  const pagos = pagosPorItem(d);
  return d.itens.map((i) => {
    const pago = pagos.get(i.id!) ?? 0;
    const total = Number(i.total);
    const [situacao, saldo] = pago >= total - 0.005 ? ['pago', 0] as const : quitada ? ['pago_agrupado', 0] as const : agrupado ? ['agrupado', null] as const : [pago > 0 ? 'parcial' : 'pendente', total - pago] as const;
    return { ...i, pago: d2(pago), saldo: saldo === null ? null : d2(saldo), situacao, pagamentos: vivos.filter((pg) => pg.item_id === i.id).map((pg) => ({ id: pg.id, valor: pg.valor, encargos: pg.encargos ?? '0.00', pago_em: pg.pago_em, forma: pg.forma, arquivo_id: pg.arquivo_id, identificador_transacao: pg.identificador_transacao })) };
  });
}
const somaItens = (l: ItemDetalhe[]) => l.reduce((t, i) => t + Number(i.total), 0);
/** 0049: previsto × confirmado × pago × saldo, como o backend (contas.valores). */
function valoresDemo(d: Despesa) {
  const vivas = d.parcelas.filter((p) => p.situacao !== 'cancelada');
  const pago = vivas.reduce((t, p) => t + Number(p.valor_pago), 0);
  const quitada = vivas.length > 0 && vivas.every((p) => p.situacao === 'paga');
  const confirmado = !!d.valor_confirmado_em || quitada || (!d.recorrencia_id && !d.valor_a_confirmar);
  const previsto = d.valor_previsto ?? (d.recorrencia_id && !confirmado && pago === 0 ? d.valor : null);
  return { valor_previsto: previsto, valor_confirmado: confirmado ? d.valor : null, valor_pago: d2(pago), saldo: d2(d.status === 'cancelada' ? 0 : Math.max(Number(d.valor) - pago, 0)), valor_confirmado_em: d.valor_confirmado_em ?? null, valor_confirmado_por: d.valor_confirmado_em ? (d.valor_confirmado_por ?? 'Usuário (demo)') : null };
}

const PASSAGEM_DEMO = { feita: false };
const CONTAGENS_DEMO: { id: string; dia: string; momento: string; valor_contado: string; valor_esperado: string; diferenca: string; responsavel: string; observacao: string | null; cedulas?: Record<string, number> }[] = [];
const ACERTOS_DEMO: { id: string; valor: string; dia: string; referente_ate: string; nota: string }[] = [];
const VENDEDOR_DEMO: { nome: string | null } = { nome: null };
const FOLHA_DEMO: { id: string; tipo: string; nome: string; funcionario_id: string; folha: string; descricao: string; valor: string; de: string; ate: string; status: string; revertido_motivo: string | null; esta_na_folha: boolean }[] = [];
const duvidaDemo = () => ({ chave: 'demo-40-ragu', comanda: '40', fechada_em: hojeFortaleza(), produto: 'Ragù', valor: '39.00', pode_ser_de: ['Miguel', 'Rita'] });
interface PedidoFolhaDemo { mes: string; de: string; ate: string; percentual: string; pessoas?: string[]; aceitar_duvidas?: boolean }
function previaFolhaDemo(e: PedidoFolhaDemo) {
  const c = comissoesDemo(new URLSearchParams({ de: e.de, ate: e.ate, percentual: e.percentual }));
  const pessoas = c.vendedores.map((v) => ({
    funcionario_id: v.funcionario_id, nome: v.nome, valor_vendido: v.lancou.valor_vendido, comissao: v.comissao, a_confirmar: c.a_confirmar,
    impede: FOLHA_DEMO.some((l) => l.status === 'ativo' && l.funcionario_id === v.funcionario_id) ? 'Comissão deste período já lançada. Reverta antes.' : null,
  }));
  return { folha_id: 'demo-folha', folha: 'Folha de pagamento', mes: e.mes, de: e.de, ate: e.ate, total: c.total.comissao, bloqueios: [] as string[], aviso: '', pessoas };
}
function comissoesDemo(q: URLSearchParams) {
  const pct = Number(q.get('percentual') ?? 4), h = hojeFortaleza(), com = (v: number) => d2((v * pct) / 100);
  const vendedor = (nome: string, valor: number) => ({
    nome, operador_no_caixa: nome, funcionario_id: `demo-${nome.toLowerCase()}`, comissao: com(valor), lancou: { valor_vendido: d2(valor), itens: 2, taxa_servico: '0.00' },
    consumo_interno_incluido: { valor: '0.00', comissao: '0.00' }, fechou_no_caixa: { contas: 1, valor: d2(valor) },
    memoria: [{ dia: h, comanda: '12', produto: 'Brunch da casa', quantidade: '2', valor: d2(valor), comissao: com(valor), consumo_interno: false, fechado_por: 'Rita' }],
  });
  return {
    disponivel: true, regra: { confirmada: false, aviso: 'Simulação. Percentual, período e consumo interno são padrões não confirmados. Nada foi lançado na folha.' },
    de: q.get('de'), ate: q.get('ate'), percentual: String(pct), periodo_incompleto: true, vendedores: [vendedor('Rita', 1000), vendedor('Miguel', 500)], outros_operadores: [],
    a_confirmar: VENDEDOR_DEMO.nome ? [] : [duvidaDemo()], decididas: VENDEDOR_DEMO.nome ? [{ ...duvidaDemo(), decidido_para: VENDEDOR_DEMO.nome }] : [], total: { valor_vendido: '1500.00', itens: 4, comissao: com(1500) },
  };
}
const ROTULO_QUITACAO: Record<TipoQuitacao, string> = { previsao_incorreta: 'previsão incorreta', desconto: 'desconto', abatimento: 'abatimento', credito: 'crédito usado', pagamento_excedente: 'pagamento excedente' };
function contaDaParcela(parcelaId: string) {
  montar();
  const d = E.despesas.find((x) => x.parcelas.some((p) => p.id === parcelaId));
  if (!d) throw new ErroDemo(404, 'nao_encontrado', 'Conta não encontrada.');
  return { d, p: d.parcelas.find((x) => x.id === parcelaId)! };
}
function previaQuitacaoDemo(parcelaId: string): PreviaQuitacao {
  const { d, p } = contaDaParcela(parcelaId);
  const itens = itensComSituacao(d) ?? [];
  const opcoes = (l: TipoQuitacao[]) => l.map((codigo) => ({ codigo, rotulo: ROTULO_QUITACAO[codigo] }));
  const completo = itens.length > 0 && p.pagamentos.filter((x) => !x.estornado_em).every((x) => x.item_id);
  return {
    parcela_id: p.id, despesa_id: d.id, descricao: d.descricao, versao: d.versao, recorrente: !!d.recorrencia_id, valor_previsto: d.valor_previsto ?? null,
    bloqueio: d.quitacoes?.some((q) => q.status === 'ativa') ? 'Esta conta já tem valor definitivo. Para mudar, reverta e confirme de novo.' : null,
    valor_atual: p.valor, valor_pago: p.valor_pago, saldo: p.saldo, diferenca: d2(Number(p.valor_pago) - Number(p.valor)), situacao: p.situacao,
    tipos_a_menos: opcoes(['previsao_incorreta', 'desconto', 'abatimento', 'credito']), tipos_a_mais: opcoes(['previsao_incorreta', 'pagamento_excedente']),
    itens: itens.map((i) => ({ id: i.id!, descricao: i.descricao, previsto: i.total!, pago_identificado: i.pago ?? '0.00', sugerido: completo ? i.pago ?? '0.00' : null })), divisao_sugerida: completo, creditos_abertos: [],
    pagos_a_mais: itens.filter((i) => i.descricao === 'Sônia').map((i) => ({ item_id: i.id!, nome: i.descricao, semana: dia(-7, d.competencia), valor: '5.00' })),
  };
}

function recalcularParcela(p: ParcelaSaida) {
  const pago = p.pagamentos.filter((x) => !x.estornado_em).reduce((s, x) => s + Number(x.valor) - Number(x.encargos ?? 0), 0);
  p.valor_pago = d2(pago);
  p.saldo = d2(Math.max(0, Number(p.valor) - pago));
  p.situacao = Number(p.saldo) < 0.005 ? 'paga' : 'aberta';
}
function pagarParcela(parcelaId: string, valor: number, pago_em: string, forma: FormaPagamento, origem: string, ident: string | null = null, encargos = 0, itemId: string | null = null) {
  const d = E.despesas.find((x) => x.parcelas.some((p) => p.id === parcelaId));
  if (!d) throw new ErroDemo(404, 'nao_encontrado', 'Conta não encontrada.');
  const p = d.parcelas.find((x) => x.id === parcelaId)!;
  if (p.situacao === 'paga') throw new ErroDemo(409, 'parcela_paga', 'Esta conta já está paga.');
  if (ident && E.despesas.some((x) => x.parcelas.some((pp) => pp.pagamentos.some((pg) => pg.identificador_transacao === ident && !pg.estornado_em)))) throw new ErroDemo(409, 'identificador_repetido', 'Identificador de transação já usado.');
  // 0042: `valor` = o que saiu; só `valor − encargos` quita a conta. Acima do saldo sem encargos: recusado.
  if (encargos < 0 || encargos >= valor) throw new ErroDemo(422, 'encargos_invalidos', 'Os juros e encargos precisam ser menores que o valor pago.');
  const principal = valor - encargos;
  // 0050: por pessoa × agrupado, como o backend (contas._conferir_pessoa): ninguém recebe duas vezes.
  if (d.itens?.length) {
    const vivos = d.parcelas.flatMap((x) => x.pagamentos).filter((pg) => !pg.estornado_em);
    if (itemId) {
      const item = d.itens.find((i) => i.id === itemId);
      if (!item) throw new ErroDemo(422, 'item_invalido', 'Esta pessoa não está no detalhamento desta conta.');
      if (vivos.some((pg) => !pg.item_id)) throw new ErroDemo(409, 'pessoa_com_agrupado', 'Esta conta já tem pagamento agrupado (sem dizer quem recebeu): os próximos pagamentos seguem agrupados, ou estorne o agrupado e registre por pessoa.');
      const falta = Number(item.total) - (pagosPorItem(d).get(itemId) ?? 0);
      if (principal > falta + 0.005) throw new ErroDemo(422, 'pagamento_excede_item', `${item.descricao}: o pagamento (R$ ${d2(principal)}) passa do que falta para esta pessoa (R$ ${d2(falta)}).`);
    } else if (vivos.some((pg) => pg.item_id) && Math.abs(principal - Number(p.saldo)) > 0.005) {
      throw new ErroDemo(422, 'agrupado_parcial_com_pessoas', `Esta conta já tem pagamentos por pessoa: registre o próximo também por pessoa, ou um pagamento agrupado que quite todo o restante (R$ ${p.saldo}).`);
    }
  } else if (itemId) throw new ErroDemo(422, 'item_invalido', 'Esta despesa não tem detalhamento.');
  if (d.valor_a_confirmar && !d.itens?.length) {
    // Conta variável: o valor real paga e fixa a conta do mês (a recorrência não muda).
    p.valor = d2(principal);
    d.valor = d2(principal);
    d.valor_a_confirmar = false;
    d.valor_confirmado_em = agora();
  } else if (principal > Number(p.saldo) + 0.005) throw new ErroDemo(422, 'pagamento_excede_saldo', `O pagamento passa do saldo da parcela (R$ ${p.saldo}). Se a diferença for juros, multa ou encargos, informe-a separadamente.`);
  const pg: PagamentoSaida = { id: id(), valor: d2(valor), encargos: d2(encargos), pago_em, forma, identificador_transacao: ident, arquivo_id: null, origem, conciliacao: 'manual', registrado_por: 'Usuário (demo)', criado_em: agora(), estornado_em: null, estorno_motivo: null, item_id: itemId };
  p.pagamentos.push(pg);
  recalcularParcela(p);
  d.historico.push({ em: agora(), acao: 'pagar', ator: 'Usuário (demo)', ator_tipo: 'usuario', dados: { valor: pg.valor } });
  return { d, p, pg };
}

function achaDoc(i: string) {
  montar();
  const doc = E.documentos.find((x) => x.id === i);
  if (!doc) throw new ErroDemo(404, 'nao_encontrado', 'Documento não encontrado.');
  return doc;
}
/** Documento como a API devolve (sem os campos internos da demonstração). */
function saidaDoc(doc: DocDemo): DocumentoRevisao {
  const { resolvido, unidade, ...d } = doc;
  void unidade;
  return { ...d, situacao: resolvido ?? 'pendente' };
}
const CORRIGIVEIS = ['valor', 'data', 'vencimento', 'recebedor_nome', 'recebedor_documento', 'identificador_transacao', 'linha_digitavel', 'forma', 'descricao'] as const;
/** Correção da leitura (§5.3): só pendente, com versão e motivo; a leitura da IA fica em extraido_original (uma vez). */
function corrigirDoc(doc: DocDemo, c: Record<string, unknown> & { versao?: number; tipo_documento?: TipoDocumento | null; unidade?: string | null; categoria?: string | null }, motivo: unknown) {
  if (doc.resolvido) throw new ErroDemo(409, 'ja_resolvido', 'Este documento já foi resolvido.');
  conferirVersao(doc.versao ?? 1, c.versao);
  exigirMotivo(motivo);
  const novo = { ...doc.extraido } as Record<string, string>;
  for (const k of CORRIGIVEIS) {
    if (!(k in c)) continue;
    const v = c[k];
    if (v == null || v === '') delete novo[k];
    else novo[k] = String(v);
  }
  if (novo.valor != null && !(Number(novo.valor) > 0)) throw new ErroDemo(422, 'regra_violada', 'O valor precisa ser maior que zero.');
  if (c.unidade && !(c.unidade in UNIDADES)) throw new ErroDemo(403, 'acesso_negado', 'Você não tem acesso a esta unidade.');
  const unidade = c.unidade ?? doc.unidade;
  if (c.categoria) exigirCategoria(c.categoria, unidade);
  doc.extraido_original ??= { ...doc.extraido };
  doc.extraido = novo;
  if (c.tipo_documento) doc.tipo_documento = c.tipo_documento;
  if (unidade !== doc.unidade) {
    doc.unidade = unidade;
    doc.unidade_negocio_id = UNIDADES[unidade];
    const cat = CATEGORIAS.find((x) => x.codigo === doc.categoria_codigo);
    if (cat && !valeNa(cat, unidade)) doc.categoria_codigo = null;
  }
  if (c.categoria) {
    doc.classificacao = { ...doc.classificacao, codigo: c.categoria, origem: 'painel', confianca: 'alta', opcoes: [], motivo: null, anterior: doc.categoria_codigo ?? null };
    doc.categoria_codigo = c.categoria;
  }
  // Motivos recalculados: data e valor conferidos saem; a correção fica marcada.
  const hoje = hojeFortaleza();
  const dataBoa = !!novo.data && novo.data <= hoje && novo.data >= dia(-365, hoje);
  doc.motivos = doc.motivos.filter((m) => !((m === 'sem_data' || m === 'data_suspeita') && dataBoa) && !(m === 'sem_valor' && novo.valor));
  if (!doc.motivos.includes('corrigido')) doc.motivos.push('corrigido');
  // Boleto e nota não pagam conta: as candidatas de pagamento deixam de valer.
  if (doc.tipo_documento === 'boleto' || doc.tipo_documento === 'nota_compra') { doc.candidatas = []; doc.pagamentos_candidatos = []; }
  doc.corrigido_por = 'Usuário (demo)';
  doc.corrigido_em = agora();
  doc.versao = (doc.versao ?? 1) + 1;
}

async function lerMultipart(c: Contexto) {
  try {
    return await c.request.formData();
  } catch {
    throw new ErroDemo(422, 'regra_violada', 'Envie o arquivo.');
  }
}

/** 0089 na demonstração: números marcados como da equipe (memória do processo). */
const COMANDAS_INTERNAS = new Map<string, { nome: string | null; tipo: 'funcionario' | 'socio' | null }>();
function comandasDemo<T extends { comandas: { comanda: string; valor: string }[] }>(d: T) {
  const comandas = d.comandas.map((c) => ({ ...c, possivel_interna: COMANDAS_INTERNAS.has(c.comanda), marcacao: COMANDAS_INTERNAS.has(c.comanda) ? 'manual' : null, descricao: null, pessoa: COMANDAS_INTERNAS.get(c.comanda)?.tipo ? { ...COMANDAS_INTERNAS.get(c.comanda)!, situacao: 'confirmada' as const } : null }));
  const clientes = comandas.filter((c) => !c.possivel_interna);
  return { ...d, comandas, de_clientes: clientes.length, possiveis_internas: comandas.length - clientes.length, valor_clientes: d2(clientes.reduce((s, c) => s + Number(c.valor), 0)) };
}

export const ROTAS_FINANCEIRO: Rota[] = [
  // Categorias (§5.7): com ?unidade= só as válidas nela (seletores); todas=true o cadastro (tela Categorias).
  ['GET', R('financeiro/categorias'), TODOS, ({ query }) => {
    montar();
    const un = query.has('unidade') ? unidadeDa(query) : null;
    const todas = query.get('todas') === 'true';
    const lista = todas || !un ? CATEGORIAS.filter((c) => c.ativo || query.get('incluir_inativas') === 'true') : CATEGORIAS.filter((c) => valeNa(c, un));
    return [...lista].sort((a, b) => (a.ordem ?? 100) - (b.ordem ?? 100) || a.nome.localeCompare(b.nome)).map((c) => saidaCategoria(c, un));
  }],
  ['POST', R('financeiro/categorias'), GERENCIA, async ({ corpo }) => {
    montar();
    const e = await corpo<{ codigo?: string; nome?: string; grupo?: string; descricao?: string | null; aliases?: string[]; padrao?: boolean; unidades?: string[] }>();
    if (!e.codigo || !/^[a-z][a-z0-9_]{1,39}$/.test(e.codigo)) throw new ErroDemo(422, 'regra_violada', 'Código inválido: letras minúsculas, números e _, começando por letra.');
    if (!e.nome?.trim()) throw new ErroDemo(422, 'regra_violada', 'Informe o nome.');
    if (!e.grupo || !['compras_estoque', 'pessoal', 'ocupacao', 'operacional', 'marketing', 'impostos', 'financeiro', 'investimento', 'retirada', 'repasse'].includes(e.grupo)) throw new ErroDemo(422, 'regra_violada', 'Grupo inválido.');
    if (CATEGORIAS.some((c) => c.codigo === e.codigo)) throw new ErroDemo(409, 'categoria_existe', 'Já existe uma categoria com este código.');
    for (const u of e.unidades ?? []) if (!(u in UNIDADES)) throw new ErroDemo(403, 'acesso_negado', 'Você não tem acesso a esta unidade.');
    const c = C(e.codigo, e.nome.trim(), e.grupo as Categoria['grupo'], { descricao: e.descricao ?? null, aliases: [...new Set((e.aliases ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean))], padrao: !!e.padrao, ordem: 100, ativas: new Set(e.unidades ?? []) });
    CATEGORIAS.push(c);
    return resposta(201, saidaCategoria(c, null));
  }],
  ['PATCH', R('financeiro/categorias/([a-z][a-z0-9_]{1,39})'), GERENCIA, async ({ params, corpo }) => {
    montar();
    const c = CATEGORIAS.find((x) => x.codigo === params[0]);
    if (!c) throw new ErroDemo(404, 'nao_encontrado', 'Categoria não encontrada.');
    const e = await corpo<{ nome?: string | null; descricao?: string | null; aliases?: string[] | null; ativo?: boolean | null; padrao?: boolean | null }>();
    if (c.pendencia && (e.ativo === false || e.padrao)) throw new ErroDemo(422, 'regra_violada', 'A pendência de classificação não pode ser desativada nem marcada como padrão.');
    if (e.nome != null) { if (!e.nome.trim()) throw new ErroDemo(422, 'regra_violada', 'Informe o nome.'); c.nome = e.nome.trim(); }
    if (e.descricao !== undefined) c.descricao = e.descricao;
    if (e.aliases != null) c.aliases = [...new Set(e.aliases.map((a) => a.trim().toLowerCase()).filter(Boolean))];
    if (e.ativo != null) c.ativo = e.ativo;
    if (e.padrao != null) c.padrao = e.padrao;
    return saidaCategoria(c, null);
  }],
  ['PUT', R('financeiro/categorias/([a-z][a-z0-9_]{1,39})/unidades/([a-z0-9_]+)'), GERENCIA, async ({ params, corpo }) => {
    montar();
    const c = CATEGORIAS.find((x) => x.codigo === params[0]);
    if (!c) throw new ErroDemo(404, 'nao_encontrado', 'Categoria não encontrada.');
    if (!(params[1] in UNIDADES)) throw new ErroDemo(403, 'acesso_negado', 'Você não tem acesso a esta unidade.');
    if (c.pendencia) throw new ErroDemo(422, 'regra_violada', 'A pendência de classificação vale em todas as unidades.');
    const { ativo } = await corpo<{ ativo?: boolean }>();
    if (typeof ativo !== 'boolean') throw new ErroDemo(422, 'regra_violada', 'Informe ativo.');
    if (ativo) c.ativas.add(params[1]); else c.ativas.delete(params[1]);
    return saidaCategoria(c, params[1]);
  }],
  // Como o backend: categoria não se exclui (405).
  ['DELETE', R('financeiro/categorias/([a-z][a-z0-9_]{1,39})'), GERENCIA, () => { throw new ErroDemo(405, 'metodo', 'Categoria não se exclui: desative.'); }],
  ['GET', R('financeiro/fornecedores'), TODOS, ({ query }) => {
    montar();
    const b = (query.get('busca') ?? '').toLowerCase();
    const inativos = query.get('incluir_inativos') === 'true';
    return E.fornecedores.filter((f) => f.nome.toLowerCase().includes(b) && (inativos || f.ativo !== false)).slice(0, Number(query.get('limite') ?? 20)).map((f) => ({ ativo: true, origem: 'painel', ...f }));
  }],
  // Como o backend: mesmo documento (ou, sem documento, mesmo nome) → 409 fornecedor_existente com o id.
  ['POST', R('financeiro/fornecedores'), GERENCIA, async ({ corpo }) => {
    montar();
    const e = await corpo<{ nome?: string; documento?: string | null }>();
    const nome = (e.nome ?? '').trim();
    if (!nome) throw new ErroDemo(422, 'regra_violada', 'Informe o nome do fornecedor.');
    const doc = (e.documento ?? '').replace(/\D/g, '') || null;
    const existe = E.fornecedores.find((f) => (doc && f.documento === doc) || (!doc && f.nome.toLowerCase() === nome.toLowerCase()));
    if (existe) throw new ErroDemo(409, 'fornecedor_existente', `Já existe: ${existe.nome}. Use o cadastro existente.`, { id: existe.id });
    const f: Fornecedor = { id: id(), nome, documento: doc, ativo: true, origem: 'painel' };
    E.fornecedores.push(f);
    return resposta(201, f);
  }],
  ['PATCH', R(`financeiro/fornecedores/${UUID}`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const f = E.fornecedores.find((x) => x.id === params[0]);
    if (!f) throw new ErroDemo(404, 'nao_encontrado', 'Fornecedor não encontrado.');
    const e = await corpo<{ motivo?: string; nome?: string; documento?: string; ativo?: boolean }>();
    exigirMotivo(e.motivo);
    if (e.nome !== undefined) f.nome = e.nome.trim() || f.nome;
    if (e.documento && !f.documento) f.documento = e.documento.replace(/\D/g, '') || null;
    if (typeof e.ativo === 'boolean') f.ativo = e.ativo;
    return { ativo: true, origem: 'painel', ...f };
  }],
  ['GET', R(`financeiro/fornecedores/${UUID}`), GERENCIA, ({ params }) => {
    montar();
    const f = E.fornecedores.find((x) => x.id === params[0]);
    if (!f) throw new ErroDemo(404, 'nao_encontrado', 'Fornecedor não encontrado.');
    const despesas = vivas().filter((d) => d.fornecedor?.id === f.id).sort((a, b) => b.competencia.localeCompare(a.competencia)).slice(0, 30);
    const abertas = contasAPagar().filter((c) => c.fornecedor_id === f.id && c.situacao === 'aberta');
    return { id: f.id, nome: f.nome, documento: f.documento, despesas, a_pagar: { total: abertas.length, itens: abertas, totais: { saldo: d2(abertas.reduce((x, c) => x + Number(c.saldo), 0)), valor: d2(abertas.reduce((x, c) => x + Number(c.valor), 0)) } } };
  }],
  ['GET', R('financeiro/resumo'), GERENCIA, () => { montar(); return resumoFinanceiro(); }],
  ['GET', R('financeiro/revisao'), GERENCIA, ({ query }) => {
    montar();
    const un = unidadeDa(query);
    const todas = vivas().filter((d) => d.status === 'em_revisao' && d.unidade_negocio_id === UNIDADES[un]);
    const semCategoria = todas.filter((d) => d.categoria_codigo === 'a_classificar');
    const desp = (query.get('sem_categoria') === 'true' ? semCategoria : todas).map((d) => ({ id: d.id, descricao: d.descricao, valor: d.valor, competencia: d.competencia, categoria: d.categoria_codigo, sem_categoria: d.categoria_codigo === 'a_classificar', motivos_revisao: d.motivos_revisao, origem: d.origem, arquivo_id: d.arquivo_id, criado_em: d.criado_em, versao: d.versao, fornecedor: d.fornecedor?.nome ?? null }));
    const docs = E.documentos.filter((d) => !d.resolvido && d.unidade === un).map(saidaDoc);
    return { despesas: { total: desp.length, itens: desp, sem_categoria_total: semCategoria.length }, documentos: { total: docs.length, itens: docs } };
  }],
  ['GET', R('financeiro/lancamentos'), GERENCIA, ({ query, papel }) => {
    montarPagadores();
    // Sem de/até, como o backend: todo o período.
    const de = query.get('de') ?? '0000-00-00';
    const ate = query.get('ate') ?? '9999-12-31';
    const itens: Lancamento[] = [];
    for (const v of E.vendas.filter((x) => x.dia >= de && x.dia <= ate)) itens.push({ tipo: 'venda_dia', id: `1:${v.dia}`, data: v.dia, descricao: 'Vendas PDV', valor: d2(v.total), sinal: 1, categoria: null, origem: 'eyemobile', fornecedor_id: null, fornecedor: null, status: 'confirmada', tem_comprovante: false, compra_id: null, despesa_id: null, detalhes: { vendas: v.vendas, taxa_servico: d2(v.total * 0.08), total_vendido: d2(v.total * 1.035), descontos: d2(v.total * 0.03), recebido_pdv: d2(v.total * 1.08), receita_liquida: d2(v.total * 0.92) } });
    const un = idUnidade(query);
    for (const d of E.despesas.filter((x) => x.competencia >= de && x.competencia <= ate && x.unidade_negocio_id === un)) itens.push({ tipo: 'despesa', id: d.id, data: d.competencia, descricao: d.descricao, valor: d.valor, sinal: -1, categoria: d.categoria_codigo, origem: d.origem, fornecedor_id: d.fornecedor?.id ?? null, fornecedor: d.fornecedor?.nome ?? null, status: d.status, tem_comprovante: !!d.arquivo_id, compra_id: d.compra_id, despesa_id: d.id, detalhes: { motivos_revisao: d.motivos_revisao, valor_a_confirmar: d.valor_a_confirmar, versao: d.versao, tem_pagamento: pagamentosVivos(d).length > 0, responsavel: responsavelDe(d.id), parcelas: d.parcelas.filter((x) => x.situacao !== 'cancelada').length, pago: d2(d.parcelas.reduce((t, x) => t + Number(x.valor_pago), 0)), proximo_vencimento: d.parcelas.filter((x) => x.situacao === 'aberta').map((x) => x.vencimento).sort()[0] ?? null }, pagador_conta_id: (() => { const c = PAG.pagadores.get(pagamentosVivos(d)[0]?.id ?? '')?.conta_id ?? null; return c; })(), pagador: contaPorId(PAG.pagadores.get(pagamentosVivos(d)[0]?.id ?? '')?.conta_id)?.apelido ?? null, pagador_lado: contaPorId(PAG.pagadores.get(pagamentosVivos(d)[0]?.id ?? '')?.conta_id)?.parte ?? null });
    for (const d of E.despesas.filter((x) => x.unidade_negocio_id === un)) for (const p of d.parcelas) for (const pg of p.pagamentos.filter((x) => x.pago_em >= de && x.pago_em <= ate)) itens.push({ tipo: 'pagamento', id: pg.id, data: pg.pago_em, descricao: d.descricao, valor: pg.valor, sinal: -1, categoria: d.categoria_codigo, origem: pg.origem, fornecedor_id: d.fornecedor?.id ?? null, fornecedor: d.fornecedor?.nome ?? null, status: pg.estornado_em ? 'estornado' : 'confirmado', tem_comprovante: !!pg.arquivo_id, compra_id: d.compra_id, despesa_id: d.id, detalhes: { forma: pg.forma, encargos: Number(pg.encargos ?? 0), parcela_id: p.id, parcela: p.numero, conciliacao: pg.conciliacao, ...(pg.estornado_em ? {} : { extrato: extratoDemo(d, pg) }), status_despesa: d.status, responsavel: responsavelDe(d.id), pagador_natureza: contaPorId(PAG.pagadores.get(pg.id)?.conta_id)?.natureza ?? null,
          // 0056: quem recebeu (a pessoa do detalhamento) e o comprovante, para Movimentações juntar os pagamentos da despesa.
          item_id: pg.item_id ?? null, recebedor: (pg.item_id && d.itens?.find((i) => i.id === pg.item_id)?.descricao) || null, arquivo_id: pg.arquivo_id ?? null }, pagador_conta_id: PAG.pagadores.get(pg.id)?.conta_id ?? null, pagador: contaPorId(PAG.pagadores.get(pg.id)?.conta_id)?.apelido ?? null, pagador_lado: contaPorId(PAG.pagadores.get(pg.id)?.conta_id)?.parte ?? null });
    for (const r of E.receitas.filter((x) => x.competencia >= de && x.competencia <= ate)) itens.push({ tipo: 'outra_receita', id: r.id, data: r.competencia, descricao: r.descricao, valor: r.valor, sinal: 1, categoria: r.categoria, origem: 'painel', fornecedor_id: null, fornecedor: null, status: r.status, tem_comprovante: false, compra_id: null, despesa_id: null, detalhes: { recebido_em: r.recebido_em, forma_recebimento: r.forma_recebimento, origem: r.origem, observacao: r.observacao, versao: r.versao, operacional: receitaOperacional(r.categoria) } });
    const tipo = query.get('tipo');
    const grupo = query.get('grupo');
    const cat = query.get('categoria');
    const org = query.get('origem');
    const st = query.get('status');
    const b = query.get('busca')?.toLowerCase();
    const rec = query.get('recebimento');
    // 0055: Todas · Recebidas · A receber (venda do dia é recebida; receita sem data de recebimento é a receber).
    const sitRec = query.get('situacao_receita');
    const pagadorQ = query.get('pagador');
    const ladoQ = query.get('lado');
    const f = itens.filter((l) => (!grupo || (grupo === 'receitas' ? l.tipo === 'venda_dia' || l.tipo === 'outra_receita' : l.tipo === 'pagamento' && l.status === 'confirmado')) && (!ladoQ || ((l.tipo === 'despesa' || l.tipo === 'pagamento') && contaPorId(l.pagador_conta_id)?.parte === ladoQ)) && (!pagadorQ || ((l.tipo === 'despesa' || l.tipo === 'pagamento') && (pagadorQ === 'nenhum' ? !l.pagador_conta_id : l.pagador_conta_id === pagadorQ))) && (!rec || (l.tipo === 'outra_receita' && (rec === 'recebida') === !!l.detalhes.recebido_em)) && (!sitRec || (sitRec === 'a_receber' ? l.tipo === 'outra_receita' && l.status === 'confirmada' && !l.detalhes.recebido_em : l.tipo === 'venda_dia' || (l.tipo === 'outra_receita' && !!l.detalhes.recebido_em))) && (!tipo || l.tipo === tipo) && (!cat || l.categoria === cat) && (!org || l.origem === org) && (!st || l.status === st) && (veSocietario(papel) || !ehRetirada(l.categoria)) && (!b || `${l.descricao} ${l.fornecedor ?? ''}`.toLowerCase().includes(b))).sort((a, b2) => b2.data.localeCompare(a.data));
    const soma = (fn: (l: Lancamento) => boolean) => d2(f.filter(fn).reduce((s, l) => s + Number(l.valor), 0));
    const entrou = (l: Lancamento) => l.tipo === 'venda_dia' || (l.tipo === 'outra_receita' && l.status === 'confirmada' && !!l.detalhes.recebido_em);
    return { ...paginar(f, query), totais: { receita_pdv: soma((l) => l.tipo === 'venda_dia'), outras_receitas: soma((l) => l.tipo === 'outra_receita' && l.status === 'confirmada' && !!l.detalhes.operacional), entradas_fora_da_receita: soma((l) => l.tipo === 'outra_receita' && l.status === 'confirmada' && !l.detalhes.operacional), receitas_a_receber: soma((l) => l.tipo === 'outra_receita' && l.status === 'confirmada' && !l.detalhes.recebido_em), despesas_confirmadas: soma((l) => l.tipo === 'despesa' && l.status === 'confirmada'), despesas_em_revisao: soma((l) => l.tipo === 'despesa' && l.status === 'em_revisao'), pagamentos: soma((l) => l.tipo === 'pagamento' && l.status === 'confirmado'), quantidade: grupo === 'receitas' ? f.filter(entrou).length : f.length, valor: grupo === 'receitas' ? soma(entrou) : soma(() => true), pagamentos_conta_pessoal: soma((l) => l.tipo === 'pagamento' && l.status === 'confirmado' && l.detalhes.pagador_natureza === 'pessoal'), pagamentos_sem_pagador: soma((l) => l.tipo === 'pagamento' && l.status === 'confirmado' && !l.pagador_conta_id) } };
  }],
  ['POST', R('financeiro/despesas'), GERENCIA, async ({ corpo, query }) => {
    montar();
    const un = unidadeDa(query);
    const e = await corpo<{ descricao?: string; valor?: string; competencia?: string; categoria?: string; fornecedor?: { id?: string | null; nome?: string | null; documento?: string | null } | null; arquivo_id?: string | null; parcelas?: { vencimento: string; valor: string }[] | null; pagamento?: { pago_em: string; forma: FormaPagamento; arquivo_id?: string | null; conta_pagadora_id?: string | null } | null; pagamentos?: { valor: string; pago_em: string; forma: FormaPagamento; conta_pagadora_id?: string | null }[] | null; responsavel?: 'conjunto' | 'ambar' | 'roll' | null; observacoes?: string | null; itens?: ItemDetalhe[] | null }>();
    const partes = e.pagamentos ?? [];
    if (partes.length && Math.abs(partes.reduce((s, p) => s + Number(p.valor), 0) - Number(e.valor)) > 0.005) throw new ErroDemo(422, 'pagamentos_nao_fecham', 'A soma dos pagamentos difere do valor.');
    if (!e.descricao || !e.valor || Number(e.valor) <= 0 || !e.categoria) throw new ErroDemo(422, 'regra_violada', 'Preencha descrição, valor e categoria.');
    const itensNovos = itensDemo(e.itens);
    if (itensNovos.length && Math.abs(somaItens(itensNovos) - Number(e.valor)) > 0.005) throw new ErroDemo(422, 'detalhamento_diverge', `O detalhamento soma ${d2(somaItens(itensNovos))} e o valor é ${e.valor}.`, { itens: 'Soma diferente do valor.' });
    // 0033: sem data, a demonstração usa a do pagamento/vencimento (só o simulador; o backend guarda sem data).
    const competencia: string = e.competencia || (e.pagamento?.pago_em ?? partes[0]?.pago_em ?? e.parcelas?.[0]?.vencimento ?? hojeFortaleza());
    exigirCategoria(e.categoria, un);
    exigirArquivoLivre([e.arquivo_id, e.pagamento?.arquivo_id]);
    if (e.parcelas && Math.abs(e.parcelas.reduce((s, p) => s + Number(p.valor), 0) - Number(e.valor)) > 0.009) throw new ErroDemo(422, 'regra_violada', 'A soma das parcelas difere do valor.');
    // Como o backend: `id` vale sozinho (desativado → 409 fornecedor_inativo); sem ele, nome/documento resolvem ou criam.
    const porId = e.fornecedor?.id ? E.fornecedores.find((f) => f.id === e.fornecedor!.id) : null;
    if (e.fornecedor?.id && !porId) throw new ErroDemo(422, 'fornecedor_inexistente', 'Fornecedor não encontrado.');
    if (porId && porId.ativo === false) throw new ErroDemo(409, 'fornecedor_inativo', `${porId.nome} está desativado: reative no cadastro ou escolha outro.`);
    const forn = porId ?? (e.fornecedor?.nome ? fornecedor(e.fornecedor.nome, e.fornecedor.documento ?? null) : null);
    const acima = Number(e.valor) > 5000;
    const d = novaDespesa({ descricao: e.descricao, valor: Number(e.valor), competencia, categoria: e.categoria, fornecedor: forn, origem: 'painel', arquivo_id: e.arquivo_id ?? null, status: acima ? 'em_revisao' : 'confirmada', motivos: acima ? ['acima_do_limite'] : [], parcelas: e.pagamento ? [{ vencimento: competencia, valor: Number(e.valor), paga_em: e.pagamento.pago_em, forma: e.pagamento.forma }] : partes.length ? [{ vencimento: competencia, valor: Number(e.valor), paga_em: partes[0].pago_em, forma: partes[0].forma }] : e.parcelas ? e.parcelas.map((p) => ({ vencimento: p.vencimento, valor: Number(p.valor) })) : [{ vencimento: competencia, valor: Number(e.valor) }] });
    d.criado_em = agora();
    d.unidade_negocio_id = UNIDADES[un];
    d.observacoes = obsDemo(e.observacoes);
    d.itens = itensNovos;
    if (partes.length) {
      const pa = d.parcelas[0];
      pa.pagamentos = partes.map((p) => ({ ...pa.pagamentos[0], id: id(), valor: d2(Number(p.valor)), pago_em: p.pago_em, forma: p.forma }));
      montarPagadores();
      partes.forEach((p, i) => { if (p.conta_pagadora_id) definirPagadorDemo(pa.pagamentos[i].id, p.conta_pagadora_id, true); });
    }
    if (e.pagamento || partes.length) nasceramPagas.add(d.id);
    if (e.pagamento?.conta_pagadora_id) { montarPagadores(); for (const pg of pagamentosVivos(d)) definirPagadorDemo(pg.id, e.pagamento.conta_pagadora_id, true); }
    PAG.responsavel.set(d.id, e.responsavel ?? CONFIG.responsavel_padrao);
    return resposta(201, d);
  }],
  ['GET', R(`financeiro/despesas/${UUID}`), GERENCIA, ({ params }) => {
    const d = achaDespesa(params[0]);
    const g = AGR.find((x) => x.despesas.some((y) => y.despesa_id === d.id));
    const a = g ? saidaAgrupamento(g, false) : null;
    return { ...d, quitacoes: d.quitacoes ?? [], itens: itensComSituacao(d), ...valoresDemo(d), agrupamento: a ? { id: a.id, titulo: a.titulo, quantidade: a.quantidade, total: a.total } : null };
  }],
  ['PATCH', R(`financeiro/despesas/${UUID}`), GERENCIA, async ({ params, corpo }) => {
    const d = achaDespesa(params[0]);
    const c = await corpo<{ versao: number; motivo: string; descricao?: string; valor?: string; competencia?: string; categoria?: string; observacoes?: string; itens?: ItemDetalhe[] | null; confirmar_valor?: boolean; confirmar?: boolean }>();
    conferirVersao(d.versao, c.versao);
    // 0034/0049: com detalhamento o valor é a soma dos itens; confirmar o valor marca o real da competência.
    const novosItens = c.itens ? itensDemo(c.itens, d) : null;
    if (novosItens?.length) c.valor = d2(somaItens(novosItens));
    else if (c.valor && Number(c.valor) !== Number(d.valor) && d.itens?.length && !novosItens) throw new ErroDemo(422, 'valor_pelo_detalhamento', 'Esta despesa tem detalhamento: ajuste os itens (o total acompanha a soma) ou remova o detalhamento.', { valor: 'Pelos itens.' });
    // Como o backend: motivo só na correção financeira (valor de despesa com pagamento); descrição, categoria e
    // observações mudam sem motivo.
    const comPagamento = d.parcelas.some((p) => p.pagamentos.some((x) => !x.estornado_em));
    if (comPagamento && c.valor && Number(c.valor) !== Number(d.valor)) {
      if (!c.confirmar) throw new ErroDemo(409, 'confirmar_correcao', 'Despesa com pagamento: confirme a correção financeira.');
      exigirMotivo(c.motivo);
    }
    if (c.categoria && d.rateio.length) throw new ErroDemo(409, 'despesa_com_rateio', 'A categoria desta despesa vem dos itens da compra.');
    if (c.categoria && c.categoria !== d.categoria_codigo) exigirCategoria(c.categoria, codigoUnidade(d.unidade_negocio_id));
    const antes = { descricao: d.descricao, valor: d.valor, competencia: d.competencia, categoria: d.categoria_codigo };
    if (c.descricao) d.descricao = c.descricao;
    // 0043: '' apaga; omitida não muda.
    if (c.observacoes !== undefined) d.observacoes = obsDemo(c.observacoes);
    if (c.valor) {
      if (d.parcelas.some((p) => p.pagamentos.some((x) => !x.estornado_em)) && Number(c.valor) < d.parcelas.reduce((s, p) => s + Number(p.valor_pago), 0)) throw new ErroDemo(409, 'tem_pagamento', 'O novo valor é menor que o já pago.');
      d.valor = d2(Number(c.valor));
      if (d.parcelas.length === 1) { d.parcelas[0].valor = d.valor; recalcularParcela(d.parcelas[0]); }
    }
    if (c.competencia) d.competencia = c.competencia;
    if (c.categoria) { d.categoria_codigo = c.categoria; d.grupo = grupoDe(c.categoria); d.motivos_revisao = d.motivos_revisao.filter((m) => m !== 'categoria_a_classificar'); }
    if (novosItens) d.itens = novosItens;
    const valorMudou = antes.valor !== d.valor;
    if (c.confirmar_valor) { d.valor_confirmado_em = agora(); d.valor_a_confirmar = false; } else if (valorMudou) d.valor_confirmado_em = null;
    d.versao++;
    d.historico.push({ em: agora(), acao: 'corrigir', ator: 'Usuário (demo)', ator_tipo: 'usuario', dados: { antes, motivo: c.motivo } });
    return { ...d, quitacoes: d.quitacoes ?? [], itens: itensComSituacao(d), ...valoresDemo(d) };
  }],
  ['POST', R(`financeiro/despesas/${UUID}/confirmar`), GERENCIA, async ({ params, corpo }) => {
    const d = achaDespesa(params[0]);
    const { categoria, descricao } = await corpo<{ categoria?: string; descricao?: string }>();
    if (d.status === 'cancelada') throw new ErroDemo(409, 'despesa_cancelada', 'Despesa cancelada.');
    if (categoria) { d.categoria_codigo = categoria; d.grupo = grupoDe(categoria); }
    if (descricao && descricao.trim()) d.descricao = descricao.trim().slice(0, 300);
    if (d.categoria_codigo === 'a_classificar') throw new ErroDemo(422, 'categoria_obrigatoria', 'Escolha a categoria antes de confirmar.');
    exigirCategoria(d.categoria_codigo, codigoUnidade(d.unidade_negocio_id));
    d.status = 'confirmada';
    d.motivos_revisao = [];
    d.confirmado_em = agora();
    d.versao++;
    d.historico.push({ em: agora(), acao: 'confirmar', ator: 'Usuário (demo)', ator_tipo: 'usuario', dados: { categoria: d.categoria_codigo } });
    return d;
  }],
  // 19/12: correção abaixo do pago → diferença como ressarcimento a receber (demo: só guarda e devolve o resumo).
  ['POST', R(`financeiro/despesas/${UUID}/ressarcimentos`), GERENCIA, async ({ params, corpo }) => {
    const d = achaDespesa(params[0]);
    const r = await corpo<{ valor: string; origem: string; observacao?: string | null }>();
    if (!r.origem?.trim()) throw new ErroDemo(422, 'validacao', 'Diga quem devolve.');
    const pago = d.parcelas.reduce((s, p) => s + p.pagamentos.filter((x) => !x.estornado_em).reduce((t, x) => t + Number(x.valor), 0), 0);
    const item = { id: crypto.randomUUID(), despesa_id: d.id, valor: r.valor, origem: r.origem.trim(), recebido_em: null, situacao: 'a_receber', conta: null, forma: null, identificador_transacao: null, arquivo_id: null, comprovante_id: null, observacao: r.observacao ?? null, criado_em: agora() };
    return { itens: [item], resumo: { valor_despesa: d.valor, pago: pago.toFixed(2), ressarcido: '0.00', a_receber: r.valor, custo_proprio: (Number(d.valor) - Number(r.valor)).toFixed(2), desembolso_liquido: pago.toFixed(2) } };
  }],
  ['POST', R(`financeiro/despesas/${UUID}/cancelar`), GERENCIA, async ({ params, corpo }) => {
    const d = achaDespesa(params[0]);
    const { motivo } = await corpo<{ motivo: string }>();
    exigirMotivo(motivo);
    if (d.parcelas.some((p) => p.pagamentos.some((x) => !x.estornado_em))) throw new ErroDemo(409, 'tem_pagamento', 'A despesa tem pagamento: estorne o pagamento antes de cancelar.');
    d.status = 'cancelada';
    d.cancelado_em = agora();
    d.cancelado_motivo = motivo;
    d.parcelas.forEach((p) => (p.situacao = 'cancelada'));
    d.versao++;
    return d;
  }],
  // Documentos da Júlia (§5.2–5.4) ---------------------------------------------------------------------------------
  ['GET', R(`financeiro/revisao/documentos/${UUID}`), GERENCIA, ({ params }) => saidaDoc(achaDoc(params[0]))],
  ['PATCH', R(`financeiro/revisao/documentos/${UUID}`), GERENCIA, async ({ params, corpo }) => {
    const doc = achaDoc(params[0]);
    const c = await corpo<Record<string, unknown> & { versao?: number; motivo?: string; tipo_documento?: TipoDocumento | null; unidade?: string | null; categoria?: string | null }>();
    corrigirDoc(doc, c, c.motivo);
    return saidaDoc(doc);
  }],
  ['POST', R(`financeiro/revisao/documentos/${UUID}/resolver`), GERENCIA, async ({ params, corpo }) => {
    const doc = achaDoc(params[0]);
    const r = await corpo<{ acao: string; categoria?: string; parcela_id?: string; despesa_id?: string; pagamento_id?: string; paga?: boolean | null; valor?: string; data?: string; vencimento?: string; forma?: FormaPagamento; versao?: number; motivo?: string }>();
    if (doc.resolvido) throw new ErroDemo(409, 'ja_resolvido', 'Este documento já foi resolvido.');
    conferirVersao(doc.versao ?? 1, r.versao);
    // valor/data/vencimento/forma junto da resolução: viram uma correção registrada (como no backend).
    const ajustes = Object.fromEntries((['valor', 'data', 'vencimento', 'forma'] as const).filter((k) => r[k] != null).map((k) => [k, r[k]]));
    if (Object.keys(ajustes).length) corrigirDoc(doc, { ...ajustes, versao: doc.versao }, (r.motivo ?? '').trim().length >= 5 ? r.motivo : 'corrigido na resolução');
    const x = doc.extraido;
    const tipo = doc.tipo_documento;
    const valor = x.valor ? Number(x.valor) : null;
    const naoPaga = tipo === 'boleto' || tipo === 'nota_compra';
    const despesaDaUnidade = (despesaId?: string) => {
      const d = E.despesas.find((y) => y.id === despesaId);
      if (!d) throw new ErroDemo(404, 'nao_encontrado', 'Despesa não encontrada.');
      if (d.unidade_negocio_id !== UNIDADES[doc.unidade]) throw new ErroDemo(409, 'unidade_diferente', 'A despesa é de outra unidade. Corrija a unidade do documento antes.');
      if (d.status === 'cancelada') throw new ErroDemo(409, 'despesa_cancelada', 'Despesa cancelada não recebe documento.');
      return d;
    };
    if (r.acao === 'pagar_parcela') {
      if (naoPaga) throw new ErroDemo(409, 'documento_nao_comprova_pagamento', 'Boleto ou nota não comprova pagamento. Se o documento é um comprovante, corrija o tipo antes.', { tipo });
      if (!r.parcela_id || valor == null) throw new ErroDemo(422, 'regra_violada', 'Escolha a conta e confira o valor.');
      if (!x.data) throw new ErroDemo(422, 'data_obrigatoria', 'Informe a data do pagamento.');
      const { d, pg } = pagarParcela(r.parcela_id, valor, x.data, (x.forma as FormaPagamento) ?? 'pix', 'julia', x.identificador_transacao ?? null);
      pg.arquivo_id = doc.arquivo_id;
      Object.assign(doc, { resolvido: 'pagou_conta', despesa_id: d.id, pagamento_id: pg.id });
    } else if (r.acao === 'registrar_despesa') {
      let paga = r.paga;
      if (paga == null) {
        if (tipo === 'ambiguo') throw new ErroDemo(422, 'informe_se_paga', 'Diga se o documento já está pago ou é uma conta a pagar.');
        paga = !naoPaga;
      }
      const categoria = r.categoria || doc.categoria_codigo;
      if (valor == null || !categoria) throw new ErroDemo(422, 'regra_violada', 'Informe a categoria (e o valor precisa estar legível).');
      exigirCategoria(categoria, doc.unidade);
      if (paga && !x.data) throw new ErroDemo(422, 'data_obrigatoria', 'Informe a data do pagamento.');
      // B1: pagamento já lançado ou conta aberta parecida → vincular (ou pagar a conta); despesa paga nova só com motivo.
      if (paga && (doc.candidatas.length || doc.pagamentos_candidatos.length) && (r.motivo ?? '').trim().length < 5)
        throw new ErroDemo(409, 'pagamento_parecido_ja_lancado', 'Pode ser um pagamento ou uma conta já lançada. Vincule o documento a ele (ou pague a conta), ou diga no motivo por que é outro pagamento.', { candidatas: doc.candidatas, contas_candidatas: doc.contas_candidatas, pagamentos_candidatos: doc.pagamentos_candidatos, despesas_candidatas: doc.despesas_candidatas });
      const diaDoc = x.data ?? x.vencimento;
      if (!diaDoc) throw new ErroDemo(422, 'data_obrigatoria', 'Informe a data ou o vencimento.');
      if (tipo === 'boleto' && x.linha_digitavel && E.documentos.some((o) => o !== doc && o.extraido.linha_digitavel === x.linha_digitavel && o.despesa_id)) throw new ErroDemo(409, 'boleto_ja_lancado', 'Este boleto já está nas contas a pagar: vincule a ele.');
      const forn = x.recebedor_nome ? fornecedor(x.recebedor_nome.replace(/\b\w/g, (l) => l.toUpperCase()).replace(/\B\w/g, (l) => l.toLowerCase()), x.recebedor_documento ?? null) : null;
      const d = novaDespesa({ descricao: doc.legenda ?? x.descricao ?? 'Documento do grupo', valor, competencia: x.data ?? diaDoc, categoria, fornecedor: forn, origem: 'julia', arquivo_id: doc.arquivo_id, parcelas: [paga ? { vencimento: x.data!, valor, paga_em: x.data!, forma: (x.forma as FormaPagamento) ?? 'pix' } : { vencimento: x.vencimento ?? diaDoc, valor }] });
      d.unidade_negocio_id = UNIDADES[doc.unidade];
      if (paga) d.parcelas[0].pagamentos[0].arquivo_id = doc.arquivo_id;
      Object.assign(doc, { resolvido: 'registrou_despesa', despesa_id: d.id, pagamento_id: paga ? d.parcelas[0].pagamentos[0].id : null });
    } else if (r.acao === 'vincular_despesa') {
      if (tipo === 'comprovante_pagamento' || tipo === 'recibo') throw new ErroDemo(422, 'comprovante_vincula_pagamento', 'Comprovante se vincula a um pagamento, não a uma despesa.');
      const d = despesaDaUnidade(r.despesa_id);
      d.historico.push({ em: agora(), acao: 'vincular_documento', ator: 'Usuário (demo)', ator_tipo: 'usuario', dados: { tipo } });
      Object.assign(doc, { resolvido: 'vinculado', despesa_id: d.id });
    } else if (r.acao === 'vincular_pagamento') {
      if (naoPaga) throw new ErroDemo(409, 'documento_nao_comprova_pagamento', 'Boleto ou nota não comprova pagamento. Se o documento é um comprovante, corrija o tipo antes.', { tipo });
      const d = E.despesas.find((y) => y.parcelas.some((p) => p.pagamentos.some((pg) => pg.id === r.pagamento_id)));
      const pg = d?.parcelas.flatMap((p) => p.pagamentos).find((p) => p.id === r.pagamento_id);
      if (!d || !pg) throw new ErroDemo(404, 'nao_encontrado', 'Pagamento não encontrado.');
      despesaDaUnidade(d.id);
      if (valor != null && Math.abs(Number(pg.valor) - valor) > 0.005) throw new ErroDemo(409, 'valor_diferente', `O comprovante é de R$ ${valor.toFixed(2).replace('.', ',')} e o pagamento, de R$ ${pg.valor.replace('.', ',')}.`);
      if (pg.arquivo_id) throw new ErroDemo(409, 'pagamento_ja_comprovado', 'Este pagamento já tem comprovante.');
      pg.arquivo_id = doc.arquivo_id;
      if (x.identificador_transacao) pg.identificador_transacao = x.identificador_transacao;
      d.historico.push({ em: agora(), acao: 'comprovar_pagamento', ator: 'Usuário (demo)', ator_tipo: 'usuario', dados: { pagamento_id: pg.id } });
      Object.assign(doc, { resolvido: 'vinculado', despesa_id: d.id, pagamento_id: pg.id });
    } else if (r.acao === 'descartar') {
      exigirMotivo(r.motivo);
      doc.resolvido = 'descartado';
    } else throw new ErroDemo(422, 'regra_violada', 'Ação desconhecida.');
    doc.versao = (doc.versao ?? 1) + 1;
    return { id: doc.id, situacao: doc.resolvido, despesa_id: doc.despesa_id ?? null, pagamento_id: doc.pagamento_id ?? null, versao: doc.versao };
  }],
  // Anexos da despesa (§5.5): um por arquivo, com os papéis.
  ['GET', R(`financeiro/despesas/${UUID}/documentos`), GERENCIA, ({ params }) => {
    const d = achaDespesa(params[0]);
    const linhas: { arquivo_id: string; papel: string; pagamento_id: string | null; comprovante_id: string | null; compra_id: string | null }[] = [];
    if (d.arquivo_id) linhas.push({ arquivo_id: d.arquivo_id, papel: 'despesa', pagamento_id: null, comprovante_id: null, compra_id: null });
    for (const p of d.parcelas) for (const pg of p.pagamentos) if (pg.arquivo_id && !pg.estornado_em) linhas.push({ arquivo_id: pg.arquivo_id, papel: 'pagamento', pagamento_id: pg.id, comprovante_id: null, compra_id: null });
    for (const doc of E.documentos) if (doc.despesa_id === d.id && doc.arquivo_id && doc.resolvido !== 'descartado') linhas.push({ arquivo_id: doc.arquivo_id, papel: doc.tipo_documento, pagamento_id: doc.pagamento_id ?? null, comprovante_id: doc.id, compra_id: null });
    const vistos = new Map<string, { arquivo_id: string; nome: string; mime: string; tipo_arquivo: string; papeis: string[]; pagamento_id: string | null; comprovante_id: string | null; compra_id: string | null; criado_em: string }>();
    for (const l of linhas) {
      const v = vistos.get(l.arquivo_id);
      if (v) {
        if (!v.papeis.includes(l.papel)) v.papeis.push(l.papel);
        v.pagamento_id ??= l.pagamento_id;
        v.comprovante_id ??= l.comprovante_id;
      } else {
        const a = E.arquivos.get(l.arquivo_id);
        vistos.set(l.arquivo_id, { arquivo_id: l.arquivo_id, nome: a?.titulo ?? 'Documento', mime: a?.mime ?? 'image/svg+xml', tipo_arquivo: l.papel === 'pagamento' || l.papel === 'comprovante_pagamento' ? 'comprovante' : 'documento', papeis: [l.papel], pagamento_id: l.pagamento_id, comprovante_id: l.comprovante_id, compra_id: l.compra_id, criado_em: d.criado_em });
      }
    }
    return [...vistos.values()];
  }],
  // Despesa na unidade errada (§5.6).
  ['POST', R(`financeiro/despesas/${UUID}/unidade`), GERENCIA, async ({ params, corpo }) => {
    const d = achaDespesa(params[0]);
    const m = await corpo<{ unidade?: string; versao?: number; motivo?: string }>();
    conferirVersao(d.versao, m.versao);
    exigirMotivo(m.motivo);
    if (!m.unidade || !(m.unidade in UNIDADES)) throw new ErroDemo(403, 'acesso_negado', 'Você não tem acesso a esta unidade.');
    if (d.status === 'cancelada') throw new ErroDemo(409, 'despesa_cancelada', 'Despesa cancelada.');
    if (d.compra_id) throw new ErroDemo(409, 'despesa_de_compra', 'Despesa de compra não muda de unidade: o estoque é da unidade.');
    const antes = codigoUnidade(d.unidade_negocio_id);
    d.unidade_negocio_id = UNIDADES[m.unidade];
    for (const doc of E.documentos) if (doc.despesa_id === d.id) { doc.unidade = m.unidade; doc.unidade_negocio_id = d.unidade_negocio_id; }
    d.versao++;
    d.historico.push({ em: agora(), acao: 'mudar_unidade', ator: 'Usuário (demo)', ator_tipo: 'usuario', dados: { antes, depois: m.unidade, motivo: m.motivo } });
    return d;
  }],
  ['POST', R(`financeiro/comprovantes/${UUID}/enviar-para-compras`), GERENCIA, ({ params }) => {
    montar();
    const doc = E.documentos.find((x) => x.id === params[0]);
    if (!doc) throw new ErroDemo(404, 'nao_encontrado', 'Documento não encontrado.');
    if (doc.resolvido && doc.resolvido !== 'compras') throw new ErroDemo(409, 'ja_resolvido', 'Este documento já foi resolvido.');
    doc.resolvido = 'compras';
    return { id: doc.id, situacao: 'encaminhado_estoque', compra_id: id(), compra_nova: true };
  }],
  // Conciliação de contas a pagar (0038): a demonstração não tem pagamentos avulsos para sugerir.
  ['GET', R('financeiro/conciliacao-contas/sugestoes'), GERENCIA, () => ({ itens: [], total: 0 })],
  ['GET', R('financeiro/conciliacao-contas/recentes'), GERENCIA, () => ({ itens: [] })],
  // 0039: agrupamentos (a demonstração começa sem nenhum). Como o backend: só apontam para despesas existentes, o total é
  // calculado (despesas não canceladas), uma despesa fica em no máximo um agrupamento e excluir nunca apaga despesa.
  ['GET', R('financeiro/agrupamentos'), GERENCIA, ({ query }) => {
    montar();
    const b = query.get('busca')?.trim().toLowerCase();
    const itens = AGR.filter((g) => g.unidade === idUnidade(query) && (!b || g.titulo.toLowerCase().includes(b))).map((g) => saidaAgrupamento(g, false));
    return { itens, total: itens.length };
  }],
  ['GET', R(`financeiro/agrupamentos/${UUID}`), GERENCIA, ({ params }) => saidaAgrupamento(achaAgrupamento(params[0]), true)],
  ['POST', R('financeiro/agrupamentos'), GERENCIA, async ({ corpo, query }) => {
    montar();
    const e = await corpo<{ titulo?: string; observacao?: string | null; despesas?: string[] }>();
    const titulo = e.titulo?.trim() ?? '';
    if (titulo.length < 2) throw new ErroDemo(422, 'regra_violada', 'Dê um nome ao agrupamento.');
    const g: AgrupamentoDemo = { id: id(), unidade: idUnidade(query), titulo, observacao: e.observacao ?? null, despesas: [], criado_em: agora(), atualizado_em: agora(), versao: 1 };
    vincularAgrupamento(g, e.despesas ?? []);
    AGR.unshift(g);
    return resposta(201, saidaAgrupamento(g, true));
  }],
  ['PATCH', R(`financeiro/agrupamentos/${UUID}`), GERENCIA, async ({ params, corpo }) => {
    const g = achaAgrupamento(params[0]);
    const e = await corpo<{ versao?: number; titulo?: string; observacao?: string | null }>();
    conferirVersao(g.versao, e.versao);
    if (e.titulo != null) g.titulo = e.titulo.trim();
    if (e.observacao !== undefined) g.observacao = e.observacao;
    g.versao++;
    g.atualizado_em = agora();
    return saidaAgrupamento(g, true);
  }],
  ['POST', R(`financeiro/agrupamentos/${UUID}/despesas`), GERENCIA, async ({ params, corpo }) => {
    const g = achaAgrupamento(params[0]);
    vincularAgrupamento(g, (await corpo<{ despesas?: string[] }>()).despesas ?? []);
    g.versao++;
    return saidaAgrupamento(g, true);
  }],
  ['DELETE', R(`financeiro/agrupamentos/${UUID}/despesas/${UUID}`), GERENCIA, ({ params }) => {
    const g = achaAgrupamento(params[0]);
    g.despesas = g.despesas.filter((x) => x.despesa_id !== params[1]);
    g.versao++;
    return saidaAgrupamento(g, true);
  }],
  ['DELETE', R(`financeiro/agrupamentos/${UUID}`), GERENCIA, ({ params }) => {
    const g = achaAgrupamento(params[0]);
    AGR.splice(AGR.indexOf(g), 1);
    return resposta(204, undefined);
  }],
  ['GET', R(`financeiro/parcelas/${UUID}/pagamentos-candidatos`), GERENCIA, ({ params }) => {
    montar();
    const d = E.despesas.find((x) => x.parcelas.some((p) => p.id === params[0]));
    const p = d?.parcelas.find((x) => x.id === params[0]);
    if (!d || !p) throw new ErroDemo(404, 'nao_encontrado', 'Conta a pagar em aberto não encontrada.');
    return {
      conta: { parcela_id: p.id, despesa_id: d.id, numero: p.numero, parcelas_total: d.parcelas.length, vencimento: p.vencimento, valor: p.valor, valor_pago: p.valor_pago, saldo: p.saldo, descricao: d.descricao, categoria: d.categoria_codigo, fornecedor: d.fornecedor?.nome ?? null, valor_a_confirmar: d.valor_a_confirmar },
      itens: [], total: 0,
    };
  }],
  ['GET', R('financeiro/contas-a-pagar'), GERENCIA, ({ query }) => {
    montar();
    const hoje = hojeFortaleza();
    const s = query.get('situacao') ?? 'abertas';
    const de = query.get('de');
    const un = idUnidade(query);
    let l = contasAPagar().filter((c) => c.unidade_negocio_id === un);
    if (query.get('so_contas') === 'true') l = l.filter((c) => !nasceramPagas.has(c.despesa_id));
    if (s === 'vencidas') l = l.filter((c) => c.situacao === 'aberta' && c.vencimento < hoje);
    else if (s === 'hoje') l = l.filter((c) => c.situacao === 'aberta' && c.vencimento === hoje);
    else if (s === 'proximas') l = l.filter((c) => c.situacao === 'aberta' && c.vencimento > hoje && c.vencimento <= dia(7, hoje));
    else if (s === 'abertas') l = l.filter((c) => c.situacao === 'aberta');
    else if (s === 'pagas') l = l.filter((c) => c.situacao === 'paga');
    if (de) l = l.filter((c) => c.vencimento >= de);
    const ate = query.get('ate');
    if (ate) l = l.filter((c) => c.vencimento <= ate);
    // 0056: busca na descrição/fornecedor (no servidor, como o backend).
    const busca = (query.get('busca') ?? '').trim().toLocaleLowerCase('pt-BR');
    if (busca) l = l.filter((c) => `${c.descricao} ${c.fornecedor ?? ''}`.toLocaleLowerCase('pt-BR').includes(busca));
    // Como consultas.contas_a_pagar: pagas da mais recente para a mais antiga; o resto por vencimento. Tabela única
    // (todas): as abertas primeiro, pelo vencimento; depois as pagas, das mais recentes.
    const ordem = (a: ContaPagar, b: ContaPagar) => (s === 'pagas' ? b.vencimento.localeCompare(a.vencimento) : a.vencimento.localeCompare(b.vencimento) || a.descricao.localeCompare(b.descricao));
    l.sort((a, b) => (s === 'todas' && a.situacao !== b.situacao ? (a.situacao === 'aberta' ? -1 : 1) : s === 'todas' && a.situacao === 'paga' ? b.vencimento.localeCompare(a.vencimento) : ordem(a, b)));
    const soma = (f: (c: ContaPagar) => string) => d2(l.reduce((x, c) => x + Number(f(c)), 0));
    return { ...paginar(l, query), totais: { saldo: soma((c) => c.saldo), valor: soma((c) => c.valor), valor_pago: soma((c) => c.valor_pago), quantidade: l.length, canceladas: 0, vencidas: l.filter((c) => c.situacao === 'aberta' && c.vencimento < hoje).length } };
  }],
  // 0097: valor definitivo, como o backend (quitacao.py): só o valor da conta muda, nunca os pagamentos.
  ['GET', R(`financeiro/parcelas/${UUID}/quitacao`), GERENCIA, ({ params }) => previaQuitacaoDemo(params[0])],
  ['POST', R(`financeiro/parcelas/${UUID}/quitacao`), GERENCIA, async ({ params, corpo }) => {
    const e = await corpo<{ tipo: TipoQuitacao; motivo: string; valor_definitivo?: string | null; itens?: { id: string; valor: string }[] }>();
    const { d, p } = contaDaParcela(params[0]);
    if (d.quitacoes?.some((q) => q.status === 'ativa')) throw new ErroDemo(409, 'conta_com_quitacao', 'Esta conta já tem valor definitivo.');
    const novo = Number(e.valor_definitivo ?? p.valor_pago), dif = novo - Number(p.valor), itens: QuitacaoDefinitiva['itens'] = [];
    if (novo < Number(p.valor_pago) - 0.005) throw new ErroDemo(422, 'abaixo_do_pago', 'O valor definitivo não pode ser menor que o já pago.');
    for (const x of e.itens ?? []) {
      const i = d.itens!.find((y) => y.id === x.id)!, delta = Number(x.valor) - Number(i.total);
      itens.push({ item_id: x.id, descricao: i.descricao, antes: i.total!, depois: d2(Number(x.valor)) });
      const ajuste = { descricao: `Quitação definitiva: ${e.motivo}`, valor: d2(Math.abs(delta)) };
      if (delta > 0) i.acrescimos = [...(i.acrescimos ?? []), ajuste]; else i.descontos = [...(i.descontos ?? []), ajuste];
      i.total = d2(Number(x.valor));
    }
    const q: QuitacaoDefinitiva = { id: id(), parcela_id: p.id, tipo: e.tipo, tipo_rotulo: ROTULO_QUITACAO[e.tipo], motivo: e.motivo, valor_antes: p.valor, valor_definitivo: d2(novo), valor_pago: p.valor_pago, diferenca: d2(dif), itens, status: 'ativa', criado_por: 'Usuário (demo)', criado_em: agora(), revertida_por: null, revertida_em: null, revertida_motivo: null };
    d.quitacoes = [...(d.quitacoes ?? []), q];
    p.valor = d2(novo); d.valor = d2(Number(d.valor) + dif); d.versao++;
    recalcularParcela(p);
    return resposta(201, { quitacao_id: q.id, conta: previaQuitacaoDemo(p.id) });
  }],
  ['POST', R(`financeiro/quitacoes/${UUID}/reverter`), GERENCIA, async ({ params, corpo }) => {
    const { motivo } = await corpo<{ motivo: string }>();
    const d = E.despesas.find((x) => x.quitacoes?.some((q) => q.id === params[0]));
    const q = d?.quitacoes?.find((x) => x.id === params[0]);
    if (!d || !q) throw new ErroDemo(404, 'nao_encontrado', 'Quitação não encontrada.');
    const p = d.parcelas.find((x) => x.id === q.parcela_id)!;
    for (const x of q.itens) {
      const i = d.itens!.find((y) => y.id === x.item_id)!, sem = (l?: { descricao: string; valor: string }[]) => l?.filter((a) => a.descricao !== `Quitação definitiva: ${q.motivo}`);
      i.acrescimos = sem(i.acrescimos); i.descontos = sem(i.descontos); i.total = x.antes;
    }
    p.valor = q.valor_antes; d.valor = d2(Number(d.valor) - Number(q.diferenca)); d.versao++;
    recalcularParcela(p);
    Object.assign(q, { status: 'revertida', revertida_por: 'Usuário (demo)', revertida_em: agora(), revertida_motivo: motivo });
    return { quitacao_id: q.id, conta: previaQuitacaoDemo(p.id) };
  }],
  ['POST', R(`financeiro/parcelas/${UUID}/pagamentos`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const e = await corpo<{ pago_em: string; forma: FormaPagamento; valor: string; encargos?: string | null; identificador_transacao?: string | null; arquivo_id?: string | null; conta_pagadora_id?: string | null; item_id?: string | null }>();
    if (!e.valor || Number(e.valor) <= 0) throw new ErroDemo(422, 'regra_violada', 'Informe o valor.');
    if (e.pago_em > hojeFortaleza()) throw new ErroDemo(422, 'data_futura', 'A data do pagamento não pode ser no futuro.');
    exigirArquivoLivre([e.arquivo_id], E.despesas.find((d) => d.parcelas.some((p) => p.id === params[0]))?.id);
    const { p, pg } = pagarParcela(params[0], Number(e.valor), e.pago_em, e.forma, 'painel', e.identificador_transacao ?? null, Number(e.encargos ?? 0), e.item_id ?? null);
    pg.arquivo_id = e.arquivo_id ?? null;
    if (e.conta_pagadora_id) { montarPagadores(); definirPagadorDemo(pg.id, e.conta_pagadora_id, true); }
    return resposta(201, p);
  }],
  // 17/11: como o backend (parcelamento.py): estorna o pagamento único e recria as parcelas; só as pagas saem, na data dada.
  ['POST', R(`financeiro/despesas/${UUID}/parcelar`), GERENCIA, async ({ params, corpo }) => {
    // Parcelada, deixa de ser "nasceu paga": o pagamento original é estornado e as parcelas viram contas.
    nasceramPagas.delete(params[0]);
    montar();
    const d = achaDespesa(params[0]);
    const e = await corpo<{ versao: number; motivo: string; parcelas: { vencimento: string; valor: string; pago_em: string | null }[] }>();
    exigirMotivo(e.motivo);
    if (e.versao !== d.versao) throw new ErroDemo(409, 'conflito_versao', 'A despesa mudou desde que você abriu. Recarregue.');
    const vivas = d.parcelas.filter((p) => p.situacao !== 'cancelada');
    if (vivas.length !== 1) throw new ErroDemo(409, 'ja_parcelada', 'Esta despesa já tem parcelas: ajuste cada parcela em Contas a pagar.');
    if (!e.parcelas || e.parcelas.length < 2) throw new ErroDemo(422, 'parcelas_invalidas', 'Informe de 2 a 60 parcelas.');
    const original = vivas[0].pagamentos.find((pg) => !pg.estornado_em) ?? null;
    if (original) { original.estornado_em = agora(); original.estorno_motivo = `Compra parcelada em ${e.parcelas.length}x: ${e.motivo}`; }
    const pagador = original ? PAG.pagadores.get(original.id)?.conta_id ?? null : null;
    d.parcelas = e.parcelas.map((x, i) => ({ id: i === 0 ? vivas[0].id : id(), numero: i + 1, vencimento: x.vencimento, valor: d2(Number(x.valor)), valor_pago: '0.00', saldo: d2(Number(x.valor)), situacao: 'aberta', pagamentos: i === 0 ? vivas[0].pagamentos : [] }));
    d.valor = d2(e.parcelas.reduce((s, x) => s + Number(x.valor), 0));
    for (const [i, x] of e.parcelas.entries()) {
      const p = d.parcelas[i];
      recalcularParcela(p);
      if (!x.pago_em) continue;
      const { pg } = pagarParcela(p.id, Number(x.valor), x.pago_em, original?.forma ?? 'cartao', original?.origem ?? 'painel');
      if (pagador) { montarPagadores(); definirPagadorDemo(pg.id, pagador, true); }
    }
    d.versao++;
    d.historico.push({ em: agora(), acao: 'parcelar', ator: 'Usuário (demo)', ator_tipo: 'usuario', dados: { motivo: e.motivo } });
    return d;
  }],
  ['POST', R(`financeiro/pagamentos/${UUID}/estornar`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const { motivo } = await corpo<{ motivo: string }>();
    exigirMotivo(motivo);
    for (const d of E.despesas) for (const p of d.parcelas) {
      const pg = p.pagamentos.find((x) => x.id === params[0]);
      if (!pg) continue;
      if (E.vinculos.some((v) => v.situacao === 'ativa' && v.pagamento_criado === pg.id)) throw new ErroDemo(409, 'pagamento_conciliado', 'Este pagamento está conciliado com o extrato: desfaça a conciliação antes.');
      if (!pg.estornado_em) {
        pg.estornado_em = agora();
        pg.estorno_motivo = motivo;
        recalcularParcela(p);
      }
      return p;
    }
    throw new ErroDemo(404, 'nao_encontrado', 'Pagamento não encontrado.');
  }],
  ['GET', R('financeiro/outras-receitas/opcoes'), GERENCIA, () => ({
    categorias: CATEGORIAS_RECEITA.map(([codigo, nome, operacional]) => ({ codigo, nome, operacional })),
    formas: FORMAS_RECEBIMENTO.map(([codigo, nome]) => ({ codigo, nome })),
  })],
  ['POST', R('financeiro/outras-receitas'), GERENCIA, async ({ corpo, request }) => {
    montar();
    const e = await corpo<ReceitaCorpo>();
    if (!e.descricao?.trim() || !e.valor || Number(e.valor) <= 0) throw new ErroDemo(422, 'regra_violada', 'Preencha descrição e valor.');
    if (!e.competencia) e.competencia = e.recebido_em ?? hojeFortaleza();
    const chave = request.headers.get('Idempotency-Key');
    const ja = chave ? E.receitas.find((x) => x.chave === chave) : undefined;
    if (ja) return resposta(201, saidaReceita(ja));
    const valor = d2(Number(e.valor));
    if (!e.ciente_duplicidade) duplicidadeReceita(valor, e.competencia);
    const item: ReceitaDemo = {
      id: id(), descricao: e.descricao.trim(), valor, competencia: e.competencia, recebido_em: e.recebido_em ?? null, status: 'confirmada', chave,
      categoria: e.categoria ?? 'outra_operacional', forma_recebimento: e.forma_recebimento ?? null, origem: e.origem?.trim() || null, observacao: e.observacao?.trim() || null, versao: 1,
    };
    E.receitas.push(item);
    return resposta(201, saidaReceita(item));
  }],
  ['GET', R(`financeiro/outras-receitas/${UUID}`), GERENCIA, ({ params }) => {
    montar();
    const item = E.receitas.find((x) => x.id === params[0]);
    if (!item) throw new ErroDemo(404, 'nao_encontrado', 'Receita não encontrada.');
    return saidaReceita(item);
  }],
  ['PATCH', R(`financeiro/outras-receitas/${UUID}`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const e = await corpo<ReceitaCorpo>();
    const item = E.receitas.find((x) => x.id === params[0]);
    if (!item) throw new ErroDemo(404, 'nao_encontrado', 'Receita não encontrada.');
    exigirMotivo(e.motivo ?? '');
    if (item.status === 'cancelada') throw new ErroDemo(409, 'receita_cancelada', 'Receita cancelada não se altera.');
    if (e.versao !== item.versao) throw new ErroDemo(409, 'versao_desatualizada', 'Esta receita foi alterada por outra pessoa. Abra de novo.');
    const valor = e.valor !== undefined ? d2(Number(e.valor)) : item.valor;
    const competencia = e.competencia ?? item.competencia;
    if ((valor !== item.valor || competencia !== item.competencia) && !e.ciente_duplicidade) duplicidadeReceita(valor, competencia, item.id);
    Object.assign(item, {
      descricao: e.descricao?.trim() ?? item.descricao, valor, competencia, categoria: e.categoria ?? item.categoria,
      recebido_em: e.marcar_pendente ? null : e.recebido_em !== undefined ? e.recebido_em : item.recebido_em,
      forma_recebimento: e.forma_recebimento !== undefined ? e.forma_recebimento : item.forma_recebimento,
      origem: e.origem !== undefined ? e.origem?.trim() || null : item.origem,
      observacao: e.observacao !== undefined ? e.observacao?.trim() || null : item.observacao,
      versao: item.versao + 1,
    });
    return saidaReceita(item);
  }],
  ['POST', R(`financeiro/outras-receitas/${UUID}/cancelar`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const { motivo } = await corpo<{ motivo: string }>();
    exigirMotivo(motivo);
    const item = E.receitas.find((x) => x.id === params[0]);
    if (!item) throw new ErroDemo(404, 'nao_encontrado', 'Receita não encontrada.');
    item.status = 'cancelada';
    item.versao += 1;
    return { id: item.id, status: item.status };
  }],
  ['GET', R('financeiro/taxas-pagamento'), GERENCIA, () => { montar(); return [...E.taxas].sort((a, b) => a.meio.localeCompare(b.meio) || a.vigente_de.localeCompare(b.vigente_de)); }],
  ['POST', R('financeiro/taxas-pagamento'), GERENCIA, async ({ corpo }) => {
    montar();
    const e = await corpo<{ meio?: MeioPdv; taxa_percentual?: string; prazo_dias?: number; vigente_de?: string }>();
    if (!e.meio || !['credito', 'debito', 'pix', 'outro'].includes(e.meio) || e.taxa_percentual === undefined || !(Number(e.taxa_percentual) >= 0 && Number(e.taxa_percentual) < 30) || !e.vigente_de) throw new ErroDemo(422, 'regra_violada', 'Informe meio, taxa (0 a 30%) e vigência.');
    const prazo = e.prazo_dias ?? 0;
    // Mesmo meio e mesma data substituem (ON CONFLICT do backend).
    const ja = E.taxas.find((t) => t.meio === e.meio && t.vigente_de === e.vigente_de);
    if (ja) { ja.taxa_percentual = e.taxa_percentual; ja.prazo_dias = prazo; } else E.taxas.push({ id: E.taxas.length + 1, meio: e.meio, taxa_percentual: e.taxa_percentual, prazo_dias: prazo, vigente_de: e.vigente_de });
    return resposta(201, { meio: e.meio, taxa_percentual: e.taxa_percentual, prazo_dias: prazo, vigente_de: e.vigente_de });
  }],
  ['GET', R('financeiro/recorrencias'), GERENCIA, ({ query }) => {
    montar();
    const hoje = hojeFortaleza();
    const ativas = query.get('ativas') !== 'false';
    return E.recorrencias.filter((r) => !ativas || r.ativo).map((r) => {
      const prox = [0, 1, 2].map((i) => { const m = mesMais(mesDe(hoje), i); return { competencia: `${m}-01`, vencimento: diaNoMes(m, r.dia_vencimento) }; }).filter((x) => x.vencimento >= hoje).slice(0, 3);
      const p = r.ativo ? prox[0] : undefined;
      // 14/12/2026: como o backend, a próxima conta pendente (no demo, a próxima a vencer, com o valor previsto).
      const proxima_pendente = p ? { despesa_id: null, competencia: p.competencia, vencimento: p.vencimento, valor: r.valor_previsto, valor_pago: '0.00', saldo: r.valor_previsto, gerada: false, vencida: false } : null;
      return { ...r, proximas: r.ativo ? prox : [], proxima_pendente };
    });
  }],
  ['POST', R('financeiro/recorrencias'), GERENCIA, async ({ corpo }) => {
    montar();
    const e = await corpo<{ descricao: string; categoria: string; valor_previsto: string; valor_variavel?: boolean; dia_vencimento: number; intervalo_meses?: number; inicio: string; fim?: string | null; fornecedor?: { nome?: string | null } | null; antecedencia_dias?: number; observacoes?: string | null }>();
    if (!e.descricao || !e.categoria || !e.valor_previsto) throw new ErroDemo(422, 'regra_violada', 'Preencha os campos.');
    exigirCategoria(e.categoria, 'ambar_cafe');
    const forn = e.fornecedor?.nome ? fornecedor(e.fornecedor.nome) : null;
    const r: Recorrencia = { id: id(), descricao: e.descricao, categoria_codigo: e.categoria, fornecedor: forn ? { id: forn.id, nome: forn.nome } : null, valor_previsto: d2(Number(e.valor_previsto)), valor_variavel: !!e.valor_variavel, dia_vencimento: e.dia_vencimento, intervalo_meses: e.intervalo_meses ?? 1, inicio: e.inicio, fim: e.fim ?? null, antecedencia_dias: e.antecedencia_dias ?? 45, ativo: true, versao: 1, proximas: [], observacoes: obsDemo(e.observacoes) };
    E.recorrencias.push(r);
    return resposta(201, r);
  }],
  ['PATCH', R(`financeiro/recorrencias/${UUID}`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const r = E.recorrencias.find((x) => x.id === params[0]);
    if (!r) throw new ErroDemo(404, 'nao_encontrado', 'Conta fixa não encontrada.');
    const e = await corpo<{ versao: number; encerrar_em?: string; valor_previsto?: string; descricao?: string; dia_vencimento?: number; valor_variavel?: boolean; observacoes?: string }>();
    conferirVersao(r.versao, e.versao);
    // Encerrar: a conta fixa continua ativa até a data (o backend só deixa de gerar depois dela).
    if (e.encerrar_em) { r.fim = e.encerrar_em; if (e.encerrar_em <= hojeFortaleza()) r.ativo = false; }
    if (e.valor_previsto) r.valor_previsto = d2(Number(e.valor_previsto));
    if (e.descricao) r.descricao = e.descricao;
    if (e.dia_vencimento) r.dia_vencimento = e.dia_vencimento;
    if (e.valor_variavel !== undefined) r.valor_variavel = e.valor_variavel;
    if (e.observacoes !== undefined) r.observacoes = obsDemo(e.observacoes);
    r.versao++;
    return r;
  }],
  // Exclusão (espelha o backend 0040): saem as geradas sem pagamento; vencidas só se pedido; pagas ficam.
  ['GET', R(`financeiro/recorrencias/${UUID}/exclusao`), GERENCIA, ({ params }) => {
    montar();
    const r = E.recorrencias.find((x) => x.id === params[0]);
    if (!r) throw new ErroDemo(404, 'nao_encontrado', 'Conta fixa não encontrada.');
    return { recorrencia_id: r.id, descricao: r.descricao, versao: r.versao, ...classificarGeradas(r.id) };
  }],
  ['POST', R(`financeiro/recorrencias/${UUID}/excluir`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const r = E.recorrencias.find((x) => x.id === params[0]);
    if (!r) throw new ErroDemo(404, 'nao_encontrado', 'Conta fixa não encontrada.');
    const e = await corpo<{ versao: number; incluir_vencidas?: boolean }>();
    conferirVersao(r.versao, e.versao);
    const g = classificarGeradas(r.id);
    const alvos = [...g.remover, ...(e.incluir_vencidas ? g.vencidas : [])];
    for (const a of alvos) {
      const d = E.despesas.find((x) => x.id === a.despesa_id)!;
      d.status = 'cancelada'; d.cancelado_em = agora(); d.cancelado_motivo = 'conta recorrente excluída';
      d.parcelas.forEach((p) => (p.situacao = 'cancelada'));
      d.versao++;
    }
    E.recorrencias = E.recorrencias.filter((x) => x.id !== r.id);
    return { canceladas: alvos.length, preservadas: g.preservadas.length, vencidas_mantidas: e.incluir_vencidas ? 0 : g.vencidas.length };
  }],
  ['GET', R('financeiro/relatorios/evolucao'), GERENCIA, ({ query }) => {
    montar();
    const n = Math.min(24, Number(query.get('meses') ?? 12));
    const atual = mesDe(hojeFortaleza());
    return Array.from({ length: n }, (_, i) => evolucaoMes(mesMais(atual, i - n + 1)));
  }],
  ['GET', R('financeiro/relatorios/resultado'), GERENCIA, ({ query, papel }) => { montar(); return semRetirada(calcularMes(query.get('mes') ?? mesDe(hojeFortaleza())), papel); }],
  ['GET', R('financeiro/relatorios/vendas'), GERENCIA, ({ query }) => {
    montar();
    const de = query.get('de') ?? '';
    const ate = query.get('ate') ?? '';
    const agrupar = (query.get('agrupar') ?? 'dia') as AgrupamentoVendas;
    if (!['dia', 'semana', 'mes'].includes(agrupar)) throw new ErroDemo(422, 'regra_violada', 'Agrupe por dia, semana ou mes.');
    const dias = (new Date(`${ate}T12:00Z`).getTime() - new Date(`${de}T12:00Z`).getTime()) / 86400_000;
    if (!de || !ate || dias < 0 || dias > 400) throw new ErroDemo(422, 'periodo_invalido', 'Período de até 400 dias.');
    const canal = query.get('canal') ?? 'todos';
    if (!['todos', 'presencial', 'delivery'].includes(canal)) throw new ErroDemo(422, 'regra_violada', 'Canal deve ser todos, presencial ou delivery.');
    return vendasPorPeriodo(de, ate, agrupar, canal);
  }],
  ['PUT', R('financeiro/relatorios/comandas-abertas/([^/]+)'), GERENCIA, async (ctx) => {
    const { interna, pessoa_tipo, funcionario_id } = await ctx.corpo<{ interna: boolean; pessoa_tipo?: 'funcionario' | 'socio'; funcionario_id?: string }>();
    if (interna) COMANDAS_INTERNAS.set(ctx.params[0], { nome: funcionario_id ? 'Funcionário (demo)' : null, tipo: funcionario_id ? 'funcionario' : pessoa_tipo ?? null });
    else COMANDAS_INTERNAS.delete(ctx.params[0]);
    return { comanda: ctx.params[0], interna, descricao: null };
  }],
  ['GET', R('financeiro/relatorios/comandas-abertas'), GERENCIA, () => comandasDemo({
    disponivel: true, lido_as: '15:20', quantidade: 2, valor: '118.00', aviso: 'Deduzido dos pedidos da Eyemobile que ainda não viraram venda hoje. Não entra no faturamento; valor sem a taxa de serviço.',
    comandas: [
      { comanda: '4', aberta_desde: '14:05', minutos: 75, pedidos: 2, valor: '84.00', atendente: 'Atendente (demo)', itens: [{ produto: 'American Brunch', quantidade: '1' }, { produto: 'Biscoff Latte', quantidade: '2' }] },
      { comanda: '6', aberta_desde: '15:01', minutos: 19, pedidos: 1, valor: '34.00', atendente: null, itens: [{ produto: 'Cappuccino', quantidade: '2' }] },
    ],
  })],
  ['GET', R('financeiro/relatorios/painel'), GERENCIA, ({ query, papel }) => { montar(); return painelDemo(query, papel); }],
  ['GET', R('financeiro/relatorios/despesas-por-categoria'), GERENCIA, ({ query, papel }) => {
    montar();
    const de = query.get('de') ?? '';
    const ate = query.get('ate') ?? '';
    // Como o backend: base=pagamentos soma os pagamentos vivos pela data real (parcela paga); senão, a competência.
    const desp = query.get('base') === 'pagamentos'
      ? vivas().filter((d) => veSocietario(papel) || d.grupo !== 'retirada').flatMap((d) => pagamentosVivos(d).filter((pg) => pg.pago_em >= de && pg.pago_em <= ate).map((pg) => ({ ...d, valor: pg.valor })))
      : vivas().filter((d) => d.status === 'confirmada' && d.competencia >= de && d.competencia <= ate && (veSocietario(papel) || d.grupo !== 'retirada'));
    const total = desp.reduce((s, d) => s + Number(d.valor), 0);
    const por = new Map<string, { valor: number; n: number }>();
    for (const d of desp) { const x = por.get(d.categoria_codigo) ?? { valor: 0, n: 0 }; x.valor += Number(d.valor); x.n++; por.set(d.categoria_codigo, x); }
    return { total: d2(total), itens: [...por].map(([cat, x]) => ({ grupo: grupoDe(cat), grupo_relatorio: grupoRelatorioDe(cat), categoria: cat, nome: CATEGORIAS.find((c) => c.codigo === cat)?.nome ?? cat, valor: d2(x.valor), despesas: x.n, pct: total ? d2((x.valor / total) * 100) : null })) };
  }],
  // 0093: planejamento e caixa físico (números fixos: a conta de verdade é do backend).
  // 29/12: comissões e consumo interno (números fixos; a apuração é do backend). Só o Proprietário.
  ['GET', R('financeiro/comissoes'), ADMIN, ({ query }) => comissoesDemo(query)],
  ['POST', R('financeiro/comissoes/comparar'), ADMIN, async ({ corpo }) => {
    const e = await corpo<{ de: string; ate: string; percentual: string; consumo_interno: string; painel: { funcionario_id: string; comissao: string }[] }>();
    const c = comissoesDemo(new URLSearchParams({ de: e.de, ate: e.ate, percentual: e.percentual }));
    const pessoas = e.painel.map((x) => {
      const v = c.vendedores.find((y) => y.funcionario_id === x.funcionario_id)!, diferenca = d2(Number(v.comissao) - Number(x.comissao));
      return { funcionario_id: x.funcionario_id, nome: v.nome, confere: Number(diferenca) === 0, comissao: { aqui: v.comissao, painel: x.comissao, diferenca } };
    });
    return { ...c, comparacao: { confere: pessoas.every((x) => x.confere), pessoas } };
  }],
  ['POST', R('financeiro/comissoes/vendedor'), ADMIN, async ({ corpo }) => {
    VENDEDOR_DEMO.nome = (await corpo<{ vendedor: string | null }>()).vendedor;
    return { ...duvidaDemo(), decidido_para: VENDEDOR_DEMO.nome };
  }],
  ['POST', R('financeiro/comissoes/folha/previa'), ADMIN, async ({ corpo }) => previaFolhaDemo(await corpo<PedidoFolhaDemo>())],
  ['POST', R('financeiro/comissoes/folha'), ADMIN, async ({ corpo }) => {
    const e = await corpo<PedidoFolhaDemo>();
    const vao = previaFolhaDemo(e).pessoas.filter((x) => !e.pessoas?.length || e.pessoas.includes(x.funcionario_id));
    if (vao.some((x) => x.impede)) throw new ErroDemo(409, 'comissao_impedida', 'Comissão deste período já lançada. Reverta antes.');
    if (vao.some((x) => x.a_confirmar.length) && !e.aceitar_duvidas) throw new ErroDemo(409, 'itens_a_confirmar', 'Há item sem vendedor certo.');
    for (const x of vao) FOLHA_DEMO.unshift({ id: `demo-fl-${FOLHA_DEMO.length}`, tipo: 'comissao', nome: x.nome, funcionario_id: x.funcionario_id, folha: 'Folha de pagamento', descricao: `Comissão (${e.percentual}%)`, valor: x.comissao, de: e.de, ate: e.ate, status: 'ativo', revertido_motivo: null, esta_na_folha: true });
    return { folha_id: 'demo-folha' };
  }],
  ['GET', R('financeiro/comissoes/folha/lancamentos'), ADMIN, () => ({ itens: FOLHA_DEMO })],
  ['POST', R('financeiro/comissoes/folha/lancamentos/([^/]+)/reverter'), ADMIN, async ({ params, corpo }) => {
    const x = FOLHA_DEMO.find((l) => l.id === params[0]);
    if (!x) throw new ErroDemo(404, 'alvo_inexistente', 'Lançamento da folha não encontrado.');
    x.status = 'revertido'; x.revertido_motivo = (await corpo<{ motivo: string }>()).motivo; x.esta_na_folha = false;
    return { folha_id: 'demo-folha' };
  }],
  ['GET', R('consumo-interno'), ADMIN, ({ query }) => {
    const h = hojeFortaleza(), acertado = ACERTOS_DEMO.reduce((t, a) => t + Number(a.valor), 0);
    return {
      disponivel: true, de: query.get('de'), ate: query.get('ate'), historico_desde: dia(-60, h), gravado_ate: agora(),
      pessoas: [{ nome: 'Ana', tipo: 'funcionario', funcionario_id: 'demo-ana', acertos: ACERTOS_DEMO,
        comandas: [{ sessao_id: 'demo-c1', comanda: '81', situacao: 'aberta', primeiro_pedido: h, ultimo_pedido: h, valor: '40.00', preco_cheio: '40.00', valor_devido: '34.00', pedidos: [{ momento: agora(), dia: h, produto: 'Croissant', quantidade: '2', preco_cheio: '40.00', valor: '40.00', valor_devido: '34.00', lancado_por: 'Rita' }] }],
        resumo: { periodo: { preco_cheio: '40.00', desconto: '6.00', valor_devido: '34.00', tem_desconto_de_15: true, comandas_abertas: 1, comandas_fechadas: 0, itens: 1 }, total: { acertado: d2(acertado), quitado_na_folha: '25.50', falta_acertar: d2(34 - acertado) } } }],
      nao_identificado: { valor: '12.00', grupos: [{ tipo: 'sem_nome', nome: null, valor: '12.00', comandas: [{ sessao_id: 'demo-c2', comanda: '90', situacao: 'aberta', primeiro_pedido: h, ultimo_pedido: h, valor: '12.00', preco_cheio: '12.00', valor_devido: '12.00' }] }] },
    };
  }],
  ['POST', R('consumo-interno/acertos'), ADMIN, async ({ corpo }) => {
    const a = await corpo<{ valor: string; dia: string; referente_ate: string; nota: string }>();
    ACERTOS_DEMO.push({ ...a, id: id() });
    return resposta(201, { id: ACERTOS_DEMO.at(-1)!.id });
  }],
  ['POST', R(`consumo-interno/acertos/${UUID}/cancelar`), ADMIN, ({ params }) => {
    ACERTOS_DEMO.splice(ACERTOS_DEMO.findIndex((a) => a.id === params[0]), 1);
    return resposta(204, undefined);
  }],
  ['GET', R('financeiro/previsao'), GERENCIA, ({ query }) => {
    const dias = Number(query.get('dias') ?? 7), saldo = query.get('saldo') ? Number(query.get('saldo')) : null, contas = 720.2, compras = 2870.43;
    const cenario = (vendas: number) => ({ vendas: d2(vendas), sobra_ou_falta: d2(vendas - contas - compras - 95), saldo_no_fim: saldo === null ? null : d2(saldo + vendas - contas - compras - 95) });
    return { de: hojeFortaleza(), ate: dia(dias - 1, hojeFortaleza()), dias, contas_a_pagar: { total: d2(contas), vencidas: '0.00', confirmadas: '500.00', a_confirmar: '220.20', previstas: '0.00' }, contas_provaveis: { total: '95.00', itens: [{ descricao: 'Dedetização', valor: '95.00', vencimento: dia(3, hojeFortaleza()), base: 'paga em 28/11 sem conta fixa cadastrada' }] }, conferir: ['Aluguel: a conta fixa prevê R$ 3.000,00 e o último pagamento foi de R$ 3.150,00.'], compras_estimadas: { total: d2(compras) }, a_receber: { total: '0.00' }, saldo_informado: saldo === null ? null : d2(saldo), resultado: { conservador: cenario(3100), provavel: cenario(5600), otimista: cenario(6600) }, limites: ['Vendas são cenário, não promessa.'] };
  }],
  ['GET', R('financeiro/central-pagamentos'), GERENCIA, () => ({
    contas: [{ despesa_id: 'demo-passagens', descricao: 'Passagens da semana', quando: 'hoje', vencimento: hojeFortaleza(), pago: '0.00', saldo: '220.20', situacao: 'em aberto', parcela: null, favorecido: 'equipe (ver pessoas)', forma_habitual: 'pix', faltando: ['chave Pix de Ana'], pessoas: [{ nome: 'Ana', total: '12.00', motivos: ['Fechamento semana 14/12 a 20/12'] }] }],
    totais: { vencida: '0.00', hoje: '220.20', proxima: '0.00', necessario: '220.20' },
  })],
  ['GET', R('financeiro/cartoes'), GERENCIA, () => {
    const h = hojeFortaleza(), ontem = dia(-1, h), resumo = { taxa_percentual: '2.90', avisos: [] };
    return {
      de: dia(-30, h), ate: h, regra: 'Só confere: nenhuma receita, despesa ou pagamento é criado.',
      stone: { ...resumo, situacao: 'parcial', dias_sem_arquivo: [ontem], cobrancas: 2, bruto: '100.00', taxa: '2.90', conferidas: 1, a_receber_a_vista: [{ dia: h, cobrancas: 1, valor: '48.55' }],
        divergencias: { cobrada_sem_venda: [{ nsu: '10000000000004', dia: ontem, comanda: null, bruto: '50.00' }], valor_diferente: [], devolvida_com_venda_valida: [], venda_sem_cobranca: [] } },
      mercado_pago: { ...resumo, taxa_percentual: null, situacao: 'sem_arquivo', cobrancas: 0, bruto: '0.00', taxa: '0.00', a_receber_a_vista: [], sem_pedido_correspondente: [] },
    };
  }],
  ['POST', R('financeiro/cartoes/arquivos'), GERENCIA, () => resposta(201, { ja_existia: false })],
  ['POST', R('financeiro/caixa-fisico/contagens'), GERENCIA, async ({ corpo }) => {
    const c = await corpo<{ dia: string; momento: string; valor_contado: string; responsavel: string; observacao: string | null; cedulas?: Record<string, number> }>();
    CONTAGENS_DEMO.unshift({ ...c, id: id(), valor_esperado: '73.00', diferenca: d2(Number(c.valor_contado) - 73) });
    return resposta(201, { id: CONTAGENS_DEMO[0].id, diferenca: CONTAGENS_DEMO[0].diferenca });
  }],
  ['POST', R(`financeiro/caixa-fisico/contagem/${UUID}/cancelar`), GERENCIA, ({ params }) => {
    CONTAGENS_DEMO.splice(CONTAGENS_DEMO.findIndex((c) => c.id === params[0]), 1);
    return resposta(204, undefined);
  }],
  ['GET', R('financeiro/caixa-fisico/historico'), GERENCIA, () => ({
    contagens: [{ id: 'demo-h1', dia: dia(-3, hojeFortaleza()), momento: 'fechamento', valor_contado: '120.00', valor_esperado: '110.00', diferenca: '10.00', responsavel: 'Rita', cancelada_em: agora(), cancelada_por_nome: 'Ana', cancelada_motivo: 'contagem repetida' }],
    movimentos: [{ id: 'demo-h2', dia: dia(-2, hojeFortaleza()), tipo_nome: 'Sangria', valor: '50.00', descricao: 'Retirada do dono', registrado_por_nome: 'Ana', cancelado_em: null, cancelado_por_nome: null, cancelado_motivo: null }],
  })],
  ['GET', R('ponto/passagens-compensar'), ADMIN, () => ({ itens: PASSAGEM_DEMO.feita ? [] : [{ funcionario_id: 'demo-ana', nome: 'Ana Souza', semana: dia(-14, hojeFortaleza()), valor: '9.60', motivos: [], despesa_id: 'demo-passagem', entra_na_semana: dia(7, hojeFortaleza()), valor_da_semana: '57.60', valor_depois: '48.00', impedimento: null }] })],
  ['POST', R('ponto/passagens-compensar'), ADMIN, () => { PASSAGEM_DEMO.feita = true; return { despesa_id: 'demo-passagem', valor: '9.60' }; }],
  ['GET', R('financeiro/caixa-fisico'), GERENCIA, () => ({
    conferir: [],
    turnos: [{ dia: hojeFortaleza(), turno: 'demo-turno', vendas: 8, dinheiro: '20.00', cartao: '310.00', outros: '90.00', total: '420.00' }],
    divergencias: [{ tipo: 'sem_fechamento', dia: dia(-1, hojeFortaleza()) }],
    saldo_esperado: '73.00', aviso: 'Dinheiro na gaveta, não é saldo bancário nem resultado.', lancadas_depois_da_contagem: [],
    desde_a_contagem: [{ dia: hojeFortaleza(), descricao: 'Vendas em dinheiro (1)', valor: '20.00', sinal: 1 }, { dia: hojeFortaleza(), descricao: 'Mercado', valor: '47.00', sinal: -1 }],
    contagens: [...CONTAGENS_DEMO, { id: 'demo-contagem', dia: hojeFortaleza(), momento: 'abertura', valor_contado: '100.00', valor_esperado: null, diferenca: null, responsavel: 'Ana', observacao: null }],
  })],
  ['GET', R('financeiro/fechamento/(\\d{4}-\\d{2})'), GERENCIA, ({ params }) => { montar(); return fechamento(params[0]); }],
  ['GET', R('financeiro/apuracoes/(\\d{4}-\\d{2})'), GERENCIA, ({ params }) => { montar(); const a = E.apuracoes.get(params[0]) ?? { status: 'rascunho', excecao: null }; return { mes: `${params[0]}-01`, status: a.status, excecao_conciliacao: a.excecao }; }],
  ['GET', R('financeiro/apuracoes/(\\d{4}-\\d{2})/participacao'), ADMIN, ({ params }) => {
    montar();
    throw new ErroDemo(409, 'regra_nao_aprovada', 'A regra de participação ainda não foi aprovada: só há simulação.', { simulacao: simulacaoParticipacao(params[0]) });
  }],
  ['POST', R('financeiro/apuracoes/(\\d{4}-\\d{2})/conferir'), GERENCIA, ({ params }) => {
    montar();
    if (params[0] >= mesDe(hojeFortaleza())) throw new ErroDemo(409, 'mes_em_andamento', 'O mês ainda não terminou.');
    E.apuracoes.set(params[0], { status: 'conferida', excecao: null });
    return { mes: `${params[0]}-01`, status: 'conferida' };
  }],
  ['POST', R('financeiro/apuracoes/(\\d{4}-\\d{2})/fechar'), ADMIN, async ({ params, corpo }) => {
    montar();
    const a = E.apuracoes.get(params[0]);
    if (!a || a.status !== 'conferida') throw new ErroDemo(409, 'nao_conferida', 'Confira a apuração antes de fechar.');
    const { excecao_conciliacao } = await corpo<{ excecao_conciliacao?: string }>();
    const conc = conciliacaoMes(params[0]);
    if (!conc.conciliado && !excecao_conciliacao) throw new ErroDemo(409, 'conciliacao_pendente', 'O extrato do mês não está conciliado.', { estado: conc.estado, contas: conc.contas.map((c) => c.conta.apelido) });
    if (excecao_conciliacao && excecao_conciliacao.trim().length < 10) throw new ErroDemo(422, 'motivo_obrigatorio', 'Explique a exceção (10+ caracteres).');
    E.apuracoes.set(params[0], { status: 'fechada', excecao: excecao_conciliacao ? { motivo: excecao_conciliacao, por: 'Ana (demo)' } : null });
    return { mes: `${params[0]}-01`, status: 'fechada' };
  }],
  ['POST', R('financeiro/apuracoes/(\\d{4}-\\d{2})/reabrir'), ADMIN, async ({ params, corpo }) => {
    montar();
    exigirMotivo((await corpo<{ motivo: string }>()).motivo);
    E.apuracoes.set(params[0], { status: 'rascunho', excecao: null });
    return { mes: `${params[0]}-01`, status: 'rascunho' };
  }],
  // Banco
  ['GET', R('financeiro/contas-bancarias/estado'), GERENCIA, () => { montar(); return estadoContasBancarias(); }],
  ['GET', R('financeiro/pendencias/banco'), GERENCIA, () => { montar(); return pendenciasBanco(); }],
  ['GET', R(`financeiro/despesas/${UUID}/extrato`), GERENCIA, ({ params }) => { const d = achaDespesa(params[0]); return Object.fromEntries(pagamentosVivos(d).map((pg) => [pg.id, extratoDemo(d, pg)])); }],
  ['GET', R('financeiro/contas-bancarias'), GERENCIA, () => { montar(); return E.contas; }],
  ['POST', R('financeiro/contas-bancarias'), GERENCIA, async ({ corpo }) => {
    montar();
    const e = await corpo<{ instituicao: string; apelido: string; agencia?: string; conta?: string; escopo?: ContaBancaria['escopo'] }>();
    if (!e.instituicao || !e.apelido) throw new ErroDemo(422, 'regra_violada', 'Informe banco e apelido.');
    if (E.contas.some((c) => c.apelido.toLowerCase() === e.apelido.toLowerCase())) throw new ErroDemo(409, 'apelido_repetido', 'Já existe uma conta com esse apelido.');
    const c: ContaBancaria = { id: id(), unidade_negocio_id: 1, instituicao: e.instituicao, codigo_banco: null, apelido: e.apelido, agencia: e.agencia ? `…${e.agencia.slice(-4)}` : null, conta: e.conta ? `…${e.conta.slice(-4)}` : null, reconhece_ofx: false, escopo: e.escopo ?? 'operacional', status: 'ativa', versao: 1, criado_em: agora() };
    E.contas.push(c);
    return resposta(201, c);
  }],
  ['GET', R('financeiro/extratos'), GERENCIA, ({ query }) => { montar(); return paginar(E.importacoes, query); }],
  ['POST', R('financeiro/extratos'), GERENCIA, async (c) => {
    montar();
    const f = await lerMultipart(c);
    const arquivo = f.get('arquivo');
    const conta = E.contas.find((x) => x.id === f.get('conta_id'));
    if (!(arquivo instanceof File) || !conta) throw new ErroDemo(422, 'regra_violada', 'Envie o arquivo e a conta.');
    const nome = arquivo.name.toLowerCase();
    if (!/\.(ofx|csv|txt)$/.test(nome)) throw new ErroDemo(415, 'tipo_de_arquivo_recusado', 'Envie OFX ou CSV.');
    const hoje = hojeFortaleza();
    const ini = `${mesDe(hoje)}-01`;
    if (nome.endsWith('.ofx')) {
      const imp = novaImportacao(conta, 'ofx', ini, hoje, 'arquivo');
      const ja = mov(conta, imp.id, dia(-1, hoje) < ini ? ini : dia(-1, hoje), 'credito', 2380.4, 'PIX RECEBIDO VENDAS', 'possivel');
      ja.candidatos = [{ tipo: 'vendas', acao: 'liquidar_vendas', referencia: 'pix', valor: '2380.40', data: ja.data, descricao: 'Vendas em Pix do dia', pontuacao: 70, valor_exato: true, evidencias: [{ codigo: 'valor_de_uma_venda', texto: 'Mesmo valor do Pix vendido no dia (indício, não prova).' }], alertas: [], parametros: { meio: 'pix', de: ja.data, ate: ja.data } }];
      mov(conta, imp.id, hoje, 'debito', 64.0, 'PIX ENVIADO FARMACIA', 'sem_correspondencia');
      imp.resultado = { analisadas: 2, ja_conciliadas: 0, correspondencias_fortes: 0, possiveis: 1, sem_registro: 1, conflitos: 0, duplicadas: 0, por_nivel: { vinculo_confirmado: 0, forte: 0, possivel: 1, ambigua: 0, sem_correspondencia: 1, classificacao_pendente: 0, conflito: 0, duplicado: 0 }, creditos: { quantidade: 1, valor: '2380.40', conciliado: '0.00' }, debitos: { quantidade: 1, valor: '64.00', conciliado: '0.00' } };
      imp.ja_existia = false;
      conta.reconhece_ofx = true;
      return resposta(201, imp);
    }
    const imp = novaImportacao(conta, 'csv', ini, hoje, null);
    imp.status = 'aguardando_mapeamento';
    imp.reconhecimento = { cabecalho: ['Data', 'Histórico', 'Documento', 'Valor', 'Saldo'], colunas: { data: 0, descricao: 1, valor: 3, saldo: 4 }, avisos: ['formato_data_ambiguo'], assinatura: 'demo', amostra: [[`${hoje.slice(8)}/${hoje.slice(5, 7)}/${hoje.slice(0, 4)}`, 'PIX RECEBIDO MARIA', '000123', '1.234,56', '6.234,56'], ['02/10/2026', 'TAR MANUTENCAO CONTA', '', '-35,00', '5.000,00'], ['03/10/2026', 'PAG BOLETO BRISANET', '889', '-289,90', '4.710,10']] };
    imp.mapeamento = { separador: ';', codificacao: 'utf-8-sig', linha_cabecalho: 0, colunas: { data: 0, descricao: 1, valor: 3, saldo: 4 }, formato_data: 'dd/mm/aaaa', decimal: ',' };
    return resposta(201, imp);
  }],
  ['GET', R(`financeiro/extratos/${UUID}`), GERENCIA, ({ params }) => { montar(); const i = E.importacoes.find((x) => x.id === params[0]); if (!i) throw new ErroDemo(404, 'nao_encontrado', 'Importação não encontrada.'); return i; }],
  ['POST', R(`financeiro/extratos/${UUID}/mapeamento`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const imp = E.importacoes.find((x) => x.id === params[0]);
    if (!imp) throw new ErroDemo(404, 'nao_encontrado', 'Importação não encontrada.');
    if (imp.status === 'processada') throw new ErroDemo(409, 'importacao_ja_processada', 'Esta importação já foi processada.');
    const { mapeamento } = await corpo<{ mapeamento: { colunas: Record<string, number> } }>();
    if (mapeamento.colunas.data === undefined || (mapeamento.colunas.valor === undefined && mapeamento.colunas.entrada === undefined && mapeamento.colunas.saida === undefined)) throw new ErroDemo(422, 'csv_sem_colunas', 'Indique data e valor.');
    const conta = E.contas.find((c) => c.id === imp.conta.id)!;
    imp.status = 'processada';
    mov(conta, imp.id, hojeFortaleza(), 'credito', 1234.56, 'PIX RECEBIDO MARIA', 'sem_correspondencia');
    const t = mov(conta, imp.id, hojeFortaleza(), 'debito', 35, 'TAR MANUTENCAO CONTA', 'classificacao_pendente');
    t.classificacao_sugerida = null;
    imp.resultado = { analisadas: 2, ja_conciliadas: 0, correspondencias_fortes: 0, possiveis: 0, sem_registro: 2, conflitos: 0, duplicadas: 0, por_nivel: { vinculo_confirmado: 0, forte: 0, possivel: 0, ambigua: 0, sem_correspondencia: 1, classificacao_pendente: 1, conflito: 0, duplicado: 0 }, creditos: { quantidade: 1, valor: '1234.56', conciliado: '0.00' }, debitos: { quantidade: 1, valor: '35.00', conciliado: '0.00' } };
    imp.contagem.ignoradas = 1;
    return imp;
  }],
  ['POST', R(`financeiro/extratos/${UUID}/cobertura`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const imp = E.importacoes.find((x) => x.id === params[0]);
    if (!imp) throw new ErroDemo(404, 'nao_encontrado', 'Importação não encontrada.');
    const { de, ate } = await corpo<{ de: string; ate: string }>();
    if (imp.periodo.de && de > imp.periodo.de) throw new ErroDemo(422, 'cobertura_menor_que_o_arquivo', 'O arquivo tem movimentos antes dessa data.');
    imp.cobertura = { de, ate, origem: 'confirmada', confirmada_por: 'Usuário (demo)' };
    return imp;
  }],
  ['GET', R('financeiro/conciliacao/movimentos'), GERENCIA, ({ query }) => {
    montar();
    const de = query.get('de') ?? '';
    const ate = query.get('ate') ?? '';
    const dias = (new Date(`${ate}T12:00Z`).getTime() - new Date(`${de}T12:00Z`).getTime()) / 86400_000;
    if (dias > 100) throw new ErroDemo(422, 'periodo_invalido', 'Período de até 100 dias.');
    const conta = query.get('conta_id');
    const sit = query.get('situacao');
    const nivel = query.get('nivel');
    const imp = query.get('importacao_id');
    const l = E.movimentos.filter((m) => m.data >= de && m.data <= ate && (!conta || m.conta.id === conta) && (!sit || m.situacao === sit) && (!nivel || m.nivel === nivel) && (!imp || m.importacao_id === imp));
    return paginar(l, query);
  }],
  ['GET', R(`financeiro/conciliacao/movimentos/${UUID}`), GERENCIA, ({ params }) => {
    montar();
    const m = E.movimentos.find((x) => x.id === params[0]);
    if (!m) throw new ErroDemo(404, 'nao_encontrado', 'Movimentação não encontrada.');
    return detalheMovimento(m);
  }],
  ['POST', R(`financeiro/conciliacao/movimentos/${UUID}/acoes`), GERENCIA, async ({ params, corpo, papel }) => {
    montar();
    const m = E.movimentos.find((x) => x.id === params[0]);
    if (!m) throw new ErroDemo(404, 'nao_encontrado', 'Movimentação não encontrada.');
    const a = await corpo<Record<string, string> & { versao: number; ciente_duplicidade?: boolean }>();
    conferirVersao(m.versao, a.versao);
    if (m.nivel === 'conflito') throw new ErroDemo(409, 'conflito_identidade_pendente', 'Decida antes se é duplicidade.');
    if (m.situacao === 'conciliado') throw new ErroDemo(409, 'ja_conciliado', 'Já conciliada.');
    if (E.mesesConciliados.has(`${mesDe(m.data)}:${m.conta.id}`)) throw new ErroDemo(409, 'mes_conciliado', 'O mês desta conta foi conciliado: reabra antes.');
    const v: Vinculo = { id: id(), movimento_id: m.id, acao: a.acao, tipo: tipoVinculo(a.acao, a.classificacao), valor: m.saldo_a_conciliar, descricao: '', situacao: 'ativa', criado_em: agora(), desfeito_em: null, motivo: null };
    if (a.acao === 'vincular_pagamento') {
      const pg = E.despesas.flatMap((d) => d.parcelas.flatMap((p) => p.pagamentos.map((x) => ({ x, d })))).find((y) => y.x.id === a.pagamento_id);
      if (!pg) throw new ErroDemo(404, 'nao_encontrado', 'Pagamento não encontrado.');
      if (E.vinculos.some((w) => w.situacao === 'ativa' && w.acao === 'vincular_pagamento' && w.descricao === pg.d.descricao && w.valor === pg.x.valor)) throw new ErroDemo(409, 'pagamento_ja_conciliado', 'Este pagamento já foi conciliado com outra movimentação.');
      v.descricao = pg.d.descricao;
      v.pagamento_id = pg.x.id;
    } else if (a.acao === 'pagar_parcela') {
      // Como conciliacao.pagar_parcela: `valor` = parte da saída (padrão: o saldo a conciliar); `encargos` (0042) = juros.
      const usado = a.valor ? Number(a.valor) : Number(m.saldo_a_conciliar);
      if (usado <= 0 || usado > Number(m.saldo_a_conciliar) + 0.005) throw new ErroDemo(422, 'valor_fora_do_saldo', `O valor precisa estar entre R$ 0,01 e o saldo a conciliar (R$ ${m.saldo_a_conciliar}).`);
      const d = E.despesas.find((x) => x.parcelas.some((p) => p.id === a.parcela_id));
      if (d) { const r = pagarParcela(a.parcela_id, usado, m.data, (a.forma as FormaPagamento) ?? 'pix', 'extrato', null, Number(a.encargos ?? 0)); v.pagamento_criado = r.pg.id; v.descricao = d.descricao; }
      else v.descricao = m.candidatos.find((c) => c.parametros.parcela_id === a.parcela_id)?.descricao ?? 'Conta paga';
      if (usado < Number(m.saldo_a_conciliar) - 0.005) {
        // Parte da saída: o resto continua a conciliar.
        v.valor = d2(usado);
        E.vinculos.push(v);
        m.valor_conciliado = d2(Number(m.valor_conciliado) + usado);
        m.saldo_a_conciliar = d2(Number(m.valor) - Number(m.valor_conciliado));
        m.situacao = 'parcial';
        m.versao++;
        return resposta(201, { ...detalheMovimento(m), conciliacao_id: v.id });
      }
    } else if (a.acao === 'registrar_despesa') {
      if (!a.descricao || !a.categoria) throw new ErroDemo(422, 'regra_violada', 'Informe descrição e categoria.');
      exigirCategoria(a.categoria, 'ambar_cafe');
      // Só o critério mais simples (mesma categoria, valor e dia): o do backend é duplicidades.py.
      const iguais = vivas().filter((x) => x.categoria_codigo === a.categoria && Number(x.valor) === Number(m.valor) && pagamentosVivos(x).some((pg) => Math.abs(Date.parse(pg.pago_em) - Date.parse(m.data)) <= 86400_000));
      if (iguais.length && !a.ciente_duplicidade) throw new ErroDemo(409, 'despesa_parecida', 'Já existe uma despesa paga com este valor perto desta data. Se for o mesmo gasto, vincule a saída a ela; registre só se for outro.', { parecidas: iguais.map((x) => ({ despesa_id: x.id, descricao: x.descricao, origem: x.origem, competencia: x.competencia, motivo: 'mesma_categoria', nivel: 'possivel' })) });
      const d = novaDespesa({ descricao: a.descricao, valor: Number(m.valor), competencia: a.competencia ?? m.data, categoria: a.categoria, origem: 'extrato', parcelas: [{ vencimento: m.data, valor: Number(m.valor), paga_em: m.data }] });
      v.despesa_criada = d.id;
      v.descricao = `Despesa nova: ${a.descricao}`;
    } else if (a.acao === 'registrar_receita') {
      if (!a.descricao) throw new ErroDemo(422, 'motivo_obrigatorio', 'Descreva a receita.');
      E.receitas.push({ id: id(), descricao: a.descricao, valor: m.valor, competencia: a.competencia ?? m.data, recebido_em: m.data, status: 'confirmada', categoria: 'outra_operacional', forma_recebimento: 'transferencia', origem: null, observacao: null, versao: 1 });
      v.descricao = `Receita nova: ${a.descricao}`;
    } else if (a.acao === 'liquidar_vendas') {
      if (m.direcao !== 'credito') throw new ErroDemo(422, 'direcao_incompativel', 'Só entradas liquidam vendas.');
      if (!temVendas(a.de, a.ate)) throw new ErroDemo(409, 'sem_vendas_no_periodo', 'Não há vendas nesse período.');
      v.descricao = `Repasse de vendas (${a.meio}) de ${a.de} a ${a.ate}`;
    } else if (a.acao === 'classificar') {
      if (a.classificacao === 'nao_operacional' && (!a.observacao || a.observacao.length < 5)) throw new ErroDemo(422, 'motivo_obrigatorio', 'Explique na observação.');
      if (a.classificacao === 'aporte_socio' && m.direcao === 'debito') {
        if (!veSocietario(papel)) throw new ErroDemo(403, 'acesso_negado', 'Só o Proprietário classifica uma saída como aporte.');
        if (!a.aporte_id && (!a.observacao || a.observacao.length < 5)) throw new ErroDemo(422, 'motivo_obrigatorio', 'Explique na observação ou escolha o aporte cadastrado.');
      }
      v.descricao = `Classificada: ${a.classificacao.replace(/_/g, ' ')}`;
    } else throw new ErroDemo(422, 'regra_violada', 'Ação desconhecida.');
    E.vinculos.push(v);
    m.situacao = 'conciliado';
    m.valor_conciliado = m.valor;
    m.saldo_a_conciliar = '0.00';
    m.nivel = 'vinculo_confirmado';
    m.versao++;
    return resposta(201, { ...detalheMovimento(m), conciliacao_id: v.id });
  }],
  ['POST', R(`financeiro/conciliacao/movimentos/${UUID}/identidade`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const m = E.movimentos.find((x) => x.id === params[0]);
    if (!m) throw new ErroDemo(404, 'nao_encontrado', 'Movimentação não encontrada.');
    const e = await corpo<{ versao: number; decisao: 'distinto' | 'duplicado' }>();
    conferirVersao(m.versao, e.versao);
    m.conflito = null;
    if (e.decisao === 'duplicado') { m.situacao = 'duplicado'; m.nivel = 'duplicado'; } else { m.nivel = 'sem_correspondencia'; }
    m.versao++;
    return detalheMovimento(m);
  }],
  ['POST', R(`financeiro/conciliacao/vinculos/${UUID}/desfazer`), GERENCIA, async ({ params, corpo }) => {
    montar();
    const { motivo } = await corpo<{ motivo: string }>();
    exigirMotivo(motivo);
    const v = E.vinculos.find((x) => x.id === params[0]);
    if (!v) throw new ErroDemo(404, 'nao_encontrado', 'Vínculo não encontrado.');
    const m = E.movimentos.find((x) => x.id === v.movimento_id)!;
    if (E.mesesConciliados.has(`${mesDe(m.data)}:${m.conta.id}`)) throw new ErroDemo(409, 'mes_conciliado', 'O mês foi conciliado: reabra antes.');
    v.situacao = 'desfeita';
    v.desfeito_em = agora();
    v.motivo = motivo;
    if (v.pagamento_criado) for (const d of E.despesas) for (const p of d.parcelas) { const pg = p.pagamentos.find((x) => x.id === v.pagamento_criado); if (pg) { pg.estornado_em = agora(); pg.estorno_motivo = 'Conciliação desfeita'; recalcularParcela(p); } }
    if (v.despesa_criada) { const d = E.despesas.find((x) => x.id === v.despesa_criada); if (d) { d.status = 'cancelada'; d.cancelado_em = agora(); d.cancelado_motivo = 'Conciliação desfeita'; } }
    m.situacao = 'pendente';
    m.valor_conciliado = '0.00';
    m.saldo_a_conciliar = m.valor;
    m.nivel = m.candidatos.length ? 'possivel' : 'sem_correspondencia';
    m.versao++;
    return detalheMovimento(m);
  }],
  ['GET', R('financeiro/conciliacao/meses/(\\d{4}-\\d{2})'), GERENCIA, ({ params }) => { montar(); return conciliacaoMes(params[0]); }],
  ['POST', R(`financeiro/conciliacao/meses/(\\d{4}-\\d{2})/contas/${UUID}/conciliar`), GERENCIA, ({ params }) => {
    montar();
    const [mes, contaId] = params;
    if (mes >= mesDe(hojeFortaleza())) throw new ErroDemo(409, 'mes_em_andamento', 'O mês ainda está em andamento.');
    const conta = E.contas.find((c) => c.id === contaId);
    if (!conta) throw new ErroDemo(404, 'nao_encontrado', 'Conta não encontrada.');
    const e = estadoConta(conta, mes);
    const pend = [...(e.cobertura_integral ? [] : [{ codigo: 'cobertura_incompleta', lacunas: e.lacunas }]), ...(e.pendentes ? [{ codigo: 'movimentos_pendentes', quantidade: e.pendentes }] : []), ...(e.conflitos ? [{ codigo: 'movimentos_conflitos', quantidade: e.conflitos }] : [])];
    if (pend.length) throw new ErroDemo(409, 'pendencias', 'Ainda há pendências nesta conta.', { pendencias: pend });
    E.mesesConciliados.add(`${mes}:${contaId}`);
    return { ...estadoConta(conta, mes), estado_calculado: e.estado, marcado: { por: 'Usuário (demo)', em: agora(), reaberto_por: null, reaberto_em: null, motivo_reabertura: null } };
  }],
  ['POST', R(`financeiro/conciliacao/meses/(\\d{4}-\\d{2})/contas/${UUID}/reabrir`), ADMIN, async ({ params, corpo }) => {
    montar();
    const { motivo } = await corpo<{ motivo: string }>();
    exigirMotivo(motivo);
    const conta = E.contas.find((c) => c.id === params[1]);
    if (!conta) throw new ErroDemo(404, 'nao_encontrado', 'Conta não encontrada.');
    if (!E.mesesConciliados.has(`${params[0]}:${params[1]}`)) throw new ErroDemo(409, 'mes_nao_conciliado', 'Este mês não está conciliado nesta conta.');
    E.mesesConciliados.delete(`${params[0]}:${params[1]}`);
    const e = estadoConta(conta, params[0]);
    return { ...e, estado_calculado: e.estado, marcado: { por: 'Usuário (demo)', em: agora(), reaberto_por: 'Usuário (demo)', reaberto_em: agora(), motivo_reabertura: motivo } };
  }],
  ['GET', R('financeiro/conciliacao/repasses'), GERENCIA, ({ query }) => {
    montar();
    const de = query.get('de') ?? '';
    const ate = query.get('ate') ?? '';
    const total = receitaPdv(de, ate);
    const liquidado = E.vinculos.filter((v) => v.situacao === 'ativa' && v.acao === 'liquidar_vendas').reduce((s, v) => s + Number(v.valor), 0);
    const cartao = total * 0.71;
    return {
      periodo: { de, ate },
      meios: [
        { meio: 'cartao', vendido: d2(cartao), liquidado_vinculado: d2(Math.min(cartao, liquidado)), diferenca_a_conferir: d2(cartao - Math.min(cartao, liquidado)), vendido_por_tipo: { credito: d2(cartao * 0.62), debito: d2(cartao * 0.38) } },
        { meio: 'pix', vendido: d2(total * 0.24), liquidado_vinculado: '0.00', diferenca_a_conferir: d2(total * 0.24) },
        { meio: 'dinheiro', vendido: d2(total * 0.05), liquidado_vinculado: '0.00', diferenca_a_conferir: d2(total * 0.05) },
      ],
      resumo: (() => {
        const credito = cartao * 0.62;
        const debito = cartao * 0.38;
        const pix = total * 0.24;
        const liquido = credito * (1 - 0.0319) + debito * (1 - 0.0129) + pix;
        const recebido = Math.min(cartao, liquidado);
        const noPrazo = credito * (1 - 0.0319) * 0.3;
        return {
          vendido: d2(credito + debito + pix), liquido_estimado: d2(liquido), liquido_estimado_parcial: d2(liquido), recebido_confirmado: d2(recebido), ainda_no_prazo: d2(noPrazo),
          diferenca_a_conferir: d2(liquido - noPrazo - recebido), estimativa: true as const, meios_sem_taxa: [],
          por_meio: { credito: { vendido: d2(credito), liquido_estimado: d2(credito * (1 - 0.0319)), ainda_no_prazo: d2(noPrazo), sem_taxa: '0.00' }, debito: { vendido: d2(debito), liquido_estimado: d2(debito * (1 - 0.0129)), ainda_no_prazo: '0.00', sem_taxa: '0.00' }, pix: { vendido: d2(pix), liquido_estimado: d2(pix), ainda_no_prazo: '0.00', sem_taxa: '0.00' } },
          aviso: 'Demonstração: líquido estimado pela taxa contratada cadastrada; a Eyemobile não informa taxa nem data de liquidação por venda.',
        };
      })(),
      aviso: 'Liquidação vinculada não é receita: a receita é a venda do PDV. A diferença é para conferir (taxa, prazo D+1/D+30, antecipação ou o que ainda não caiu).',
    };
  }],
  // Arquivos
  ['POST', R('arquivos'), TODOS, async (c) => {
    montar();
    const f = await lerMultipart(c);
    const a = f.get('arquivo');
    if (!(a instanceof File)) throw new ErroDemo(422, 'regra_violada', 'Envie o arquivo.');
    if (a.size > 15 * 1024 * 1024) throw new ErroDemo(413, 'arquivo_grande_demais', 'Arquivo grande demais.');
    // "Mesmo conteúdo" na demonstração: mesmo nome e tamanho devolvem o mesmo registro (ja_existia), como o SHA-256 real.
    const linhas = ['Arquivo enviado na demonstração', a.name, `${a.size} bytes`];
    const igual = [...E.arquivos.values()].find((x) => x.titulo === a.name && x.linhas[2] === linhas[2]);
    const idA = igual?.id ?? arquivoFalso(a.name, linhas);
    return resposta(201, { id: idA, sha256: 'demo', mime: a.type || 'application/octet-stream', tamanho_bytes: a.size, tipo: f.get('tipo') ?? 'documento', ja_existia: !!igual });
  }],
  ['GET', R(`arquivos/${UUID}/url`), TODOS, ({ params }) => {
    montar();
    const a = E.arquivos.get(params[0]);
    if (!a) throw new ErroDemo(404, 'nao_encontrado', 'Documento não encontrado.');
    return { url: svgArquivo(a), expira_em: new Date(Date.now() + 5 * 60_000).toISOString(), mime: a.mime };
  }],
  // --- 0029: contas pagadoras, Pendências, pagador, responsável e acertos (demonstração) ---
  ['GET', R('financeiro/contas-pagadoras'), GERENCIA, () => { montarPagadores(); const itens = PAG.contas.filter((c) => c.status === 'ativa').map(contaCurta); return { itens, padrao_id: PAG.contas.find((c) => c.padrao)?.id ?? null }; }],
  ['GET', R('financeiro/contas-pagadoras/cadastro'), ADMIN, () => { montarPagadores(); return { itens: PAG.contas }; }],
  ['POST', R('financeiro/contas-pagadoras'), ADMIN, async ({ corpo }) => {
    montarPagadores();
    const e = await corpo<{ apelido?: string; instituicao?: string; parte?: 'ambar' | 'roll' | 'conjunta'; natureza?: 'pessoal' | 'empresarial'; titular_nome?: string; conta?: string | null; padrao?: boolean }>();
    if (!e.apelido?.trim() || !e.instituicao?.trim() || !e.titular_nome?.trim() || !e.parte || !e.natureza) throw new ErroDemo(422, 'regra_violada', 'Preencha apelido, banco, titular, lado e tipo.');
    const c = contaDemo(e.apelido.trim(), e.parte, e.natureza, e.instituicao.trim(), (e.conta ?? '').replace(/\D/g, '').slice(-4) || '0000');
    c.titular_nome = e.titular_nome.trim();
    if (e.parte === 'conjunta' && e.natureza !== 'empresarial') throw new ErroDemo(422, 'conjunta_empresarial', 'A conta Âmbar × Roll é a empresarial da empresa conjunta.');
    if (e.padrao && e.natureza === 'empresarial') { for (const o of PAG.contas) o.padrao = false; c.padrao = true; }
    PAG.contas.push(c);
    return resposta(201, c);
  }],
  ['PATCH', R(`financeiro/contas-pagadoras/${UUID}`), ADMIN, async ({ params, corpo }) => {
    montarPagadores();
    const c = contaPorId(params[0]);
    if (!c) throw new ErroDemo(404, 'nao_encontrado', 'Conta pagadora não encontrada.');
    const e = await corpo<{ versao?: number; apelido?: string; status?: 'ativa' | 'inativa'; padrao?: boolean }>();
    if (e.versao !== c.versao) throw new ErroDemo(409, 'conflito_versao', 'A conta mudou desde que você abriu. Recarregue.');
    if (e.apelido) c.apelido = e.apelido;
    if (e.status) c.status = e.status;
    if (e.padrao !== undefined) { if (e.padrao) for (const o of PAG.contas) o.padrao = false; c.padrao = e.padrao; }
    c.versao += 1;
    return c;
  }],
  ['GET', R('financeiro/pendencias'), GERENCIA, ({ query }) => {
    const itens = pendenciasDemo(idUnidade(query));
    return { total: itens.length, itens, alertas: { documentos: pendentesRevisao().documentos, despesas_em_conferencia: vivas().filter((d) => d.status === 'em_revisao' && d.categoria_codigo !== 'a_classificar').length } };
  }],
  ['POST', R(`financeiro/pendencias/${UUID}`), GERENCIA, async ({ params, corpo }) => {
    montarPagadores();
    const d = E.despesas.find((x) => x.id === params[0]);
    if (!d) throw new ErroDemo(404, 'nao_encontrado', 'Despesa não encontrada.');
    const e = await corpo<{ versao?: number; categoria?: string | null; conta_id?: string | null; responsavel?: Responsavel | null }>();
    if (e.versao !== d.versao) throw new ErroDemo(409, 'conflito_versao', 'A despesa mudou desde que você abriu. Recarregue.');
    if (!e.categoria && !e.conta_id && !e.responsavel) throw new ErroDemo(422, 'nada_a_corrigir', 'Escolha a categoria ou o pagador.');
    if (e.responsavel) PAG.responsavel.set(d.id, e.responsavel);
    if (e.categoria) {
      if (e.categoria === 'a_classificar' || !CATEGORIAS.some((c) => c.codigo === e.categoria)) throw new ErroDemo(422, 'categoria_a_classificar', 'Escolha uma categoria válida.');
      d.categoria_codigo = e.categoria;
      if (d.status === 'em_revisao') { d.status = 'confirmada'; d.motivos_revisao = d.motivos_revisao.filter((m) => m !== 'categoria_a_classificar'); }
      d.versao += 1;
    }
    if (e.conta_id) {
      const vivos = pagamentosVivos(d);
      if (!vivos.length) throw new ErroDemo(422, 'sem_pagamento', 'Despesa ainda não paga: não há pagador a definir.');
      for (const pg of vivos) if (!PAG.pagadores.get(pg.id)?.conta_id) definirPagadorDemo(pg.id, e.conta_id, false);
    }
    const item = pendenciaDe(d);
    return { resolvida: !item, item };
  }],
  ['GET', R(`financeiro/pagamentos/${UUID}/pagador`), GERENCIA, ({ params }) => { montarPagadores(); return saidaPagador(params[0]); }],
  ['PUT', R(`financeiro/pagamentos/${UUID}/pagador`), GERENCIA, async ({ params, corpo, papel }) => {
    montarPagadores();
    const e = await corpo<{ conta_id?: string }>();
    definirPagadorDemo(params[0], e.conta_id ?? '', papel === 'admin');
    return saidaPagador(params[0]);
  }],
  // FIN-14 (demonstração): sem auditoria simulada — histórico vazio e nada a desfazer.
  ['GET', R(`financeiro/pagamentos/${UUID}/pagador/historico`), GERENCIA, () => ({ itens: [] })],
  ['POST', R(`financeiro/pagamentos/${UUID}/pagador/reverter`), ADMIN, () => {
    throw new ErroDemo(422, 'nada_a_desfazer', 'Na demonstração não há troca para desfazer.');
  }],
  ['PUT', R(`financeiro/pagamentos/${UUID}/tratamento`), ADMIN, async ({ params, corpo }) => {
    montarPagadores();
    const x = PAG.pagadores.get(params[0]);
    if (!x?.conta_id) throw new ErroDemo(422, 'sem_pagador', 'Defina o pagador antes.');
    if (tratamentoInicial(contaPorId(x.conta_id)) === 'nao_se_aplica') throw new ErroDemo(422, 'tratamento_nao_se_aplica', 'Só pagamento por conta pessoal de sócio do Âmbar tem reembolso.');
    const e = await corpo<{ versao?: number; tratamento?: Tratamento; valor_reembolso?: string | null }>();
    if (e.versao !== x.versao) throw new ErroDemo(409, 'conflito_versao', 'O pagador mudou desde que você abriu. Recarregue.');
    x.tratamento = e.tratamento ?? 'a_definir';
    x.valor_reembolso = x.tratamento === 'reembolsar' ? e.valor_reembolso ?? null : null;
    x.versao += 1;
    return saidaPagador(params[0]);
  }],
  ['PUT', R(`financeiro/despesas/${UUID}/responsavel`), ADMIN, async ({ params, corpo }) => {
    montarPagadores();
    const d = E.despesas.find((x) => x.id === params[0]);
    if (!d) throw new ErroDemo(404, 'nao_encontrado', 'Despesa não encontrada.');
    const e = await corpo<{ versao?: number; responsavel?: Responsavel }>();
    if (e.versao !== d.versao) throw new ErroDemo(409, 'conflito_versao', 'A despesa mudou desde que você abriu. Recarregue.');
    PAG.responsavel.set(d.id, e.responsavel ?? 'ambar');
    d.versao += 1;
    return { despesa_id: d.id, responsavel: PAG.responsavel.get(d.id), versao: d.versao };
  }],
  ['GET', R('financeiro/acertos'), ADMIN, () => acertosDemo()],
  // 0053 (08/12): repasses entre as três empresas, aportes, movimentações entre contas e produtos do Rapidex. A demonstração
  // não simula o cálculo: devolve tudo zerado (o real vem do backend).
  ...demoEntreEmpresas(),
  ['GET', R('financeiro/repasses'), ADMIN, () => {
    const lado = { receitas: '0.00', despesas: '0.00', ajustes: '0.00', repassado: '0.00', calculado: '0.00', pendente: null, itens: [], itens_total: 0 };
    const zero = { quantidade: 0, valor: '0.00', itens: [] };
    return { ambar: lado, roll: lado, completo: false, regras: { operacao_vendas_pdv: null, rateio_conjunto_ambar: null },
      pendencias: { vendas_pdv_sem_operacao: { ...zero, quantidade: 1, valor: '1.00' }, receitas_sem_operacao: zero, conjunto_sem_rateio: zero, sem_pagador: zero }, movimentos: [] };
  }],
  ['POST', R('financeiro/acertos/movimentos'), ADMIN, async ({ corpo }) => {
    montarPagadores();
    const e = await corpo<{ sentido?: MovimentoAcerto['sentido']; valor?: string; data?: string; descricao?: string; conta_id?: string | null }>();
    if (!e.sentido || !e.valor || Number(e.valor) <= 0 || !e.data || !e.descricao?.trim()) throw new ErroDemo(422, 'regra_violada', 'Preencha tipo, valor, data e descrição.');
    const m: MovimentoAcerto = { id: id(), sentido: e.sentido, valor: d2(Number(e.valor)), data: e.data, descricao: e.descricao.trim(), conta: e.sentido === 'ambar_para_socio' ? contaCurta(contaPorId(e.conta_id)) : null, criado_por: 'demo', criado_em: new Date().toISOString(), cancelado_em: null };
    PAG.movimentos.push(m);
    return resposta(201, m);
  }],
  ['GET', R('financeiro/configuracao'), GERENCIA, () => ({ responsavel_padrao: CONFIG.responsavel_padrao, versao: CONFIG.versao, atualizado_por: null, atualizado_em: null, responsaveis: ['conjunto', 'ambar', 'roll'] })],
  ['PUT', R('financeiro/configuracao'), ADMIN, async ({ corpo }) => {
    const e = await corpo<{ versao?: number; responsavel_padrao?: 'conjunto' | 'ambar' | 'roll' }>();
    if (e.versao !== CONFIG.versao) throw new ErroDemo(409, 'conflito_versao', 'A configuração mudou desde que você abriu. Recarregue.');
    if (!e.responsavel_padrao) throw new ErroDemo(422, 'regra_violada', 'Escolha o responsável padrão.');
    CONFIG.responsavel_padrao = e.responsavel_padrao;
    CONFIG.versao += 1;
    return { responsavel_padrao: CONFIG.responsavel_padrao, versao: CONFIG.versao, atualizado_por: 'demo', atualizado_em: new Date().toISOString(), responsaveis: ['conjunto', 'ambar', 'roll'] };
  }],
];

function demoEntreEmpresas(): Rota[] {
  const EMP = ['ambar', 'roll', 'ambarxroll'] as const;
  const porEmpresa = <T,>(f: () => T) => Object.fromEntries(EMP.map((e) => [e, f()]));
  const grupo = () => ({ quantidade: 0, valor: '0.00', itens: [] });
  const zeroResumo = () => ({ a_receber: '0.00', pago: '0.00', quantidade: 0, itens: [] });
  const pares = [['ambar', 'roll'], ['ambar', 'ambarxroll'], ['roll', 'ambarxroll']].map(([a, b]) => ({
    empresas: [a, b], devedor: null, credor: null, saldo: '0.00',
    sentidos: [{ devedor: a, credor: b, automatico: '0.00', ajustes: '0.00', bruto: '0.00', pago: '0.00' }, { devedor: b, credor: a, automatico: '0.00', ajustes: '0.00', bruto: '0.00', pago: '0.00' }],
  }));
  const desembolso = () => ({ despesas_contas_empresa: '0.00', despesas_contas_pessoais: '0.00', aportes_feitos: '0.00', repasses_pagos: '0.00', devolucoes_pagas: '0.00', reembolsos_socios: '0.00', transferencias_saida: '0.00', total: '0.00', aportes_recebidos: '0.00', repasses_recebidos: '0.00', devolucoes_recebidas: '0.00', transferencias_entrada: '0.00', entradas: '0.00' });
  const proibido = () => { throw new ErroDemo(422, 'regra_violada', 'A demonstração não grava repasses, aportes nem transferências.'); };
  return [
    ['GET', R('financeiro/entre-empresas/saldos'), ADMIN, () => ({
      de: null, ate: null, rateio: { ambar: '50', roll: '50', configurado: false }, inicio_divisao: '2026-10-26',
      empresas: porEmpresa(() => ({ a_receber_bruto: '0.00', a_pagar_bruto: '0.00', recebido: '0.00', pago: '0.00', saldo_liquido: '0.00', despesas_pagas: '0.00' })),
      pares, lancamentos: [], acertos_antigos: [], substituidos: [], aportes: [], pendencias: {},
      calculo: { disponivel: true, de: null, ate: null, rateio: { ambar: '0.5', roll: '0.5', configurado: false }, inicio_divisao: '2026-10-26', empresas: porEmpresa(zeroResumo), total_a_receber: '0.00', saldo: null, pagamentos: 0, pendencias: {} },
    })],
    ['GET', R('financeiro/revisao-repasses'), ADMIN, () => ({ pessoais_a_definir: grupo(), sem_pagador: grupo(), pagador_importado: grupo(), casos: [] })],
    ['GET', R('financeiro/a-receber'), ADMIN, () => ({ itens: [], empresas: porEmpresa(() => ({ a_receber: '0.00', a_pagar: '0.00', liquido: '0.00' })) })],
    ['GET', R('financeiro/aportes'), ADMIN, () => ({ itens: [], totais: { aportado: '0.00', reembolsavel: '0.00', devolvido: '0.00', a_devolver: '0.00' } })],
    ['GET', R('financeiro/fluxo'), ADMIN, () => ({ de: null, ate: null, itens: [], contas: [], desembolso: { empresas: porEmpresa(desembolso), sem_pagador: { quantidade: 0, valor: '0.00' }, socios: { aportado: '0.00', devolvido: '0.00', reembolsado: '0.00' } } })],
    ['GET', R('financeiro/relatorios/produtos-rapidex'), GERENCIA, () => ({ de: '', ate: '', pedidos: 0, produtos: [], adicionais: [], conciliacao: { soma_itens: '0.00', descontos: '0.00', cashback: '0.00', taxa_entrega: '0.00', estornado: '0.00', faturado: '0.00', outros: '0.00', sem_itens: { pedidos: 0, faturado: '0.00' } } })],
    ['POST', R('financeiro/entre-empresas/lancamentos'), ADMIN, proibido],
    ['POST', R('financeiro/aportes'), ADMIN, proibido],
    ['POST', R('financeiro/transferencias'), ADMIN, proibido],
  ];
}
