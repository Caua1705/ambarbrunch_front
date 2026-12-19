// Contas fixas e taxas: as contas que se repetem (aluguel, internet, folha como valor variável) e as taxas do cartão/PIX
// do contrato da adquirente. Cada competência de uma conta fixa vira uma conta em Contas a pagar com antecedência; as
// taxas entram no resultado como ESTIMATIVA (a Eyemobile não informa a taxa cobrada) e cada registro é uma nova
// vigência — os meses anteriores não mudam. Rotas: GET/POST/PATCH /admin/financeiro/recorrencias e GET/POST
// /admin/financeiro/taxas-pagamento (as duas com financeiro.lancar no backend: gerente e proprietário).
import { useEffect, useState } from 'preact/hooks';
import { Plus, Pencil, CalendarX, Repeat, Info, Percent, Check, Trash2 } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { moeda, dataCurta, mesAno, paraDecimal, hojeISO, pct, inteiro } from '../../lib/formato';
import { Gaveta } from '../../ui/camadas';
import { Botao, Cartao, Segmentado, Etiqueta, Campo, Aviso, Situacao } from '../../ui/base';
import { EntradaMoeda } from '../../ui/entradas';
import { Dados, EsqueletoTabela, Vazio } from '../../ui/estados';
import type { MeioPdv, Recorrencia, TaxaPagamento, ResponsavelNovo, ContaDaExclusao } from '../../lib/tipos/financeiro';
import { EditorItens, paraForm, paraApi, totalItens, deCentavos, type ItemForm } from './Detalhamento';
import { usePessoasDosItens } from './Pessoa';
import { useCategorias, useNomeCategoria, OpcoesCategoria, atualizarFinanceiro, avisar, MEIO, RESPONSAVEL, RESPONSAVEIS_NOVOS } from './comum';

const brl = (v: string) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Contas fixas ---------------------------------------------------------------------------------------------------------

export function Recorrencias({ lancar }: { lancar: boolean }) {
  const [ver, setVer] = useState<'ativas' | 'todas'>('ativas');
  const consulta = useConsulta(`financeiro/recorrencias:${ver}`, () => financeiro.recorrencias(ver === 'ativas'));
  const nome = useNomeCategoria();
  const [editar, setEditar] = useState<Recorrencia | 'nova' | null>(null);
  const [encerrar, setEncerrar] = useState<Recorrencia | null>(null);
  return (
    <>
      <Cartao
        titulo={<span class="linha"><Repeat size={16} aria-hidden="true" /> Contas recorrentes</span>}
        descricao="Cadastradas uma vez; a conta de cada mês aparece sozinha em Contas a pagar"
        justo
        acoes={
          <>
            <Segmentado<'ativas' | 'todas'> rotulo="Mostrar contas recorrentes" valor={ver} aoMudar={setVer} opcoes={[{ valor: 'ativas', rotulo: 'Ativas' }, { valor: 'todas', rotulo: 'Todas' }]} />
            {lancar && <Botao tamanho="p" icone={<Plus aria-hidden="true" />} onClick={() => setEditar('nova')}>Recorrente</Botao>}
          </>
        }
      >
        <Dados consulta={consulta} recurso="As contas fixas" compacto esqueleto={<EsqueletoTabela linhas={3} />}>
          {(rs) =>
            rs.length ? (
              <ul class="lista">
                {rs.map((r) => (
                  <li key={r.id} class="lista__item" style={{ flexWrap: 'wrap' }}>
                    <span class="lista__texto" style={{ minWidth: '200px' }}>
                      <strong>{r.descricao}{!r.ativo && <span class="fraco"> · encerrada</span>}</strong>
                      <span>
                        {[r.fornecedor?.nome, nome(r.categoria_codigo), quandoVence(r), r.periodicidade !== 'semanal' && r.intervalo_meses > 1 ? `a cada ${r.intervalo_meses} meses` : null].filter(Boolean).join(' · ')}
                      </span>
                      <span class="fraco">
                        Desde {dataCurta(r.inicio, { ano: true })}{r.fim ? ` até ${dataCurta(r.fim, { ano: true })}` : ''}
                        {r.proximas.length ? ` · próximas: ${r.proximas.slice(0, 2).map((p) => dataCurta(p.vencimento)).join(', ')}` : ''}
                      </span>
                    </span>
                    <span class="lista__fim" style={{ color: 'var(--texto)' }}>
                      <span class="num forte">{moeda(r.valor_previsto)}</span>
                      {r.valor_variavel && <Etiqueta tom="info">varia</Etiqueta>}
                      {lancar && r.ativo && (
                        <>
                          <Botao tamanho="p" variante="fantasma" so_icone aria-label={`Alterar ${r.descricao}`} icone={<Pencil aria-hidden="true" />} onClick={() => setEditar(r)} />
                          {!r.fim && <Botao tamanho="p" variante="fantasma" so_icone aria-label={`Encerrar ${r.descricao}`} icone={<CalendarX aria-hidden="true" />} onClick={() => setEncerrar(r)} />}
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Vazio compacto icone={<Repeat aria-hidden="true" />} titulo={ver === 'ativas' ? 'Nenhuma conta recorrente ativa' : 'Nenhuma conta recorrente'}>Aluguel, internet, sistemas: cadastre uma vez e a conta de cada mês aparece em Contas a pagar.</Vazio>
            )
          }
        </Dados>
        <div class="cartao__rodape">
          Valor da conta do mês diferente do previsto (energia, vale-transporte)? Em Contas a pagar, pague pelo botão <strong>Pagar</strong> informando o valor real — a recorrente não muda.
        </div>
      </Cartao>
      <EditarRecorrencia alvo={editar} aoFechar={() => setEditar(null)} />
      <EncerrarRecorrencia alvo={encerrar} aoFechar={() => setEncerrar(null)} />
    </>
  );
}

/** 0056: dia da semana do vencimento da conta semanal (1 = segunda … 7 = domingo, como o backend). */
export const DIAS_SEMANA = ['', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
export const quandoVence = (r: Recorrencia) => (r.periodicidade === 'semanal' ? `toda ${DIAS_SEMANA[r.dia_vencimento]}` : `todo dia ${r.dia_vencimento}`);

export function EditarRecorrencia({ alvo, aoFechar }: { alvo: Recorrencia | 'nova' | null; aoFechar: () => void }) {
  const cats = useCategorias();
  const r = alvo && alvo !== 'nova' ? alvo : null;
  const [descricao, setDescricao] = useState('');
  // 0043: observações livres, copiadas para a conta de cada mês (a descrição não muda).
  const [observacoes, setObservacoes] = useState('');
  const [categoria, setCategoria] = useState('');
  const [valor, setValor] = useState('');
  const [variavel, setVariavel] = useState(false);
  const [dia, setDia] = useState(10);
  const [intervalo, setIntervalo] = useState(1);
  const [aPartir, setAPartir] = useState(hojeISO().slice(0, 7));
  // Semanal (14/12/2026): vence toda semana no dia escolhido, que ABRE a semana de referência (pago adiantado).
  const [periodicidade, setPeriodicidade] = useState<'mensal' | 'semanal'>('mensal');
  // Semanal: o primeiro vencimento (nova) ou o vencimento a partir do qual a mudança vale (alteração).
  const [desdeDia, setDesdeDia] = useState(hojeISO());
  const [fim, setFim] = useState('');
  const [fornecedor, setFornecedor] = useState('');
  const [responsavel, setResponsavel] = useState<'' | ResponsavelNovo>('');
  const nomeCat = useNomeCategoria();
  // 0034: itens-base (copiados para cada competência) e vencimento por dia útil / no mês seguinte.
  const [detAtivo, setDetAtivo] = useState(false);
  const [itens, setItens] = useState<ItemForm[]>([]);
  // 19/12: a pessoa de cada item-base (folha, passagens) — as competências geradas copiam o vínculo.
  const pessoasItens = usePessoasDosItens(categoria || r?.categoria_codigo || '', itens);
  const [diaUtil, setDiaUtil] = useState(false);
  const [mesSeguinte, setMesSeguinte] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!alvo) return;
    setDescricao(r?.descricao ?? '');
    setObservacoes(r?.observacoes ?? '');
    setCategoria(r?.categoria_codigo ?? '');
    setValor(r ? brl(r.valor_previsto) : '');
    setVariavel(r?.valor_variavel ?? false);
    setDia(r?.dia_vencimento ?? 10);
    setIntervalo(r?.intervalo_meses ?? 1);
    setPeriodicidade(r?.periodicidade ?? 'mensal');
    setDesdeDia(r?.proximas[0]?.vencimento ?? hojeISO());
    setAPartir((r?.proximas[0]?.competencia ?? hojeISO()).slice(0, 7));
    setFim('');
    setFornecedor('');
    setResponsavel('');
    setItens(paraForm(r?.itens));
    setDetAtivo(!!r?.itens?.length);
    setDiaUtil(r?.vencimento_dia_util ?? false);
    setMesSeguinte(r?.vencimento_mes_seguinte ?? false);
    setErro(null);
  }, [alvo]);
  // Com itens-base, o valor previsto é a soma deles.
  useEffect(() => {
    if (detAtivo && itens.length) setValor(brl(deCentavos(totalItens(itens))));
  }, [detAtivo, itens]);

  async function salvar(e: Event) {
    e.preventDefault();
    const v = paraDecimal(valor);
    const base = detAtivo && itens.length ? paraApi(itens) : { itens: [], erro: null };
    if (base.erro) return setErro(base.erro);
    const semanal = periodicidade === 'semanal';
    if (!descricao.trim() || !v || Number(v) <= 0 || !(dia >= 1 && dia <= (semanal ? 7 : 31)) || (!r && !categoria)) return setErro(semanal ? 'Preencha descrição, categoria, valor previsto e o dia da semana.' : 'Preencha descrição, categoria, valor previsto e dia de vencimento (1 a 31).');
    if (!r && !semanal && !(intervalo >= 1 && intervalo <= 12)) return setErro('O intervalo vai de 1 a 12 meses.');
    if (semanal && !desdeDia) return setErro(r ? 'Informe a partir de qual vencimento vale a mudança.' : 'Informe o primeiro vencimento.');
    const inicio = semanal ? desdeDia : `${aPartir}-01`;
    if (!r && fim && fim < inicio) return setErro('O fim não pode ser antes do início.');
    setOcupado(true);
    setErro(null);
    try {
      if (r) {
        // 17/11: a categoria também muda (só ativa na unidade): a recorrente e as próximas contas ainda em aberto.
        const novaCategoria = categoria && categoria !== r.categoria_codigo ? { categoria } : {};
        // Só vai quando muda: assim não apaga a observação escrita numa conta específica do mês.
        const novasObs = observacoes.trim() !== (r.observacoes ?? '') ? { observacoes: observacoes.trim() } : {};
        const alterada = await financeiro.alterarRecorrencia(r.id, { versao: r.versao, aplicar_a_partir_de: inicio, descricao: descricao.trim(), valor_previsto: v, dia_vencimento: dia, valor_variavel: variavel, itens: base.itens, ...(semanal ? {} : { vencimento_dia_util: diaUtil, vencimento_mes_seguinte: mesSeguinte }), ...novaCategoria, ...novasObs });
        // 06/12: meses em aberto já ajustados ou com o valor confirmado mantêm o valor e o detalhamento deles.
        const mantidos = (alterada.preservadas ?? []).map((p) => mesAno(p.competencia).toLowerCase());
        const programado = (alterada.valores_programados ?? []).find((x) => x.a_partir_de === inicio);
        avisar(`${programado ? `Valor de ${moeda(programado.valor_previsto)} programado para ${mesAno(inicio).toLowerCase()}; até lá, a conta continua com o valor atual` : `Conta recorrente alterada a partir ${semanal ? `do vencimento de ${dataCurta(inicio)}` : `de ${mesAno(inicio).toLowerCase()}`}`}.${mantidos.length ? ` ${mantidos.length > 1 ? 'Mantidas como estavam (já ajustadas ou confirmadas no mês)' : 'Mantida como estava (já ajustada ou confirmada no mês)'}: ${mantidos.join(', ')}.` : ''}`, 'ok');
      } else {
        await financeiro.criarRecorrencia({
          descricao: descricao.trim(), observacoes: observacoes.trim() || null, categoria, valor_previsto: v, valor_variavel: variavel, dia_vencimento: dia, periodicidade,
          ...(semanal ? {} : { intervalo_meses: intervalo, vencimento_dia_util: diaUtil, vencimento_mes_seguinte: mesSeguinte }),
          inicio, fim: fim || null, fornecedor: fornecedor.trim() ? { nome: fornecedor.trim() } : null,
          responsavel: responsavel || null, itens: base.itens,
        });
        avisar('Conta recorrente cadastrada.', 'ok');
      }
      atualizarFinanceiro();
      aoFechar();
    } catch (err) {
      if (err instanceof ErroApi && err.tipo === 'conflito') atualizarFinanceiro();
      setErro(err instanceof ErroApi ? err.message : 'Não foi possível salvar.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Gaveta aberta={!!alvo} aoFechar={aoFechar} titulo={r ? 'Alterar conta recorrente' : 'Nova conta recorrente'} subtitulo={r?.descricao}
      rodape={<><Botao onClick={aoFechar} disabled={ocupado}>Cancelar</Botao><Botao variante="primario" type="submit" form="form-recorrencia" carregando={ocupado}>Salvar</Botao></>}>
      <form id="form-recorrencia" class="pilha" onSubmit={salvar} noValidate>
        {r && <Aviso tom="info" icone={<Info aria-hidden="true" />}>Muda a previsão a partir do mês escolhido. Contas já pagas não mudam; contas do mês já ajustadas ou com o valor confirmado mantêm o valor e o detalhamento delas.</Aviso>}
        {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
        <Campo rotulo="Descrição">{(id) => <input id={id} class="entrada" maxLength={300} placeholder="Ex.: Aluguel da loja" value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} data-autofoco />}</Campo>
        <Campo rotulo="Categoria" ajuda={r ? 'Mudar a categoria vale para a conta recorrente e para as próximas contas ainda em aberto; as pagas não mudam.' : undefined}>
          {(id, d) => (
            <select id={id} class="selecao" aria-describedby={d} value={categoria} onChange={(e) => setCategoria(e.currentTarget.value)}>
              <option value="">Escolha…</option>
              <OpcoesCategoria cats={cats.dados ?? []} atual={r ? { codigo: r.categoria_codigo, nome: nomeCat(r.categoria_codigo) } : null} />
            </select>
          )}
        </Campo>
        <div class="grade-campos">
          {!r && (
            <Campo rotulo="Periodicidade">
              {(id) => (
                <select id={id} class="selecao" value={periodicidade} onChange={(e) => {
                  const p = e.currentTarget.value as 'mensal' | 'semanal';
                  setPeriodicidade(p);
                  if (p === 'semanal' && dia > 7) setDia(1);
                }}>
                  <option value="mensal">Mensal</option>
                  <option value="semanal">Semanal</option>
                </select>
              )}
            </Campo>
          )}
          <Campo rotulo="Valor previsto">{(id, d) => <EntradaMoeda id={id} descr={d} valor={valor} aoMudar={setValor} />}</Campo>
          {periodicidade === 'semanal' ? (
            <>
              <Campo rotulo="Vence toda">
                {(id) => (
                  <select id={id} class="selecao" value={dia} onChange={(e) => setDia(Number(e.currentTarget.value))}>
                    {DIAS_SEMANA.slice(1).map((d, k) => <option key={d} value={k + 1}>{d}</option>)}
                  </select>
                )}
              </Campo>
              <Campo rotulo={r ? 'Vale a partir do vencimento de' : 'Primeiro vencimento'} ajuda="A semana começa no vencimento e é paga adiantada (ex.: vence segunda 14/12 = semana de 14/12 a 20/12).">
                {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={desdeDia} onChange={(e) => setDesdeDia(e.currentTarget.value)} />}
              </Campo>
            </>
          ) : (
            <>
              <Campo rotulo={diaUtil ? 'Dia útil do vencimento (Nº)' : 'Dia do vencimento'}>{(id) => <input id={id} type="number" min={1} max={31} class="entrada num" value={dia} onInput={(e) => setDia(Number(e.currentTarget.value))} />}</Campo>
              <Campo rotulo={r ? 'Vale a partir de' : 'Primeiro mês'} ajuda={r ? 'Mês futuro ainda não gerado: o valor novo fica programado e os meses anteriores mantêm o atual.' : undefined}>{(id, d) => <input id={id} type="month" class="entrada" aria-describedby={d} value={aPartir} onChange={(e) => setAPartir(e.currentTarget.value)} />}</Campo>
              {r && (r.valores_programados ?? []).map((x) => (
                <p key={x.id} class="fraco inteiro">
                  Programado: {moeda(x.valor_previsto)} a partir de {mesAno(x.a_partir_de).toLowerCase()}.{' '}
                  <button type="button" class="link" onClick={async () => { await financeiro.cancelarValorProgramado(r.id, x.id); atualizarFinanceiro(); avisar('Programação cancelada.', 'ok'); }}>Cancelar programação</button>
                </p>
              ))}
            </>
          )}
          {!r && periodicidade === 'mensal' && <Campo rotulo="A cada quantos meses">{(id) => <input id={id} type="number" min={1} max={12} class="entrada num" value={intervalo} onInput={(e) => setIntervalo(Number(e.currentTarget.value))} />}</Campo>}
          {!r && <Campo rotulo="Fim" opcional>{(id) => <input id={id} type="date" class="entrada" value={fim} onChange={(e) => setFim(e.currentTarget.value)} />}</Campo>}
          {!r && (
            <Campo rotulo="Responsável" ajuda="Vazio: o responsável padrão (ÂMBARXROLL) na conta de cada mês.">
              {(id, d) => (
                <select id={id} class="selecao" aria-describedby={d} value={responsavel} onChange={(e) => setResponsavel(e.currentTarget.value as '' | ResponsavelNovo)}>
                  <option value="">Padrão</option>
                  {RESPONSAVEIS_NOVOS.map((k) => <option key={k} value={k}>{RESPONSAVEL[k]}</option>)}
                </select>
              )}
            </Campo>
          )}
          {!r && <Campo rotulo="Fornecedor" opcional>{(id) => <input id={id} class="entrada" maxLength={160} autocomplete="off" value={fornecedor} onInput={(e) => setFornecedor(e.currentTarget.value)} />}</Campo>}
        </div>
        <Campo rotulo="Observações" opcional ajuda={r ? 'Vale a partir do mês escolhido, junto com as outras mudanças. Contas já pagas não mudam.' : 'Copiadas para a conta de cada mês. Não mudam a descrição nem o valor.'}>
          {(id, d) => <textarea id={id} class="area" rows={3} maxLength={1000} placeholder="Ex.: Z-API R$ 100 + celular Atendimento R$ 30" aria-describedby={d} value={observacoes} onInput={(e) => setObservacoes(e.currentTarget.value)} />}
        </Campo>
        {periodicidade === 'mensal' && (
          <>
            <label class="marcar"><input type="checkbox" checked={diaUtil} onChange={(e) => setDiaUtil(e.currentTarget.checked)} /><span>Contar em dias úteis <span class="fraco">(ex.: 5º dia útil; fins de semana e feriados nacionais não contam)</span></span></label>
            <label class="marcar"><input type="checkbox" checked={mesSeguinte} onChange={(e) => setMesSeguinte(e.currentTarget.checked)} /><span>Vence no mês seguinte ao da competência <span class="fraco">(ex.: folha de novembro paga em dezembro)</span></span></label>
          </>
        )}
        <label class="marcar">
          <input type="checkbox" checked={detAtivo} onChange={(e) => { setDetAtivo(e.currentTarget.checked); if (e.currentTarget.checked && !itens.length) setItens([{ descricao: '', base: '', observacao: '', acrescimos: [], descontos: [] }]); }} />
          <span>Detalhamento-base <span class="fraco">{periodicidade === 'semanal' ? '(itens copiados para cada semana; faltas e folgas se ajustam na conta da semana, antes de pagar)' : '(itens copiados para cada mês; comissões e descontos se ajustam na conta do mês)'}</span></span>
        </label>
        {detAtivo && <EditorItens itens={itens} aoMudar={setItens} semAjustes comFolga={periodicidade === 'semanal'} pessoas={pessoasItens} principal={categoria || r?.categoria_codigo || ''} />}
        <label class="marcar">
          <input type="checkbox" checked={variavel} onChange={(e) => setVariavel(e.currentTarget.checked)} />
          <span>{periodicidade === 'semanal' ? 'O valor muda toda semana' : 'O valor muda todo mês'} <span class="fraco">(energia, água, folha, vale-transporte): a conta do mês nasce “a confirmar” e o valor real é informado ao pagar.</span></span>
        </label>
      </form>
    </Gaveta>
  );
}

export function EncerrarRecorrencia({ alvo, aoFechar }: { alvo: Recorrencia | null; aoFechar: () => void }) {
  const [quando, setQuando] = useState(hojeISO());
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!alvo) return;
    setQuando(hojeISO());
    setErro(null);
  }, [alvo]);

  async function salvar(e: Event) {
    e.preventDefault();
    if (!alvo || !quando) return setErro('Informe a data.');
    setOcupado(true);
    setErro(null);
    try {
      await financeiro.alterarRecorrencia(alvo.id, { versao: alvo.versao, encerrar_em: quando });
      atualizarFinanceiro();
      avisar('Conta fixa encerrada.', 'ok');
      aoFechar();
    } catch (err) {
      if (err instanceof ErroApi && err.tipo === 'conflito') atualizarFinanceiro();
      setErro(err instanceof ErroApi ? err.message : 'Não foi possível encerrar.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Gaveta aberta={!!alvo} aoFechar={aoFechar} titulo="Encerrar conta fixa" subtitulo={alvo?.descricao}
      rodape={<><Botao onClick={aoFechar} disabled={ocupado}>Voltar</Botao><Botao variante="perigo" type="submit" form="form-encerrar-recorrencia" carregando={ocupado} icone={<CalendarX aria-hidden="true" />}>Encerrar</Botao></>}>
      <form id="form-encerrar-recorrencia" class="pilha" onSubmit={salvar} noValidate>
        <p>Depois desta data, nenhuma conta nova é gerada. As já geradas continuam em Movimentações → A pagar.</p>
        {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
        <Campo rotulo="Encerrar em">{(id) => <input id={id} type="date" class="entrada" value={quando} onChange={(e) => setQuando(e.currentTarget.value)} data-autofoco />}</Campo>
      </form>
    </Gaveta>
  );
}

/** Excluir conta recorrente (17/11): mostra antes o que sai de Contas a pagar e o que fica. Saem só as contas geradas
 * por ELA (recorrencia_id) e sem nenhum pagamento; pagas, parcialmente pagas, agrupadas e ligadas a compra ficam. As
 * vencidas sem pagamento só saem se marcadas. Rotas: GET /recorrencias/{id}/exclusao e POST /recorrencias/{id}/excluir. */
export function ExcluirRecorrencia({ alvo, aoFechar }: { alvo: Recorrencia | null; aoFechar: () => void }) {
  const previa = useConsulta(alvo ? `financeiro/recorrencias/${alvo.id}/exclusao` : null, () => financeiro.previaExclusaoRecorrencia(alvo!.id));
  const [vencidas, setVencidas] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { setVencidas(false); setErro(null); }, [alvo]);

  async function excluir() {
    if (!alvo || !previa.dados) return;
    setOcupado(true);
    setErro(null);
    try {
      const r = await financeiro.excluirRecorrencia(alvo.id, previa.dados.versao, vencidas);
      atualizarFinanceiro();
      avisar(r.canceladas ? `Conta recorrente excluída · ${r.canceladas === 1 ? '1 conta saiu' : `${r.canceladas} contas saíram`} de Contas a pagar.` : 'Conta recorrente excluída.', 'ok');
      aoFechar();
    } catch (err) {
      if (err instanceof ErroApi && err.tipo === 'conflito') atualizarFinanceiro();
      setErro(err instanceof ErroApi ? err.message : 'Não foi possível excluir.');
    } finally {
      setOcupado(false);
    }
  }

  const lista = (itens: ContaDaExclusao[], comMotivo = false) => (
    <ul class="fin-lista-simples">
      {itens.map((c) => (
        <li key={c.despesa_id}>
          {c.vencimento ? `Vence ${dataCurta(c.vencimento, { ano: true })}` : mesAno(c.competencia)} · <span class="num">{moeda(c.valor)}</span>
          {Number(c.valor_pago) > 0 && <span class="fraco"> · pago {moeda(c.valor_pago)}</span>}
          {comMotivo && c.motivo && <span class="fraco"> · {c.motivo}</span>}
        </li>
      ))}
    </ul>
  );

  return (
    <Gaveta aberta={!!alvo} aoFechar={aoFechar} titulo="Excluir conta recorrente" subtitulo={alvo?.descricao}
      rodape={<><Botao onClick={aoFechar} disabled={ocupado}>Voltar</Botao><Botao variante="perigo" onClick={excluir} carregando={ocupado} disabled={!previa.dados} icone={<Trash2 aria-hidden="true" />}>Excluir</Botao></>}>
      <Dados consulta={previa} recurso="A prévia da exclusão" compacto esqueleto={<EsqueletoTabela linhas={3} />}>
        {(p) => (
          <div class="pilha">
            <p>Ela para de gerar contas. Pagamentos e contas já pagas não mudam.</p>
            {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
            <section class="pilha pilha--p">
              <h3 class="secao-titulo">Saem de Contas a pagar · {p.remover.length + (vencidas ? p.vencidas.length : 0)}</h3>
              {p.remover.length ? lista(p.remover) : <p class="fraco" style={{ margin: 0 }}>Nenhuma conta a vencer sem pagamento.</p>}
            </section>
            {p.vencidas.length > 0 && (
              <section class="pilha pilha--p">
                <h3 class="secao-titulo">Vencidas e sem pagamento · {p.vencidas.length}</h3>
                {lista(p.vencidas)}
                <label class="linha">
                  <input type="checkbox" checked={vencidas} onChange={(e) => setVencidas(e.currentTarget.checked)} />
                  Tirar também as vencidas
                </label>
              </section>
            )}
            {p.preservadas.length > 0 && (
              <section class="pilha pilha--p">
                <h3 class="secao-titulo">Ficam como estão · {p.preservadas.length}</h3>
                {lista(p.preservadas, true)}
              </section>
            )}
          </div>
        )}
      </Dados>
    </Gaveta>
  );
}

// Taxas do cartão e do Pix -------------------------------------------------------------------------------------------

const MEIOS: MeioPdv[] = ['credito', 'debito', 'pix', 'outro'];

export function Taxas({ lancar }: { lancar: boolean }) {
  const consulta = useConsulta('financeiro/taxas', () => financeiro.taxas());
  const [nova, setNova] = useState(false);
  const hoje = hojeISO();
  return (
    <>
      <Cartao
        titulo={<span class="linha"><Percent size={16} aria-hidden="true" /> Taxas do cartão e do Pix</span>}
        descricao="Do contrato da adquirente (Getnet). Sem elas, o resultado sai “estimado, sem taxas”."
        justo
        acoes={lancar && <Botao tamanho="p" icone={<Plus aria-hidden="true" />} onClick={() => setNova(true)}>Registrar taxa</Botao>}
      >
        <Dados consulta={consulta} recurso="As taxas" compacto esqueleto={<EsqueletoTabela linhas={4} />}>
          {(ts: TaxaPagamento[]) => {
            if (!ts.length) return <Vazio compacto icone={<Percent aria-hidden="true" />} titulo="Nenhuma taxa registrada">A Eyemobile não informa a taxa cobrada: registre as do contrato para o resultado do mês contar com elas.</Vazio>;
            // Em vigor = a vigência mais recente que já começou (a mesma regra do backend ao estimar).
            const emVigor = new Set(MEIOS.map((m) => ts.filter((t) => t.meio === m && t.vigente_de <= hoje).sort((a, b) => b.vigente_de.localeCompare(a.vigente_de))[0]?.id).filter((x) => x !== undefined));
            const ordenadas = [...ts].sort((a, b) => MEIOS.indexOf(a.meio) - MEIOS.indexOf(b.meio) || b.vigente_de.localeCompare(a.vigente_de));
            return (
              <div class="tabela-rolagem">
                <table class="tabela" aria-label="Taxas por meio de pagamento">
                  <thead><tr><th>Meio</th><th class="num">Taxa</th><th class="num" data-prioridade="media">Prazo</th><th>Vigente desde</th></tr></thead>
                  <tbody>
                    {ordenadas.map((t) => (
                      <tr key={t.id} class={emVigor.has(t.id) ? undefined : 'fin-apagada'}>
                        <td>{MEIO[t.meio] ?? t.meio}</td>
                        <td class="num forte">{pct(t.taxa_percentual, { casas: 3 })}</td>
                        <td class="num" data-prioridade="media">{t.prazo_dias ? `${inteiro(t.prazo_dias)} dias` : 'no dia'}</td>
                        <td>
                          <span class="linha" style={{ gap: '6px' }}>
                            {dataCurta(t.vigente_de, { ano: true })}
                            {emVigor.has(t.id) ? <Situacao tom="ok">Em vigor</Situacao> : t.vigente_de > hoje ? <Situacao tom="info">Futura</Situacao> : <span class="fraco">anterior</span>}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }}
        </Dados>
        <div class="cartao__rodape">Cada registro é uma nova vigência: as taxas antigas continuam valendo para os meses anteriores. Mesma data e mesmo meio substituem o registro.</div>
      </Cartao>
      <NovaTaxa aberta={nova} aoFechar={() => setNova(false)} />
    </>
  );
}

/** "3,15" → "3.15" (até 3 casas, como o banco guarda); null se inválido. */
function percentual(texto: string): string | null {
  const t = texto.trim().replace('%', '').replace(',', '.');
  return /^\d{1,2}(\.\d{1,3})?$/.test(t) ? t : null;
}

function NovaTaxa({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const [meio, setMeio] = useState<MeioPdv>('credito');
  const [taxa, setTaxa] = useState('');
  const [prazo, setPrazo] = useState(0);
  const [vigente, setVigente] = useState(hojeISO());
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!aberta) return;
    setMeio('credito');
    setTaxa('');
    setPrazo(0);
    setVigente(hojeISO());
    setErro(null);
  }, [aberta]);

  async function salvar(e: Event) {
    e.preventDefault();
    const t = percentual(taxa);
    if (t === null || Number(t) >= 30) return setErro('Informe a taxa em %, de 0 a 29,999 (ex.: 3,15).');
    if (!(prazo >= 0 && prazo <= 400)) return setErro('O prazo vai de 0 a 400 dias.');
    if (!vigente) return setErro('Informe desde quando vale.');
    setOcupado(true);
    setErro(null);
    try {
      await financeiro.registrarTaxa({ meio, taxa_percentual: t, prazo_dias: prazo, vigente_de: vigente });
      atualizarFinanceiro();
      avisar('Taxa registrada.', 'ok');
      aoFechar();
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : 'Não foi possível registrar.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Gaveta aberta={aberta} aoFechar={aoFechar} titulo="Registrar taxa" subtitulo="Nova vigência"
      rodape={<><Botao onClick={aoFechar} disabled={ocupado}>Cancelar</Botao><Botao variante="primario" type="submit" form="form-taxa" carregando={ocupado} icone={<Check aria-hidden="true" />}>Registrar</Botao></>}>
      <form id="form-taxa" class="pilha" onSubmit={salvar} noValidate>
        <Aviso tom="info" icone={<Info aria-hidden="true" />}>Nova vigência: as taxas antigas continuam valendo para os meses anteriores. Use as taxas do contrato da adquirente.</Aviso>
        {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
        <div class="grade-campos">
          <Campo rotulo="Meio">
            {(id) => (
              <select id={id} class="selecao" value={meio} onChange={(e) => setMeio(e.currentTarget.value as MeioPdv)}>
                {MEIOS.map((m) => <option key={m} value={m}>{m === 'outro' ? 'Outro' : MEIO[m]}</option>)}
              </select>
            )}
          </Campo>
          <Campo rotulo="Taxa (%)">{(id) => <input id={id} class="entrada num" inputMode="decimal" autocomplete="off" placeholder="ex.: 3,15" value={taxa} onInput={(e) => setTaxa(e.currentTarget.value.replace(/[^\d,.%]/g, ''))} data-autofoco />}</Campo>
          <Campo rotulo="Prazo de recebimento (dias)">{(id) => <input id={id} type="number" min={0} max={400} class="entrada num" value={prazo} onInput={(e) => setPrazo(Number(e.currentTarget.value))} />}</Campo>
          <Campo rotulo="Vigente desde">{(id) => <input id={id} type="date" class="entrada" value={vigente} onChange={(e) => setVigente(e.currentTarget.value)} />}</Campo>
        </div>
      </form>
    </Gaveta>
  );
}
