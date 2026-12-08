// Repasses entre ÂMBAR, ROLL e ÂMBARXROLL — o layout de 17/11 (cartões "a receber" + cálculo detalhado), com os
// botões Ajuste manual e Registrar pagamento (08/12, pedido do dono: simples, sem blocos extras). Único lugar que mostra
// quanto uma empresa deve à outra. Valores PRONTOS do backend (GET /admin/financeiro/entre-empresas/saldos?de=&ate=):
//  - automático, pagamento a pagamento: QUEM PAGOU × QUEM É RESPONSÁVEL (rateio padrão 50/50 a partir de 26/10/2026);
//    a conta conjunta pagando despesa de um lado só → esse lado deve 100% à ÂMBARXROLL;
//  - ajuste manual (ex.: vendas recebidas pela ROLL que eram da ÂMBARXROLL) e aporte com "gera valor a receber" (o
//    destino deve à origem) somam ao que a empresa tem a receber;
//  - Registrar pagamento (parcial ou integral) abate; o cartão mostra o que ainda falta receber.
// O painel não recalcula. Faturamento (PDV e Rapidex) não gera repasse.
import { useMemo, useState } from 'preact/hooks';
import { Plus } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, plural, dataCurta, hojeISO, inicioMes, fimMes, somarMeses } from '../../lib/formato';
import { Gaveta, type PedidoConfirmacao } from '../../ui/camadas';
import { Botao, Cartao, Etiqueta } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import type { EmpresaPagadora, ItemRessarcimento, SaldosEntreEmpresas } from '../../lib/tipos/financeiro';
import { RESPONSAVEL, EMPRESA, atualizarFinanceiro } from './comum';
import { DetalheDespesa } from './DetalheDespesa';
import { EMPRESAS, FormLancamento, type InicialLancamento } from './EntreEmpresas';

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
      try { const u = await financeiro.urlArquivo(id); window.open(u.url, '_blank', 'noopener'); } catch { /* o cliente da API já avisa o erro */ }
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
            const devendo = r.pares.filter((p) => p.devedor && Number(p.saldo) > 0);
            return (
              <>
                <div class="fin-repasses">
                  {EMPRESAS.map((e) => (
                    <Cartao key={e} titulo={`${EMPRESA[e]} a receber`}>
                      <p class="fin-saldo" style={{ marginBottom: '12px' }}><strong class="num">{moeda(aReceber(r, e))}</strong></p>
                      <Botao tamanho="p" onClick={() => setCalculo(e)}>Ver cálculo</Botao>
                    </Cartao>
                  ))}
                </div>
                <p class="fraco" style={{ margin: 0 }} data-saldo-entre-empresas>
                  {devendo.length
                    ? <>Compensando os dois lados: {devendo.map((p, n) => <span key={p.empresas.join('-')}>{n ? ' · ' : ''}<strong>{EMPRESA[p.devedor!]}</strong> deve <strong class="num">{moeda(p.saldo)}</strong> à <strong>{EMPRESA[p.credor!]}</strong></span>)}.</>
                    : 'Compensando os dois lados, ninguém deve nada.'}
                </p>
                <Pendencias r={r} abrir={setDespesa} />
                <Calculo empresa={calculo} r={r} confirmar={confirmar} aoFechar={() => setCalculo(null)} abrir={(id) => { setCalculo(null); setDespesa(id); }} />
              </>
            );
          }}
        </Dados>
      )}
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

function Pagador({ i }: { i: ItemRessarcimento }) {
  // 17/11 (pedido do dono): só a empresa — sem conta nem "pessoal".
  if (!i.pagador_empresa) return <span class="fin-falta">Não identificado</span>;
  return <span>{EMPRESA[i.pagador_empresa]}</span>;
}

type Outro = { id: string; tipo: 'Ajuste manual' | 'Pagamento recebido' | 'Aporte'; data: string; descricao: string; outra: EmpresaPagadora; valor: number; arquivo_id: string | null; cancelavel: boolean };

function Calculo({ empresa, r, confirmar, aoFechar, abrir }: { empresa: EmpresaPagadora | null; r: SaldosEntreEmpresas; confirmar: (p: PedidoConfirmacao) => void; aoFechar: () => void; abrir: (despesaId: string) => void }) {
  const itens = empresa ? r.calculo.empresas[empresa].itens : [];
  const ajustados = useMemo(() => new Map(r.substituidos.map((s) => [s.pagamento_id, s.ajuste_valor])), [r.substituidos]);
  // Soma da coluna "Valor pago" (inclui os pagamentos com 0%); só exibição, em centavos.
  const gasto = useMemo(() => itens.reduce((t, i) => t + centavos(i.valor_original), 0) / 100, [itens]);
  // Ajustes, aportes e pagamentos recebidos que mexem no que esta empresa tem a receber.
  const outros = useMemo<Outro[]>(() => {
    if (!empresa) return [];
    const l: Outro[] = [];
    for (const x of r.lancamentos) {
      if (x.pagamento_id || x.credor !== empresa) continue;
      const ajuste = x.tipo === 'ajuste';
      l.push({ id: x.id, tipo: ajuste ? 'Ajuste manual' : 'Pagamento recebido', data: x.data, descricao: x.descricao, outra: x.devedor, valor: ajuste ? Number(x.valor) : -Number(x.valor), arquivo_id: x.arquivo_id, cancelavel: true });
    }
    for (const a of r.aportes ?? []) {
      if (a.origem_empresa === empresa) l.push({ id: a.id, tipo: 'Aporte', data: a.data, descricao: a.descricao, outra: a.destino_empresa, valor: Number(a.valor) - Number(a.devolvido), arquivo_id: a.arquivo_id, cancelavel: false });
    }
    for (const x of r.acertos_antigos) {
      if (x.credor === empresa) l.push({ id: x.id, tipo: 'Pagamento recebido', data: x.data, descricao: x.descricao, outra: x.devedor, valor: -Number(x.valor), arquivo_id: null, cancelavel: false });
    }
    return l.sort((a, b) => a.data.localeCompare(b.data));
  }, [empresa, r]);
  if (!empresa) return null;
  const periodo = r.de || r.ate ? ` · pagos ${r.de ? `de ${dataCurta(r.de, { ano: true })} ` : ''}${r.ate ? `até ${dataCurta(r.ate, { ano: true })}` : ''}` : '';
  const cancelar = (o: Outro) => confirmar({
    titulo: 'Cancelar este lançamento?', texto: 'O valor a receber volta a ser calculado sem ele. Fica no histórico com o motivo.', confirmar: 'Cancelar lançamento', perigo: true,
    motivo: { rotulo: 'Motivo' }, acao: async (m) => { await financeiro.cancelarLancamentoRepasse(o.id, m); atualizarFinanceiro(); }, sucesso: 'Lançamento cancelado.',
  });
  return (
    <Gaveta aberta largura="larga" aoFechar={aoFechar} titulo={`Cálculo · ${EMPRESA[empresa]} a receber`}
      subtitulo={`${plural(itens.length, 'pagamento', 'pagamentos')}${periodo}`}>
      {itens.length === 0 ? <Vazio compacto titulo="Nenhuma despesa paga no período" /> : (
        <div class="tabela-rolagem fin-calculo">
          <table class="tabela" aria-label={`Cálculo do que ${EMPRESA[empresa]} tem a receber`}>
            <thead>
              <tr>
                <th>Pago em</th><th>Despesa</th><th class="num">Valor pago</th><th data-prioridade="media">Pagador</th>
                <th data-prioridade="media">Responsabilidade</th><th class="num">%</th><th class="num">A receber</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => {
                const aj = ajustados.get(i.pagamento_id);
                return (
                  <tr key={i.pagamento_id} tabIndex={0} title="Abrir a despesa de origem" style={{ cursor: 'pointer' }}
                    onClick={() => abrir(i.despesa_id)} onKeyDown={(e) => { if (e.key === 'Enter') abrir(i.despesa_id); }}>
                    <td>{i.data_pagamento ? dataCurta(i.data_pagamento) : <span class="fraco">sem data</span>}</td>
                    <td>{i.descricao}{i.pendencia && <span class="sub"><Etiqueta tom="atencao">conferir</Etiqueta></span>}</td>
                    <td class="num">{moeda(i.valor_original)}</td>
                    <td data-prioridade="media"><Pagador i={i} /></td>
                    <td data-prioridade="media">{RESPONSAVEL[i.responsavel] ?? i.responsavel}</td>
                    <td class="num">{pct(i.percentual_ressarcimento)}</td>
                    <td class="num forte">{aj ? <><s class="fraco">{moeda(i.valor_a_receber)}</s> {moeda(aj)}</> : moeda(i.valor_a_receber)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td /><td><strong>Total</strong></td>
                <td class="num forte" title="Total pago">{moeda(gasto)}</td>
                <td data-prioridade="media" /><td data-prioridade="media" /><td />
                <td class="num forte" title="Total a receber das despesas">{moeda(r.calculo.empresas[empresa].a_receber)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {outros.length > 0 && (
        <>
          <h3 class="secao-titulo" style={{ marginTop: '16px' }}>Ajustes, aportes e pagamentos</h3>
          <div class="tabela-rolagem">
            <table class="tabela" aria-label={`Ajustes, aportes e pagamentos de ${EMPRESA[empresa]}`}>
              <thead><tr><th>Data</th><th>Tipo</th><th>Com</th><th data-prioridade="media">Descrição</th><th class="num">Valor</th><th /></tr></thead>
              <tbody>
                {outros.map((o) => (
                  <tr key={`${o.tipo}-${o.id}`}>
                    <td>{dataCurta(o.data)}</td>
                    <td>{o.tipo}{o.arquivo_id && <span class="sub"><ArquivoLink id={o.arquivo_id} /></span>}</td>
                    <td>{EMPRESA[o.outra]}</td>
                    <td data-prioridade="media">{o.descricao}</td>
                    <td class="num">{o.valor < 0 ? `− ${moeda(-o.valor)}` : moeda(o.valor)}</td>
                    <td class="num">{o.cancelavel && <Botao tamanho="p" variante="fantasma" onClick={() => cancelar(o)}>Cancelar</Botao>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p class="fraco" style={{ margin: '12px 0 0' }}>
        {EMPRESA[empresa]} a receber: <strong class="num">{moeda(aReceber(r, empresa))}</strong> (despesas, ajustes e aportes menos o que já foi pago).
        {(r.aportes ?? []).some((a) => a.origem_empresa === empresa) && ' Aporte se cancela em Movimentações → Entre contas.'}
      </p>
    </Gaveta>
  );
}
