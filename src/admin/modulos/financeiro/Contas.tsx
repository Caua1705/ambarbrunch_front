// Contas a pagar (fase final, 0031): o que falta pagar, quanto, quando vence, o que atrasou e o que já foi pago. Os
// três tipos de obrigação ficam aqui, sem outra aba: AVULSA (despesa única), RECORRENTE (conta fixa: aluguel,
// internet, sistemas — a obrigação de cada mês nasce sozinha) e PARCELADA (compra em parcelas). O botão
// "+ Conta a pagar" usa a MESMA estrutura das despesas (avulsa e parcelada = despesa a pagar; recorrente = conta fixa
// que gera a despesa de cada mês): nunca uma obrigação e uma despesa separadas para o mesmo gasto. Sem filtros: uma
// lista só, com todas as contas em aberto (vencidas primeiro) e as pagas dos últimos meses; as contas recorrentes são
// administradas no bloco recolhível "Contas recorrentes". Paga, a conta é a mesma despesa de Movimentações →
// Despesas: nada é contado duas vezes.
// Conciliação (0038): "Pagamentos encontrados" no topo sugere o pagamento já registrado (Júlia ou painel) que é desta
// conta — Conciliar / Não corresponde; sem sugestão, "Buscar pagamento" na linha. Nada é baixado sem confirmação.
// Situação (17/11, os mesmos nomes de Movimentações): A pagar · Parcialmente paga · Vencida · Paga. "Previsto" NÃO é
// situação: é o valor de uma conta de valor VARIÁVEL (gás, energia) ainda não confirmado — a conta continua A pagar,
// soma no "Total a pagar" como as outras (18/11, dono: sem "valor previsto" na linha nem "Dos quais previstos" no
// topo) e só vira despesa paga quando alguém paga informando o valor real.
// Nunca aparece como paga nem entra em Movimentações → Despesas (que só lista pagamentos).
// 0056: UMA tabela (sem Pendentes/Pagas), com a situação de cada linha — A pagar, Parcialmente paga, Paga, Vencida e
// Cancelada (fica no histórico, apagada, sem somar). O período é o MESMO filtro de Movimentações (Periodo.tsx) aplicado
// ao VENCIMENTO; a busca (descrição ou fornecedor) vai ao servidor. Topo: Quantidade de contas, Total do período, Total
// pago e Total a pagar — conta parcialmente paga conta uma vez (pago numa coluna, saldo na outra).
// Rotas: GET /contas-a-pagar, POST /parcelas/{id}/pagamentos, POST /despesas, GET/POST/PATCH /recorrencias,
// /conciliacao-contas/* e /parcelas/{id}/conciliar.
import { useEffect, useState } from 'preact/hooks';
import { Banknote, Search, Plus, Pencil, Link2, Undo2 } from 'lucide-preact';
import type { ContextoPainel } from '../../lib/sessao';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, dataCurta } from '../../lib/formato';
import { FiltroPeriodo, filtroPeriodo, type Periodo } from './Periodo';
import { gravarParams } from '../../lib/rotas';
import { Suspenso } from '../../ui/camadas';
import { Botao, Cartao, Etiqueta, Situacao } from '../../ui/base';
import { Dados, EsqueletoTabela, Vazio } from '../../ui/estados';
import { Tabela, type Coluna } from '../../ui/tabela';
import type { ContaPagar, ListaContas } from '../../lib/tipos/financeiro';
import { useNomeCategoria, temPermissao } from './comum';
import { Pagar, type ContaParaPagar } from './Pagar';
import { EditarRecorrencia } from './ContasFixas';
import { NovaDespesa, EditarDespesa } from './NovaDespesa';
import { SugestoesConciliacao, BuscarPagamento, DesfazerConciliacao } from './ConciliacaoContas';

type TipoNova = 'avulsa' | 'parcelada' | 'recorrente';
export const TIPO_CONTA: Record<string, string> = { avulsa: 'Avulsa', recorrente: 'Recorrente', parcelada: 'Parcelada' };

/** Aba Contas a pagar: busca, "+ Conta a pagar" (avulsa, parcelada ou recorrente) e a lista. */
export function ContasAPagar({ contexto, abrirDespesa }: { contexto: ContextoPainel; abrirDespesa: (id: string) => void }) {
  const [busca, setBusca] = useState('');
  const [buscaAtiva, setBuscaAtiva] = useState('');
  // Padrão: todo o período (nada vencido fica escondido).
  const [periodo, setPeriodo] = useState<Periodo>('todo');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [nova, setNova] = useState<TipoNova | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setBuscaAtiva(busca.trim()), 300);
    return () => clearTimeout(t);
  }, [busca]);
  const lancar = temPermissao(contexto.usuario, 'financeiro.lancar');
  return (
    <>
      <div class="barra-ferramentas">
        <div class="entrada-grupo barra-ferramentas__busca">
          <Search aria-hidden="true" />
          <input class="entrada" type="search" placeholder="Buscar conta ou fornecedor" aria-label="Buscar conta a pagar" maxLength={80} value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
        </div>
        <FiltroPeriodo futuro rotulo="Período do vencimento" valor={periodo} aoMudar={setPeriodo} de={de} ate={ate} setDe={setDe} setAte={setAte} />
        {lancar && (
          <div class="barra-ferramentas__acoes">
            <Suspenso rotulo="Tipo da conta a pagar" gatilho={(g) => <Botao tamanho="p" variante="primario" icone={<Plus aria-hidden="true" />} {...g}>Conta a pagar</Botao>}>
              {(fechar) => (
                <>
                  <button class="suspenso__item" role="menuitem" onClick={() => { fechar(); setNova('avulsa'); }}>Avulsa <span class="fraco">· uma vez</span></button>
                  <button class="suspenso__item" role="menuitem" onClick={() => { fechar(); setNova('parcelada'); }}>Parcelada <span class="fraco">· em parcelas</span></button>
                  <button class="suspenso__item" role="menuitem" onClick={() => { fechar(); setNova('recorrente'); }}>Recorrente <span class="fraco">· todo mês</span></button>
                </>
              )}
            </Suspenso>
          </div>
        )}
      </div>
      {lancar && <SugestoesConciliacao />}
      <ListaContasPagar contexto={contexto} busca={buscaAtiva} filtro={filtroPeriodo(periodo, de, ate)} abrirDespesa={abrirDespesa} />
      <NovaDespesa aberta={nova === 'avulsa' || nova === 'parcelada'} situacaoInicial={nova === 'parcelada' ? 'parcelada' : 'a_pagar'} aoFechar={() => setNova(null)} aoCriar={abrirDespesa} />
      <EditarRecorrencia alvo={nova === 'recorrente' ? 'nova' : null} aoFechar={() => setNova(null)} />
    </>
  );
}


function ListaContasPagar({ contexto, busca, filtro, abrirDespesa }: { contexto: ContextoPainel; busca: string; filtro: { de?: string; ate?: string }; abrirDespesa: (id: string) => void }) {
  const lancar = temPermissao(contexto.usuario, 'financeiro.lancar');
  const [pagar, setPagar] = useState<ContaParaPagar | null>(null);
  const [editar, setEditar] = useState<string | null>(null);
  const [buscar, setBuscar] = useState<string | null>(null);
  const [desfazer, setDesfazer] = useState<ContaPagar | null>(null);
  const nome = useNomeCategoria();
  // Endereços antigos (?situacao=): os filtros saíram.
  useEffect(() => gravarParams({ situacao: null }), []);

  // Todas as contas a pagar do período (abertas, pagas e canceladas). Só o que foi conta a pagar: as despesas avulsas
  // que já nasceram pagas ficam em Movimentações → Despesas.
  const q = { situacao: 'todas', so_contas: true, incluir_canceladas: true, busca: busca || undefined, ...filtro };
  const lista = useConsulta(`financeiro/contas:${JSON.stringify(q)}`, () => financeiro.contas(q));
  const cancelada = (c: ContaPagar) => c.situacao_painel === 'cancelada';
  const aberta = (c: ContaPagar) => c.situacao === 'aberta' && !cancelada(c);
  const vencida = (c: ContaPagar) => aberta(c) && c.situacao_painel === 'vencida';
  const parcial = (c: ContaPagar) => aberta(c) && Number(c.valor_pago) > 0;
  const rotuloSituacao = (c: ContaPagar) => (cancelada(c) ? 'Cancelada' : c.situacao === 'paga' ? 'Paga' : vencida(c) ? (parcial(c) ? 'Parcial · vencida' : 'Vencida') : parcial(c) ? 'Parcialmente paga' : 'A pagar');
  const tomSituacao = (c: ContaPagar) => (cancelada(c) ? 'apagado' : c.situacao === 'paga' ? 'ok' : vencida(c) ? 'perigo' : parcial(c) ? 'atencao' : 'neutro');

  const colunas: Coluna<ContaPagar>[] = [
    { id: 'vencimento', titulo: 'Vencimento', prioridade: 'media', ordenar: (c) => c.vencimento, largura: '108px', celula: (c) => <span class="num" style={{ whiteSpace: 'nowrap' }}>{dataCurta(c.vencimento)}</span> },
    {
      id: 'descricao', titulo: 'Descrição', ordenar: (c) => c.descricao,
      celula: (c) => (
        <>
          <span class="principal-celula">{c.descricao}</span>
          <span class="sub">
            <span class="fin-so-celular"><strong style={{ color: vencida(c) ? 'var(--perigo)' : undefined }}>{rotuloSituacao(c)}</strong> · {dataCurta(c.vencimento)} · </span>
            {[c.fornecedor, nome(c.categoria)].filter(Boolean).join(' · ')}
          </span>
        </>
      ),
    },
    {
      // O que falta pagar desta conta (parcial: o saldo). Paga: o que foi pago.
      // Aberta: o que falta (parcial: o saldo, "de" o valor). Paga: o que foi pago. Cancelada: o valor, apagado.
      id: 'valor', titulo: 'Valor', numero: true, ordenar: (c) => Number(aberta(c) ? c.saldo : c.situacao === 'paga' ? c.valor_pago : c.valor),
      celula: (c) => (!aberta(c) ? <span class="num forte" style={{ whiteSpace: 'nowrap' }}>{moeda(c.situacao === 'paga' && !cancelada(c) ? c.valor_pago : c.valor)}</span>
        : <><span class="num forte" style={{ whiteSpace: 'nowrap' }}>{moeda(c.saldo)}</span>{parcial(c) && <span class="sub">de {moeda(c.valor)} · pago {moeda(c.valor_pago)}</span>}</>),
    },
    {
      id: 'situacao', titulo: 'Situação', prioridade: 'media',
      celula: (c) => (
        <span class="linha" style={{ gap: '4px', flexWrap: 'wrap' }}>
          <Situacao tom={tomSituacao(c)} destaque={vencida(c)}>{rotuloSituacao(c)}</Situacao>
          {c.conciliacao_id && <Etiqueta tom="info">Conciliada</Etiqueta>}
        </span>
      ),
    },
    {
      id: 'acoes', titulo: '',
      celula: (c) => (!lancar ? null : (
        <span class="linha" style={{ gap: '4px', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
          {c.conciliacao_id && <Botao tamanho="p" variante="fantasma" so_icone aria-label={`Desfazer conciliação de ${c.descricao}`} title="Desfazer conciliação" icone={<Undo2 aria-hidden="true" />} onClick={() => { setBuscar(null); setDesfazer(c); }} />}
          {aberta(c) && (
            <>
              <Botao tamanho="p" variante="fantasma" so_icone aria-label={`Editar ${c.descricao}`} icone={<Pencil aria-hidden="true" />} onClick={() => setEditar(c.despesa_id)} />
              <Botao tamanho="p" variante="fantasma" so_icone aria-label={`Buscar pagamento de ${c.descricao}`} title="Buscar pagamento já registrado" icone={<Link2 aria-hidden="true" />} onClick={() => { setDesfazer(null); setBuscar(c.parcela_id); }} />
              <Botao tamanho="p" variante={c.situacao_painel === 'vencida' || c.situacao_painel === 'vence_hoje' ? 'primario' : 'secundario'} icone={<Banknote aria-hidden="true" />} aria-label="Pagar" title="Pagar" onClick={() => setPagar(c)}>
                {/* Celular: só o ícone (com Editar e Buscar pagamento, o texto empurraria o botão para fora). */}
                <span class="so-desktop">Pagar</span>
              </Botao>
            </>
          )}
        </span>
      )),
    },
  ];

  return (
    <>
      {buscar && <BuscarPagamento parcelaId={buscar} aoFechar={() => setBuscar(null)} />}
      {desfazer?.conciliacao_id && <DesfazerConciliacao conciliacaoId={desfazer.conciliacao_id} descricao={desfazer.descricao} aoFechar={() => setDesfazer(null)} />}
      {(
        <Cartao justo>
          <Dados consulta={lista} recurso="As contas a pagar" esqueleto={<EsqueletoTabela />}>
            {(r: ListaContas) => (
              <>
                {/* Totais do servidor: período + busca, sem as canceladas; parcial conta uma vez. */}
                <div class="fin-totais">
                  <div><span>Quantidade de contas</span><strong class="num">{r.totais.quantidade ?? r.total}</strong></div>
                  <div><span>Total do período</span><strong class="num">{moeda(r.totais.valor)}</strong></div>
                  <div><span>Total pago</span><strong class="num">{moeda(r.totais.valor_pago ?? '0')}</strong></div>
                  <div><span>Total a pagar</span><strong class="num">{moeda(r.totais.saldo)}</strong></div>
                </div>
                <Tabela
                  rotulo="Contas a pagar"
                  colunas={colunas}
                  linhas={r.itens}
                  chave={(c) => c.parcela_id}
                  aoAbrir={(c) => abrirDespesa(c.despesa_id)}
                  destaque={(c) => aberta(c) && (c.situacao_painel === 'vencida' || c.situacao_painel === 'vence_hoje')}
                  apagada={cancelada}
                  vazio={busca
                    ? <Vazio compacto titulo="Nenhuma conta com essa busca">Procure pela descrição ou pelo fornecedor.</Vazio>
                    : <Vazio compacto titulo="Nenhuma conta no período">Contas novas entram por “+ Conta a pagar”, pelas compras ou pelas recorrentes.</Vazio>}
                />
                {r.total > r.itens.length && <p class="fraco" style={{ padding: '10px 20px' }}>Mostrando {r.itens.length} de {r.total}: use a busca ou o período.</p>}
              </>
            )}
          </Dados>
        </Cartao>
      )}

      <Pagar conta={pagar} aoFechar={() => setPagar(null)} />
      <EditarDespesa id={editar} aoFechar={() => setEditar(null)} />
    </>
  );
}
