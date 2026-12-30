// Produções (seção de Fichas técnicas, 0098): tudo o que é feito na casa e entra nos produtos — com a situação da receita e
// quantos produtos usam. Uma lista só; receita, onde é usada e os últimos lotes ficam na gaveta. O que é comprado pronto e
// passou a ser feito aqui muda em Insumos → Editar cadastro (o mesmo cadastro, com o histórico). Só gerência.
import { useMemo, useState } from 'preact/hooks';
import { ChevronRight, ChefHat, Plus } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { estoque } from '../../lib/api/estoque';
import { custoBase, dataHora, decimal, moeda, num, plural, quantidade } from '../../lib/formato';
import { Botao, Situacao } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import type { PreparoLista, UnidadeBase, UsoDoInsumo } from '../../lib/tipos/estoque';
import { FiltroFichas, FILTRO_INICIAL, GavetaFicha, SITUACAO_FICHA, passaNoFiltro, type AlvoFicha } from './Fichas';

/** Quem ainda trava mais produtos vem primeiro; as completas, no fim. */
const porUrgencia = (a: PreparoLista, b: PreparoLista) =>
  Number(a.situacao === 'completa') - Number(b.situacao === 'completa') || b.usado_em.length - a.usado_em.length || a.nome.localeCompare(b.nome, 'pt-BR');

export function Producoes({ responsavel, aoNova }: { responsavel: (r: string | null | undefined, nome?: string | null) => string | null; aoNova: () => void }) {
  const [filtro, setFiltro] = useState(FILTRO_INICIAL);
  const [aberta, setAberta] = useState<AlvoFicha | null>(null);
  const consulta = useConsulta('estoque/preparos', () => estoque.preparos());
  const linhas = useMemo(() => (consulta.dados ?? []).filter((p) => passaNoFiltro(filtro, p, p.nome)).sort(porUrgencia), [consulta.dados, filtro]);
  return (
    <>
      <FiltroFichas valor={filtro} aoMudar={setFiltro} buscar="Buscar produção" acao={<Botao icone={<Plus aria-hidden="true" />} onClick={aoNova}>Nova produção</Botao>} />
      <Dados consulta={consulta} recurso="As produções" esqueleto={<Esqueleto linhas={8} />}>
        {(todas) =>
          linhas.length ? (
            <ul class="lista lista--cartao" aria-label="Produções da casa">
              {linhas.map((p) => (
                <li key={p.id}>
                  <button type="button" class="lista__item lista__item--botao" onClick={() => setAberta({ alvo: 'preparo', id: p.id, nome: p.nome, unidade: p.unidade_base, semFicha: p.situacao === 'sem_ficha' })}>
                    <span class="lista__texto">
                      <strong>{p.nome}</strong>
                      <span>{p.usado_em.length ? `Usada em ${plural(p.usado_em.length, 'receita', 'receitas')}` : 'Ainda não usada'}{p.custo_unitario !== null && ` · ${custoBase(p.custo_unitario, p.unidade_base)}`}</span>
                    </span>
                    <span class="lista__fim">
                      <Situacao tom={SITUACAO_FICHA[p.situacao].tom}>{p.situacao === 'sem_ficha' ? 'Sem receita' : SITUACAO_FICHA[p.situacao].rotulo}</Situacao>
                      <ChevronRight aria-hidden="true" size={16} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : todas.length ? (
            <Vazio compacto titulo="Nenhuma produção com esse filtro" />
          ) : (
            <Vazio icone={<ChefHat aria-hidden="true" />} titulo="Nenhuma produção cadastrada">Geleias, cremes, massas e tudo o que é feito na casa.</Vazio>
          )
        }
      </Dados>
      <GavetaFicha alvo={aberta} aoFechar={() => setAberta(null)} responsavel={responsavel} />
    </>
  );
}

/** "Usado em": direto e, com `via`, por dentro de uma produção. Fechado até alguém pedir. */
export function UsadoEm({ usos, base }: { usos: UsoDoInsumo[]; base: UnidadeBase }) {
  if (!usos.length) return null;
  return (
    <details class="mais-opcoes">
      <summary>Usado em {plural(usos.length, 'receita', 'receitas')}</summary>
      <ul class="movimentos" aria-label="Usado em">
        {usos.map((u) => (
          <li key={`${u.alvo}:${u.eye_product_id ?? u.preparo_id}`} class="movimento">
            <span class="movimento__texto"><strong>{u.nome}</strong><span class="fraco">{u.via ? `por ${u.via}` : u.alvo === 'preparo' ? 'produção da casa' : 'produto'}</span></span>
            {!u.via && <span class="movimento__qtd num">{quantidade(u.quantidade, base)}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Na gaveta da receita de uma produção: onde é usada e os últimos lotes (esperado × real e custo). */
export function DetalhesDaProducao({ id }: { id: string }) {
  const c = useConsulta(`estoque/insumos/${id}`, () => estoque.insumo(id));
  const i = c.dados;
  if (!i) return null;
  const lotes = i.producoes ?? [];
  return (
    <>
      <UsadoEm usos={i.usado_em} base={i.unidade_base} />
      {lotes.length > 0 && (
        <details class="mais-opcoes">
          <summary>Últimas produções</summary>
          <ul class="movimentos" aria-label="Últimas produções">
            {lotes.map((l) => (
              <li key={l.id} class="movimento">
                <span class="movimento__texto">
                  <strong>{dataHora(l.produzido_em)}{l.estornada_em && ' · desfeita'}</strong>
                  <span class="fraco">
                    {[l.receitas && `${decimal(l.receitas, 2)}× a receita`, l.custo_total && `lote ${moeda(l.custo_total)}`, l.custo_unitario && custoBase(l.custo_unitario, i.unidade_base), l.responsavel].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span class="movimento__qtd num">
                  <strong>{quantidade(l.quantidade_produzida, i.unidade_base)}</strong>
                  {l.rendimento_esperado !== null && num(l.divergencia) !== 0 && <span class="fraco">esperado {quantidade(l.rendimento_esperado, i.unidade_base)} ({Number(l.divergencia_pct) > 0 ? '+' : ''}{decimal(l.divergencia_pct, 0)}%)</span>}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
