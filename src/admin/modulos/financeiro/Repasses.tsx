// Repasses entre ÂMBAR, ROLL e ÂMBARXROLL — o layout de 17/11 (cartões "a receber" + cálculo detalhado), com os
// botões Ajuste manual e Registrar pagamento (08/12, pedido do dono: simples, sem blocos extras). Único lugar que mostra
// quanto uma empresa deve à outra. Valores PRONTOS do backend (GET /admin/financeiro/entre-empresas/saldos?de=&ate=):
//  - automático, pagamento a pagamento: QUEM PAGOU × QUEM É RESPONSÁVEL (rateio padrão 50/50 a partir de 26/10/2026);
//    a conta conjunta pagando despesa de um lado só → esse lado deve 100% à ÂMBARXROLL;
//  - ajuste manual (ex.: vendas recebidas pela ROLL que eram da ÂMBARXROLL) e aporte com "gera valor a receber" (o
//    destino deve à origem) somam ao que a empresa tem a receber;
//  - Registrar pagamento (parcial ou integral) abate; o cartão mostra o que ainda falta receber.
// Ver cálculo (08/12): UMA tabela em ordem de data só com o que mexe no repasse (despesa com R$ 0,00 a receber fica fora
// da lista, mas soma em "Despesas pagas"); rodapé com despesas pagas, aportes realizados, total desembolsado e total a
// receber (este fecha com o cartão).
// Aportes a devolver (30/12): os aportes com "gera valor a receber", com o que falta, o registro da devolução (parcial ou
// integral), o histórico e o cancelamento com motivo. Devolução abate do mesmo saldo dos cartões. Só registro.
// O painel não recalcula. Faturamento (PDV e Rapidex) não gera repasse.
import { useMemo, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Plus } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, plural, dataCurta, dataHora, hojeISO, inicioMes, fimMes, somarMeses } from '../../lib/formato';
import { Gaveta, type PedidoConfirmacao } from '../../ui/camadas';
import { Botao, Cartao, Etiqueta } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { Tabela, type Coluna } from '../../ui/tabela';
import type { Aporte, DevolucaoAporte, EmpresaPagadora, ItemRessarcimento, ListaAportes, SaldosEntreEmpresas } from '../../lib/tipos/financeiro';
import { RESPONSAVEL, EMPRESA, atualizarFinanceiro, avisarFalha } from './comum';
import { DetalheDespesa } from './DetalheDespesa';
import { EMPRESAS, FormDevolucao, FormLancamento, origemAporte, type InicialLancamento } from './EntreEmpresas';

type Periodo = 'todo' | 'mes' | 'anterior' | 'personalizado';
const pct = (v: string | number) => `${Math.round(Number(v) * 100)}%`;
const PENDENCIA: Record<string, { titulo: string; texto: string }> = {
  sem_pagador: { titulo: 'Sem pagador identificado', texto: 'Defina a conta que pagou em Pendências: até lá o pagamento não entra no cálculo.' },
  antes_da_divisao: { titulo: 'Despesa conjunta paga antes de 26/10', texto: 'A ROLL só participa das despesas conjuntas a partir de 26/10/2026: não é cobrada aqui. Confira se a responsabilidade está certa.' },
};
const centavos = (v: string | number) => Math.round(Number(v) * 100);

function intervalo(p: Periodo, de: string, ate: string): { de?: string; ate?: string } {
  const mes = inicioMes(hojeISO());
  if (p === 'mes') return { de: mes, ate: fimMes(mes) };
  if (p === 'anterior') { const a = somarMeses(mes, -1); return { de: a, ate: fimMes(a) }; }
  if (p === 'personalizado') return { de: de || undefined, ate: ate || undefined };
  return {};
}

/** O que a empresa ainda tem a receber: o que os outros devem a ela menos o que já pagaram. */
const aReceber = (r: SaldosEntreEmpresas, e: EmpresaPagadora) => Math.max(0, centavos(r.empresas[e].a_receber_bruto) - centavos(r.empresas[e].recebido)) / 100;

export function ArquivoLink({ id }: { id: string }) {
  return (
    <button type="button" class="link" onClick={async () => {
      try { const u = await financeiro.urlArquivo(id); window.open(u.url, '_blank', 'noopener'); } catch (e) { avisarFalha(e); }
    }}>comprovante</button>
  );
}

export function Repasses({ confirmar }: { confirmar: (p: PedidoConfirmacao) => void }) {
  const [periodo, setPeriodo] = useState<Periodo>('todo');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const q = intervalo(periodo, de, ate);
  const invalido = !!(q.de && q.ate && q.de > q.ate);
  const dados = useConsulta(invalido ? null : `financeiro/entre-empresas/saldos?${JSON.stringify(q)}`, () => financeiro.saldosEntreEmpresas(q));
  const [calculo, setCalculo] = useState<EmpresaPagadora | null>(null);
  const [despesa, setDespesa] = useState<string | null>(null);
  const [lancar, setLancar] = useState<InicialLancamento | null>(null);
  return (
    <>
      <div class="barra-ferramentas">
        <select class="selecao selecao--auto" aria-label="Período do pagamento" value={periodo} onChange={(e) => setPeriodo(e.currentTarget.value as Periodo)}>
          <option value="todo">Todo o período</option>
          <option value="mes">Pagos este mês</option>
          <option value="anterior">Pagos no mês anterior</option>
          <option value="personalizado">Escolher datas…</option>
        </select>
        {periodo === 'personalizado' && (
          <>
            <input type="date" class="entrada entrada--data" aria-label="Pagos de" value={de} onChange={(e) => setDe(e.currentTarget.value)} />
            <input type="date" class="entrada entrada--data" aria-label="Pagos até" value={ate} onChange={(e) => setAte(e.currentTarget.value)} />
          </>
        )}
        <div class="barra-ferramentas__acoes">
          <Botao tamanho="p" onClick={() => setLancar({ tipo: 'ajuste', devedor: 'roll', credor: 'ambarxroll' })}>Ajuste manual</Botao>
          <Botao tamanho="p" variante="primario" icone={<Plus aria-hidden="true" />} onClick={() => setLancar({ tipo: 'pagamento', devedor: 'roll', credor: 'ambar' })}>Registrar pagamento</Botao>
        </div>
      </div>
      {invalido ? <Cartao><Vazio compacto titulo="Período inválido">A data inicial é depois da final.</Vazio></Cartao> : (
        <Dados consulta={dados} recurso="Os repasses" esqueleto={<Cartao><Esqueleto linhas={3} /></Cartao>}>
          {(r: SaldosEntreEmpresas) => {
            // ÂMBARXROLL só aparece quando tem algo a receber (08/12, pedido do dono).
            const visiveis = EMPRESAS.filter((e) => e !== 'ambarxroll' || aReceber(r, e) > 0);
            return (
              <>
                <div class="fin-repasses">
                  {visiveis.map((e) => (
                    <Cartao key={e} titulo={`${EMPRESA[e]} a receber`}>
                      <p class="fin-saldo" style={{ marginBottom: '12px' }}><strong class="num">{moeda(aReceber(r, e))}</strong></p>
                      <Botao tamanho="p" onClick={() => setCalculo(e)}>Ver cálculo</Botao>
                    </Cartao>
                  ))}
                </div>
                <Pendencias r={r} abrir={setDespesa} />
                <Calculo empresa={calculo} r={r} confirmar={confirmar} aoFechar={() => setCalculo(null)} abrir={(id) => { setCalculo(null); setDespesa(id); }} />
              </>
            );
          }}
        </Dados>
      )}
      {!invalido && <AportesADevolver q={q} confirmar={confirmar} />}
      <FormLancamento inicial={lancar} aoFechar={() => setLancar(null)} />
      <DetalheDespesa id={despesa} aoFechar={() => setDespesa(null)} confirmar={confirmar} />
    </>
  );
}

function Pendencias({ r, abrir }: { r: SaldosEntreEmpresas; abrir: (id: string) => void }) {
  const lista = Object.entries(r.pendencias ?? {}).filter(([k, p]) => p && p.quantidade > 0 && PENDENCIA[k]);
  if (!lista.length) return null;
  return (
    <Cartao titulo="Para conferir" acoes={<Etiqueta tom="atencao">{plural(lista.reduce((t, [, p]) => t + (p?.quantidade ?? 0), 0), 'pagamento', 'pagamentos')}</Etiqueta>}>
      <div class="pilha pilha--p">
        {lista.map(([k, p]) => (
          <section key={k}>
            <h3 class="secao-titulo">{PENDENCIA[k].titulo} · {moeda(p!.valor)}</h3>
            <p class="fraco" style={{ margin: '0 0 6px' }}>{PENDENCIA[k].texto}</p>
            <ul class="fin-lista-simples">
              {p!.itens.map((i) => (
                <li key={i.pagamento_id}>
                  <button type="button" class="link" onClick={() => abrir(i.despesa_id)}>{i.descricao}</button>
                  {' '}<span class="num">{moeda(i.valor_original)}</span>{i.data_pagamento ? ` · pago em ${dataCurta(i.data_pagamento)}` : ''}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Cartao>
  );
}

const SITUACAO_APORTE: Record<string, { rotulo: string; tom: 'atencao' | 'info' | 'ok' }> = {
  a_devolver: { rotulo: 'A devolver', tom: 'atencao' }, parcial: { rotulo: 'Devolvido em parte', tom: 'info' }, devolvido: { rotulo: 'Devolvido', tom: 'ok' },
};

/** Aportes que geram valor a receber (de empresa ou de sócio), pela data do aporte. Sem nenhum, o bloco não aparece. */
function AportesADevolver({ q, confirmar }: { q: { de?: string; ate?: string }; confirmar: (p: PedidoConfirmacao) => void }) {
  const lista = useConsulta(`financeiro/aportes?${JSON.stringify(q)}`, () => financeiro.aportes(q));
  const [devolver, setDevolver] = useState<Aporte | null>(null);
  const [historico, setHistorico] = useState<string | null>(null);
  const aberto = lista.dados?.itens.find((a) => a.id === historico) ?? null;
  const partes = (a: Aporte) => `${dataCurta(a.data, { ano: true })} · ${origemAporte(a)} → ${EMPRESA[a.destino_empresa]}`;
  const situacao = (a: Aporte) => { const s = SITUACAO_APORTE[a.situacao]; return s ? <Etiqueta tom={s.tom}>{s.rotulo}</Etiqueta> : null; };
  const acoes = (a: Aporte) => (
    <span class="linha" style={{ gap: '4px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {a.devolucoes.length > 0 && <Botao tamanho="p" variante="fantasma" aria-label={`Ver devoluções de ${a.descricao}`} onClick={() => setHistorico(a.id)}>Ver devoluções</Botao>}
      {Number(a.saldo) > 0 && <Botao tamanho="p" aria-label={`Registrar devolução de ${a.descricao}`} onClick={() => setDevolver(a)}>Registrar devolução</Botao>}
    </span>
  );
  const colunas: Coluna<Aporte>[] = [
    { id: 'descricao', titulo: 'Aporte', celula: (a) => <><span class="principal-celula">{a.descricao}</span><span class="sub">{partes(a)}</span></> },
    { id: 'valor', titulo: 'Valor', numero: true, celula: (a) => <span class="num">{moeda(a.valor)}</span> },
    { id: 'devolvido', titulo: 'Devolvido', numero: true, celula: (a) => <span class="num">{moeda(a.devolvido)}</span> },
    { id: 'saldo', titulo: 'Falta devolver', numero: true, celula: (a) => <span class="num forte">{moeda(a.saldo)}</span> },
    { id: 'situacao', titulo: 'Situação', celula: situacao },
    { id: 'acoes', titulo: '', celula: acoes },
  ];
  return (
    <>
      <Dados consulta={lista} recurso="Os aportes" compacto esqueleto={<></>}>
        {(r: ListaAportes) => {
          const itens = r.itens.filter((a) => a.reembolsavel && !a.cancelado_em);
          if (!itens.length) return null;
          return (
            <Cartao justo titulo="Aportes a devolver" descricao={`Só registro: o painel não transfere dinheiro.${q.de || q.ate ? ' Aportes feitos no período escolhido.' : ''}`}>
              <Tabela rotulo="Aportes a devolver" colunas={colunas} linhas={itens} chave={(a) => a.id}
                movel={(a) => (
                  <div class="pilha pilha--p">
                    <span class="linha linha--entre"><strong>{a.descricao}</strong>{situacao(a)}</span>
                    <span class="fraco">{partes(a)}</span>
                    <span class="fraco">Aporte de {moeda(a.valor)} · devolvido {moeda(a.devolvido)} · <strong>falta {moeda(a.saldo)}</strong></span>
                    {acoes(a)}
                  </div>
                )} />
            </Cartao>
          );
        }}
      </Dados>
      <FormDevolucao aporte={devolver} aoFechar={() => setDevolver(null)} />
      {aberto && <Devolucoes a={aberto} confirmar={confirmar} aoFechar={() => setHistorico(null)} />}
    </>
  );
}

/** Histórico das devoluções de um aporte. A cancelada continua na lista, riscada, sem abater. */
function Devolucoes({ a, confirmar, aoFechar }: { a: Aporte; confirmar: (p: PedidoConfirmacao) => void; aoFechar: () => void }) {
  const cancelar = (d: DevolucaoAporte) => confirmar({
    titulo: `Cancelar a devolução de ${moeda(d.valor)}?`, texto: 'O valor volta a faltar devolver. Nenhum dinheiro é movimentado, e o registro fica no histórico como cancelado.', confirmar: 'Cancelar devolução', perigo: true,
    motivo: { rotulo: 'Motivo' }, acao: async (m) => { await financeiro.cancelarDevolucao(d.id, m); atualizarFinanceiro(); }, sucesso: 'Devolução cancelada.',
  });
  return (
    <Gaveta aberta aoFechar={aoFechar} titulo="Devoluções do aporte" subtitulo={a.descricao}>
      <div class="pilha">
        <div class="fin-valores">
          <div><span>Aporte</span><strong class="num">{moeda(a.valor)}</strong></div>
          <div><span>Devolvido</span><strong class="num">{moeda(a.devolvido)}</strong></div>
          <div><span>Falta devolver</span><strong class="num">{moeda(a.saldo)}</strong></div>
        </div>
        <ul class="lista" aria-label="Histórico das devoluções">
          {a.devolucoes.map((d) => (
            <li key={d.id} class="lista__item">
              <span class="lista__texto">
                <strong style={d.cancelado_em ? { textDecoration: 'line-through' } : undefined}>{moeda(d.valor)} em {dataCurta(d.data, { ano: true })}</strong>
                {d.descricao && <span>{d.descricao}</span>}
                {(d.conta_origem || d.conta_destino) && <span class="fraco">{d.conta_origem?.apelido ?? 'Conta não informada'} → {d.conta_destino?.apelido ?? 'conta não informada'}</span>}
                {d.arquivo_id && <span><ArquivoLink id={d.arquivo_id} /></span>}
                {d.cancelado_em && <span class="fraco">Cancelada em {dataHora(d.cancelado_em)}{d.cancelado_motivo ? `: ${d.cancelado_motivo}` : ''}</span>}
              </span>
              {!d.cancelado_em && <Botao tamanho="p" variante="fantasma" aria-label={`Cancelar devolução de ${moeda(d.valor)}`} onClick={() => cancelar(d)}>Cancelar</Botao>}
            </li>
          ))}
        </ul>
      </div>
    </Gaveta>
  );
}

function Pagador({ i }: { i: ItemRessarcimento }) {
  // 17/11 (pedido do dono): só a empresa — sem conta nem "pessoal".
  if (!i.pagador_empresa) return <span class="fin-falta">Não identificado</span>;
  return <span>{EMPRESA[i.pagador_empresa]}</span>;
}

/** Uma linha do cálculo: despesa paga (rateio), aporte que gera valor a receber (100%), ajuste manual (100%) ou
 * pagamento recebido (abate). Tudo numa tabela só, em ordem de data. */
type Linha = {
  chave: string; data: string | null; tipo: 'Despesa' | 'Aporte' | 'Ajuste manual' | 'Pagamento recebido' | 'Devolução de aporte';
  descricao: string; valor: number; pagador: ComponentChildren; responsavel: string; pct: string | null; receber: number;
  riscado?: number; pendencia?: boolean; despesa_id?: string; arquivo_id?: string | null; lancamento_id?: string;
};

function Calculo({ empresa, r, confirmar, aoFechar, abrir }: { empresa: EmpresaPagadora | null; r: SaldosEntreEmpresas; confirmar: (p: PedidoConfirmacao) => void; aoFechar: () => void; abrir: (despesaId: string) => void }) {
  const ajustados = useMemo(() => new Map(r.substituidos.map((s) => [s.pagamento_id, s.ajuste_valor])), [r.substituidos]);
  // Todos os aportes feitos no período (também os que não geram valor a receber): só para o total desembolsado.
  const qa = { de: r.de ?? undefined, ate: r.ate ?? undefined };
  const todosAportes = useConsulta(empresa ? `financeiro/aportes?${JSON.stringify(qa)}` : null, () => financeiro.aportes(qa));
  const despesas = empresa ? r.calculo.empresas[empresa].itens : [];
  // 0056: por padrão só o que mexe no valor a receber; "Mostrar todos os pagamentos" traz também os de R$ 0,00.
  const [todos, setTodos] = useState(false);
  const linhas = useMemo<Linha[]>(() => {
    if (!empresa) return [];
    const l: Linha[] = despesas.map((i): Linha => {
      const aj = ajustados.get(i.pagamento_id);
      return {
        chave: `d-${i.pagamento_id}`, data: i.data_pagamento, tipo: 'Despesa', descricao: i.descricao, valor: Number(i.valor_original),
        pagador: <Pagador i={i} />, responsavel: RESPONSAVEL[i.responsavel] ?? i.responsavel, pct: pct(i.percentual_ressarcimento),
        receber: Number(aj ?? i.valor_a_receber), riscado: aj ? Number(i.valor_a_receber) : undefined, pendencia: !!i.pendencia, despesa_id: i.despesa_id,
      };
    }).filter((x) => todos || centavos(x.receber) !== 0 || (x.riscado !== undefined && centavos(x.riscado) !== 0)); // R$ 0,00 a receber não mexe no repasse
    for (const a of r.aportes ?? []) {
      if (a.origem_empresa !== empresa) continue;
      l.push({ chave: `a-${a.id}`, data: a.data, tipo: 'Aporte', descricao: a.descricao, valor: Number(a.valor), pagador: EMPRESA[empresa],
        responsavel: EMPRESA[a.destino_empresa], pct: '100%', receber: Number(a.valor), arquivo_id: a.arquivo_id });
      for (const d of a.devolucoes ?? []) {
        if (d.cancelado_em) continue;
        l.push({ chave: `v-${d.id}`, data: d.data, tipo: 'Devolução de aporte', descricao: d.descricao || a.descricao, valor: Number(d.valor),
          pagador: EMPRESA[a.destino_empresa], responsavel: EMPRESA[a.destino_empresa], pct: null, receber: -Number(d.valor), arquivo_id: d.arquivo_id });
      }
    }
    for (const x of r.lancamentos) {
      if (x.pagamento_id || x.credor !== empresa) continue;
      const ajuste = x.tipo === 'ajuste';
      l.push({ chave: `l-${x.id}`, data: x.data, tipo: ajuste ? 'Ajuste manual' : 'Pagamento recebido', descricao: x.descricao, valor: Number(x.valor),
        pagador: ajuste ? '—' : EMPRESA[x.devedor], responsavel: EMPRESA[x.devedor], pct: ajuste ? '100%' : null,
        receber: ajuste ? Number(x.valor) : -Number(x.valor), arquivo_id: x.arquivo_id, lancamento_id: x.id });
    }
    for (const x of r.acertos_antigos) {
      if (x.credor !== empresa) continue;
      l.push({ chave: `o-${x.id}`, data: x.data, tipo: 'Pagamento recebido', descricao: x.descricao, valor: Number(x.valor),
        pagador: EMPRESA[x.devedor], responsavel: EMPRESA[x.devedor], pct: null, receber: -Number(x.valor) });
    }
    // Ordem de data (sem data no fim).
    return l.sort((a, b) => (a.data ?? '9999').localeCompare(b.data ?? '9999'));
  }, [empresa, r, ajustados, despesas, todos]);
  if (!empresa) return null;
  const total = linhas.reduce((t, x) => t + centavos(x.receber), 0) / 100;
  const pagas = despesas.reduce((t, i) => t + centavos(i.valor_original), 0) / 100;
  const semValor = despesas.filter((i) => centavos(ajustados.get(i.pagamento_id) ?? i.valor_a_receber) === 0 && !(ajustados.has(i.pagamento_id) && centavos(i.valor_a_receber) !== 0)).length;
  const aportesFeitos = (todosAportes.dados as ListaAportes | null | undefined)?.itens.filter((a) => !a.cancelado_em && a.origem_empresa === empresa)
    ?? (r.aportes ?? []).filter((a) => a.origem_empresa === empresa);
  const aportado = aportesFeitos.reduce((t, a) => t + centavos(a.valor), 0) / 100;
  const periodo = r.de || r.ate ? ` · pagos ${r.de ? `de ${dataCurta(r.de, { ano: true })} ` : ''}${r.ate ? `até ${dataCurta(r.ate, { ano: true })}` : ''}` : '';
  const cancelar = (id: string) => confirmar({
    titulo: 'Cancelar este lançamento?', texto: 'O valor a receber volta a ser calculado sem ele. Fica no histórico com o motivo.', confirmar: 'Cancelar lançamento', perigo: true,
    motivo: { rotulo: 'Motivo' }, acao: async (m) => { await financeiro.cancelarLancamentoRepasse(id, m); atualizarFinanceiro(); }, sucesso: 'Lançamento cancelado.',
  });
  return (
    <Gaveta aberta largura="larga" aoFechar={aoFechar} titulo={`Cálculo · ${EMPRESA[empresa]} a receber`}
      subtitulo={`${plural(linhas.length, 'lançamento', 'lançamentos')}${periodo}`}>
      {linhas.length === 0 && despesas.length === 0 && aportado === 0 ? <Vazio compacto titulo="Nada a receber no período" /> : (
        <div class="fin-calculo-corpo">
        {/* Totais (0056): bloco compacto e alinhado; desembolsado e a receber nunca se misturam. */}
        <dl class="fin-calculo-totais">
          <dt>Despesas pagas</dt><dd class="num">{moeda(pagas)}</dd>
          <dt>Aportes realizados</dt><dd class="num">{moeda(aportado)}</dd>
          <dt><strong>Total desembolsado</strong></dt><dd class="num"><strong>{moeda(pagas + aportado)}</strong></dd>
          <dt><strong>Total a receber</strong></dt><dd class="num"><strong>{moeda(total)}</strong></dd>
        </dl>
        {semValor > 0 && (
          <p class="fraco" style={{ margin: 0 }}>
            {todos ? 'Mostrando todos os pagamentos. ' : `${plural(semValor, 'pagamento', 'pagamentos')} sem valor a receber fora da lista. `}
            <button type="button" class="link" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar só o que entra no valor' : 'Mostrar todos os pagamentos'}</button>
          </p>
        )}
        <div class="tabela-rolagem fin-calculo">
          <table class="tabela" aria-label={`Cálculo do que ${EMPRESA[empresa]} tem a receber`}>
            <thead>
              <tr>
                <th>Data</th><th>Descrição</th><th>Tipo</th><th class="num">Valor</th><th data-prioridade="media">Pagador</th>
                <th data-prioridade="media">Responsabilidade</th><th class="num">%</th><th class="num">A receber</th><th />
              </tr>
            </thead>
            <tbody>
              {linhas.map((x) => {
                const abre = x.despesa_id;
                return (
                  <tr key={x.chave} {...(abre ? { tabIndex: 0, title: 'Abrir a despesa de origem', style: { cursor: 'pointer' },
                    onClick: () => abrir(abre), onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter') abrir(abre); } } : {})}>
                    <td>{x.data ? dataCurta(x.data) : <span class="fraco">sem data</span>}</td>
                    <td>{x.descricao}{x.pendencia && <span class="sub"><Etiqueta tom="atencao">conferir</Etiqueta></span>}</td>
                    <td>{x.tipo === 'Despesa' ? x.tipo : <Etiqueta tom={x.receber < 0 ? 'ok' : 'info'}>{x.tipo}</Etiqueta>}{x.arquivo_id && <span class="sub"><ArquivoLink id={x.arquivo_id} /></span>}</td>
                    <td class="num">{moeda(x.valor)}</td>
                    <td data-prioridade="media">{x.pagador}</td>
                    <td data-prioridade="media">{x.responsavel}</td>
                    <td class="num">{x.pct ?? '—'}</td>
                    <td class="num forte">{x.receber < 0 ? `− ${moeda(-x.receber)}` : x.riscado !== undefined ? <><s class="fraco">{moeda(x.riscado)}</s> {moeda(x.receber)}</> : moeda(x.receber)}</td>
                    <td class="num">{x.lancamento_id && <Botao tamanho="p" variante="fantasma" onClick={(e: Event) => { e.stopPropagation(); cancelar(x.lancamento_id!); }}>Cancelar</Botao>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </div>
      )}
    </Gaveta>
  );
}
