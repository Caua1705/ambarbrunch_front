// Movimentações → Entre contas (0053, 08/12/2026): todo dinheiro que SE MOVEU no período, cada movimento uma vez —
// despesa paga, aporte, devolução, repasse pago, reembolso a sócio e transferência interna — e o desembolso efetivo por
// empresa e por conta (contas da empresa separadas das contas pessoais dos sócios). Obrigação (conta a pagar, valor a
// receber) não é movimentação: fica em Contas a pagar e em Valores a receber. Aporte, devolução, repasse e transferência
// nunca entram no faturamento nem na despesa operacional. GET /admin/financeiro/fluxo?de=&ate= (financeiro.ver_societario).
// O que a tela mostra por conta é o que foi REGISTRADO, não o saldo bancário (esse é o do extrato).
import { useMemo, useState } from 'preact/hooks';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, dataCurta } from '../../lib/formato';
import type { PedidoConfirmacao } from '../../ui/camadas';
import { Botao, Cartao, Etiqueta } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import type { ConfiguracaoFinanceira, EmpresaPagadora, FluxoFinanceiro, MovimentoFinanceiro, PontaMovimento } from '../../lib/tipos/financeiro';
import { EMPRESA, atualizarFinanceiro, avisarFalha, rotuloConta, useContasPagadoras, usePermissao } from './comum';
import { EMPRESAS, FormTransferencia } from './EntreEmpresas';
import { ArquivoLink } from './Repasses';

const TIPO: Record<MovimentoFinanceiro['tipo'], string> = {
  despesa_paga: 'Despesa paga', aporte: 'Aporte', devolucao_aporte: 'Devolução de aporte', repasse: 'Repasse pago',
  reembolso_socio: 'Reembolso a sócio', transferencia: 'Transferência',
};
type Filtro = 'entre' | 'todos' | 'despesas';

function Ponta({ p }: { p: PontaMovimento }) {
  if (p.socio) return <span>Sócio: {p.socio}</span>;
  if (!p.empresa && !p.conta) return <span class="fraco">—</span>;
  return (
    <span>
      {p.empresa ? EMPRESA[p.empresa] : <span class="fin-falta">Não identificado</span>}
      {p.conta && <span class="sub fraco">{p.conta.apelido}{p.natureza === 'pessoal' ? ' (pessoal)' : ''}</span>}
    </span>
  );
}

export function Fluxo({ de, ate, confirmar }: { de?: string; ate?: string; confirmar: (p: PedidoConfirmacao) => void }) {
  const q = { de, ate };
  const dados = useConsulta(`financeiro/fluxo?${JSON.stringify(q)}`, () => financeiro.fluxo(q));
  const [filtro, setFiltro] = useState<Filtro>('entre');
  const [transferir, setTransferir] = useState(false);
  const lancar = usePermissao('financeiro.lancar');
  return (
    <>
      <div class="barra-ferramentas">
        <select class="selecao selecao--auto" aria-label="Movimentos" value={filtro} onChange={(e) => setFiltro(e.currentTarget.value as Filtro)}>
          <option value="entre">Aportes, devoluções, repasses e transferências</option>
          <option value="todos">Todos, com as despesas pagas</option>
          <option value="despesas">Só despesas pagas</option>
        </select>
        {lancar && <div class="barra-ferramentas__acoes"><Botao tamanho="p" onClick={() => setTransferir(true)}>Transferência entre contas</Botao></div>}
      </div>
      <Dados consulta={dados} recurso="As movimentações" esqueleto={<Cartao><Esqueleto linhas={4} /></Cartao>}>
        {(f: FluxoFinanceiro) => <Conteudo f={f} filtro={filtro} confirmar={confirmar} />}
      </Dados>
      <Rapidex />
      <FormTransferencia aberto={transferir} aoFechar={() => setTransferir(false)} />
    </>
  );
}

function Conteudo({ f, filtro, confirmar }: { f: FluxoFinanceiro; filtro: Filtro; confirmar: (p: PedidoConfirmacao) => void }) {
  const itens = useMemo(() => f.itens.filter((i) => filtro === 'todos' || (filtro === 'despesas') === (i.tipo === 'despesa_paga')), [f.itens, filtro]);
  const pessoais = f.contas.filter((c) => c.conta.natureza === 'pessoal');
  const empresariais = f.contas.filter((c) => c.conta.natureza !== 'pessoal');
  return (
    <>
      <div class="fin-repasses">
        {EMPRESAS.map((e) => <CartaoDesembolso key={e} e={e} f={f} />)}
      </div>
      {(Number(f.desembolso.sem_pagador.valor) > 0 || Number(f.desembolso.socios.aportado) > 0) && (
        <p class="fraco" style={{ margin: 0 }}>
          {Number(f.desembolso.sem_pagador.valor) > 0 && <>Despesas pagas sem pagador identificado: {moeda(f.desembolso.sem_pagador.valor)} (fora dos totais). </>}
          {Number(f.desembolso.socios.aportado) > 0 && <>Sócios aportaram {moeda(f.desembolso.socios.aportado)} no período (dinheiro deles, não desembolso das empresas).</>}
        </p>
      )}
      {f.contas.length > 0 && (
        <Cartao titulo="Por conta" descricao="O que foi registrado em cada conta no período. Não é o saldo bancário (esse vem do extrato).">
          <div class="tabela-rolagem">
            <table class="tabela" aria-label="Movimentos por conta">
              <thead><tr><th>Conta</th><th class="num">Saídas</th><th class="num">Entradas</th><th class="num" data-prioridade="media">Líquido</th></tr></thead>
              <tbody>
                {empresariais.length > 0 && <tr><td colSpan={4} class="secao-titulo">Contas das empresas</td></tr>}
                {empresariais.map((c) => <LinhaConta key={c.conta.id} c={c} />)}
                {pessoais.length > 0 && <tr><td colSpan={4} class="secao-titulo">Contas pessoais dos sócios</td></tr>}
                {pessoais.map((c) => <LinhaConta key={c.conta.id} c={c} />)}
              </tbody>
            </table>
          </div>
        </Cartao>
      )}
      <Cartao titulo="Movimentos" acoes={<Etiqueta>{itens.length}</Etiqueta>}>
        {itens.length === 0 ? <Vazio compacto titulo="Nenhum movimento no período" /> : (
          <div class="tabela-rolagem">
            <table class="tabela" aria-label="Movimentações financeiras">
              <thead><tr><th>Data</th><th>Tipo</th><th>De</th><th>Para</th><th data-prioridade="media">Descrição</th><th class="num">Valor</th><th /></tr></thead>
              <tbody>
                {itens.map((i) => (
                  <tr key={`${i.tipo}-${i.id}`}>
                    <td>{i.data ? dataCurta(i.data) : <span class="fraco">sem data</span>}</td>
                    <td>{TIPO[i.tipo]}{i.tipo === 'aporte' && <span class="sub fraco">{i.reembolsavel ? 'gera valor a receber' : 'só movimentação'}</span>}{i.entre_empresas && <span class="sub"><Etiqueta tom="atencao">entre empresas</Etiqueta></span>}</td>
                    <td><Ponta p={i.de} /></td>
                    <td>{i.tipo === 'despesa_paga' ? <span class="fraco">fornecedor</span> : <Ponta p={i.para} />}</td>
                    <td data-prioridade="media">{i.descricao}{i.arquivo_id && <span class="sub"><ArquivoLink id={i.arquivo_id} /></span>}</td>
                    <td class="num">{moeda(i.valor)}</td>
                    <td class="num">
                      {i.tipo === 'aporte' && (
                        <Botao tamanho="p" variante="fantasma" onClick={() => confirmar({
                          titulo: 'Cancelar este aporte?', texto: 'Sai das movimentações e, se gerava valor a receber, de Repasses. Fica no histórico com o motivo.', confirmar: 'Cancelar aporte', perigo: true, motivo: { rotulo: 'Motivo' },
                          acao: async (m) => { await financeiro.cancelarAporte(i.id, m); atualizarFinanceiro(); }, sucesso: 'Aporte cancelado.',
                        })}>Cancelar</Botao>
                      )}
                      {i.tipo === 'transferencia' && (
                        <Botao tamanho="p" variante="fantasma" onClick={() => confirmar({
                          titulo: 'Cancelar esta transferência?', confirmar: 'Cancelar transferência', perigo: true, motivo: { rotulo: 'Motivo' },
                          acao: async (m) => { await financeiro.cancelarTransferencia(i.id, m); atualizarFinanceiro(); }, sucesso: 'Transferência cancelada.',
                        })}>Cancelar</Botao>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>
    </>
  );
}

function LinhaConta({ c }: { c: FluxoFinanceiro['contas'][number] }) {
  return (
    <tr>
      <td>{rotuloConta(c.conta)}{c.conta.conta && <span class="sub fraco">{c.conta.instituicao} {c.conta.conta}</span>}</td>
      <td class="num">{moeda(c.saidas)}</td>
      <td class="num">{moeda(c.entradas)}</td>
      <td class="num" data-prioridade="media">{moeda(c.liquido)}</td>
    </tr>
  );
}

function CartaoDesembolso({ e, f }: { e: EmpresaPagadora; f: FluxoFinanceiro }) {
  const x = f.desembolso.empresas[e];
  const linhas: [string, string][] = [
    ['Despesas (contas da empresa)', x.despesas_contas_empresa],
    ['Despesas (contas pessoais de sócios)', x.despesas_contas_pessoais],
    ['Aportes feitos', x.aportes_feitos],
    ['Repasses pagos', x.repasses_pagos],
    ['Devoluções de aporte pagas', x.devolucoes_pagas],
    ['Reembolsos a sócios', x.reembolsos_socios],
    ['Transferências para outra empresa', x.transferencias_saida],
  ];
  const entradas: [string, string][] = [
    ['Aportes recebidos', x.aportes_recebidos], ['Repasses recebidos', x.repasses_recebidos],
    ['Devoluções recebidas', x.devolucoes_recebidas], ['Transferências de outra empresa', x.transferencias_entrada],
  ];
  const vazio = [...linhas, ...entradas].every(([, v]) => Number(v) === 0);
  return (
    <Cartao titulo={EMPRESA[e]}>
      <p class="fin-saldo" style={{ marginBottom: '8px' }}><span class="fraco">Desembolso efetivo</span><br /><strong class="num">{moeda(x.total)}</strong></p>
      {vazio ? <p class="fraco" style={{ margin: 0 }}>Nenhum movimento no período.</p> : <table class="tabela tabela--compacta" aria-label={`Desembolso de ${EMPRESA[e]}`}>
        <tbody>
          {linhas.filter(([, v]) => Number(v) !== 0).map(([r, v]) => <tr key={r}><td>{r}</td><td class="num">{moeda(v)}</td></tr>)}
          {Number(x.entradas) !== 0 && <tr><td colSpan={2} class="fraco">Entradas (não são faturamento)</td></tr>}
          {entradas.filter(([, v]) => Number(v) !== 0).map(([r, v]) => <tr key={r}><td>{r}</td><td class="num">{moeda(v)}</td></tr>)}
        </tbody>
      </table>}
    </Cartao>
  );
}

/** Rapidex: de quem é a receita e onde o dinheiro cai (só informativo; não cria repasse). */
function Rapidex() {
  const cfg = useConsulta('financeiro/configuracao', () => financeiro.configuracao());
  const contas = useContasPagadoras();
  const configurar = usePermissao('financeiro.configurar');
  const salvar = async (c: ConfiguracaoFinanceira, r: { rapidex_titular?: EmpresaPagadora | null; rapidex_conta_id?: string | null }) => {
    try { await financeiro.alterarRapidex(c.versao, r); atualizarFinanceiro(); } catch (e) { avisarFalha(e); }
  };
  return (
    <Dados consulta={cfg} recurso="A configuração do Rapidex" esqueleto={<Cartao><Esqueleto linhas={1} /></Cartao>}>
      {(c: ConfiguracaoFinanceira) => {
        const conta = (contas.dados?.itens ?? []).find((x) => x.id === c.rapidex_conta_id);
        return (
          <Cartao titulo="Rapidex (delivery)" descricao="Três coisas diferentes: de quem é a receita, em qual conta o dinheiro cai e o saldo do banco (este só pelo extrato). Nada aqui cria repasse: sem regra aprovada, o faturamento do Rapidex não gera valor a receber.">
            <div class="grade-campos">
              <label class="campo">
                <span class="campo__rotulo">Titular da receita</span>
                <select class="selecao" disabled={!configurar} value={c.rapidex_titular ?? ''} onChange={(e) => salvar(c, { rapidex_titular: (e.currentTarget.value || null) as EmpresaPagadora | null })}>
                  <option value="">A definir</option>
                  {EMPRESAS.map((x) => <option key={x} value={x}>{EMPRESA[x]}</option>)}
                </select>
              </label>
              <label class="campo">
                <span class="campo__rotulo">Conta que recebe (ex.: Mercado Pago)</span>
                <select class="selecao" disabled={!configurar} value={c.rapidex_conta_id ?? ''} onChange={(e) => salvar(c, { rapidex_conta_id: e.currentTarget.value || null })}>
                  <option value="">A definir</option>
                  {(contas.dados?.itens ?? []).filter((x) => x.status === 'ativa').map((x) => <option key={x.id} value={x.id}>{rotuloConta(x)}</option>)}
                </select>
              </label>
            </div>
            <p class="fraco" style={{ margin: '8px 0 0' }}>
              {conta ? `As transferências de ${conta.apelido} para outra conta entram como "Transferência entre contas".` : 'Cadastre a conta do Mercado Pago em Configurações → Financeiro → Contas pagadoras e escolha-a aqui.'}
              {!configurar && ' Só o administrador muda esta configuração.'}
            </p>
          </Cartao>
        );
      }}
    </Dados>
  );
}
