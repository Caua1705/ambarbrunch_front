// Equipe (29/12/2026, só o Proprietário): o que cada pessoa tem a receber, a comissão por vendedor e o consumo interno.
// Nada aqui paga. A comissão só vai para a folha depois da prévia e da confirmação (FolhaComissao.tsx, 0099); o consumo
// registra apenas o acerto que já aconteceu.
import { useState } from 'preact/hooks';
import { invalidar, useConsulta } from '../../lib/consulta';
import { financeiroEquipe, type Comissoes, type ConsumoInterno, type FiltroComissoes, type PessoaConsumo, type VendedorComissao } from '../../lib/api/financeiroEquipe';
import { dataCurta, fimMes, hojeISO, inicioMes, moeda, paraDecimal, plural, quantidade, somarDias, somarMeses } from '../../lib/formato';
import { Aviso, Botao, Campo, Cartao, Etiqueta, Segmentado } from '../../ui/base';
import { Dialogo, useConfirmacao } from '../../ui/camadas';
import { EntradaMoeda } from '../../ui/entradas';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { Pagamentos } from '../equipe/Pagamentos';
import { avisar, avisarFalha, usePermissao } from './comum';
import { ItensEmDuvida, LancadosNaFolha, LevarParaFolha } from './FolhaComissao';

type Vista = 'pagamentos' | 'comissoes' | 'consumo';

export function EquipeFinanceiro() {
  const [vista, setVista] = useState<Vista>('pagamentos');
  return (
    <>
      <div class="barra-ferramentas">
        <Segmentado<Vista> rotulo="Parte da equipe" valor={vista} aoMudar={setVista}
          opcoes={[{ valor: 'pagamentos', rotulo: 'Pagamentos' }, { valor: 'comissoes', rotulo: 'Comissões' }, { valor: 'consumo', rotulo: 'Consumo interno' }]} />
      </div>
      {vista === 'pagamentos' ? <><PassagensAMais /><Pagamentos /></> : vista === 'comissoes' ? <PainelComissoes /> : <Consumo />}
    </>
  );
}

/** Passagem paga além da regra: mostra onde o desconto entraria e só aplica com a confirmação. Some quando não há nada. */
function PassagensAMais() {
  const consulta = useConsulta('financeiro/passagens-a-mais', () => financeiroEquipe.passagensAMais());
  const { confirmar, elemento } = useConfirmacao();
  if (!consulta.dados?.length) return consulta.erro ? <Aviso tom="atencao">Não foi possível conferir as passagens pagas a mais.</Aviso> : elemento;
  return (
    <Cartao titulo="Passagens pagas a mais" descricao="Pagamentos acima da regra nas últimas semanas. O desconto só entra se você confirmar.">
      <ul class="lista">{consulta.dados.map((x) => (
        <li key={`${x.funcionario_id}-${x.semana}`} class="lista__item">
          <span>{x.nome ?? 'Funcionário'}: {moeda(x.valor)} a mais na semana de {dataCurta(x.semana)}
            <span class="sub fraco">{x.impedimento ?? `Entraria na semana de ${dataCurta(x.entra_na_semana!)}: de ${moeda(x.valor_da_semana)} para ${moeda(x.valor_depois)}`}</span>
          </span>
          {!x.impedimento && <Botao tamanho="p" onClick={() => confirmar({
            titulo: `Descontar ${moeda(x.valor)} da próxima passagem?`, texto: `A conta da semana de ${dataCurta(x.entra_na_semana!)} passa de ${moeda(x.valor_da_semana)} para ${moeda(x.valor_depois)}. Nada é pago agora.`,
            confirmar: 'Descontar', acao: async () => { await financeiroEquipe.compensarPassagem(x); invalidar('financeiro'); }, sucesso: 'Desconto lançado.',
          })}>Compensar</Botao>}
        </li>
      ))}</ul>
      {elemento}
    </Cartao>
  );
}

/** A folha que está correndo vai do dia 6 ao dia 5 do mês seguinte. */
function folhaAtual(): { de: string; ate: string } {
  const hoje = hojeISO();
  const mes = Number(hoje.slice(8, 10)) >= 6 ? inicioMes(hoje) : somarMeses(hoje, -1);
  return { de: `${mes.slice(0, 8)}06`, ate: `${somarMeses(mes, 1).slice(0, 8)}05` };
}

function PainelComissoes() {
  const [periodo, setPeriodo] = useState(folhaAtual);
  const [percentual, setPercentual] = useState('4');
  const [consumo, setConsumo] = useState<'incluir' | 'excluir'>('incluir');
  const pct = Number(percentual.replace(',', '.'));
  const valido = pct > 0 && pct <= 100 && !!periodo.de && !!periodo.ate && periodo.de <= periodo.ate;
  const filtro: FiltroComissoes = { ...periodo, percentual: String(pct), consumo_interno: consumo };
  const consulta = useConsulta(valido ? `financeiro/comissoes?${JSON.stringify(filtro)}` : null, () => financeiroEquipe.comissoes(filtro));
  const mover = (n: number) => setPeriodo((p) => ({ de: `${somarMeses(p.de, n).slice(0, 8)}06`, ate: `${somarMeses(p.de, n + 1).slice(0, 8)}05` }));
  return (
    <>
      <div class="barra-ferramentas">
        <Campo rotulo="De">{(id) => <input id={id} type="date" class="entrada" value={periodo.de} onChange={(e) => { const de = e.currentTarget.value; setPeriodo((p) => ({ ...p, de })); }} />}</Campo>
        <Campo rotulo="Até">{(id) => <input id={id} type="date" class="entrada" value={periodo.ate} onChange={(e) => { const ate = e.currentTarget.value; setPeriodo((p) => ({ ...p, ate })); }} />}</Campo>
        <Campo rotulo="Percentual">{(id) => <input id={id} class="entrada num" inputMode="decimal" maxLength={6} value={percentual} onInput={(e) => setPercentual(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Consumo interno">{(id) => (
          <select id={id} class="selecao" value={consumo} onChange={(e) => setConsumo(e.currentTarget.value as 'incluir' | 'excluir')}>
            <option value="incluir">Conta na comissão</option><option value="excluir">Não conta</option>
          </select>)}</Campo>
        <div class="barra-ferramentas__acoes">
          <Botao tamanho="p" onClick={() => mover(-1)}>Folha anterior</Botao>
          <Botao tamanho="p" onClick={() => mover(1)}>Próxima</Botao>
        </div>
      </div>
      {!valido && <Aviso tom="atencao">Confira o período e o percentual.</Aviso>}
      {valido && <Dados consulta={consulta} recurso="As comissões" esqueleto={<Cartao><Esqueleto linhas={6} /></Cartao>}>
        {(c: Comissoes) => (!c.disponivel ? <Cartao><Vazio compacto titulo="Comissões indisponíveis">{c.motivo}</Vazio></Cartao> : <TabelaComissoes key={JSON.stringify(filtro)} c={c} filtro={filtro} />)}
      </Dados>}
    </>
  );
}

function TabelaComissoes({ c, filtro }: { c: Comissoes; filtro: FiltroComissoes }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const [comparando, setComparando] = useState(false);
  const [levando, setLevando] = useState(false);
  const lancar = usePermissao('financeiro.lancar');
  const chave = (v: VendedorComissao) => `${v.funcionario_id}-${v.operador_no_caixa}`;
  const detalhe = c.vendedores.find((v) => chave(v) === aberto);
  return (
    <>
      <Aviso tom="info">{c.regra.aviso}</Aviso>
      <Cartao titulo="Comissão por vendedor" descricao={`De ${dataCurta(c.de)} a ${dataCurta(c.ate)}${c.periodo_incompleto ? ' · período ainda correndo' : ''}`}
        acoes={c.vendedores.length > 0 && <>
          <Botao tamanho="p" onClick={() => setComparando(true)}>Comparar com a Eyemobile</Botao>
          {lancar && c.decididas && <Botao tamanho="p" onClick={() => setLevando(true)}>Levar para a folha</Botao>}
        </>}>
        {c.vendedores.length === 0 ? <Vazio compacto titulo="Nenhuma venda de funcionário no período" /> : (
          <div class="tabela-rolagem">
            <table class="tabela fin-comissoes" aria-label="Comissão por vendedor">
              <thead><tr><th>Vendedor</th><th class="num">Vendeu</th><th class="num">Comissão</th></tr></thead>
              <tbody>
                {c.vendedores.map((v) => (
                  <tr key={chave(v)}>
                    <td>{v.nome}
                      <span class="sub fraco">{[plural(v.lancou.itens, 'item lançado', 'itens lançados'), v.fechou_no_caixa.contas > 0 && `fechou ${plural(v.fechou_no_caixa.contas, 'conta', 'contas')} no caixa`, Number(v.consumo_interno_incluido.valor) > 0 && `${moeda(v.consumo_interno_incluido.comissao)} vêm de consumo interno`].filter(Boolean).join(' · ')}</span>
                      <button type="button" class="link" aria-label={`Ver o cálculo de ${v.nome}`} onClick={() => setAberto(chave(v))}>Ver cálculo</button>
                      {v.conferir && <span class="sub"><Etiqueta tom="atencao">Conferir</Etiqueta> {v.conferir}</span>}
                    </td>
                    <td class="num">{moeda(v.lancou.valor_vendido)}</td>
                    <td class="num forte">{moeda(v.comissao)}</td>
                  </tr>
                ))}
                {c.total && <tr><td><strong>Total</strong></td><td /><td class="num forte">{moeda(c.total.comissao)}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {(c.outros_operadores?.length ?? 0) > 0 && <p class="fraco">Sem comissão (sócio ou login sem funcionário): {c.outros_operadores!.map((v) => `${v.nome} ${moeda(v.lancou.valor_vendido)}`).join(' · ')}.</p>}
      </Cartao>
      <ItensEmDuvida c={c} filtro={filtro} />
      <LancadosNaFolha />
      {detalhe && (
        <Dialogo aberto aoFechar={() => setAberto(null)} titulo={`Cálculo de ${detalhe.nome}`} acoes={<Botao onClick={() => setAberto(null)}>Fechar</Botao>}>
          <div class="tabela-rolagem" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            <table class="tabela tabela--compacta" aria-label={`Cálculo de ${detalhe.nome}`}>
              <thead><tr><th>Dia</th><th>Item</th><th class="num">Valor</th><th class="num">Comissão</th></tr></thead>
              <tbody>{(detalhe.memoria ?? []).map((m, i) => (
                <tr key={i}><td>{dataCurta(m.dia)}</td><td>{m.produto}<span class="sub fraco">{m.comanda ? `comanda ${m.comanda}` : 'venda direta'}{m.consumo_interno ? ' · consumo interno' : ''}{m.fechado_por ? ` · caixa: ${m.fechado_por}` : ''}</span></td>
                  <td class="num">{moeda(m.valor)}</td><td class="num">{moeda(m.comissao)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </Dialogo>
      )}
      {levando && <LevarParaFolha filtro={filtro} aoFechar={() => setLevando(false)} />}
      {comparando && <Comparar c={c} filtro={filtro} aoFechar={() => setComparando(false)} />}
    </>
  );
}

function Comparar({ c, filtro, aoFechar }: { c: Comissoes; filtro: FiltroComissoes; aoFechar: () => void }) {
  const pessoas = [...new Map(c.vendedores.filter((v) => v.funcionario_id).map((v) => [v.funcionario_id!, v.nome])).entries()];
  const [valores, setValores] = useState<Record<string, string>>({});
  const [feito, setFeito] = useState<Comissoes['comparacao']>(null);
  const [ocupado, setOcupado] = useState(false);
  const painel = pessoas.flatMap(([id]) => { const v = paraDecimal(valores[id] ?? ''); return v === null ? [] : [{ funcionario_id: id, comissao: v }]; });
  const comparar = async () => {
    setOcupado(true);
    try { setFeito((await financeiroEquipe.compararComissoes(filtro, painel)).comparacao); } catch (e) { avisarFalha(e); } finally { setOcupado(false); }
  };
  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Comparar com a Eyemobile" acoes={<><Botao onClick={aoFechar}>Fechar</Botao><Botao variante="primario" carregando={ocupado} disabled={!painel.length} onClick={() => void comparar()}>Comparar</Botao></>}>
      <div class="pilha">
        <p class="fraco">Digite a comissão que aparece no relatório da Eyemobile para o mesmo período. Nada fica guardado.</p>
        {pessoas.map(([id, nome]) => {
          const r = feito?.pessoas.find((p) => p.funcionario_id === id)?.comissao;
          return <Campo key={id} rotulo={nome} ajuda={r ? (Number(r.diferenca) === 0 ? 'Confere.' : `Aqui ${moeda(r.aqui)}: diferença de ${moeda(r.diferenca)}.`) : undefined}>
            {(cid, descr) => <EntradaMoeda id={cid} descr={descr} valor={valores[id] ?? ''} aoMudar={(v) => { setFeito(null); setValores((x) => ({ ...x, [id]: v })); }} />}
          </Campo>;
        })}
        {feito && <Aviso tom={feito.confere ? 'ok' : 'atencao'}>{feito.confere ? 'Tudo confere com a Eyemobile.' : 'Há diferença. Nada foi ajustado: confira os itens em “Para confirmar”.'}</Aviso>}
      </div>
    </Dialogo>
  );
}

function Consumo() {
  const [de, setDe] = useState(inicioMes(hojeISO()));
  const [ate, setAte] = useState(hojeISO());
  const [acertar, setAcertar] = useState<PessoaConsumo | null>(null);
  const { confirmar, elemento } = useConfirmacao();
  const valido = !!de && !!ate && de <= ate;
  const consulta = useConsulta(valido ? `financeiro/consumo?${de}&${ate}` : null, () => financeiroEquipe.consumo(de, ate));
  const mes = (n: number) => { const m = somarMeses(de, n), hoje = hojeISO(); setDe(m); setAte(fimMes(m) > hoje && m <= hoje ? hoje : fimMes(m)); };
  return (
    <>
      <div class="barra-ferramentas">
        <Campo rotulo="De">{(id) => <input id={id} type="date" class="entrada" value={de} onChange={(e) => setDe(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Até">{(id) => <input id={id} type="date" class="entrada" value={ate} onChange={(e) => setAte(e.currentTarget.value)} />}</Campo>
        <div class="barra-ferramentas__acoes"><Botao tamanho="p" onClick={() => mes(-1)}>Mês anterior</Botao><Botao tamanho="p" onClick={() => mes(1)}>Próximo</Botao></div>
      </div>
      {!valido && <Aviso tom="atencao">Confira o período: a data inicial é depois da final ou falta uma data.</Aviso>}
      {valido && <Dados consulta={consulta} recurso="O consumo interno" esqueleto={<Cartao><Esqueleto linhas={6} /></Cartao>}>
        {(c: ConsumoInterno) => (!c.disponivel ? <Cartao><Vazio compacto titulo="Histórico de consumo indisponível">{c.motivo}</Vazio></Cartao> : (
          <>
            <p class="fraco">O desconto de 15% vale para funcionários e já está aplicado uma vez. Nada é descontado da folha por aqui.{c.historico_desde ? ` Histórico desde ${dataCurta(c.historico_desde, { ano: true })}.` : ''}</p>
            {c.pessoas.length === 0 && <Cartao><Vazio compacto titulo="Nenhum consumo identificado no período" /></Cartao>}
            {c.pessoas.map((p) => <PessoaDoConsumo key={`${p.tipo}-${p.funcionario_id ?? p.nome}`} p={p} acertar={() => setAcertar(p)} cancelar={(id, valor) => confirmar({
              titulo: `Cancelar o acerto de ${moeda(valor)}?`, texto: `O valor volta a aparecer como falta acertar de ${p.nome}.`, confirmar: 'Cancelar acerto', perigo: true,
              acao: async () => { await financeiroEquipe.cancelarAcerto(id); invalidar('financeiro/consumo'); }, sucesso: 'Acerto cancelado.',
            })} />)}
            {c.nao_identificado && c.nao_identificado.grupos.length > 0 && (
              <Cartao titulo="Sem dono confirmado" descricao={`${moeda(c.nao_identificado.valor)} que ninguém deve pagar até alguém confirmar de quem é.`}>
                <ul class="fin-lista-simples">{c.nao_identificado.grupos.map((g, i) => <li key={i}>{g.nome ?? 'Sem nome na comanda'}: {moeda(g.valor)} · {g.comandas.map((x) => `comanda ${x.comanda}`).join(', ')}</li>)}</ul>
              </Cartao>
            )}
          </>
        ))}
      </Dados>}
      {acertar && <Acerto p={acertar} ate={ate} aoFechar={() => setAcertar(null)} />}
      {elemento}
    </>
  );
}

function PessoaDoConsumo({ p, acertar, cancelar }: { p: PessoaConsumo; acertar: () => void; cancelar: (id: string, valor: string) => void }) {
  const { periodo, total } = p.resumo;
  return (
    <Cartao titulo={p.nome} descricao={p.tipo === 'socio' ? 'Sócio' : undefined} acoes={Number(total.falta_acertar) > 0 && <Botao tamanho="p" onClick={acertar}>Registrar acerto</Botao>}>
      <div class="fin-valores">
        <div><span>Consumiu no período</span><strong class="num">{moeda(periodo.valor_devido)}</strong>{periodo.tem_desconto_de_15 && <small>{moeda(periodo.preco_cheio)} no cardápio</small>}</div>
        <div><span>Já quitado na folha</span><strong class="num">{moeda(total.quitado_na_folha)}</strong><small>todo o histórico</small></div>
        <div><span>Acertos registrados</span><strong class="num">{moeda(total.acertado)}</strong><small>todo o histórico</small></div>
        <div><span>Falta acertar</span><strong class="num">{moeda(total.falta_acertar)}</strong><small>todo o histórico</small></div>
      </div>
      {p.comandas.length > 0 && (
        <details class="pilha pilha--p"><summary>{plural(p.comandas.length, 'comanda', 'comandas')} no período</summary>
          <ul class="lista">{p.comandas.map((c) => (
            <li key={c.sessao_id} class="lista__item">
              <span>Comanda {c.comanda} <Etiqueta tom={c.situacao === 'aberta' ? 'atencao' : 'neutro'}>{c.situacao === 'aberta' ? 'Aberta' : 'Fechada'}</Etiqueta>
                {(c.pedidos ?? []).map((x, i) => <span key={i} class="sub fraco">{dataCurta(x.dia)} · {quantidade(x.quantidade, 'un')} {x.produto} · {moeda(x.valor_devido)}{x.lancado_por ? ` · lançado por ${x.lancado_por}` : ''}</span>)}
              </span>
              <span class="num">{moeda(c.valor_devido)}</span>
            </li>
          ))}</ul>
        </details>
      )}
      {p.acertos.length > 0 && (
        <details class="pilha pilha--p"><summary>{plural(p.acertos.length, 'acerto', 'acertos')}</summary>
          <ul class="lista">{p.acertos.map((a) => (
            <li key={a.id} class="lista__item"><span>{dataCurta(a.dia)} · consumo até {dataCurta(a.referente_ate)}{a.nota && <span class="sub fraco">{a.nota}</span>}</span>
              <span class="linha"><span class="num">{moeda(a.valor)}</span><Botao tamanho="p" variante="fantasma" aria-label={`Cancelar acerto de ${moeda(a.valor)}`} onClick={() => cancelar(a.id, a.valor)}>Cancelar</Botao></span></li>
          ))}</ul>
        </details>
      )}
    </Cartao>
  );
}

function Acerto({ p, ate, aoFechar }: { p: PessoaConsumo; ate: string; aoFechar: () => void }) {
  const hoje = hojeISO();
  const [valor, setValor] = useState(p.resumo.total.falta_acertar.replace('.', ','));
  const [dia, setDia] = useState(hoje);
  const [referente, setReferente] = useState(ate > hoje ? hoje : ate);
  const [nota, setNota] = useState('');
  const [salvando, setSalvando] = useState(false);
  const v = paraDecimal(valor);
  const salvar = async () => {
    if (v === null) return;
    setSalvando(true);
    try {
      await financeiroEquipe.registrarAcerto({ pessoa: p.nome, valor: v, dia, referente_ate: referente, nota: nota.trim() });
      invalidar('financeiro/consumo');
      avisar('Acerto registrado.', 'ok');
      aoFechar();
    } catch (e) { avisarFalha(e); } finally { setSalvando(false); }
  };
  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={`Acerto de ${p.nome}`} acoes={<><Botao onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={salvando} disabled={v === null || Number(v) <= 0 || !dia || !referente} onClick={() => void salvar()}>Registrar</Botao></>}>
      <div class="pilha">
        <p class="fraco">Registre só o que já foi pago ou combinado fora da folha. Não desconta da folha e não fecha a comanda.</p>
        <Campo rotulo="Valor">{(id, descr) => <EntradaMoeda id={id} descr={descr} valor={valor} aoMudar={setValor} />}</Campo>
        <Campo rotulo="Dia do acerto">{(id) => <input id={id} type="date" class="entrada" max={hoje} value={dia} onChange={(e) => setDia(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Consumo até" ajuda="O acerto cobre o consumo até este dia.">{(id, descr) => <input id={id} type="date" class="entrada" aria-describedby={descr} min={somarDias(hoje, -730)} max={hoje} value={referente} onChange={(e) => setReferente(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Observação" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={nota} onInput={(e) => setNota(e.currentTarget.value)} />}</Campo>
      </div>
    </Dialogo>
  );
}
