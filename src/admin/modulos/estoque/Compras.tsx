// Compras: a conferência do que foi comprado. A compra nasce no Financeiro (comprovante enviado à Júlia, lançamento do
// painel) — o Estoque não cria compra nem despesa. "Reposição" (0087) diz o que comprar e o que já foi pedido. Três listas: Pendentes (para conferir, sendo lidas, com problema —
// inclusive comprovante NOVO sem itens), Comprovantes antigos (recebidos antes de 17/12/2026 sem a lista de produtos: histórico
// financeiro, nunca cancelado — dono, 17/12/2026; dá para informar os itens a qualquer momento) e Histórico. O estoque só muda em "Confirmar recebimento", com os itens que chegaram; pagamento
// e nota sozinhos não mexem no saldo, e a compra confere o MESMO registro do Financeiro (nenhuma despesa nova). Lista e
// conferência: estoque.conferir.
import { useMemo, useState } from 'preact/hooks';
import { PackageCheck } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { estoque } from '../../lib/api/estoque';
import { moeda, dataCurta, plural } from '../../lib/formato';
import { Botao, Cartao, Segmentado, Etiqueta } from '../../ui/base';
import { Dados, EsqueletoTabela, Vazio } from '../../ui/estados';
import { Tabela, type Coluna } from '../../ui/tabela';
import type { CompraLista } from '../../lib/tipos/estoque';
import { SituacaoCompra, LENDO, type PermissoesEstoque } from './comum';
import { Conferencia } from './Conferencia';
import { Reposicao } from './Reposicao';

type Lista = 'pendentes' | 'comprovantes' | 'historico';
export type VistaCompras = Lista | 'reposicao';

/** 0083: compra mista mostra a parte de INSUMOS (o que interessa ao estoque) e o total financeiro embaixo. */
function ValorCompra({ c }: { c: CompraLista }) {
  const insumos = c.valor_insumos;
  const mista = insumos !== undefined && insumos !== null && c.valor_total !== null && Number(insumos) !== Number(c.valor_total);
  if (!mista) return <span class="num" style={{ whiteSpace: 'nowrap' }}>{moeda(c.valor_total)}</span>;
  return (
    <span class="num" style={{ whiteSpace: 'nowrap' }} title={`Insumos ${moeda(insumos)} de ${moeda(c.valor_total)} da despesa`}>
      {moeda(insumos)} <small class="fraco">de {moeda(c.valor_total)}</small>
    </span>
  );
}
const soComprovante = (c: CompraLista) => !!c.historico_financeiro;
const pendente = (c: CompraLista) => !soComprovante(c) && (c.etapa === 'aguardando_conferencia' || c.etapa === 'falhou' || LENDO.includes(c.etapa));
const listaDe = (c: CompraLista): Lista => (soComprovante(c) ? 'comprovantes' : pendente(c) ? 'pendentes' : 'historico');
const ROTULO: Record<Lista, string> = { pendentes: 'Compras pendentes', comprovantes: 'Comprovantes antigos', historico: 'Histórico de compras' };

/** De onde veio, em uma linha: quem mandou e que documento. */
export function origemCompra(c: Pick<CompraLista, 'origem' | 'fonte_leitura' | 'despesa_origem_id'>): { quem: string; doc: string } {
  const quem = c.origem === 'julia' ? 'Júlia' : 'Painel';
  if (c.fonte_leitura === 'comprovante' || (c.despesa_origem_id && c.fonte_leitura === 'manual')) return { quem: c.origem === 'julia' || c.despesa_origem_id ? 'Júlia' : quem, doc: 'comprovante de pagamento' };
  if (c.fonte_leitura === 'manual') return { quem, doc: 'sem nota' };
  if (!c.fonte_leitura) return { quem, doc: 'documento em leitura' };
  return { quem, doc: 'nota fiscal' };
}

export function Compras({ perm, aberta, aoAbrir, inicial = 'pendentes', aoAbrirInsumo }: { perm: PermissoesEstoque; aberta: string | null; aoAbrir: (id: string | null) => void; inicial?: VistaCompras; aoAbrirInsumo: (id: string) => void }) {
  const [vista, setVista] = useState<VistaCompras>(inicial);
  const lista: Lista = vista === 'reposicao' ? 'pendentes' : vista;
  const todas = useConsulta(perm.conferir ? 'estoque/compras?todas' : null, () => estoque.compras({ limite: 200 }));
  const itens = todas.dados?.itens ?? [];
  // Enquanto alguma nota está sendo lida, a lista se atualiza sozinha (só nesse caso).
  useConsulta(itens.some((c) => LENDO.includes(c.etapa)) ? 'estoque/compras?todas' : null, () => estoque.compras({ limite: 200 }), { intervalo: 3000 });
  const linhas = useMemo(
    () => itens.filter((c) => listaDe(c) === lista),
    [itens, lista],
  );
  // O contador é o mesmo da aba e do sino: o que espera conferência (lendo e falhou ficam na lista, sem contar).
  const paraConferir = itens.filter((c) => c.etapa === 'aguardando_conferencia' && !soComprovante(c)).length;
  const comprovantes = itens.filter(soComprovante).length;

  const colunas: Coluna<CompraLista>[] = [
    {
      id: 'fornecedor',
      titulo: 'Fornecedor',
      ordenar: (c) => c.fornecedor ?? '',
      celula: (c) => {
        const o = origemCompra(c);
        return (
          <>
            <span class="principal-celula">{c.fornecedor ?? (LENDO.includes(c.etapa) ? 'Lendo a nota…' : 'Não identificado')}</span>
            <span class="sub compra-origem"><Etiqueta tom={o.quem === 'Júlia' ? 'marca' : 'neutro'}>{o.quem}</Etiqueta> {o.doc}{c.numero ? ` ${c.numero}` : ''}</span>
          </>
        );
      },
    },
    { id: 'data', titulo: 'Data', ordenar: (c) => c.emitida_em ?? c.criado_em, prioridade: 'media', celula: (c) => <span class="num" style={{ whiteSpace: 'nowrap' }}>{dataCurta((c.emitida_em ?? c.criado_em).slice(0, 10))}</span> },
    { id: 'valor', titulo: 'Valor', numero: true, ordenar: (c) => Number(c.valor_total ?? 0), celula: (c) => <ValorCompra c={c} /> },
    { id: 'itens', titulo: 'Itens', prioridade: 'baixa', celula: (c) => (c.etapa === 'falhou' ? <span class="fraco">—</span> : c.sem_itens ? <span class="fraco">Faltam os produtos</span> : LENDO.includes(c.etapa) ? <span class="fraco">Lendo…</span> : <span>{plural(c.itens, 'item', 'itens')}{c.pendentes ? <span class="sub" style={{ color: 'var(--atencao)' }}>{plural(c.pendentes, 'a identificar', 'a identificar')}</span> : null}</span>) },
    { id: 'situacao', titulo: 'Situação', celula: (c) => <SituacaoCompra c={c} /> },
    { id: 'acoes', titulo: '', celula: (c) => (c.etapa === 'aguardando_conferencia' ? <Botao tamanho="p" variante={c.etapa_painel === 'pronta' ? 'primario' : 'secundario'} onClick={() => aoAbrir(c.id)}>{c.sem_itens ? 'Informar itens' : 'Conferir'}</Botao> : null) },
  ];

  if (!perm.conferir) return <Vazio titulo="Compras são de quem confere">Seu perfil não confere mercadorias recebidas.</Vazio>;

  return (
    <>
      <div class="barra-ferramentas">
        <Segmentado
          rotulo="Quais compras"
          valor={vista}
          aoMudar={setVista}
          opcoes={[
            { valor: 'reposicao', rotulo: 'Reposição' },
            { valor: 'pendentes', rotulo: <>Pendentes{paraConferir ? <span class="contador">{paraConferir}</span> : null}</> },
            { valor: 'comprovantes', rotulo: <>Comprovantes antigos{comprovantes ? <span class="sub"> {comprovantes}</span> : null}</> },
            { valor: 'historico', rotulo: 'Histórico' },
          ]}
        />
      </div>
      {vista === 'reposicao' ? <Reposicao aoAbrirInsumo={aoAbrirInsumo} aoPendentes={() => setVista('pendentes')} /> : (<>
      {lista === 'comprovantes' && (
        <p class="fraco">Pagamentos de insumos recebidos antes de 17/12 sem a lista de produtos. Ficam guardados como histórico financeiro e não contam como pendência do estoque. Os que chegarem a partir de 17/12 aparecem em Pendentes. Para dar entrada, abra o comprovante e informe os itens ou anexe a nota.</p>
      )}
      <Cartao justo>
        <Dados consulta={todas} recurso="As compras" esqueleto={<EsqueletoTabela />}>
          {(d) => (
            <>
              <Tabela
                rotulo={ROTULO[lista]}
                colunas={colunas}
                linhas={linhas}
                chave={(c) => c.id}
                aoAbrir={(c) => aoAbrir(c.id)}
                destaque={(c) => c.etapa === 'aguardando_conferencia' && !soComprovante(c)}
                apagada={(c) => c.etapa === 'cancelada'}
                movel={(c) => <LinhaMovel c={c} />}
                vazio={
                  lista === 'pendentes' ? (
                    <Vazio icone={<PackageCheck aria-hidden="true" />} titulo="Nenhuma compra para conferir">
                      As compras lançadas no Financeiro aparecem aqui para conferir o que chegou.
                    </Vazio>
                  ) : lista === 'comprovantes' ? (
                    <Vazio compacto titulo="Nenhum comprovante antigo sem itens" />
                  ) : (
                    <Vazio compacto titulo="Nenhuma compra conferida ainda" />
                  )
                }
              />
              {d.total > d.itens.length && <div class="cartao__rodape">Mostrando as {d.itens.length} mais recentes de {plural(d.total, 'compra', 'compras')}.</div>}
            </>
          )}
        </Dados>
      </Cartao>
      </>)}
      <Conferencia id={aberta} perm={perm} aoFechar={() => aoAbrir(null)} aoAbrir={aoAbrir} />
    </>
  );
}

function LinhaMovel({ c }: { c: CompraLista }) {
  const o = origemCompra(c);
  return (
    <div class="estoque-movel">
      <span class="estoque-movel__nome">{c.fornecedor ?? 'Não identificado'}<span class="sub">{o.quem} · {o.doc} · {dataCurta((c.emitida_em ?? c.criado_em).slice(0, 10))}</span></span>
      <span class="estoque-movel__qtd"><strong class="num"><ValorCompra c={c} /></strong>{c.sem_itens && c.etapa === 'aguardando_conferencia' ? <span class="sub">faltam os produtos</span> : c.itens ? <span class="sub">{plural(c.itens, 'item', 'itens')}</span> : null}</span>
      <span class="estoque-movel__sit"><SituacaoCompra c={c} /></span>
    </div>
  );
}
