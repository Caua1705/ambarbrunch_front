// Gaveta de uma movimentação do extrato: a proposta do sistema (candidatos, evidências, alertas) e a decisão humana
// (vincular, registrar despesa ou receita, liquidar vendas, classificar). Rotas /conciliacao/movimentos/{id}*.
// Saída (21/12): "Já lançada" procura entre os pagamentos registrados quando nenhuma sugestão serve; registrar despesa nova
// avisa quando há uma parecida; aporte de sócio só para quem vê os aportes, com o aporte cadastrado ou uma explicação.
// Saída MAIOR que a conta a pagar (0042): a pessoa diz se a diferença é juros/multa/encargos — então a saída inteira
// paga a conta (valor original quitado + encargos no pagamento). Sem isso, só o valor da conta é usado e o resto da
// saída continua a conciliar. Nada é presumido.
import { useEffect, useState } from 'preact/hooks';
import { ChevronRight, CircleCheck, AlertTriangle, Undo2, Check, Copy, Split, Info } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { moeda, dataCurta, dataHora, paraDecimal, somarDias } from '../../lib/formato';
import { Gaveta, type PedidoConfirmacao } from '../../ui/camadas';
import { Botao, Campo, Aviso, Situacao, Etiqueta, Segmentado } from '../../ui/base';
import { EntradaMoeda } from '../../ui/entradas';
import { Dados, Esqueleto } from '../../ui/estados';
import type { MovimentoDetalhe, CandidatoConciliacao } from '../../lib/tipos/financeiro';
import { NIVEL, CLASSIFICACOES, ORIGEM, useCategorias, OpcoesCategoria, categoriaValida, atualizarFinanceiro, avisar, avisarFalha, usePermissao } from './comum';

/** Tipo do vínculo (tabela conciliacoes do backend). */
const TIPO_VINCULO: Record<string, string> = {
  pagamento: 'Pagamento',
  outra_receita: 'Outra receita',
  vendas: 'Repasse de vendas',
  transferencia_propria: 'Transferência entre contas próprias',
  aporte_socio: 'Aporte de sócio',
  emprestimo: 'Empréstimo',
  reembolso: 'Reembolso',
  estorno: 'Estorno',
  nao_operacional: 'Não operacional',
};


export const TIPO_CANDIDATO: Record<CandidatoConciliacao['tipo'], string> = {
  pagamento: 'Pagamento já registrado',
  parcela: 'Conta a pagar em aberto',
  outra_receita: 'Receita já registrada',
  vendas: 'Vendas do PDV (Pix, cartão, dinheiro)',
  par: 'Movimento em outra conta (transferência ou estorno)',
  aporte: 'Aporte de sócio já cadastrado',
};
const ACAO: Record<string, string> = {
  vincular_pagamento: 'Vincular a este pagamento',
  pagar_parcela: 'Marcar esta conta como paga',
  vincular_receita: 'Vincular a esta receita',
  liquidar_vendas: 'É o repasse destas vendas',
  classificar: 'Confirmar a classificação',
  registrar_despesa: 'Registrar despesa',
  registrar_receita: 'Registrar receita',
};
const ALERTA: Record<string, string> = {
  pagamento_parcial: 'Pagamento parcial',
  cobre_so_parte: 'Cobre só parte do valor',
  despesa_em_revisao: 'A despesa ainda está em revisão',
  valor_a_confirmar: 'Conta de valor a confirmar',
  periodo_e_taxa_a_conferir: 'Confira período e taxa da maquininha',
  maior_que_o_pix_vendido: 'Maior que o Pix vendido no período',
};

/** Item de `dados.parecidas` no 409 despesa_parecida. */
interface Parecida { despesa_id: string; descricao: string; origem: string }

type Decisao = 'candidato' | 'buscar' | 'despesa' | 'receita' | 'vendas' | 'classificar';

export function Movimento({ id, aoFechar, confirmar }: { id: string | null; aoFechar: () => void; confirmar: (p: PedidoConfirmacao) => void }) {
  const consulta = useConsulta(id ? `financeiro/movimento:${id}` : null, () => financeiro.movimento(id!));
  const cats = useCategorias();
  const [cand, setCand] = useState<number | null>(null);
  const [decisao, setDecisao] = useState<Decisao>('candidato');
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState('');
  const [meio, setMeio] = useState('cartao');
  const [vDe, setVDe] = useState('');
  const [vAte, setVAte] = useState('');
  const [classificacao, setClassificacao] = useState('');
  const [observacao, setObservacao] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [comEncargos, setComEncargos] = useState(false);
  const [encargos, setEncargos] = useState('');
  /** 409 despesa_parecida: a pessoa viu a parecida e confirma que é outro gasto. */
  const [parecidas, setParecidas] = useState<Parecida[] | null>(null);
  const [ciente, setCiente] = useState(false);
  /** Mês a que a despesa ou receita pertence (vazio = o mês da movimentação). */
  const [competencia, setCompetencia] = useState('');
  /** 409 credito_parece_venda / receita_parecida: a entrada parece dinheiro já lançado. */
  const [receitaRepetida, setReceitaRepetida] = useState(false);
  const [pagamento, setPagamento] = useState<string | null>(null);
  const societario = usePermissao('financeiro.ver_societario');
  const m = consulta.dados;
  const br = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  /** Conta a pagar escolhida e quanto a saída passa dela (0 = cabe). Conta de valor variável fixa o valor: sem excedente. */
  const escolhida = m && cand !== null ? m.candidatos[cand] : null;
  const excedente = escolhida && escolhida.acao === 'pagar_parcela' && !escolhida.alertas.includes('valor_a_confirmar')
    ? Math.round((Number(m!.saldo_a_conciliar) - Number(escolhida.valor)) * 100) / 100 : 0;
  useEffect(() => {
    setComEncargos(false);
    setEncargos(excedente > 0 ? br(excedente) : '');
  }, [m?.id, m?.versao, cand]);

  useEffect(() => {
    if (!m) return;
  // Só pré-seleciona com sugestão FORTE (um candidato de valor exato com prova). Ambígua: nada marcado.
    setCand(m.nivel === 'forte' && m.candidatos.length ? 0 : null);
    // A sugestão do backend é um objeto: classificar (com `classificacao`) ou registrar despesa (com `categoria`).
    const sug = m.classificacao_sugerida;
    setDecisao(m.candidatos.length ? 'candidato' : sug?.acao === 'classificar' ? 'classificar' : m.direcao === 'debito' ? 'despesa' : 'receita');
    setClassificacao(sug?.classificacao ?? '');
    setDescricao(m.descricao);
    // A sugestão pelo texto do banco só vale se a categoria ainda for válida na unidade.
    const sugerida = sug?.acao === 'registrar_despesa' ? sug.categoria ?? '' : '';
    setCategoria(sugerida && (cats.dados ?? []).some((c) => c.codigo === sugerida && categoriaValida(c)) ? sugerida : '');
    setVDe(m.data);
    setVAte(m.data);
    setObservacao('');
    setErro(null);
    setParecidas(null);
    setCiente(false);
    setPagamento(null);
  }, [m?.id, m?.versao]);

  async function agir(corpo: Record<string, unknown>, ok: string) {
    if (!m) return;
    setOcupado(true);
    setErro(null);
    try {
      await financeiro.acaoMovimento(m.id, { versao: m.versao, ...corpo } as { versao: number; acao: string });
      atualizarFinanceiro();
      avisar(ok, 'ok');
      aoFechar();
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'despesa_parecida') setParecidas((e.dados?.parecidas ?? []) as Parecida[]);
      else if (e instanceof ErroApi && (e.codigo === 'credito_parece_venda' || e.codigo === 'receita_parecida')) setReceitaRepetida(true);
      else avisarFalha(e);
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível concluir.');
    } finally {
      setOcupado(false);
    }
  }
  async function identidade(decisao: 'distinto' | 'duplicado') {
    if (!m) return;
    setOcupado(true);
    try {
      await financeiro.identidade(m.id, m.versao, decisao);
      atualizarFinanceiro();
      avisar(decisao === 'duplicado' ? 'Marcada como duplicada: sai das somas.' : 'Marcadas como operações diferentes.', 'ok');
    } catch (e) {
      avisarFalha(e);
    } finally {
      setOcupado(false);
    }
  }

  const executar = () => {
    if (!m) return;
    if (decisao === 'candidato') {
      const c = cand !== null ? m.candidatos[cand] : null;
      if (!c) return setErro('Escolha uma das opções.');
      if (c.acao === 'pagar_parcela' && excedente > 0) {
        if (!comEncargos) {
          // Só o valor da conta sai desta movimentação; o resto continua a conciliar.
          return agir({ acao: c.acao, ...c.parametros, valor: Number(c.valor).toFixed(2) }, `Conta paga com ${moeda(c.valor)} desta saída; o resto continua a conciliar.`);
        }
        const enc = paraDecimal(encargos);
        if (!enc || Number(enc) <= 0) return setErro('Informe o valor dos juros, multa ou encargos.');
        return agir({ acao: c.acao, ...c.parametros, encargos: enc }, `Conta quitada: ${moeda(Number(m.saldo_a_conciliar) - Number(enc))} da conta + ${moeda(enc)} de juros/encargos.`);
      }
      return agir({ acao: c.acao, ...c.parametros }, 'Movimentação conciliada.');
    }
    if (decisao === 'buscar') {
      if (!pagamento) return setErro('Escolha o pagamento.');
      return agir({ acao: 'vincular_pagamento', pagamento_id: pagamento }, 'Saída vinculada ao pagamento.');
    }
    if (decisao === 'despesa') {
      if (!descricao.trim() || !categoria) return setErro('Informe descrição e categoria.');
      return agir({ acao: 'registrar_despesa', descricao: descricao.trim(), categoria, competencia: competencia || m.data, ...(ciente ? { ciente_duplicidade: true } : {}) }, 'Despesa registrada e conciliada.');
    }
    if (decisao === 'receita') {
      if (!descricao.trim()) return setErro('Descreva de onde veio a receita.');
      return agir({ acao: 'registrar_receita', descricao: descricao.trim(), competencia: competencia || m.data, ...(ciente ? { ciente_duplicidade: true } : {}) }, 'Receita registrada e conciliada.');
    }
    if (decisao === 'vendas') return agir({ acao: 'liquidar_vendas', meio, de: vDe, ate: vAte }, 'Repasse de vendas vinculado (nenhuma receita nova).');
    if (!classificacao) return setErro('Escolha a classificação.');
    if (exigeMotivo && observacao.trim().length < 5) return setErro('Explique em observação.');
    const par = m.candidatos.find((c) => c.tipo === 'par')?.parametros.movimento_par_id;
    return agir({ acao: 'classificar', classificacao, observacao: observacao.trim() || null, movimento_par_id: classificacao === 'transferencia_propria' || classificacao === 'estorno' ? par ?? null : null }, 'Movimentação classificada.');
  };

  /** Saída como aporte sem o aporte cadastrado (os cadastrados vêm em Sugestões) precisa de explicação. */
  const exigeMotivo = classificacao === 'nao_operacional' || (classificacao === 'aporte_socio' && m?.direcao === 'debito');
  const pode = (a: string) => !m || m.acoes_possiveis.length === 0 || m.acoes_possiveis.some((x) => x === a || x.startsWith(`${a}:`));
  const opcoes: { valor: Decisao; rotulo: string }[] = [];
  if (m) {
    if (m.candidatos.length) opcoes.push({ valor: 'candidato', rotulo: 'Sugestões' });
    if (m.direcao === 'debito' && pode('vincular_pagamento')) opcoes.push({ valor: 'buscar', rotulo: 'Já lançada' });
    if (m.direcao === 'debito' && pode('registrar_despesa')) opcoes.push({ valor: 'despesa', rotulo: 'Despesa nova' });
    if (m.direcao === 'credito' && pode('registrar_receita')) opcoes.push({ valor: 'receita', rotulo: 'Receita nova' });
    if (m.direcao === 'credito' && pode('liquidar_vendas')) opcoes.push({ valor: 'vendas', rotulo: 'Repasse de vendas' });
    if (pode('classificar')) opcoes.push({ valor: 'classificar', rotulo: 'Classificar' });
  }
  const bloqueada = m?.nivel === 'conflito';
  const resolvida = m?.situacao === 'conciliado' || m?.situacao === 'duplicado';

  return (
    <Gaveta
      aberta={!!id}
      aoFechar={aoFechar}
      largura="media"
      titulo={m ? `${m.direcao === 'credito' ? 'Entrada' : 'Saída'} de ${moeda(m.valor)}` : 'Movimentação'}
      subtitulo={m ? `${dataCurta(m.data, { ano: true })} · ${m.conta.apelido}` : undefined}
      rodape={m && !bloqueada && !resolvida && (
        <>
          <Botao onClick={aoFechar}>Deixar pendente</Botao>
          <Botao variante="primario" icone={<Check aria-hidden="true" />} carregando={ocupado} disabled={(decisao === 'candidato' && cand === null) || (decisao === 'buscar' && !pagamento) || (decisao === 'despesa' && !!parecidas?.length && !ciente)} onClick={executar}>
            {decisao === 'candidato' && cand !== null ? ACAO[m.candidatos[cand].acao] ?? 'Confirmar' : 'Confirmar decisão'}
          </Botao>
        </>
      )}
    >
      <Dados consulta={consulta} recurso="A movimentação" esqueleto={<Esqueleto linhas={8} />}>
        {(m: MovimentoDetalhe) => (
          <>
            <div class="fin-destaque pilha pilha--p">
              <span class="num pequeno">{m.descricao}</span>
              <span class="linha">
                <Situacao tom={NIVEL[m.nivel].tom}>{NIVEL[m.nivel].rotulo}</Situacao>
                {m.situacao === 'parcial' && <Etiqueta tom="info">Falta conciliar {moeda(m.saldo_a_conciliar)}</Etiqueta>}
                {m.fitid && <span class="fraco">ID do banco: {m.fitid}</span>}
              </span>
            </div>

            {bloqueada && (
              <Aviso tom="atencao" icone={<Copy aria-hidden="true" />}>
                <strong>Pode ser a mesma operação importada duas vezes{m.conflito?.tipo ? ` (${m.conflito.tipo.replace(/_/g, ' ')})` : ''}.</strong> Decida antes de conciliar.
                <div class="linha" style={{ marginTop: '8px' }}>
                  <Botao tamanho="p" icone={<Split aria-hidden="true" />} disabled={ocupado} onClick={() => identidade('distinto')}>São operações diferentes</Botao>
                  <Botao tamanho="p" icone={<Copy aria-hidden="true" />} disabled={ocupado} onClick={() => identidade('duplicado')}>É a mesma (duplicada)</Botao>
                </div>
              </Aviso>
            )}

            {!bloqueada && !resolvida && (
              <>
                {opcoes.length > 1 && <Segmentado<Decisao> rotulo="Decisão" valor={decisao} aoMudar={(v) => { setDecisao(v); setErro(null); }} opcoes={opcoes} />}
                {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}

                {decisao === 'candidato' && (
                  <div role="radiogroup" aria-label="O que é esta movimentação" class="pilha pilha--p">
                    {m.nivel === 'ambigua' && <p class="fraco">Há mais de uma opção de mesmo valor: escolha a certa com base nas evidências.</p>}
                    {m.candidatos.map((c, i) => (
                      <label key={c.referencia ?? `${c.tipo}-${i}`} class={`fin-candidata${cand === i ? ' fin-candidata--sel' : ''}`}>
                        <input type="radio" name={`mov-${m.id}`} checked={cand === i} onChange={() => setCand(i)} />
                        <span class="pilha pilha--p" style={{ flex: 1, minWidth: 0 }}>
                          <span class="linha linha--entre">
                            <strong>{c.descricao}</strong>
                            <span class="num forte">{moeda(c.valor)}</span>
                          </span>
                          <span class="fraco">{TIPO_CANDIDATO[c.tipo]} · {dataCurta(c.data)}</span>
                          <span class="fin-evidencias">
                            {c.evidencias.map((e) => <span key={e.codigo} class="fin-ev fin-ev--ok"><CircleCheck aria-hidden="true" /> {e.texto}</span>)}
                            {c.alertas.map((a) => <span key={a} class="fin-ev fin-ev--alerta"><AlertTriangle aria-hidden="true" /> {ALERTA[a] ?? a}</span>)}
                          </span>
                        </span>
                      </label>
                    ))}
                    {excedente > 0 && escolhida && (
                      <Aviso tom="atencao" icone={<AlertTriangle aria-hidden="true" />}>
                        <span>
                          A saída ({moeda(m.saldo_a_conciliar)}) é maior que a conta ({moeda(escolhida.valor)}) em <strong class="num">{moeda(excedente)}</strong>.
                        </span>
                        <label class="linha" style={{ gap: '8px', marginTop: '8px' }}>
                          <input type="checkbox" checked={comEncargos} onChange={(e) => setComEncargos(e.currentTarget.checked)} />
                          A diferença é juros, multa ou encargos
                        </label>
                        {comEncargos ? (
                          <div class="pilha pilha--p" style={{ marginTop: '8px' }}>
                            <Campo rotulo="Juros, multa ou encargos" ajuda="A conta fica quitada pelo valor dela; o pagamento registra a saída inteira.">
                              {(cid, d) => <EntradaMoeda id={cid} descr={d} valor={encargos} aoMudar={setEncargos} />}
                            </Campo>
                            <span class="fraco">Conta quitada: {moeda(Number(m.saldo_a_conciliar) - Number(paraDecimal(encargos) ?? 0))} · encargos: {moeda(paraDecimal(encargos))} · saída: {moeda(m.saldo_a_conciliar)}</span>
                          </div>
                        ) : (
                          <p class="fraco" style={{ marginTop: '6px' }}>Sem marcar, só {moeda(escolhida.valor)} desta saída pagam a conta e {moeda(excedente)} continuam a conciliar.</p>
                        )}
                      </Aviso>
                    )}
                  </div>
                )}
                {decisao === 'buscar' && <BuscarPagamento m={m} escolhido={pagamento} aoEscolher={setPagamento} />}
                {decisao === 'despesa' && (
                  <div class="pilha">
                    {!!parecidas?.length && (
                      <Aviso tom="atencao" icone={<Copy aria-hidden="true" />}>
                        {parecidas.map((p) => `“${p.descricao}” (${ORIGEM[p.origem] ?? p.origem})`).join(', ')}: se for o mesmo gasto, use “Já lançada”.
                        <label class="linha" style={{ gap: '8px', marginTop: '8px' }}>
                          <input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.currentTarget.checked)} />
                          É outro gasto: registrar mesmo assim
                        </label>
                      </Aviso>
                    )}
                    <p class="fraco">Cria uma despesa já paga, com a data do banco. Use só se ela ainda não foi lançada.</p>
                    {m.classificacao_sugerida?.acao === 'registrar_despesa' && <p class="fraco">Sugestão pela descrição do banco: <strong>{m.classificacao_sugerida.texto}</strong> Confira.</p>}
                    <Campo rotulo="Descrição">{(cid) => <input id={cid} class="entrada" value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} />}</Campo>
                    <Campo rotulo="Categoria">
                      {(cid) => (
                        <select id={cid} class="selecao" value={categoria} onChange={(e) => setCategoria(e.currentTarget.value)}>
                          <option value="">Escolha…</option>
                          <OpcoesCategoria cats={cats.dados ?? []} />
                        </select>
                      )}
                    </Campo>
                    <Competencia valor={competencia || m.data} aoMudar={setCompetencia} sugestao={m.competencia_sugerida} />
                  </div>
                )}
                {decisao === 'receita' && (
                  <div class="pilha">
                    <p class="fraco">Receita fora do PDV (evento faturado, por exemplo). Venda de balcão já entra pelo PDV: não registre aqui.</p>
                    <Campo rotulo="De onde veio">{(cid) => <input id={cid} class="entrada" value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} />}</Campo>
                    <Competencia valor={competencia || m.data} aoMudar={setCompetencia} sugestao={m.competencia_sugerida} />
                    {receitaRepetida && (
                      <label class="marcar"><input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.currentTarget.checked)} /> <span>É outro dinheiro: registrar como receita mesmo assim</span></label>
                    )}
                  </div>
                )}
                {decisao === 'vendas' && (
                  <div class="pilha">
                    <p class="fraco">Marca esta entrada como o repasse de vendas que o PDV já registrou. <strong>Não cria receita nova.</strong></p>
                    <div class="grade-campos">
                      <Campo rotulo="Meio" class="inteiro">
                        {(cid) => (
                          <select id={cid} class="selecao" value={meio} onChange={(e) => setMeio(e.currentTarget.value)}>
                            <option value="cartao">Cartão (crédito e débito)</option>
                            <option value="credito">Cartão de crédito</option>
                            <option value="debito">Cartão de débito</option>
                            <option value="pix">Pix</option>
                            <option value="dinheiro">Dinheiro (depósito do caixa)</option>
                            <option value="outro">Outro</option>
                          </select>
                        )}
                      </Campo>
                      <Campo rotulo="Vendas de">{(cid) => <input id={cid} type="date" class="entrada" value={vDe} onChange={(e) => setVDe(e.currentTarget.value)} />}</Campo>
                      <Campo rotulo="até">{(cid) => <input id={cid} type="date" class="entrada" value={vAte} onChange={(e) => setVAte(e.currentTarget.value)} />}</Campo>
                    </div>
                  </div>
                )}
                {decisao === 'classificar' && (
                  <div class="pilha">
                    {m.classificacao_sugerida?.acao === 'classificar' && <p class="fraco">Sugestão pela descrição do banco: <strong>{CLASSIFICACOES.find((c) => c.valor === m.classificacao_sugerida?.classificacao)?.rotulo ?? m.classificacao_sugerida.classificacao}</strong> — {m.classificacao_sugerida.texto} Confira.</p>}
                    <div role="radiogroup" aria-label="Classificação" class="pilha pilha--p">
                      {CLASSIFICACOES.filter((c) => (!c.direcao || c.direcao === m.direcao) && (c.valor !== 'aporte_socio' || m.direcao === 'credito' || societario)).map((c) => (
                        <label key={c.valor} class={`fin-candidata${classificacao === c.valor ? ' fin-candidata--sel' : ''}`}>
                          <input type="radio" name={`cls-${m.id}`} checked={classificacao === c.valor} onChange={() => setClassificacao(c.valor)} />
                          <span class="pilha pilha--p"><strong>{c.rotulo}</strong><span class="fraco">{c.ajuda}</span></span>
                        </label>
                      ))}
                    </div>
                    <Campo rotulo="Observação" opcional={!exigeMotivo}>{(cid) => <textarea id={cid} class="area" maxLength={300} value={observacao} onInput={(e) => setObservacao(e.currentTarget.value)} />}</Campo>
                  </div>
                )}
              </>
            )}

            {(m.vinculos?.length ?? 0) > 0 && (
              <section class="pilha pilha--p">
                <h3 class="secao-titulo">Vínculos</h3>
                <ul class="lista fin-borda">
                  {m.vinculos!.map((v) => (
                    <li key={v.id} class="lista__item">
                      <span class="lista__texto">
                        <strong>{TIPO_VINCULO[v.tipo] ?? v.tipo.replace(/_/g, ' ')}{v.observacao ? <span class="fraco"> · {v.observacao}</span> : null}</strong>
                        <span>{moeda(v.valor)} · {dataHora(v.criado_em)}{v.criado_por ? ` · ${v.criado_por}` : ''}{v.status === 'desfeita' ? ` · desfeito${v.desfeita_em ? ` em ${dataHora(v.desfeita_em)}` : ''}${v.desfeita_motivo ? `: ${v.desfeita_motivo}` : ''}` : ''}</span>
                      </span>
                      {v.status === 'ativa' && (
                        <Botao tamanho="p" variante="fantasma" icone={<Undo2 aria-hidden="true" />} onClick={() => confirmar({ titulo: 'Desfazer esta conciliação?', texto: 'O que a conciliação criou (pagamento, despesa ou receita) é estornado; a movimentação volta para conferir.', confirmar: 'Desfazer', perigo: true, motivo: { rotulo: 'Motivo' }, acao: async (mot) => { await financeiro.desfazerVinculo(v.id, mot); atualizarFinanceiro(); }, sucesso: 'Conciliação desfeita.' })}>
                          Desfazer
                        </Botao>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {resolvida && !(m.vinculos?.length) && <Aviso tom="ok" icone={<CircleCheck aria-hidden="true" />}>Movimentação já resolvida.</Aviso>}
            <p class="fraco"><ChevronRight size={12} aria-hidden="true" style={{ display: 'inline' }} /> Sugestões do sistema são só sugestões: toda conciliação é confirmada por uma pessoa.</p>
          </>
        )}
      </Dados>
    </Gaveta>
  );
}

/** Pagamentos registrados até 30 dias da saída, ainda não conferidos no extrato, para vincular à mão. */
function BuscarPagamento({ m, escolhido, aoEscolher }: { m: MovimentoDetalhe; escolhido: string | null; aoEscolher: (id: string) => void }) {
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setBusca(texto.trim()), 300);
    return () => clearTimeout(t);
  }, [texto]);
  const q = { de: somarDias(m.data, -30), ate: somarDias(m.data, 30), grupo: 'despesas' as const, busca: busca || undefined, limite: 200 };
  const consulta = useConsulta(`financeiro/lancamentos:vincular?${JSON.stringify(q)}`, () => financeiro.lancamentos(q));
  const alvo = Number(m.saldo_a_conciliar);
  return (
    <div class="pilha">
      <Campo rotulo="Buscar pagamento já lançado">{(cid) => <input id={cid} class="entrada" type="search" maxLength={80} placeholder="Descrição ou fornecedor" value={texto} onInput={(e) => setTexto(e.currentTarget.value)} />}</Campo>
      <Dados consulta={consulta} recurso="Os pagamentos" compacto esqueleto={<Esqueleto linhas={3} />}>
        {(r) => {
          const itens = r.itens
            .filter((l) => l.tipo === 'pagamento' && l.status === 'confirmado' && l.detalhes.extrato?.situacao !== 'conferido')
            .sort((a, b) => Math.abs(Number(a.valor) - alvo) - Math.abs(Number(b.valor) - alvo)).slice(0, 8);
          return itens.length ? (
            <div role="radiogroup" aria-label="Pagamentos já lançados" class="pilha pilha--p">
              {itens.map((l) => (
                <label key={l.id} class={`fin-candidata${escolhido === l.id ? ' fin-candidata--sel' : ''}`}>
                  <input type="radio" name={`pag-${m.id}`} checked={escolhido === l.id} onChange={() => aoEscolher(l.id)} />
                  <span class="pilha pilha--p" style={{ flex: 1, minWidth: 0 }}>
                    <span class="linha linha--entre"><strong>{l.descricao}</strong><span class="num forte">{moeda(l.valor)}</span></span>
                    <span class="fraco">pago em {dataCurta(l.data)}{l.pagador ? ` · ${l.pagador}` : ''}{l.fornecedor ? ` · ${l.fornecedor}` : ''}</span>
                  </span>
                </label>
              ))}
            </div>
          ) : <p class="fraco">Nenhum pagamento por conferir perto desta data{busca ? ' com essa busca' : ''}.</p>;
        }}
      </Dados>
    </div>
  );
}

/** O mês em que o gasto ou a receita aconteceu, que pode não ser o do banco (conta de dezembro paga em janeiro). */
function Competencia({ valor, aoMudar, sugestao }: { valor: string; aoMudar: (v: string) => void; sugestao?: MovimentoDetalhe['competencia_sugerida'] }) {
  const ajuda = sugestao && sugestao.competencia !== valor ? `Parece ser de ${sugestao.rotulo}: ${sugestao.motivo}` : 'Quando aconteceu. Conta de dezembro paga em janeiro é de dezembro.';
  return <Campo rotulo="Competência" ajuda={ajuda}>{(id, descr) => <input id={id} type="date" class="entrada" aria-describedby={descr} value={valor} onChange={(e) => aoMudar(e.currentTarget.value)} />}</Campo>;
}
