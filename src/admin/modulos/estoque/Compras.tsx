// Compras: a conferência do que foi comprado. A compra nasce no Financeiro (comprovante ou nota enviados à Júlia, lançamento
// do painel) — o Estoque não cria compra nem despesa. Duas listas (22/12/2026, dono): Pendentes (para conferir, sendo lidas,
// com problema, inclusive comprovante sem itens) e Histórico (conferidas, canceladas e arquivadas porque já estavam na
// contagem). O estoque só muda em "Confirmar recebimento", com os itens que chegaram e o dia em que chegaram. Lista e
// conferência: estoque.conferir. O que comprar (Reposição) abre a partir de Insumos.
import { useState } from 'preact/hooks';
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

type Lista = 'pendentes' | 'historico';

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
const ROTULO: Record<Lista, string> = { pendentes: 'Compras pendentes', historico: 'Histórico de compras' };

/** De onde veio, em uma linha: quem mandou e que documento. */
export function origemCompra(c: Pick<CompraLista, 'origem' | 'fonte_leitura' | 'despesa_origem_id'>): { quem: string; doc: string } {
  const quem = c.origem === 'julia' ? 'Júlia' : 'Painel';
  if (c.fonte_leitura === 'comprovante' || (c.despesa_origem_id && c.fonte_leitura === 'manual')) return { quem: c.origem === 'julia' || c.despesa_origem_id ? 'Júlia' : quem, doc: 'comprovante de pagamento' };
  if (c.fonte_leitura === 'manual') return { quem, doc: 'sem nota' };
  if (!c.fonte_leitura) return { quem, doc: 'documento em leitura' };
  return { quem, doc: 'nota fiscal' };
}

export function Compras({ perm, aberta, aoAbrir }: { perm: PermissoesEstoque; aberta: string | null; aoAbrir: (id: string | null) => void }) {
  const [lista, setLista] = useState<Lista>('pendentes');
  const pendentes = useConsulta(perm.conferir ? 'estoque/compras?fila=pendentes' : null, () => estoque.compras({ fila: 'pendentes', limite: 200 }));
  const historico = useConsulta(perm.conferir && lista === 'historico' ? 'estoque/compras?fila=historico' : null, () => estoque.compras({ fila: 'historico', limite: 200 }));
  const consulta = lista === 'pendentes' ? pendentes : historico;
  const itens = pendentes.dados?.itens ?? [];
  // Enquanto alguma nota está sendo lida, a lista se atualiza sozinha (só nesse caso).
  useConsulta(itens.some((c) => LENDO.includes(c.etapa)) ? 'estoque/compras?fila=pendentes' : null, () => estoque.compras({ fila: 'pendentes', limite: 200 }), { intervalo: 3000 });
  // O contador é o mesmo da aba e do sino: o que espera conferência (lendo e falhou ficam na lista, sem contar).
  const paraConferir = itens.filter((c) => c.etapa === 'aguardando_conferencia').length;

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
    { id: 'acoes', titulo: '', celula: (c) => (c.etapa === 'aguardando_conferencia' && !c.arquivada_em ? <Botao tamanho="p" variante={c.etapa_painel === 'pronta' ? 'primario' : 'secundario'} onClick={() => aoAbrir(c.id)}>{c.sem_itens ? 'Informar itens' : 'Conferir'}</Botao> : null) },
  ];

  if (!perm.conferir) return <Vazio titulo="Compras são de quem confere">Seu perfil não confere mercadorias recebidas.</Vazio>;

  return (
    <>
      <div class="barra-ferramentas">
        <Segmentado
          rotulo="Quais compras"
          valor={lista}
          aoMudar={setLista}
          opcoes={[
            { valor: 'pendentes', rotulo: <>Pendentes{paraConferir ? <span class="contador">{paraConferir}</span> : null}</> },
            { valor: 'historico', rotulo: 'Histórico' },
          ]}
        />
      </div>
      <Cartao justo>
        <Dados consulta={consulta} recurso="As compras" esqueleto={<EsqueletoTabela />}>
          {(d) => (
            <>
              <Tabela
                rotulo={ROTULO[lista]}
                colunas={colunas}
                linhas={d.itens}
                chave={(c) => c.id}
                aoAbrir={(c) => aoAbrir(c.id)}
                destaque={(c) => c.etapa === 'aguardando_conferencia' && !c.arquivada_em}
                apagada={(c) => c.etapa === 'cancelada' || !!c.arquivada_em}
                movel={(c) => <LinhaMovel c={c} />}
                vazio={
                  lista === 'pendentes' ? (
                    <Vazio icone={<PackageCheck aria-hidden="true" />} titulo="Nenhuma compra para conferir">
                      As compras lançadas no Financeiro aparecem aqui para conferir o que chegou.
                    </Vazio>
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
