// Gaveta da despesa: valores, parcelas e pagamentos (com estorno), rateio da compra, anexos e histórico.
// Ações: confirmar (com categoria), corrigir (PATCH com versão e motivo), mudar de unidade (POST …/unidade, §5.6) e
// cancelar — sempre a MESMA despesa. Anexos: GET …/despesas/{id}/documentos (§5.5), um por arquivo, com o papel de cada.
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Check, Pencil, X, Undo2, Info, Banknote, Building2, CalendarRange, ListChecks } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { moeda, dataCurta, dataHora, paraDecimal, num, hojeISO, mesmoDia, plural } from '../../lib/formato';
import { Gaveta, type PedidoConfirmacao } from '../../ui/camadas';
import { Botao, Campo, Aviso, Etiqueta, Situacao, Segmentado } from '../../ui/base';
import { EntradaMoeda } from '../../ui/entradas';
import { Dados, Esqueleto } from '../../ui/estados';
import type { DespesaSaida, DespesaCorrecao, FinalidadePessoal, Responsavel, ItemDetalhe } from '../../lib/tipos/financeiro';
import { ORIGEM, MOTIVO_REVISAO, FORMAS, useCategorias, useNomeCategoria, OpcoesCategoria, atualizarFinanceiro, avisar, avisarFalha, usePermissao, useUnidades, useContasPagadoras, rotuloConta, RESPONSAVEL, RESPONSAVEIS_NOVOS, textoExtrato } from './comum';
import { Anexos } from './Anexos';
import { CorrigirPagador, rotuloPagador } from './CorrigirPagador';
import { RessarcimentosDaDespesa } from './Ressarcimentos';
import { EscolherFornecedor, type FornecedorEscolhido } from './Fornecedores';
import { Pagar, type ContaParaPagar } from './Pagar';
import { DefinirValor, Quitacoes, podeQuitar } from './Quitacao';
import { EditorItens, paraForm, paraApi, totalItens, deCentavos, type ItemForm } from './Detalhamento';
import { CampoFuncionario, rotuloFinalidade, usePessoasDosItens } from './Pessoa';
import { ConferenciaPassagens, ConferenciaSalarios } from '../equipe/Correspondencia';

/** 0079: adiantamentos já registrados de cada pessoa na competência desta folha. Descontar é escolha de quem confere:
 * o desconto entra no item da pessoa e aponta o adiantamento (o backend recusa descontar o mesmo duas vezes). */
function Adiantamentos({ d }: { d: DespesaSaida }) {
  const consulta = useConsulta(`financeiro/despesa:${d.id}:adiantamentos:${d.versao}`, () => financeiro.adiantamentosDaFolha(d.id));
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const linhas = consulta.dados?.itens ?? [];
  if (!linhas.length) return null;
  const SIT = { a_descontar: 'A descontar', descontado_nesta: 'Descontado nesta folha', descontado_em_outra: 'Descontado em outra folha', nao_pago: 'Ainda não pago' } as const;
  async function descontar() {
    setOcupado(true);
    try {
      await financeiro.descontarAdiantamentos(d.id, d.versao, escolhidos);
      setEscolhidos([]);
      atualizarFinanceiro();
      avisar('Adiantamento descontado na folha.', 'ok');
    } catch (e) {
      avisarFalha(e);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div class="pilha pilha--p">
      <h4 class="secao-titulo">Adiantamentos do mês</h4>
      <ul class="lista">
        {linhas.flatMap((l) => l.adiantamentos.map((a) => (
          <li key={a.id} class="lista__item">
            <label class="linha" style={{ gap: '8px' }}>
              {a.situacao === 'a_descontar' && <input type="checkbox" checked={escolhidos.includes(a.id)} onChange={(e) => setEscolhidos((x) => (e.currentTarget.checked ? [...x, a.id] : x.filter((y) => y !== a.id)))} />}
              <span>{l.funcionario ?? l.item} · {dataCurta(a.competencia)} <span class="fraco">{SIT[a.situacao]}</span></span>
            </label>
            <span class="num">{moeda(a.valor)}</span>
          </li>
        )))}
      </ul>
      {escolhidos.length > 0 && <Botao tamanho="p" carregando={ocupado} onClick={descontar}>Descontar na folha</Botao>}
    </div>
  );
}

const brl = (v: string) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 0050: o que aconteceu com o pagamento desta pessoa (do backend). */
function situacaoPessoa(i: ItemDetalhe): string {
  switch (i.situacao) {
    case 'pago': return `Pago ${moeda(i.pago!)}`;
    case 'pago_agrupado': return 'Pago no pagamento agrupado';
    case 'parcial': return `Pago ${moeda(i.pago!)} · falta ${moeda(i.saldo!)}`;
    case 'agrupado': return 'Pagamento agrupado parcial (sem divisão por pessoa)';
    default: return 'A pagar';
  }
}

export function DetalheDespesa({ id, aoFechar, confirmar }: { id: string | null; aoFechar: () => void; confirmar: (p: PedidoConfirmacao) => void }) {
  const consulta = useConsulta(id ? `financeiro/despesa:${id}` : null, () => financeiro.despesa(id!));
  const cats = useCategorias();
  const nome = useNomeCategoria();
  const { unidades } = useUnidades();
  const lancar = usePermissao('financeiro.lancar');
  const configurar = usePermissao('financeiro.configurar');
  const [editando, setEditando] = useState<false | 'dados' | 'unidade' | 'parcelar' | 'itens' | { quitar: string }>(false);
  const [categoria, setCategoria] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [pagar, setPagar] = useState<ContaParaPagar | null>(null);
  useEffect(() => {
    setEditando(false);
    setCategoria('');
  }, [id]);

  // 21/12: o que o extrato diz de cada pagamento (falha aqui não atrapalha o detalhe).
  const extrato = useConsulta(id ? `financeiro/despesa:${id}:extrato` : null, () => financeiro.extratoDaDespesa(id!));

  const d = consulta.dados;
  const semCategoria = d && (d.categoria_codigo === 'a_classificar' || d.motivos_revisao.includes('categoria_a_classificar'));
  // 0050: conta detalhada de parcela única em aberto → o Pagar pergunta quem foi pago (ou todos, agrupado).
  const vivas = d?.parcelas.filter((p) => p.situacao !== 'cancelada') ?? [];
  const unica = vivas.length === 1 && vivas[0].situacao === 'aberta' ? vivas[0] : null;
  const pagosVivos = unica?.pagamentos.filter((pg) => !pg.estornado_em) ?? [];
  const porPessoa = !!d?.itens?.some((i) => i.id && i.situacao);
  const contaDaGaveta: ContaParaPagar | null = d && unica && porPessoa ? {
    parcela_id: unica.id, descricao: d.descricao, fornecedor: d.fornecedor?.nome, vencimento: unica.vencimento, valor: unica.valor,
    valor_pago: unica.valor_pago, saldo: unica.saldo, valor_a_confirmar: false,
    pessoas: d.itens!.filter((i) => i.id).map((i) => ({ id: i.id!, descricao: i.descricao, saldo: i.saldo ?? null })),
    comAgrupado: pagosVivos.some((pg) => !pg.item_id), comPorPessoa: pagosVivos.some((pg) => !!pg.item_id),
  } : null;
  const pagarPessoa = !!(lancar && d?.status !== 'cancelada' && contaDaGaveta && !contaDaGaveta.comAgrupado);

  async function confirmarDespesa() {
    if (!d) return;
    setOcupado(true);
    try {
      await financeiro.confirmarDespesa(d.id, categoria || undefined);
      atualizarFinanceiro();
      avisar('Despesa confirmada.', 'ok');
    } catch (e) {
      avisarFalha(e);
    } finally {
      setOcupado(false);
    }
  }

  const rodape = d && lancar && !editando && d.status !== 'cancelada' && (
    <>
      <Botao variante="fantasma" icone={<X aria-hidden="true" />} onClick={() => confirmar({ titulo: 'Cancelar esta despesa?', texto: 'A despesa e as contas em aberto dela deixam de valer. Se já houver pagamento, estorne-o antes.', confirmar: 'Cancelar despesa', perigo: true, motivo: { rotulo: 'Motivo do cancelamento' }, acao: async (m) => { await financeiro.cancelarDespesa(d.id, m); atualizarFinanceiro(); }, sucesso: 'Despesa cancelada.' })}>
        Cancelar despesa
      </Botao>
      {unidades.length > 1 && <Botao icone={<Building2 aria-hidden="true" />} onClick={() => setEditando('unidade')}>Mudar unidade</Botao>}
      <Botao icone={<Pencil aria-hidden="true" />} onClick={() => setEditando('dados')}>Corrigir</Botao>
      {d.status === 'em_revisao' && (
        <Botao variante="primario" icone={<Check aria-hidden="true" />} carregando={ocupado} disabled={!!semCategoria && !categoria} onClick={confirmarDespesa}>
          Confirmar despesa
        </Botao>
      )}
    </>
  );

  return (
    <>
      <Gaveta aberta={!!id && !pagar} aoFechar={aoFechar} titulo={d?.descricao ?? 'Despesa'} subtitulo={d ? `${moeda(d.valor)} · ${nome(d.categoria_codigo)}` : undefined} rodape={rodape} largura="media">
        <Dados consulta={consulta} recurso="A despesa" esqueleto={<Esqueleto linhas={8} />}>
          {(d: DespesaSaida) =>
            editando === 'unidade' ? (
              <MudarUnidade d={d} aoTerminar={(movida) => (movida ? aoFechar() : setEditando(false))} />
            ) : editando === 'parcelar' ? (
              <Parcelar d={d} aoTerminar={() => setEditando(false)} />
            ) : editando === 'itens' ? (
              <AjustarItens d={d} aoTerminar={() => setEditando(false)} />
            ) : typeof editando === 'object' ? (
              <DefinirValor parcelaId={editando.quitar} aoTerminar={() => setEditando(false)} />
            ) : editando ? (
              <Correcao d={d} aoTerminar={() => setEditando(false)} />
            ) : (
              <>
                <div class="linha">
                  {d.status === 'em_revisao' ? <Situacao tom="atencao" destaque>Para revisar</Situacao> : d.status === 'cancelada' ? <Situacao tom="apagado">Cancelada</Situacao> : <Situacao tom="ok">Confirmada</Situacao>}
                  {d.valor_a_confirmar && <Etiqueta tom="info">Valor previsto</Etiqueta>}
                  {d.recorrencia_id && <Etiqueta>Conta fixa</Etiqueta>}
                  {d.compra_id && <Etiqueta>Compra de insumos</Etiqueta>}
                  {d.agrupamento && <Etiqueta tom="info">Agrupamento: {d.agrupamento.titulo}</Etiqueta>}
                </div>
                {d.valor_a_confirmar && (
                  <p class="fraco" style={{ margin: 0 }}>
                    Valor previsto: conta de valor variável (ex.: gás, energia). {moeda(d.valor)} é uma previsão — não é pagamento e não entra em Movimentações. Ao pagar, informe o valor real da conta.
                  </p>
                )}
                {d.agrupamento && (
                  <p class="fraco" style={{ margin: 0 }}>
                    Está no agrupamento “{d.agrupamento.titulo}” ({plural(d.agrupamento.quantidade, 'despesa', 'despesas')}, {moeda(d.agrupamento.total)} no total). O agrupamento só organiza: esta despesa continua sendo contada uma vez, por ela mesma.
                  </p>
                )}

                {d.status === 'em_revisao' && (
                  <div class="pilha pilha--p fin-destaque">
                    <strong>Por que está em revisão</strong>
                    <span class="suave">{d.motivos_revisao.map((m) => MOTIVO_REVISAO[m] ?? m).join(' · ') || 'Conferência da gerência'}</span>
                    {semCategoria && (
                      <Campo rotulo="Categoria correta" ajuda="Confirmar muda a categoria desta mesma despesa — nada é lançado em dobro.">
                        {(cid, descr) => (
                          <select id={cid} class="selecao" aria-describedby={descr} value={categoria} onChange={(e) => setCategoria(e.currentTarget.value)}>
                            <option value="">Escolha…</option>
                            <OpcoesCategoria cats={cats.dados ?? []} />
                          </select>
                        )}
                      </Campo>
                    )}
                  </div>
                )}
                {d.cancelado_em && <Aviso tom="info">Cancelada em {dataHora(d.cancelado_em)}{d.cancelado_motivo ? ` — ${d.cancelado_motivo}` : ''}.</Aviso>}

                {comValores(d) && (
                  <section class="pilha pilha--p" aria-label="Valores da competência">
                    <div class="fin-valores">
                      <div><span>Previsto</span><strong class="num">{d.valor_previsto ? moeda(d.valor_previsto) : '—'}</strong></div>
                      <div><span>Confirmado</span><strong class="num">{d.valor_confirmado ? moeda(d.valor_confirmado) : '—'}</strong>{!d.valor_confirmado && <small>a confirmar</small>}</div>
                      <div><span>Pago</span><strong class="num">{moeda(d.valor_pago!)}</strong></div>
                      <div><span>Saldo</span><strong class="num">{moeda(d.saldo!)}</strong></div>
                    </div>
                    {d.valor_previsto && d.valor_confirmado && Number(d.valor_previsto) !== Number(d.valor_confirmado) && (
                      <p class="fraco" style={{ margin: 0 }}>Diferença para o previsto: {moeda((Number(d.valor_confirmado) - Number(d.valor_previsto)).toFixed(2))} (ajustes desta competência; a conta recorrente não muda).</p>
                    )}
                    {lancar && d.status !== 'cancelada' && !d.valor_confirmado && (
                      <div class="linha" style={{ justifyContent: 'flex-end' }}>
                        <Botao tamanho="p" icone={<Check aria-hidden="true" />} onClick={() => confirmar({ titulo: `Confirmar ${moeda(d.valor)} como o valor real?`, texto: (d.itens?.length ?? 0) > 0 ? 'Confira o detalhamento antes: o valor confirmado é a soma dos itens desta competência. A conta recorrente e os próximos meses não mudam.' : 'O valor desta competência deixa de ser previsto. A conta recorrente e os próximos meses não mudam.', confirmar: 'Confirmar valor', acao: async () => { await financeiro.corrigirDespesa(d.id, { versao: d.versao, confirmar_valor: true }); atualizarFinanceiro(); }, sucesso: 'Valor confirmado.' })}>
                          Confirmar valor
                        </Botao>
                      </div>
                    )}
                  </section>
                )}

                <dl class="definicoes">
                  <dt>Valor</dt>
                  <dd class="num forte">{moeda(d.valor)}</dd>
                  <dt>Competência</dt>
                  <dd>{dataCurta(d.competencia, { ano: true })}</dd>
                  <dt>Categoria</dt>
                  <dd>{nome(d.categoria_codigo)}</dd>
                  {d.funcionario_nome && <><dt>Funcionário</dt><dd>{d.funcionario_nome}{rotuloFinalidade(d.finalidade_pessoal) ? <span class="fraco"> · {rotuloFinalidade(d.finalidade_pessoal)}</span> : null}</dd></>}
                  <dt>Fornecedor</dt>
                  <dd>{d.fornecedor ? `${d.fornecedor.nome}${d.fornecedor.documento ? ` · ${d.fornecedor.documento}` : ''}` : <span class="fraco">Não informado</span>}</dd>
                  <dt>Responsável</dt>
                  <dd><ResponsavelDespesa d={d} /></dd>
                  <dt>Origem</dt>
                  <dd>{ORIGEM[d.origem] ?? d.origem}{d.criado_por ? ` · ${d.criado_por}` : ''}</dd>
                  <dt>Lançada em</dt>
                  <dd>{dataHora(d.criado_em)}</dd>
                </dl>

                {d.observacoes && (
                  <section class="pilha pilha--p">
                    <h3 class="secao-titulo">Observações</h3>
                    <p class="fin-observacoes">{d.observacoes}</p>
                  </section>
                )}

                {(d.itens?.length ?? 0) > 0 && (
                  <section class="pilha pilha--p">
                    <div class="linha linha--entre">
                      <h3 class="secao-titulo">Detalhamento</h3>
                      {lancar && d.status !== 'cancelada' && <Botao tamanho="p" variante="fantasma" icone={<ListChecks aria-hidden="true" />} onClick={() => setEditando('itens')}>Ajustar itens</Botao>}
                    </div>
                    <dl class="definicoes">
                      {d.itens!.map((i, n) => (
                        <Fragment key={n}>
                          <dt>
                            {i.descricao}
                            {i.observacao ? <span class="sub">{i.observacao}</span> : null}
                            {[...(i.acrescimos ?? []).map((a) => `+ ${a.descricao} ${moeda(a.valor)}`), ...(i.descontos ?? []).map((a) => `− ${a.descricao} ${moeda(a.valor)}`)].map((t) => <span key={t} class="sub">{t}</span>)}
                          </dt>
                          <dd class="num">
                            {moeda(i.total ?? i.valor_base)}{(i.acrescimos?.length || i.descontos?.length) ? <span class="sub">base {moeda(i.valor_base)}</span> : null}
                            {i.situacao && <span class="sub" data-situacao={i.situacao}>{situacaoPessoa(i)}</span>}
                            {pagarPessoa && i.id && i.saldo !== null && Number(i.saldo ?? 0) > 0 && (
                              <Botao tamanho="p" variante="fantasma" icone={<Banknote aria-hidden="true" />} aria-label={`Pagar ${i.descricao}`} onClick={() => setPagar({ ...contaDaGaveta!, pessoa: i.id })}>Pagar</Botao>
                            )}
                          </dd>
                        </Fragment>
                      ))}
                    </dl>
                    {lancar && d.status !== 'cancelada' && d.categoria_codigo === 'folha' && d.itens!.some((i) => i.funcionario_id) && <Adiantamentos d={d} />}
                    {/* 19/12: conferências com o cadastro de Funcionários (antes numa tela separada em Funcionários). Só apontam. */}
                    {d.status !== 'cancelada' && d.categoria_codigo === 'folha' && configurar && d.competencia && (
                      <details class="pilha pilha--p"><summary>Salário cadastrado × folha</summary><ConferenciaSalarios mesInicial={d.competencia} /></details>
                    )}
                    {d.status !== 'cancelada' && d.categoria_codigo === 'passagens' && lancar && d.competencia && (
                      <details class="pilha pilha--p"><summary>Passagens da semana × ponto</summary><ConferenciaPassagens semanaInicial={d.competencia} /></details>
                    )}
                  </section>
                )}

                {d.rateio.length > 0 && (
                  <section class="pilha pilha--p">
                    <h3 class="secao-titulo">Dividida por categoria</h3>
                    <p class="fraco">{d.compra_id
                      ? 'Compra com insumos e outros itens: a mesma despesa é dividida. A parte de insumos segue a conferência da compra no Estoque; as outras categorias mudam em Ajustar itens.'
                      : 'Uma despesa e um pagamento, divididos pelos itens. Para mudar, use Ajustar itens.'}</p>
                    <dl class="definicoes">
                      {d.rateio.map((x) => (
                        <Fragment key={x.categoria}>
                          <dt>{nome(x.categoria)}</dt>
                          <dd class="num">{moeda(x.valor)}</dd>
                        </Fragment>
                      ))}
                    </dl>
                  </section>
                )}

                <section class="pilha pilha--p">
                  <div class="linha linha--entre">
                    <h3 class="secao-titulo">{d.parcelas.length > 1 ? `Parcelas (${d.parcelas.length})` : 'Pagamento'}</h3>
                    {lancar && podeParcelar(d) && <Botao tamanho="p" variante="fantasma" icone={<CalendarRange aria-hidden="true" />} onClick={() => setEditando('parcelar')}>Parcelar compra</Botao>}
                  </div>
                  {d.parcelas.map((p) => (
                    <div key={p.id} class="fin-parcela">
                      <div class="linha linha--entre">
                        <span>
                          {d.parcelas.length > 1 && <span class="forte">{p.numero}ª · </span>}
                          vence {dataCurta(p.vencimento, { ano: true })}
                        </span>
                        <span class="num forte">{moeda(p.valor)}</span>
                      </div>
                      <div class="linha linha--entre fraco">
                        <span>{p.situacao === 'paga' ? 'Paga' : p.situacao === 'cancelada' ? 'Cancelada' : num(p.valor_pago) ? `Pago ${moeda(p.valor_pago)} · falta ${moeda(p.saldo)}` : 'Em aberto'}</span>
                        {lancar && p.situacao === 'aberta' && d.status !== 'cancelada' && (
                          <Botao tamanho="p" icone={<Banknote aria-hidden="true" />} onClick={() => setPagar(contaDaGaveta && contaDaGaveta.parcela_id === p.id ? contaDaGaveta : { parcela_id: p.id, descricao: d.descricao, fornecedor: d.fornecedor?.nome, vencimento: p.vencimento, valor: p.valor, valor_pago: p.valor_pago, saldo: p.saldo, valor_a_confirmar: d.valor_a_confirmar && !(d.itens?.length) })}>
                            Pagar
                          </Botao>
                        )}
                      </div>
                      {lancar && podeQuitar(d, p) && (
                        <div class="linha" style={{ justifyContent: 'flex-end' }}>
                          <Botao tamanho="p" variante="fantasma" icone={<Check aria-hidden="true" />} onClick={() => setEditando({ quitar: p.id })}>{p.situacao === 'aberta' ? 'Não falta mais nada' : 'Corrigir valor da conta'}</Botao>
                        </div>
                      )}
                      {p.pagamentos.map((pg) => (
                        <div key={pg.id} class="linha linha--entre fin-pagamento">
                          <span>
                            {pg.item_id && <span class="forte">{d.itens?.find((i) => i.id === pg.item_id)?.descricao ?? 'Pessoa'} · </span>}
                            {pg.estornado_em ? <s>{moeda(pg.valor)}</s> : <span class="num">{moeda(pg.valor)}</span>} em {dataCurta(pg.pago_em)} · {FORMAS.find((f) => f.valor === pg.forma)?.rotulo ?? pg.forma}
                            {pg.arquivo_id && <span class="fraco"> · com comprovante</span>}
                            {Number(pg.encargos ?? 0) > 0 && <span class="fraco"> · {moeda(Number(pg.valor) - Number(pg.encargos))} da conta + <span class="num">{moeda(pg.encargos!)}</span> de juros/encargos</span>}
                            <span class="fraco"> · {ORIGEM[pg.origem] ?? pg.origem}{pg.conciliacao === 'automatica' ? ' (conciliado automaticamente)' : ''}</span>
                            {pg.estornado_em && <span class="fraco"> · estornado: {pg.estorno_motivo}</span>}
                            {!pg.estornado_em && extrato.dados?.[pg.id] && <span class="fraco"> · {textoExtrato(extrato.dados[pg.id])}</span>}
                            {!pg.estornado_em && <PagadorDoPagamento pagamentoId={pg.id} titulo={`${moeda(pg.valor)} em ${dataCurta(pg.pago_em)}`} />}
                          </span>
                          {lancar && !pg.estornado_em && (
                            <Botao tamanho="p" variante="fantasma" icone={<Undo2 aria-hidden="true" />} onClick={() => confirmar({ titulo: `Estornar o pagamento de ${moeda(pg.valor)}?`, texto: 'A conta volta a ficar em aberto. Se o pagamento foi conciliado com o extrato, desfaça a conciliação antes.', confirmar: 'Estornar', perigo: true, motivo: { rotulo: 'Motivo do estorno' }, acao: async (m) => { await financeiro.estornarPagamento(pg.id, m); atualizarFinanceiro(); }, sucesso: 'Pagamento estornado.' })}>
                              Estornar
                            </Botao>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </section>

                <Quitacoes d={d} lancar={lancar && d.status !== 'cancelada'} confirmar={confirmar} />

                <RessarcimentosDaDespesa d={d} confirmar={confirmar} />

                <Anexos despesaId={d.id} arquivoId={d.arquivo_id} />

                {(d.historico?.length ?? 0) > 0 && (
                  <section class="pilha pilha--p">
                    <h3 class="secao-titulo">Histórico</h3>
                    <ul class="lista fraco">
                      {d.historico!.map((h, i) => (
                        <li key={i} style={{ padding: '6px 0' }}>{dataHora(h.em)} · {h.acao.replace(/_/g, ' ')}{h.ator ? ` · ${h.ator}` : ''}{motivoDo(h.dados) ? <span> — “{motivoDo(h.dados)}”</span> : null}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )
          }
        </Dados>
      </Gaveta>
      <Pagar conta={pagar} aoFechar={() => setPagar(null)} />
    </>
  );
}

/** Compra que entrou como paga de uma vez (ex.: cartão em 6x) e pode virar parcelas: uma parcela só, paga inteira ou em
 * aberto, sem compra do Estoque nem conta fixa. A palavra final é do backend (conciliação, mês fechado, histórico). */
function podeParcelar(d: DespesaSaida): boolean {
  if (d.status === 'cancelada' || d.compra_id || d.recorrencia_id) return false;
  const vivas = d.parcelas.filter((p) => p.situacao !== 'cancelada');
  if (vivas.length !== 1) return false;
  const pagos = vivas[0].pagamentos.filter((pg) => !pg.estornado_em);
  if (pagos.length === 0) return true;
  // Paga de uma vez: só oferece quando parece compra parcelada (cartão ou "6x" na descrição), sem poluir o Pix do dia.
  return pagos.length === 1 && Number(pagos[0].valor) === Number(vivas[0].valor) && (pagos[0].forma === 'cartao' || /\d\s*x\b/i.test(d.descricao));
}

/** Divide em n parcelas (centavos na última) ou usa o valor de cada parcela informado (o total passa a ser n × valor). */
function dividir(total: number, n: number, cada: number | null): number[] {
  if (cada) return Array.from({ length: n }, () => cada);
  const cota = Math.floor((total / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => (i < n - 1 ? cota : Math.round((total - cota * (n - 1)) * 100) / 100));
}

/** Parcelar compra (17/11): o pagamento único é estornado (fica no histórico) e só as parcelas marcadas como pagas
 * saem, cada uma na data da linha. Continua a MESMA despesa; as outras parcelas vão para Contas a pagar. A descrição
 * "6x de 348,24" (como a Júlia recebe) já preenche o número e o valor de cada parcela. */
function Parcelar({ d, aoTerminar }: { d: DespesaSaida; aoTerminar: () => void }) {
  const viva = d.parcelas.find((p) => p.situacao !== 'cancelada')!;
  const pago = viva.pagamentos.find((pg) => !pg.estornado_em) ?? null;
  const n0 = Number(/(\d{1,2})\s*x/i.exec(d.descricao)?.[1] ?? 0);
  const [n, setN] = useState(n0 >= 2 && n0 <= 24 ? n0 : 2);
  const [cada, setCada] = useState(/\dx\s*de\s*(?:R\$\s*)?(\d[\d.]*,\d{2})/i.exec(d.descricao)?.[1] ?? '');
  const [primeiro, setPrimeiro] = useState(pago ? mesmoDia(pago.pago_em, 1) : hojeISO());
  const [datas, setDatas] = useState<Record<number, string>>({});
  const [pagas, setPagas] = useState<Record<number, boolean>>({});
  const [motivo, setMotivo] = useState(n0 >= 2 && n0 <= 24 ? `Compra no cartão em ${n0}x` : 'Compra parcelada no cartão');
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  const valorCada = cada ? Number(paraDecimal(cada) ?? 0) : null;
  const valores = dividir(Number(d.valor), n, valorCada);
  const linhas = valores.map((v, i) => ({ valor: v, vencimento: datas[i] ?? mesmoDia(primeiro, i), paga: !!pagas[i] }));
  const total = Math.round(valores.reduce((s, v) => s + v, 0) * 100) / 100;
  const diferenca = Math.round((total - Number(d.valor)) * 100) / 100;
  const saida = linhas.filter((l) => l.paga).reduce((s, l) => s + l.valor, 0);
  const nPagas = linhas.filter((l) => l.paga).length;
  const hoje = hojeISO();

  async function salvar(e: Event) {
    e.preventDefault();
    if (valorCada !== null && !(valorCada > 0)) return setErro(new ErroApi('validacao', 'Informe o valor de cada parcela.', 0, null, { valor: 'Valor inválido.' }));
    if (motivo.trim().length < 5) return setErro(new ErroApi('validacao', 'Explique o motivo.', 0, null, { motivo: 'Pelo menos 5 caracteres.' }));
    if (linhas.some((l) => l.paga && l.vencimento > hoje)) return setErro(new ErroApi('validacao', 'Parcela marcada como paga com data futura: use a data em que foi paga.', 0, null, {}));
    setEnviando(true);
    setErro(null);
    try {
      await financeiro.parcelarDespesa(d.id, { versao: d.versao, motivo: motivo.trim(), parcelas: linhas.map((l) => ({ vencimento: l.vencimento, valor: l.valor.toFixed(2), pago_em: l.paga ? l.vencimento : null })) });
      atualizarFinanceiro();
      avisar(`Compra parcelada em ${n}x.${nPagas ? ` ${nPagas === 1 ? '1 parcela paga' : `${nPagas} parcelas pagas`};` : ''} As parcelas em aberto estão em Contas a pagar.`, 'ok');
      aoTerminar();
    } catch (err) {
      const x = err instanceof ErroApi ? err : new ErroApi('servidor', 'Não foi possível parcelar.');
      if (x.tipo === 'conflito') atualizarFinanceiro();
      setErro(x);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form class="pilha" onSubmit={salvar} noValidate>
      <h3 class="secao-titulo">Parcelar compra</h3>
      <p class="fraco">
        {pago ? `O pagamento único de ${moeda(pago.valor)} em ${dataCurta(pago.pago_em)} é estornado (fica no histórico). ` : ''}
        Marque as parcelas já pagas: cada uma sai na data da linha. As outras vão para Contas a pagar. Continua a mesma despesa, com a mesma competência{pago ? ' e o mesmo pagador' : ''}.
      </p>
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro.message}</Aviso>}
      <div class="grade-campos">
        <Campo rotulo="Parcelas">
          {(id) => <input id={id} type="number" min={2} max={24} class="entrada num" value={n} onInput={(e) => setN(Math.min(24, Math.max(2, Number(e.currentTarget.value) || 2)))} />}
        </Campo>
        <Campo rotulo="Valor de cada parcela" opcional erro={erro?.campos.valor} ajuda={cada ? undefined : `Vazio: divide ${moeda(d.valor)}.`}>
          {(id, dsc) => <EntradaMoeda id={id} descr={dsc} valor={cada} aoMudar={setCada} invalido={!!erro?.campos.valor} />}
        </Campo>
        <Campo rotulo="1º vencimento" class="inteiro">
          {(id) => <input id={id} type="date" class="entrada" value={primeiro} onChange={(e) => { setPrimeiro(e.currentTarget.value); setDatas({}); }} />}
        </Campo>
      </div>
      <ul class="lista fin-parcelas" aria-label="Plano das parcelas">
        {linhas.map((l, i) => (
          <li key={i} class="linha linha--entre" style={{ gap: '8px', flexWrap: 'wrap' }}>
            <span class="linha" style={{ gap: '8px' }}>
              <span class="forte">{i + 1}ª</span>
              <input type="date" class="entrada entrada--data" aria-label={`Data da ${i + 1}ª parcela`} value={l.vencimento} onChange={(e) => { const v = e.currentTarget.value; setDatas((x) => ({ ...x, [i]: v })); }} />
            </span>
            <span class="linha" style={{ gap: '10px' }}>
              <span class="num">{moeda(l.valor.toFixed(2))}</span>
              <label class="linha" style={{ gap: '6px' }}><input type="checkbox" checked={l.paga} onChange={(e) => { const v = e.currentTarget.checked; setPagas((x) => ({ ...x, [i]: v })); }} /> já paga</label>
            </span>
          </li>
        ))}
      </ul>
      <p class="fraco">
        Total {moeda(total.toFixed(2))}{diferenca !== 0 ? ` · ${moeda(Math.abs(diferenca).toFixed(2))} ${diferenca > 0 ? 'a mais' : 'a menos'} que o lançado (juros do cartão: o valor da despesa muda e fica no histórico)` : ''}.
        {nPagas ? ` Saída registrada agora: ${moeda(saida.toFixed(2))}.` : ' Nenhuma saída até pagar a 1ª parcela.'}
      </p>
      <Campo rotulo="Motivo" erro={erro?.campos.motivo}>
        {(id) => <input id={id} class="entrada" maxLength={300} value={motivo} onInput={(e) => setMotivo(e.currentTarget.value)} />}
      </Campo>
      <div class="linha" style={{ justifyContent: 'flex-end' }}>
        <Botao onClick={aoTerminar} disabled={enviando}>Voltar</Botao>
        <Botao variante="primario" type="submit" carregando={enviando}>Parcelar em {n}x</Botao>
      </div>
    </form>
  );
}

/** Correção auditada: só os campos mudados vão ao backend, com a versão lida e o motivo. */
/** 19/12 (revisão): o que explica um total menor que o já pago. Só os que devolvem dinheiro viram ressarcimento. */
type TipoDiferenca = 'digitacao' | 'pagamento_errado' | 'pagou_a_mais' | 'pessoal' | 'desconto';
const DIFERENCA: Record<TipoDiferenca, { rotulo: string; efeito: string; ressarce: boolean; quem?: 'fornecedor' | 'pessoa' }> = {
  digitacao: { rotulo: 'Erro de digitação: o pagamento também foi lançado com o valor errado', efeito: 'Erro de digitação não é ressarcimento: corrija o pagamento (estorne o lançamento errado e registre o valor do comprovante).', ressarce: false },
  pagamento_errado: { rotulo: 'O pagamento foi registrado com valor diferente do comprovante/extrato', efeito: 'Pagamento lançado errado não é ressarcimento: estorne o lançamento e registre o valor que saiu de verdade.', ressarce: false },
  pagou_a_mais: { rotulo: 'Pagamos a mais de verdade: o fornecedor deve devolver ou deixar crédito', efeito: 'Pagamento a mais ao fornecedor.', ressarce: true, quem: 'fornecedor' },
  pessoal: { rotulo: 'Parte foi compra pessoal: a pessoa vai ressarcir a empresa', efeito: 'Compra pessoal no mesmo pagamento.', ressarce: true, quem: 'pessoa' },
  desconto: { rotulo: 'Desconto, devolução ou estorno do fornecedor depois do pagamento', efeito: 'Desconto/devolução/estorno do fornecedor.', ressarce: true, quem: 'fornecedor' },
};

function Correcao({ d, aoTerminar }: { d: DespesaSaida; aoTerminar: () => void }) {
  const cats = useCategorias();
  const nome = useNomeCategoria();
  const [descricao, setDescricao] = useState(d.descricao);
  const [fornecedor, setFornecedor] = useState<FornecedorEscolhido | null>(d.fornecedor ? { id: d.fornecedor.id, nome: d.fornecedor.nome } : null);
  const [observacoes, setObservacoes] = useState(d.observacoes ?? '');
  const [valor, setValor] = useState(brl(d.valor));
  const [competencia, setCompetencia] = useState(d.competencia ?? '');
  const [categoria, setCategoria] = useState(d.categoria_codigo);
  const [motivo, setMotivo] = useState('');
  const [confirmo, setConfirmo] = useState(false);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [enviando, setEnviando] = useState(false);
  // 0079/19/12: a pessoa (funcionário) também se corrige aqui, com a despesa já paga.
  const [funcionario, setFuncionario] = useState(d.funcionario_id ?? '');
  const [finalidade, setFinalidade] = useState<FinalidadePessoal | ''>(d.finalidade_pessoal ?? '');
  // 19/12 (revisado): total menor que o já pago NÃO vira ressarcimento sozinho. A pessoa diz o que aconteceu; só
  // pagamento a mais, compra pessoal ou desconto/devolução viram "a receber" — com quem devolve, justificativa e um
  // segundo aceite. Erro de digitação ou pagamento lançado errado se corrigem pelo pagamento (estorno + valor certo).
  const [tipoDiferenca, setTipoDiferenca] = useState<TipoDiferenca | ''>('');
  const [quemDevolve, setQuemDevolve] = useState('');
  const [aceitoReceber, setAceitoReceber] = useState(false);
  const detalhada = (d.itens?.length ?? 0) > 0;
  // 19/12/2026: com pagamento, mudar o valor é correção financeira — antes este formulário não mandava a confirmação e o
  // backend recusava ("confirme a correção financeira") sem dar como confirmar. Mostra o efeito e pede a confirmação.
  const emCentavos = (x?: string | number | null) => Math.round(Number(x ?? 0) * 100);
  const pago = d.valor_pago !== undefined ? emCentavos(d.valor_pago) : d.parcelas.reduce((s, p) => s + emCentavos(p.valor_pago), 0);
  const novo = emCentavos(paraDecimal(valor) ?? d.valor);
  const anterior = emCentavos(d.valor);
  const financeira = pago > 0 && novo !== anterior;
  const menorQuePago = financeira && novo < pago && !detalhada ? pago - novo : 0;
  const tipo = tipoDiferenca ? DIFERENCA[tipoDiferenca] : null;
  // Só vira ressarcimento quando a pessoa escolheu um tipo que devolve dinheiro.
  const excesso = menorQuePago && tipo?.ressarce ? menorQuePago : 0;
  const mudouPessoa = (funcionario || null) !== (d.funcionario_id ?? null) || (finalidade || null) !== (d.finalidade_pessoal ?? null);

  async function salvar(e: Event) {
    e.preventDefault();
    const v = paraDecimal(valor);
    if (!v || Number(v) <= 0) return setErro(new ErroApi('validacao', 'Informe um valor válido.', 0, null, { valor: 'Valor inválido.' }));
    if (financeira && novo < pago && detalhada) return setErro(new ErroApi('validacao', 'Despesa detalhada: mude pelos itens (Ajustar itens).', 0, null, { valor: 'Menor que o já pago.' }));
    if (menorQuePago && !tipo) return setErro(new ErroApi('validacao', 'Diga o que aconteceu com a diferença.', 0, null, { tipo: 'Escolha uma opção.' }));
    if (menorQuePago && tipo && !tipo.ressarce) return setErro(new ErroApi('validacao', 'Corrija primeiro o pagamento: em Pagamentos, estorne o lançamento errado e registre o valor do comprovante. Depois ajuste o valor aqui.', 0, null, {}));
    if (excesso && quemDevolve.trim().length < 2) return setErro(new ErroApi('validacao', 'Diga quem devolve a diferença.', 0, null, { quem: 'Informe quem devolve.' }));
    if (excesso && motivo.trim().length < 10) return setErro(new ErroApi('validacao', 'Justifique o ressarcimento (pelo menos 10 caracteres).', 0, null, { motivo: 'Justifique: o que foi devolvido ou é pessoal.' }));
    if (excesso && !aceitoReceber) return setErro(new ErroApi('validacao', `Confirme que ${moeda(deCentavos(excesso))} serão devolvidos por ${quemDevolve.trim()}.`, 0, null, {}));
    const c: { versao: number; motivo: string; descricao?: string; valor?: string; competencia?: string; categoria?: string; observacoes?: string; confirmar?: boolean; fornecedor_id?: string } = { versao: d.versao, motivo: motivo.trim() };
    if (descricao.trim() !== d.descricao) c.descricao = descricao.trim();
    if (observacoes.trim() !== (d.observacoes ?? '')) c.observacoes = observacoes.trim();
    // Excesso: a despesa fica no que saiu da conta (o pago); a diferença vai para o ressarcimento abaixo.
    if (excesso) { if (pago !== anterior) c.valor = deCentavos(pago); } else if (Number(v) !== Number(d.valor)) c.valor = v;
    if (competencia && competencia !== d.competencia) c.competencia = competencia;
    if (categoria !== d.categoria_codigo) c.categoria = categoria;
    const fornecedorNovo = fornecedor && 'novo' in fornecedor ? fornecedor.novo : null;
    if (fornecedor && 'id' in fornecedor && fornecedor.id !== d.fornecedor?.id) c.fornecedor_id = fornecedor.id;
    const corrigir = Object.keys(c).length > 2 || !!fornecedorNovo;
    if (!corrigir && !mudouPessoa && !excesso) return aoTerminar();
    // Só trocar a pessoa não pede motivo (fica na auditoria do vínculo); o resto, sim.
    if ((corrigir || excesso) && motivo.trim().length < 5) return setErro(new ErroApi('validacao', 'Explique o motivo da correção.', 0, null, { motivo: 'Pelo menos 5 caracteres.' }));
    if (financeira && !confirmo) return setErro(new ErroApi('validacao', 'Marque a confirmação da correção financeira.', 0, null, {}));
    if (financeira && c.valor !== undefined) c.confirmar = true;
    setEnviando(true);
    setErro(null);
    try {
      if (fornecedorNovo) {
        c.fornecedor_id = (await financeiro.criarFornecedor({ nome: fornecedorNovo })).id;
        setFornecedor({ id: c.fornecedor_id, nome: fornecedorNovo });      // se a correção falhar, tentar de novo não cadastra outra vez
      }
      if (corrigir) await financeiro.corrigirDespesa(d.id, c);
      if (mudouPessoa) await financeiro.vincularFuncionario(d.id, funcionario || null, funcionario ? (finalidade || null) : null);
      if (excesso) {
        await financeiro.registrarRessarcimento(d.id, {
          valor: deCentavos(excesso), origem: quemDevolve.trim(),
          observacao: `${tipo!.rotulo}. Gasto da empresa ${moeda(deCentavos(novo))}; saiu da conta ${moeda(deCentavos(pago))}. Justificativa: ${motivo.trim()}`.slice(0, 500),
        });
      }
      atualizarFinanceiro();
      avisar(excesso ? `Despesa corrigida: ${moeda(deCentavos(excesso))} a receber de ${quemDevolve.trim()}.` : 'Despesa corrigida.', 'ok');
      aoTerminar();
    } catch (err) {
      const x = err instanceof ErroApi ? err : new ErroApi('servidor', 'Não foi possível corrigir.');
      if (x.codigo === 'despesa_com_rateio') x.message = 'Esta despesa é dividida pelos itens da compra: a categoria só muda corrigindo os itens no Estoque.';
      if (x.tipo === 'conflito') atualizarFinanceiro();
      setErro(x);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form class="pilha" onSubmit={salvar} noValidate>
      <h3 class="secao-titulo">Corrigir despesa</h3>
      <p class="fraco">A correção fica registrada com o antes, o depois e o seu motivo.</p>
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro.message}</Aviso>}
      <div class="grade-campos">
        <Campo rotulo="Descrição" class="inteiro" erro={erro?.campos.descricao}>
          {(id) => <input id={id} class="entrada" maxLength={300} value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} />}
        </Campo>
        <Campo rotulo="Valor" erro={erro?.campos.valor} ajuda={detalhada ? 'Soma do detalhamento: mude pelos itens (Ajustar itens).' : undefined}>
          {(id, dsc) => (detalhada
            ? <input id={id} class="entrada num" aria-describedby={dsc} readOnly value={valor} />
            : <EntradaMoeda id={id} descr={dsc} valor={valor} aoMudar={setValor} invalido={!!erro?.campos.valor} />)}
        </Campo>
        <Campo rotulo="Competência" ajuda="Mês a que a despesa pertence.">
          {(id, dsc) => <input id={id} type="date" class="entrada" aria-describedby={dsc} value={competencia} onChange={(e) => setCompetencia(e.currentTarget.value)} />}
        </Campo>
        <Campo rotulo="Categoria" class="inteiro">
          {(id) => (
            <select id={id} class="selecao" value={categoria} onChange={(e) => setCategoria(e.currentTarget.value)}>
              {categoria === 'a_classificar' && <option value="a_classificar">Sem categoria</option>}
              <OpcoesCategoria cats={cats.dados ?? []} atual={{ codigo: d.categoria_codigo, nome: nome(d.categoria_codigo) }} />
            </select>
          )}
        </Campo>
        <div class="inteiro">
          <CampoFuncionario categoria={categoria} funcionario={funcionario} finalidade={finalidade} aoMudar={(f, fin) => { setFuncionario(f); setFinalidade(fin); }} />
        </div>
        {!d.compra_id && (
          <Campo rotulo="Fornecedor" opcional class="inteiro">
            {(id, dsc) => <EscolherFornecedor id={id} descr={dsc} valor={fornecedor} aoEscolher={(f) => setFornecedor(f ?? (d.fornecedor ? { id: d.fornecedor.id, nome: d.fornecedor.nome } : null))} />}
          </Campo>
        )}
        <Campo rotulo="Observações" opcional class="inteiro" ajuda="Informações adicionais. Não muda a descrição nem o valor.">
          {(id, dsc) => <textarea id={id} class="area" rows={3} maxLength={1000} aria-describedby={dsc} value={observacoes} onInput={(e) => setObservacoes(e.currentTarget.value)} />}
        </Campo>
        <Campo rotulo="Motivo da correção" class="inteiro" erro={erro?.campos.motivo}>
          {(id) => <textarea id={id} class="area" maxLength={300} value={motivo} onInput={(e) => setMotivo(e.currentTarget.value)} placeholder="Ex.: valor digitado errado; a nota diz R$ 120,00" />}
        </Campo>
      </div>
      {financeira && (
        <div class="pilha pilha--p" aria-label="Correção financeira">
          <div class="fin-valores">
            <div><span>Valor anterior</span><strong class="num">{moeda(deCentavos(anterior))}</strong></div>
            <div><span>Novo valor</span><strong class="num">{moeda(deCentavos(novo))}</strong></div>
            <div><span>Diferença</span><strong class="num">{novo > anterior ? '+' : '−'}{moeda(deCentavos(Math.abs(novo - anterior)))}</strong></div>
            <div><span>Já pago</span><strong class="num">{moeda(deCentavos(pago))}</strong></div>
          </div>
          <Aviso tom="atencao" icone={<Info aria-hidden="true" />}>
            {novo < pago
              ? (detalhada
                ? 'Menor que o já pago: numa despesa detalhada, mude pelos itens.'
                : !tipo
                  ? `Menor que o já pago (${moeda(deCentavos(pago))}): diga abaixo o que aconteceu com os ${moeda(deCentavos(pago - novo))}. Nada vira ressarcimento sem a sua escolha.`
                  : !tipo.ressarce
                    ? `${tipo.efeito} O pagamento de ${moeda(deCentavos(pago))}, o comprovante e o extrato continuam como estão até você corrigir o pagamento.`
                    : `O que saiu da conta (${moeda(deCentavos(pago))}) continua registrado como pago. ${tipo.efeito} A diferença de ${moeda(deCentavos(pago - novo))} fica como ressarcimento a receber: o custo da empresa passa a ser ${moeda(deCentavos(novo))}, e o caixa só muda quando o dinheiro voltar (Ressarcimento → Recebido).`)
              : novo === pago
                ? 'Os pagamentos e comprovantes não mudam; a despesa fica quitada com o que já foi pago.'
                : `Os pagamentos e comprovantes não mudam; ${moeda(deCentavos(novo - pago))} ficam em aberto em Contas a pagar.`}
            {' '}Fica no histórico com o antes, o depois e o motivo.
          </Aviso>
          <label class="marcar">
            <input type="checkbox" checked={confirmo} disabled={novo < pago && detalhada} onChange={(e) => setConfirmo(e.currentTarget.checked)} />
            <span>Confirmo a correção financeira</span>
          </label>
          {menorQuePago > 0 && (
            <fieldset class="pilha pilha--p" aria-label="O que aconteceu com a diferença">
              <legend class="forte">O que aconteceu com os {moeda(deCentavos(menorQuePago))}?</legend>
              {erro?.campos.tipo && <span class="campo__erro">{erro.campos.tipo}</span>}
              {(Object.keys(DIFERENCA) as TipoDiferenca[]).map((k) => (
                <label class="marcar" key={k}>
                  <input type="radio" name="tipo-diferenca" value={k} checked={tipoDiferenca === k} onChange={() => {
                    setTipoDiferenca(k); setAceitoReceber(false);
                    if (DIFERENCA[k].quem === 'fornecedor' && !quemDevolve && d.fornecedor?.nome) setQuemDevolve(d.fornecedor.nome);
                  }} />
                  <span>{DIFERENCA[k].rotulo}</span>
                </label>
              ))}
            </fieldset>
          )}
          {excesso > 0 && (
            <>
              <Campo rotulo="Quem devolve a diferença" erro={erro?.campos.quem} ajuda={tipo?.quem === 'fornecedor' ? 'O fornecedor (crédito, devolução ou estorno). Fica em Ressarcimento como a receber.' : 'Quem fez a compra pessoal. Fica em Ressarcimento como a receber.'}>
                {(id, dsc) => <input id={id} class="entrada" maxLength={120} aria-describedby={dsc} value={quemDevolve} onInput={(e) => setQuemDevolve(e.currentTarget.value)} />}
              </Campo>
              <label class="marcar">
                <input type="checkbox" checked={aceitoReceber} onChange={(e) => setAceitoReceber(e.currentTarget.checked)} />
                <span>Confirmo o ressarcimento a receber de {moeda(deCentavos(excesso))}{quemDevolve.trim() ? ` de ${quemDevolve.trim()}` : ''}</span>
              </label>
            </>
          )}
        </div>
      )}
      <div class="linha" style={{ justifyContent: 'flex-end' }}>
        <Botao onClick={aoTerminar} disabled={enviando}>Voltar</Botao>
        <Botao variante="primario" type="submit" carregando={enviando}>Salvar correção</Botao>
      </div>
    </form>
  );
}

/** Despesa recorrente ou detalhada: mostra previsto × confirmado × pago × saldo (backend 0049; o antigo não manda). */
function comValores(d: DespesaSaida): boolean {
  return d.valor_pago !== undefined && d.saldo !== undefined && (!!d.recorrencia_id || (d.itens?.length ?? 0) > 0 || d.valor_a_confirmar);
}

/** Ajuste da competência (06/12): editar valores, incluir/remover itens, acréscimos e descontos com o motivo. O total e a
 * parcela acompanham a soma; o previsto (e a conta recorrente) não mudam, salvo "Esta e as próximas". Pode confirmar o
 * valor real junto. Com pagamento, mudar o total é correção financeira (motivo + confirmação). */
function AjustarItens({ d, aoTerminar }: { d: DespesaSaida; aoTerminar: () => void }) {
  const [itens, setItens] = useState<ItemForm[]>(() => paraForm(d.itens));
  // 19/12: funcionário de cada item (folha/passagens) escolhido aqui; não muda valor nem pagamento.
  const pessoasItens = usePessoasDosItens(d.categoria_codigo, itens);
  const [confirmarValor, setConfirmarValor] = useState(!!d.valor_confirmado_em);
  const [proximas, setProximas] = useState<'esta' | 'proximas'>('esta');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const total = totalItens(itens);
  const emCentavos = (v?: string | null) => Math.round(Number(v ?? 0) * 100);
  const atual = emCentavos(d.valor);
  const pago = emCentavos(d.valor_pago);
  const sensivel = pago > 0 && total !== atual;
  const previsto = d.valor_previsto ? emCentavos(d.valor_previsto) : null;

  async function salvar(e: Event) {
    e.preventDefault();
    const api = paraApi(itens);
    if (api.erro) return setErro(api.erro);
    if (itens.length === 0) return setErro('Mantenha pelo menos um item. Para tirar o detalhamento, use Editar na lista de Contas a pagar.');
    if (total <= 0) return setErro('O total do detalhamento precisa ser maior que zero.');
    if (total < pago) return setErro(`O novo total não pode ser menor que o já pago (${moeda(deCentavos(pago))}).`);
    if (sensivel && motivo.trim().length < 5) return setErro('Conta com pagamento: explique o motivo da mudança do total (5 caracteres ou mais).');
    const c: DespesaCorrecao = { versao: d.versao };
    if (JSON.stringify(api.itens) !== JSON.stringify(paraApi(paraForm(d.itens)).itens)) c.itens = api.itens;
    if (confirmarValor && (!d.valor_confirmado_em || c.itens)) c.confirmar_valor = true;
    if (sensivel) { c.confirmar = true; c.motivo = motivo.trim(); }
    if (d.recorrencia_id && proximas === 'proximas' && c.itens) c.aplicar_proximas = true;
    if (Object.keys(c).length === 1) return aoTerminar();
    setEnviando(true);
    setErro(null);
    try {
      await financeiro.corrigirDespesa(d.id, c);
      atualizarFinanceiro();
      avisar(c.confirmar_valor ? 'Detalhamento salvo e valor confirmado.' : 'Detalhamento salvo.', 'ok');
      aoTerminar();
    } catch (err) {
      const x = err instanceof ErroApi ? err : new ErroApi('servidor', 'Não foi possível salvar.');
      if (x.tipo === 'conflito') atualizarFinanceiro();
      setErro(x.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form class="pilha" onSubmit={salvar} noValidate aria-label="Ajustar itens">
      <h3 class="secao-titulo">Ajustar itens desta competência</h3>
      <p class="fraco">Mude valores, inclua ou remova itens e lance acréscimos e descontos com o motivo. O total e a conta a pagar acompanham a soma; o que já foi pago não muda.</p>
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
      <EditorItens itens={itens} aoMudar={setItens} pessoas={pessoasItens} principal={d.categoria_codigo} />
      <div class="fin-valores">
        {previsto !== null && <div><span>Previsto</span><strong class="num">{moeda(deCentavos(previsto))}</strong></div>}
        <div><span>Novo total</span><strong class="num">{moeda(deCentavos(total))}</strong>{previsto !== null && total !== previsto && <small>{total > previsto ? '+' : '−'}{moeda(deCentavos(Math.abs(total - previsto)))}</small>}</div>
        <div><span>Pago</span><strong class="num">{moeda(deCentavos(pago))}</strong></div>
        <div><span>Saldo</span><strong class="num">{moeda(deCentavos(Math.max(total - pago, 0)))}</strong></div>
      </div>
      <label class="marcar">
        <input type="checkbox" checked={confirmarValor} onChange={(e) => setConfirmarValor(e.currentTarget.checked)} />
        <span>Confirmar {moeda(deCentavos(total))} como o valor real desta competência</span>
      </label>
      {d.recorrencia_id && (
        <Segmentado<'esta' | 'proximas'> rotulo="Aplicar a mudança" valor={proximas} aoMudar={setProximas} opcoes={[{ valor: 'esta', rotulo: 'Somente esta competência' }, { valor: 'proximas', rotulo: 'Esta e as próximas' }]} />
      )}
      {d.recorrencia_id && proximas === 'proximas' && <p class="fraco" style={{ margin: 0 }}>Os itens (sem acréscimos e descontos) viram a nova previsão da conta recorrente a partir do mês seguinte. Meses já ajustados ou confirmados ficam como estão.</p>}
      {sensivel && (
        <Campo rotulo="Motivo da correção">
          {(id) => <input id={id} class="entrada" maxLength={300} value={motivo} onInput={(e) => setMotivo(e.currentTarget.value)} placeholder="Ex.: folha fechada com as faltas do mês" />}
        </Campo>
      )}
      <div class="linha" style={{ justifyContent: 'flex-end' }}>
        <Botao onClick={aoTerminar} disabled={enviando}>Voltar</Botao>
        <Botao variante="primario" type="submit" carregando={enviando}>Salvar ajustes</Botao>
      </div>
    </form>
  );
}

/** Motivo registrado num evento do histórico (correção, cancelamento, mudança de unidade), quando houver. */
function motivoDo(dados: unknown): string | null {
  const m = dados && typeof dados === 'object' ? (dados as { motivo?: unknown }).motivo : null;
  return typeof m === 'string' && m.trim() ? m : null;
}

/** Despesa lançada na unidade errada (ex.: teste que entrou sem #teste) vai para a certa, com motivo e auditoria. */
function MudarUnidade({ d, aoTerminar }: { d: DespesaSaida; aoTerminar: (movida: boolean) => void }) {
  const { unidade: atual, unidades } = useUnidades();
  const outras = unidades.filter((u) => u.codigo !== atual?.codigo);
  const [unidade, setUnidade] = useState(outras[0]?.codigo ?? '');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [enviando, setEnviando] = useState(false);
  const RECUSA: Record<string, string> = {
    despesa_de_compra: 'Despesa de compra não muda de unidade: o estoque é da unidade. Cancele a compra no Estoque e lance de novo na unidade certa.',
    despesa_conciliada: 'Um pagamento desta despesa está conciliado com o extrato: desfaça a conciliação antes.',
    apuracao_fechada: 'O mês desta despesa já foi conferido ou fechado numa das duas unidades: reabra a apuração antes.',
  };

  async function salvar(e: Event) {
    e.preventDefault();
    if (!unidade) return setErro(new ErroApi('validacao', 'Escolha a unidade certa.', 0, null, { unidade: 'Escolha a unidade.' }));
    if (motivo.trim().length < 5) return setErro(new ErroApi('validacao', 'Explique o motivo.', 0, null, { motivo: 'Pelo menos 5 caracteres.' }));
    setEnviando(true);
    setErro(null);
    try {
      await financeiro.mudarUnidadeDespesa(d.id, { unidade, versao: d.versao, motivo: motivo.trim() });
      atualizarFinanceiro();
      avisar(`Despesa levada para ${unidades.find((u) => u.codigo === unidade)?.nome ?? unidade}.`, 'ok');
      aoTerminar(true);
    } catch (err) {
      const x = err instanceof ErroApi ? err : new ErroApi('servidor', 'Não foi possível mudar a unidade.');
      if (x.codigo && RECUSA[x.codigo]) x.message = RECUSA[x.codigo];
      if (x.tipo === 'conflito') atualizarFinanceiro();
      setErro(x);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form class="pilha" onSubmit={salvar} noValidate aria-label="Mudar unidade">
      <h3 class="secao-titulo">Mudar a despesa de unidade</h3>
      <p class="fraco">Para lançamento feito na unidade errada. A despesa, as parcelas e os documentos ligados a ela vão juntos; a mudança fica no histórico com o seu motivo.</p>
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro.message}</Aviso>}
      <Campo rotulo="Unidade certa" erro={erro?.campos.unidade}>
        {(id) => (
          <select id={id} class="selecao" value={unidade} onChange={(e) => setUnidade(e.currentTarget.value)}>
            {outras.map((u) => <option key={u.codigo} value={u.codigo}>{u.nome}</option>)}
          </select>
        )}
      </Campo>
      <Campo rotulo="Motivo" erro={erro?.campos.motivo}>
        {(id) => <textarea id={id} class="area" maxLength={300} value={motivo} onInput={(e) => setMotivo(e.currentTarget.value)} placeholder="Ex.: lançamento de teste enviado sem #teste" />}
      </Campo>
      <div class="linha" style={{ justifyContent: 'flex-end' }}>
        <Botao onClick={() => aoTerminar(false)} disabled={enviando}>Voltar</Botao>
        <Botao variante="primario" type="submit" carregando={enviando}>Mudar unidade</Botao>
      </div>
    </form>
  );
}

/** A quem pertence a despesa (Conjunto, Âmbar, Roll): não é quem pagou. Editável por quem lança (auditado). */
function ResponsavelDespesa({ d }: { d: DespesaSaida }) {
  const lancar = usePermissao('financeiro.lancar');
  const [salvando, setSalvando] = useState(false);
  const atual = d.responsavel ?? 'ambar';
  if (!lancar || d.status === 'cancelada') return <>{RESPONSAVEL[atual]}</>;
  async function mudar(v: Responsavel) {
    setSalvando(true);
    try {
      await financeiro.definirResponsavel(d.id, d.versao, v);
      atualizarFinanceiro();
    } catch (e) {
      avisarFalha(e);
    } finally {
      setSalvando(false);
    }
  }
  return (
    <select class="selecao selecao--auto" aria-label="Responsável pela despesa" value={atual} disabled={salvando} onChange={(e) => mudar(e.currentTarget.value as Responsavel)}>
      {RESPONSAVEIS_NOVOS.map((k) => <option key={k} value={k}>{RESPONSAVEL[k]}</option>)}
      {atual === 'compartilhada' && <option value="compartilhada">{RESPONSAVEL.compartilhada}</option>}
    </select>
  );
}

/** Conta que pagou, por pagamento (cada um corrige o seu). Sem pagador nenhum: escolher (financeiro.lancar, como nas
 *  Pendências). Já definido — conta ou empresa do histórico: só o Proprietário corrige, com motivo e histórico (FIN-14). */
function PagadorDoPagamento({ pagamentoId, titulo }: { pagamentoId: string; titulo?: string }) {
  const lancar = usePermissao('financeiro.lancar');
  const admin = usePermissao('financeiro.configurar');
  const info = useConsulta(`financeiro/pagador:${pagamentoId}`, () => financeiro.pagador(pagamentoId));
  const contas = useContasPagadoras();
  const [corrigindo, setCorrigindo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const x = info.dados;
  if (!x) return null;
  const definido = !!(x.conta || x.empresa_historica);
  async function escolher(conta: string) {
    if (!conta) return;
    setSalvando(true);
    try {
      await financeiro.definirPagador(pagamentoId, conta, x!.versao);
      atualizarFinanceiro();
    } catch (e) {
      avisarFalha(e);
    } finally {
      setSalvando(false);
    }
  }
  if (!definido && lancar && !admin) {
    return (
      <span class="bloco-linha">
        <select class="selecao selecao--auto" aria-label="Conta que pagou" disabled={salvando} value="" onChange={(e) => escolher(e.currentTarget.value)}>
          <option value="">Pagador não identificado — escolher</option>
          {(contas.dados?.itens ?? []).map((c) => <option key={c.id} value={c.id}>{rotuloConta(c)}</option>)}
        </select>
      </span>
    );
  }
  return (
    <span class="bloco-linha fraco">
      Pago por {definido ? rotuloPagador(x) : <span class="fin-falta">não identificado</span>}{x.metodo === 'automatico' ? ' (pelo comprovante)' : ''}
      {admin && <> · <button type="button" class="link" onClick={() => setCorrigindo(true)}>{definido ? 'corrigir' : 'escolher'}</button></>}
      {corrigindo && <CorrigirPagador pagamentoId={pagamentoId} titulo={titulo} aoFechar={() => setCorrigindo(false)} />}
    </span>
  );
}
