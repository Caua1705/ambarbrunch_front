// Repasses entre ÂMBAR, ROLL e ÂMBARXROLL (0053, 08/12/2026). Valores PRONTOS do backend
// (GET /admin/financeiro/entre-empresas/saldos?de=&ate=); o painel não recalcula.
//  - Automático, pagamento a pagamento: QUEM PAGOU × QUEM É RESPONSÁVEL (rateio da configuração, padrão 50/50 a partir de
//    26/10/2026). A conta conjunta pagando despesa de UM lado: esse lado deve 100% à ÂMBARXROLL (credora).
//  - Bruto = automático + ajustes manuais; Pago = baixas registradas (parciais ou integrais, com comprovante); Saldo
//    líquido = o que sobra compensando os dois sentidos de cada par.
//  - Ajuste ligado a um pagamento SUBSTITUI o automático daquele pagamento (nunca soma por cima; um por pagamento).
//  - Revisão: pagamentos com conta pessoal sem decisão, sem pagador, com pagador só da importação e os casos apontados
//    na auditoria (mixer de R$ 236). Nada é classificado sozinho: cada decisão é da pessoa, com confirmação.
import { useMemo, useState } from 'preact/hooks';
import { Plus } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, plural, dataCurta, hojeISO, inicioMes, fimMes, somarMeses } from '../../lib/formato';
import { Gaveta, type PedidoConfirmacao } from '../../ui/camadas';
import { Botao, Cartao, Etiqueta } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import type { EmpresaPagadora, ItemRessarcimento, ItemRevisao, Ressarcimentos, RevisaoRepasses, SaldosEntreEmpresas } from '../../lib/tipos/financeiro';
import { RESPONSAVEL, EMPRESA, TRATAMENTO, atualizarFinanceiro, rotuloConta, useContasPagadoras } from './comum';
import { DetalheDespesa } from './DetalheDespesa';
import { EMPRESAS, FormLancamento, type InicialLancamento } from './EntreEmpresas';

type Periodo = 'todo' | 'mes' | 'anterior' | 'personalizado';
const pct = (v: string | number) => `${Math.round(Number(v) * 100)}%`;
const PENDENCIA: Record<string, { titulo: string; texto: string }> = {
  sem_pagador: { titulo: 'Sem pagador identificado', texto: 'Defina a conta que pagou: até lá o pagamento não entra no cálculo.' },
  antes_da_divisao: { titulo: 'Despesa conjunta paga antes de 26/10', texto: 'A ROLL só participa das despesas conjuntas a partir de 26/10/2026: não é cobrada aqui. Confira se a responsabilidade está certa.' },
};

function intervalo(p: Periodo, de: string, ate: string): { de?: string; ate?: string } {
  const mes = inicioMes(hojeISO());
  if (p === 'mes') return { de: mes, ate: fimMes(mes) };
  if (p === 'anterior') { const a = somarMeses(mes, -1); return { de: a, ate: fimMes(a) }; }
  if (p === 'personalizado') return { de: de || undefined, ate: ate || undefined };
  return {};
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
        <select class="selecao selecao--auto" aria-label="Período" value={periodo} onChange={(e) => setPeriodo(e.currentTarget.value as Periodo)}>
          <option value="todo">Todo o período</option>
          <option value="mes">Este mês</option>
          <option value="anterior">Mês anterior</option>
          <option value="personalizado">Escolher datas…</option>
        </select>
        {periodo === 'personalizado' && (
          <>
            <input type="date" class="entrada entrada--data" aria-label="De" value={de} onChange={(e) => setDe(e.currentTarget.value)} />
            <input type="date" class="entrada entrada--data" aria-label="Até" value={ate} onChange={(e) => setAte(e.currentTarget.value)} />
          </>
        )}
        <div class="barra-ferramentas__acoes">
          <Botao tamanho="p" onClick={() => setLancar({ tipo: 'ajuste', devedor: 'roll', credor: 'ambar' })}>Ajuste manual</Botao>
          <Botao tamanho="p" variante="primario" icone={<Plus aria-hidden="true" />} onClick={() => setLancar({ tipo: 'pagamento', devedor: 'roll', credor: 'ambar' })}>Registrar pagamento</Botao>
        </div>
      </div>
      {invalido ? <Cartao><Vazio compacto titulo="Período inválido">A data inicial é depois da final.</Vazio></Cartao> : (
        <Dados consulta={dados} recurso="Os repasses" esqueleto={<Cartao><Esqueleto linhas={3} /></Cartao>}>
          {(r: SaldosEntreEmpresas) => (
            <>
              <div class="fin-repasses">
                {EMPRESAS.map((e) => <CartaoEmpresa key={e} e={e} r={r} verCalculo={() => setCalculo(e)} />)}
              </div>
              <Pares r={r} lancar={setLancar} />
              <Lancamentos r={r} confirmar={confirmar} />
              <Pendencias r={r.calculo} abrir={setDespesa} />
              <Calculo empresa={calculo} r={r} aoFechar={() => setCalculo(null)}
                abrir={(id) => { setCalculo(null); setDespesa(id); }}
                ajustar={(i) => { setCalculo(null); setLancar({ tipo: 'ajuste', devedor: (i.devedor ?? 'roll') as EmpresaPagadora, credor: (i.pagador_empresa ?? 'ambar') as EmpresaPagadora, valor: i.valor_a_receber, descricao: `Ajuste: ${i.descricao}`, pagamento: { id: i.pagamento_id, descricao: i.descricao, automatico: i.valor_a_receber } }); }} />
              <p class="fraco" style={{ margin: 0 }}>
                Rateio das despesas conjuntas: ÂMBAR {Number(r.rateio.ambar)}% · ROLL {Number(r.rateio.roll)}%{r.rateio.configurado ? '' : ' (padrão)'}, a partir de {dataCurta(r.inicio_divisao, { ano: true })}.
                Faturamento (PDV e Rapidex) não gera repasse automático.
              </p>
            </>
          )}
        </Dados>
      )}
      <Revisao confirmar={confirmar} abrir={setDespesa} lancar={setLancar} />
      <FormLancamento inicial={lancar} aoFechar={() => setLancar(null)} />
      <DetalheDespesa id={despesa} aoFechar={() => setDespesa(null)} confirmar={confirmar} />
    </>
  );
}

function CartaoEmpresa({ e, r, verCalculo }: { e: EmpresaPagadora; r: SaldosEntreEmpresas; verCalculo: () => void }) {
  const x = r.empresas[e];
  const saldo = Number(x.saldo_liquido);
  return (
    <Cartao titulo={EMPRESA[e]}>
      <p class="fin-saldo" style={{ marginBottom: '8px' }}>
        <span class="fraco">{saldo > 0 ? 'Saldo líquido a receber' : saldo < 0 ? 'Saldo líquido a pagar' : 'Saldo líquido'}</span><br />
        <strong class="num">{moeda(Math.abs(saldo))}</strong>
      </p>
      <table class="tabela tabela--compacta" aria-label={`Repasses de ${EMPRESA[e]}`}>
        <tbody>
          <tr><td>A receber (bruto)</td><td class="num">{moeda(x.a_receber_bruto)}</td></tr>
          <tr><td>Já recebido</td><td class="num">{moeda(x.recebido)}</td></tr>
          <tr><td>A pagar (bruto)</td><td class="num">{moeda(x.a_pagar_bruto)}</td></tr>
          <tr><td>Já pago</td><td class="num">{moeda(x.pago)}</td></tr>
        </tbody>
      </table>
      <div style={{ marginTop: '10px' }}><Botao tamanho="p" onClick={verCalculo}>Ver cálculo</Botao></div>
    </Cartao>
  );
}

function Pares({ r, lancar }: { r: SaldosEntreEmpresas; lancar: (i: InicialLancamento) => void }) {
  return (
    <Cartao titulo="Entre quem">
      <div class="tabela-rolagem">
        <table class="tabela" aria-label="Saldos entre empresas">
          <thead><tr><th>Situação</th><th class="num" data-prioridade="media">Bruto</th><th class="num" data-prioridade="media">Pago</th><th class="num">Saldo</th><th /></tr></thead>
          <tbody>
            {r.pares.map((p) => {
              const ida = p.sentidos.find((s) => s.devedor === p.devedor) ?? p.sentidos[0];
              const volta = p.sentidos.find((s) => s !== ida)!;
              const bruto = Number(ida.bruto) - Number(volta.bruto);
              const pago = Number(ida.pago) - Number(volta.pago);
              return (
                <tr key={p.empresas.join('-')}>
                  <td>{p.devedor ? <><strong>{EMPRESA[p.devedor]}</strong> deve à <strong>{EMPRESA[p.credor!]}</strong></> : <span class="fraco">{EMPRESA[p.empresas[0]]} × {EMPRESA[p.empresas[1]]}: zerado</span>}</td>
                  <td class="num" data-prioridade="media">{moeda(Math.abs(bruto))}</td>
                  <td class="num" data-prioridade="media">{moeda(Math.abs(pago))}</td>
                  <td class="num forte">{moeda(p.saldo)}</td>
                  <td class="num">
                    {p.devedor && (
                      <Botao tamanho="p" variante="fantasma" onClick={() => lancar({ tipo: 'pagamento', devedor: p.devedor!, credor: p.credor!, valor: p.saldo, descricao: `Repasse ${EMPRESA[p.devedor!]} → ${EMPRESA[p.credor!]}` })}>Registrar pagamento</Botao>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Cartao>
  );
}

function Lancamentos({ r, confirmar }: { r: SaldosEntreEmpresas; confirmar: (p: PedidoConfirmacao) => void }) {
  if (!r.lancamentos.length && !r.acertos_antigos.length) return null;
  return (
    <Cartao titulo="Pagamentos e ajustes registrados" acoes={<Etiqueta>{plural(r.lancamentos.length + r.acertos_antigos.length, 'registro', 'registros')}</Etiqueta>}>
      <div class="tabela-rolagem">
        <table class="tabela" aria-label="Pagamentos e ajustes de repasse">
          <thead><tr><th>Data</th><th>Tipo</th><th>De → Para</th><th data-prioridade="media">Descrição</th><th class="num">Valor</th><th /></tr></thead>
          <tbody>
            {r.lancamentos.map((l) => (
              <tr key={l.id}>
                <td>{dataCurta(l.data)}</td>
                <td>{l.tipo === 'pagamento' ? <Etiqueta tom="ok">Pagamento</Etiqueta> : <Etiqueta tom="info">{l.pagamento_id ? 'Ajuste do pagamento' : 'Ajuste'}</Etiqueta>}{l.arquivo_id && <span class="sub"><ArquivoLink id={l.arquivo_id} /></span>}</td>
                <td>{EMPRESA[l.devedor]} → {EMPRESA[l.credor]}{l.conta_origem || l.conta_destino ? <span class="sub fraco">{rotuloConta(l.conta_origem)} → {rotuloConta(l.conta_destino)}</span> : null}</td>
                <td data-prioridade="media">{l.descricao}</td>
                <td class="num">{moeda(l.valor)}</td>
                <td class="num">
                  <Botao tamanho="p" variante="fantasma" onClick={() => confirmar({
                    titulo: 'Cancelar este registro?', texto: 'O saldo volta a ser calculado sem ele. Fica no histórico com o motivo.', confirmar: 'Cancelar registro', perigo: true,
                    motivo: { rotulo: 'Motivo' }, acao: async (m) => { await financeiro.cancelarLancamentoRepasse(l.id, m); atualizarFinanceiro(); }, sucesso: 'Registro cancelado.',
                  })}>Cancelar</Botao>
                </td>
              </tr>
            ))}
            {r.acertos_antigos.map((a) => (
              <tr key={a.id}>
                <td>{dataCurta(a.data)}</td><td><Etiqueta>Acerto antigo</Etiqueta></td><td>{EMPRESA[a.devedor]} → {EMPRESA[a.credor]}</td>
                <td data-prioridade="media">{a.descricao}</td><td class="num">{moeda(a.valor)}</td><td />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Cartao>
  );
}

export function ArquivoLink({ id }: { id: string }) {
  return (
    <button type="button" class="link" onClick={async () => {
      try { const u = await financeiro.urlArquivo(id); window.open(u.url, '_blank', 'noopener'); } catch { /* o cliente da API já avisa o erro */ }
    }}>comprovante</button>
  );
}

function Pendencias({ r, abrir }: { r: Ressarcimentos; abrir: (id: string) => void }) {
  const lista = Object.entries(r.pendencias ?? {}).filter(([k, p]) => p && p.quantidade > 0 && PENDENCIA[k]);
  if (!lista.length) return null;
  return (
    <Cartao titulo="Fora do cálculo" acoes={<Etiqueta tom="atencao">{plural(lista.reduce((t, [, p]) => t + (p?.quantidade ?? 0), 0), 'pagamento', 'pagamentos')}</Etiqueta>}>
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

function Calculo({ empresa, r, aoFechar, abrir, ajustar }: { empresa: EmpresaPagadora | null; r: SaldosEntreEmpresas; aoFechar: () => void; abrir: (despesaId: string) => void; ajustar: (i: ItemRessarcimento) => void }) {
  const itens = empresa ? r.calculo.empresas[empresa].itens : [];
  const ajustes = useMemo(() => new Map(r.substituidos.map((s) => [s.pagamento_id, s])), [r.substituidos]);
  const gasto = useMemo(() => itens.reduce((t, i) => t + Math.round(Number(i.valor_original) * 100), 0) / 100, [itens]);
  if (!empresa) return null;
  const periodo = r.de || r.ate ? ` · pagos ${r.de ? `de ${dataCurta(r.de, { ano: true })} ` : ''}${r.ate ? `até ${dataCurta(r.ate, { ano: true })}` : ''}` : '';
  return (
    <Gaveta aberta largura="larga" aoFechar={aoFechar} titulo={`Cálculo · pago por ${EMPRESA[empresa]}`}
      subtitulo={`${plural(itens.length, 'pagamento', 'pagamentos')}${periodo}`}>
      <p class="fraco" style={{ margin: '0 0 12px' }}>
        Despesas pagas por {EMPRESA[empresa]}. "A receber" é a parte de quem é responsável pelo gasto. "Ajustar" troca o valor automático de um pagamento: o ajuste substitui, nunca soma.
      </p>
      {itens.length === 0 ? <Vazio compacto titulo="Nenhum pagamento no período" /> : (
        <div class="tabela-rolagem fin-calculo">
          <table class="tabela" aria-label={`Cálculo dos pagamentos de ${EMPRESA[empresa]}`}>
            <thead>
              <tr>
                <th>Pago em</th><th>Despesa</th><th class="num">Valor pago</th>
                <th data-prioridade="media">Responsabilidade</th><th class="num">%</th><th class="num">A receber</th><th />
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => {
                const aj = ajustes.get(i.pagamento_id);
                return (
                  <tr key={i.pagamento_id} tabIndex={0} title="Abrir a despesa de origem" style={{ cursor: 'pointer' }}
                    onClick={() => abrir(i.despesa_id)} onKeyDown={(e) => { if (e.key === 'Enter') abrir(i.despesa_id); }}>
                    <td>{i.data_pagamento ? dataCurta(i.data_pagamento) : <span class="fraco">sem data</span>}</td>
                    <td>{i.descricao}{i.devedor && Number(i.valor_a_receber) > 0 && <span class="sub fraco">{EMPRESA[i.devedor]} deve</span>}</td>
                    <td class="num">{moeda(i.valor_original)}</td>
                    <td data-prioridade="media">{RESPONSAVEL[i.responsavel] ?? i.responsavel}</td>
                    <td class="num">{pct(i.percentual_ressarcimento)}</td>
                    <td class="num forte">
                      {aj ? <><s class="fraco">{moeda(i.valor_a_receber)}</s><span class="sub"><Etiqueta tom="info">{`ajustado: ${moeda(aj.ajuste_valor)}`}</Etiqueta></span></> : moeda(i.valor_a_receber)}
                    </td>
                    <td class="num">
                      {!aj && <Botao tamanho="p" variante="fantasma" onClick={(e: Event) => { e.stopPropagation(); ajustar(i); }}>Ajustar</Botao>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td /><td><strong>Total</strong></td>
                <td class="num forte" title="Total pago">{moeda(gasto)}</td>
                <td data-prioridade="media" /><td />
                <td class="num forte" title="Total a receber (automático)">{moeda(r.calculo.empresas[empresa].a_receber)}</td><td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Gaveta>
  );
}

// --- revisão: decisões pendentes (nada muda sozinho) ---------------------------------------------------------------

function Revisao({ confirmar, abrir, lancar }: { confirmar: (p: PedidoConfirmacao) => void; abrir: (id: string) => void; lancar: (i: InicialLancamento) => void }) {
  const dados = useConsulta('financeiro/revisao-repasses', () => financeiro.revisaoRepasses());
  const contas = useContasPagadoras();
  const [importados, setImportados] = useState(false);
  const conjuntas = (contas.dados?.itens ?? []).filter((c) => c.status === 'ativa' && c.parte === 'conjunta');
  const todas = (contas.dados?.itens ?? []).filter((c) => c.status === 'ativa');

  const tratar = (i: ItemRevisao, t: 'reembolsar' | 'aporte' | 'sem_reembolso') => confirmar({
    titulo: `${TRATAMENTO[t]}?`,
    texto: <>{i.descricao} · {moeda(i.valor)} pago com a conta {rotuloConta(i.conta)}.{t === 'reembolsar' ? ' A empresa passa a dever esse valor ao sócio.' : t === 'aporte' ? ' Vira capital do sócio na empresa (não gera dívida).' : ' Ninguém deve nada a ninguém por este pagamento.'}</>,
    confirmar: 'Confirmar', acao: async () => { await financeiro.definirTratamento(i.pagamento_id, { versao: i.versao ?? 1, tratamento: t, valor_reembolso: t === 'reembolsar' ? i.valor : null }); atualizarFinanceiro(); },
    sucesso: 'Decisão registrada.',
  });
  const corrigirPagador = (i: ItemRevisao, contaId: string) => {
    const conta = todas.find((c) => c.id === contaId);
    if (!conta) return;
    confirmar({
      titulo: 'Corrigir o pagador?', texto: <>{i.descricao} · {moeda(i.valor)} passa a ser pago por <strong>{rotuloConta(conta)}</strong>. Os repasses são recalculados.</>,
      confirmar: 'Corrigir pagador', acao: async () => { await financeiro.definirPagador(i.pagamento_id, contaId, i.versao); atualizarFinanceiro(); }, sucesso: 'Pagador corrigido.',
    });
  };
  const seletor = (i: ItemRevisao, lista = todas, rotulo = 'Corrigir pagador…') => (
    <select class="selecao selecao--auto" aria-label={`Pagador de ${i.descricao}`} value="" onChange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; corrigirPagador(i, v); }}>
      <option value="">{rotulo}</option>
      {lista.map((c) => <option key={c.id} value={c.id}>{rotuloConta(c)}</option>)}
    </select>
  );

  return (
    <Dados consulta={dados} recurso="A revisão" esqueleto={<Cartao><Esqueleto linhas={2} /></Cartao>}>
      {(rv: RevisaoRepasses) => {
        const total = rv.pessoais_a_definir.quantidade + rv.sem_pagador.quantidade + rv.casos.filter((c) => !c.resolvido).length;
        return (
          <Cartao titulo="Para decidir" descricao="Nada aqui muda sozinho: cada item espera a decisão de vocês."
            acoes={total ? <Etiqueta tom="atencao">{plural(total, 'item', 'itens')}</Etiqueta> : <Etiqueta tom="ok">em dia</Etiqueta>}>
            <div class="pilha pilha--p">
              {rv.casos.map((c) => (
                <section key={c.chave}>
                  <h3 class="secao-titulo">{c.titulo} {c.resolvido ? <Etiqueta tom="ok">corrigido</Etiqueta> : <Etiqueta tom="atencao">a decidir</Etiqueta>}</h3>
                  <p class="fraco" style={{ margin: '0 0 6px' }}>{c.texto}</p>
                  <p style={{ margin: '0 0 6px' }}>Hoje: pago por <strong>{c.pagamento.pagador_empresa ? EMPRESA[c.pagamento.pagador_empresa] : 'não identificado'}</strong>, responsabilidade <strong>{RESPONSAVEL[c.pagamento.responsavel] ?? c.pagamento.responsavel}</strong>.</p>
                  {!c.resolvido && (
                    <div class="linha" style={{ gap: '8px', flexWrap: 'wrap' }}>
                      {conjuntas.length ? seletor(c.pagamento, conjuntas, 'Foi pago pela ÂMBARXROLL: escolher a conta…') : <span class="fraco">Cadastre a conta da ÂMBARXROLL em Configurações para corrigir o pagador.</span>}
                      <Botao tamanho="p" variante="fantasma" onClick={() => lancar({ tipo: 'ajuste', devedor: 'roll', credor: 'ambarxroll', valor: c.pagamento.valor, descricao: c.titulo, pagamento: { id: c.pagamento.pagamento_id, descricao: c.pagamento.descricao, automatico: '0.00' } })}>Ou registrar ajuste</Botao>
                      <button type="button" class="link" onClick={() => abrir(c.pagamento.despesa_id)}>abrir a despesa</button>
                    </div>
                  )}
                </section>
              ))}
              {rv.pessoais_a_definir.quantidade > 0 && (
                <section>
                  <h3 class="secao-titulo">Pagos com conta pessoal: reembolso, aporte ou sem reembolso? · {plural(rv.pessoais_a_definir.quantidade, 'pagamento', 'pagamentos')} · {moeda(rv.pessoais_a_definir.valor)}</h3>
                  <div class="tabela-rolagem">
                    <table class="tabela" aria-label="Pagamentos com conta pessoal a definir">
                      <thead><tr><th>Pago em</th><th>Despesa</th><th data-prioridade="media">Conta</th><th class="num">Valor</th><th>Decisão</th></tr></thead>
                      <tbody>
                        {rv.pessoais_a_definir.itens.map((i) => (
                          <tr key={i.pagamento_id}>
                            <td>{i.pago_em ? dataCurta(i.pago_em) : <span class="fraco">sem data</span>}</td>
                            <td><button type="button" class="link" onClick={() => abrir(i.despesa_id)}>{i.descricao}</button></td>
                            <td data-prioridade="media">{rotuloConta(i.conta)}</td>
                            <td class="num">{moeda(i.valor)}</td>
                            <td>
                              <select class="selecao selecao--auto" aria-label={`Decisão sobre ${i.descricao}`} value="" onChange={(e) => { const v = e.currentTarget.value as 'reembolsar' | 'aporte' | 'sem_reembolso'; e.currentTarget.value = ''; if (v) tratar(i, v); }}>
                                <option value="">A definir…</option>
                                <option value="reembolsar">Reembolsar o sócio</option>
                                <option value="aporte">Aporte do sócio</option>
                                <option value="sem_reembolso">Sem reembolso</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
              {rv.sem_pagador.quantidade > 0 && (
                <section>
                  <h3 class="secao-titulo">Sem pagador · {moeda(rv.sem_pagador.valor)}</h3>
                  <ul class="fin-lista-simples">
                    {rv.sem_pagador.itens.map((i) => (
                      <li key={i.pagamento_id} class="linha" style={{ gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <button type="button" class="link" onClick={() => abrir(i.despesa_id)}>{i.descricao}</button>
                        <span class="num">{moeda(i.valor)}</span>{i.pago_em ? <span class="fraco">pago em {dataCurta(i.pago_em)}</span> : null}
                        {seletor(i, todas, 'Definir pagador…')}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {rv.pagador_importado.quantidade > 0 && (
                <section>
                  <h3 class="secao-titulo">
                    Pagador só da importação (sem conta) · {plural(rv.pagador_importado.quantidade, 'pagamento', 'pagamentos')} · {moeda(rv.pagador_importado.valor)}{' '}
                    <button type="button" class="link" onClick={() => setImportados((x) => !x)}>{importados ? 'esconder' : 'ver e corrigir'}</button>
                  </h3>
                  {importados && (
                    <ul class="fin-lista-simples">
                      {rv.pagador_importado.itens.map((i) => (
                        <li key={i.pagamento_id} class="linha" style={{ gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                          <button type="button" class="link" onClick={() => abrir(i.despesa_id)}>{i.descricao}</button>
                          <span class="num">{moeda(i.valor)}</span><span class="fraco">pago por {i.pagador_empresa ? EMPRESA[i.pagador_empresa] : '—'}</span>
                          {seletor(i)}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
              {!total && !rv.pagador_importado.quantidade && <p class="fraco" style={{ margin: 0 }}>Nenhuma decisão pendente.</p>}
            </div>
          </Cartao>
        );
      }}
    </Dados>
  );
}
