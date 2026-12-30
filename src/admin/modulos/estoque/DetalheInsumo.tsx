// Gaveta do insumo: quantidade, mínimo, ideal (quando o backend guardar), custo médio, última compra e última conferência,
// o histórico do livro (com o nome de quem registrou, nunca o id) e duas ações — Ajustar estoque (entrada, perda ou
// correção de inventário, em Movimento.tsx) e Editar cadastro. Cadastro (novo, rápido, editar) também mora aqui. Nada é
// calculado: tudo vem do backend; o painel só converte kg/L para a unidade-base.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Pencil, Info, ChefHat, SlidersHorizontal } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { estoque } from '../../lib/api/estoque';
import { ErroApi, novaChave } from '../../lib/api/cliente';
import { custoBase, relativo, dataHora } from '../../lib/formato';
import { Gaveta, avisar, useConfirmacao } from '../../ui/camadas';
import { Botao, Campo, Aviso } from '../../ui/base';
import { Dados, Esqueleto } from '../../ui/estados';
import type { Insumo, InsumoDetalhe, MovimentoEstoque, Setor, UnidadeBase } from '../../lib/tipos/estoque';
import {
  UNIDADE, ORIGEM_CONTAGEM, rotuloMovimento, ehUsoInterno, atualizarEstoque, situacaoEstoque, SituacaoEstoque, unidadeExibicao, numeroEm, paraBase, textoMotivo,
  UNIDADES_CADASTRO, unidadeCadastro, unidadesDaBase, aceitaEstoqueIdeal, useEstoque0028, type UnidadeCadastro, type PermissoesEstoque,
} from './comum';
import { CustoInsumo, ORIGEM_CUSTO } from './CustoInsumo';
import { UsadoEm } from './Producoes';
import { escolhidoDe, type InsumoEscolhido } from './SeletorInsumo';
import { CamposReposicao, PERFIL, reposicaoInicial, reposicaoParaApi, temReposicao } from './CamposReposicao';

const CONTROLE = { explodir: 'Sai a cada venda', lote: 'Produção em lote' } as const;

export function DetalheInsumo({ id, perm, inicioControle, responsavel, aoFechar, aoAjustar, aoFicha }: {
  id: string | null;
  perm: PermissoesEstoque;
  inicioControle: string | null;
  responsavel: (r: string | null | undefined, nome?: string | null) => string | null;
  aoFechar: () => void;
  aoAjustar: (insumo: Insumo) => void;
  aoFicha: (i: InsumoDetalhe) => void;
}) {
  const consulta = useConsulta(id ? `estoque/insumos/${id}` : null, () => estoque.insumo(id!));
  // A linha da lista (mesmo cache da tela principal) traz a última compra e a última conferência.
  const catalogo = useConsulta(id ? 'estoque/insumos?catalogo' : null, () => estoque.insumos({ limite: 500 }));
  const linha = catalogo.dados?.itens.find((x) => x.id === id) ?? null;
  const [editando, setEditando] = useState(false);
  const [movs, setMovs] = useState<{ itens: MovimentoEstoque[]; proximo: number | null; carregando: boolean } | null>(null);
  const [versao, setVersao] = useState(0);
  const i = consulta.dados;

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    setEditando(false);
    setMovs({ itens: [], proximo: null, carregando: true });
    estoque.movimentos(id).then((r) => vivo && setMovs({ itens: r.itens, proximo: r.proximo, carregando: false })).catch(() => vivo && setMovs({ itens: [], proximo: null, carregando: false }));
    return () => void (vivo = false);
  }, [id, versao]);
  // Um movimento registrado em outra gaveta (invalidar('estoque')) recarrega o detalhe; se o saldo mudou, o histórico
  // vem junto (só depois da primeira carga, para não buscar duas vezes ao abrir).
  const saldoVisto = useRef<{ id: string | null; saldo: string | undefined }>({ id: null, saldo: undefined });
  useEffect(() => {
    const visto = saldoVisto.current;
    if (visto.id === id && visto.saldo !== undefined && i?.saldo !== undefined && visto.saldo !== i.saldo) setVersao((v) => v + 1);
    saldoVisto.current = { id, saldo: i?.saldo };
  }, [id, i?.saldo]);
  const mais = async () => {
    if (!movs?.proximo || !id) return;
    setMovs({ ...movs, carregando: true });
    try {
      const r = await estoque.movimentos(id, movs.proximo);
      setMovs({ itens: [...movs.itens, ...r.itens], proximo: r.proximo, carregando: false });
    } catch {
      setMovs({ ...movs, carregando: false });
    }
  };

  // Para as ações, a linha da lista (com saldo e contagem); sem ela, o detalhe basta.
  const alvo: Insumo | null = linha ?? (i ? { ...i, ultimo_custo_compra: null, ultima_compra_em: null, ultima_contagem_em: null, cobertura_dias: null, abaixo_minimo: false } : null);
  const rodape = i && !editando && alvo ? (
    <div class="estoque-acoes-insumo">
      {perm.visualizar && <Botao variante="primario" icone={<SlidersHorizontal aria-hidden="true" />} onClick={() => aoAjustar(alvo)}>Ajustar estoque</Botao>}
      {perm.editar && <Botao icone={<Pencil aria-hidden="true" />} onClick={() => setEditando(true)}>Editar cadastro</Botao>}
      {perm.editar && i.tipo === 'preparo' && <Botao variante="fantasma" icone={<ChefHat aria-hidden="true" />} onClick={() => aoFicha(i)}>Ficha do preparo</Botao>}
    </div>
  ) : undefined;

  return (
    <Gaveta
      aberta={!!id}
      aoFechar={aoFechar}
      titulo={i?.nome ?? 'Insumo'}
      subtitulo={i ? [i.categoria, i.tipo === 'preparo' ? 'preparo da casa' : null, `em ${UNIDADE[i.unidade_base]}`, i.ativo ? null : 'inativo'].filter(Boolean).join(' · ') : undefined}
      largura="media"
      rodape={rodape}
    >
      <Dados consulta={consulta} recurso="O insumo" esqueleto={<Esqueleto linhas={8} />}>
        {(i: InsumoDetalhe) =>
          editando ? (
            <EditarInsumo i={i} aoTerminar={() => { setEditando(false); consulta.recarregar(); }} />
          ) : (
            <Resumo i={i} podeEditar={perm.editar} linha={linha} inicioControle={inicioControle} movs={movs} responsavel={responsavel} aoMais={mais} />
          )
        }
      </Dados>
    </Gaveta>
  );
}

function Resumo({ i, podeEditar, linha, inicioControle, movs, responsavel, aoMais }: {
  i: InsumoDetalhe;
  podeEditar: boolean;
  linha: Insumo | null;
  inicioControle: string | null;
  movs: { itens: MovimentoEstoque[]; proximo: number | null; carregando: boolean } | null;
  responsavel: (r: string | null | undefined, nome?: string | null) => string | null;
  aoMais: () => void;
}) {
  const s = situacaoEstoque({ saldo: i.saldo, abaixo_minimo: linha?.abaixo_minimo ?? false, ultima_contagem_em: linha?.ultima_contagem_em ?? null, motivo_nao_confiavel: i.motivo_nao_confiavel }, inicioControle);
  const u = unidadeExibicao(i.unidade_base, i.saldo, i.estoque_minimo, i.estoque_ideal);
  const semNumero = s === 'nao_conferido' && (i.motivo_nao_confiavel === 'sem_movimento' || Number(i.saldo) === 0);
  const ultimaEntrada = linha?.ultima_compra_em ?? i.precos[0]?.ocorreu_em ?? null;

  return (
    <>
      <div class="insumo-saldo">
        <div>
          <span class="insumo-saldo__rotulo">Quantidade estimada</span>
          <span class={`insumo-saldo__valor num${s === 'nao_conferido' ? ' fraco' : ''}`}>{semNumero ? '—' : `${numeroEm(i.saldo, u.fator)} ${u.rotulo}`}</span>
        </div>
        <SituacaoEstoque codigo={s} />
      </div>
      {s === 'nao_conferido' && <p class="fraco" data-teste="nao-conferido">{semNumero ? 'Quantidade ainda não registrada.' : 'Soma só as compras registradas.'} Registre a contagem em “Ajustar estoque”.</p>}
      {i.motivo_nao_confiavel === 'ficou_negativo' && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}><strong>O saldo ficou negativo.</strong> Alguma compra não foi registrada: confira a quantidade.</Aviso>}
      <dl class="definicoes">
        <dt>Estoque mínimo</dt>
        <dd class="num">{i.estoque_minimo === null ? <span class="fraco">Não definido</span> : `${numeroEm(i.estoque_minimo, u.fator)} ${u.rotulo}`}</dd>
        <dt>Estoque ideal</dt>
        <dd class="num">{!aceitaEstoqueIdeal(i) ? <span class="fraco">Ainda não salvo pelo sistema</span> : i.estoque_ideal == null ? <span class="fraco">Não definido</span> : `${numeroEm(i.estoque_ideal, u.fator)} ${u.rotulo}`}</dd>
        {/* Só com saldo confiável o backend calcula o que falta (com a baixa desligada vem null: nada de número inventado). */}
        {linha?.falta_para_ideal != null && <><dt>Falta para o ideal</dt><dd class="num">{numeroEm(linha.falta_para_ideal, u.fator)} {u.rotulo}</dd></>}
        <dt>Custo</dt>
        <dd class="num">{i.custo_medio === null ? <span class="fraco">Sem custo</span> : custoBase(i.custo_medio, i.unidade_base)}{i.custo_medio !== null && i.custo_origem && <span class="fraco"> · {ORIGEM_CUSTO[i.custo_origem]}{i.custo_em ? `, ${relativo(i.custo_em)}` : ''}</span>}</dd>
        <dt>Última compra</dt>
        <dd>{ultimaEntrada ? relativo(ultimaEntrada) : <span class="fraco">Nenhuma</span>}</dd>
        <dt>Última contagem</dt>
        <dd data-teste="ultima-contagem">
          {linha?.ultima_contagem_em ? dataHora(linha.ultima_contagem_em) : <span class="fraco">Nunca</span>}
          {i.ultima_contagem && <span class="sub">{[`${numeroEm(i.ultima_contagem.quantidade_contada, u.fator)} ${u.rotulo}`, i.ultima_contagem.responsavel, ORIGEM_CONTAGEM[i.ultima_contagem.origem]].filter(Boolean).join(' · ')}</span>}
        </dd>
        {temReposicao(i) && i.tipo !== 'preparo' && (
          <>
            <dt>Fornecedor</dt>
            <dd>{i.fornecedor ?? <span class="fraco">Não definido</span>}</dd>
            <dt>Reposição</dt>
            <dd>{i.perfil_reposicao ? PERFIL[i.perfil_reposicao] : i.perfil_sugerido ? `${PERFIL[i.perfil_sugerido]}, pela categoria` : '—'}</dd>
          </>
        )}
        {i.tipo === 'preparo' && <><dt>Preparo</dt><dd>{CONTROLE[i.controle_preparo ?? 'explodir']}</dd></>}
      </dl>
      <CustoInsumo key={i.id} i={i} podeEditar={podeEditar} />
      <UsadoEm usos={i.usado_em} base={i.unidade_base} />

      <section class="pilha pilha--p" aria-label="Histórico de movimentações">
        <h3 class="secao-titulo">Histórico</h3>
        {movs && movs.itens.length ? (
          <>
            <ul class="movimentos">
              {movs.itens.map((m) => {
                const q = Number(m.quantidade);
                const quem = responsavel(m.registrado_por, m.registrado_por_nome);
                const mu = unidadeExibicao(i.unidade_base, m.quantidade, m.saldo_apos);
                const rotulo = rotuloMovimento(m);
                const motivo = motivoDoHistorico(m);
                return (
                  <li key={m.id} class="movimento">
                    <span class="movimento__texto">
                      <strong>{rotulo}</strong>
                      <span class="fraco">{[dataHora(m.ocorreu_em), motivo, quem].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span class="movimento__qtd num">
                      <strong data-sinal={q < 0 ? '-' : '+'}>{q > 0 ? '+' : ''}{numeroEm(m.quantidade, mu.fator)} {mu.rotulo}</strong>
                      {m.saldo_apos !== null && (
                        <span class="fraco">
                          {m.tipo === 'ajuste_inventario' ? <>de {numeroEm(Number(m.saldo_apos) - q, mu.fator)} para </> : 'saldo '}
                          {numeroEm(m.saldo_apos, mu.fator)} {mu.rotulo}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
            {movs.proximo && <Botao tamanho="p" carregando={movs.carregando} onClick={aoMais} style={{ alignSelf: 'flex-start' }}>Ver mais antigas</Botao>}
          </>
        ) : movs?.carregando ? (
          <Esqueleto linhas={3} />
        ) : (
          <p class="fraco">Nenhuma movimentação ainda.</p>
        )}
      </section>
    </>
  );
}

/** O que explica o movimento, sem repetir o rótulo: a observação do uso interno, o motivo do ajuste avulso; a
 *  "contagem física" genérica do inventário não diz nada além do rótulo. */
function motivoDoHistorico(m: MovimentoEstoque): string | null {
  if (!m.motivo) return null;
  if (ehUsoInterno(m)) return m.motivo.replace(/^(uso_interno|alimentacao_equipe):?\s*/, '').replace(/^outro: Uso interno:?\s*/, '') || null;
  if (m.tipo === 'ajuste_inventario' && /^(abertura$|contagem física$)/.test(m.motivo)) return null;
  if (m.tipo === 'entrada_compra') return null;
  return textoMotivo(m.motivo);
}

/** Valor guardado na base (g/ml/un) → texto na unidade escolhida (12500 g em kg → "12,5"). */
const emTexto = (v: string | null | undefined, fator: 1 | 1000) => (v === null || v === undefined ? '' : numeroEm(v, fator).replace(/\./g, ''));

/** Campos de quantidade do cadastro (mínimo, ideal, inicial) numa unidade só, escolhida uma vez. */
function SeletorUnidade({ id, base, valor, aoMudar }: { id: string; base: InsumoDetalhe['unidade_base']; valor: 1 | 1000; aoMudar: (f: 1 | 1000) => void }) {
  const opcoes = unidadesDaBase(base);
  if (opcoes.length === 1) return <span class="campo-quantidade__unidade">un</span>;
  return (
    <select id={id} class="selecao" aria-label="Unidade das quantidades" value={String(valor)} onChange={(e) => aoMudar(Number(e.currentTarget.value) as 1 | 1000)}>
      {opcoes.map((o) => <option key={o.valor} value={String(o.fator)}>{o.valor}</option>)}
    </select>
  );
}

function EditarInsumo({ i, aoTerminar }: { i: InsumoDetalhe; aoTerminar: () => void }) {
  const inicial = unidadeExibicao(i.unidade_base, i.estoque_minimo, i.estoque_ideal).fator;
  const [fator, setFator] = useState<1 | 1000>(inicial);
  const [f, setF] = useState({ nome: i.nome, minimo: emTexto(i.estoque_minimo, inicial), ideal: emTexto(i.estoque_ideal, inicial), prazo: i.prazo_reposicao_dias === null ? '' : String(i.prazo_reposicao_dias), ativo: i.ativo, controle: i.controle_preparo ?? 'explodir', setor: (i.setor ?? '') as Setor | '' });
  const { confirmar, elemento } = useConfirmacao();
  const [rep, setRep] = useState(() => reposicaoInicial(i, inicial));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const comReposicao = temReposicao(i) && i.tipo !== 'preparo';
  const comIdeal = aceitaEstoqueIdeal(i);
  const rotuloU = unidadesDaBase(i.unidade_base).find((u) => u.fator === fator)?.valor ?? i.unidade_base;
  const virarProducao = () =>
    confirmar({
      titulo: `${i.nome} é feito na casa?`,
      texto: 'Passa a ser uma produção, com receita e registro no tablet. O saldo, o histórico e as fichas que o usam continuam.',
      confirmar: 'Mudar para produção',
      acao: async () => {
        await estoque.mudarTipo(i.id, i.versao, 'preparo');
        atualizarEstoque();
        aoTerminar();
      },
      sucesso: 'Agora é uma produção. Cadastre a receita.',
    });
  async function salvar(e: Event) {
    e.preventDefault();
    if (!f.nome.trim()) return setErro(new ErroApi('validacao', 'Informe o nome.'));
    if (!f.minimo.trim()) return setErro(new ErroApi('validacao', 'Informe o estoque mínimo: é ele que dispara o alerta.'));
    const minimo = paraBase(f.minimo, fator);
    if (minimo === null) return setErro(new ErroApi('validacao', 'Estoque mínimo inválido.'));
    const ideal = comIdeal && f.ideal.trim() ? paraBase(f.ideal, fator) : undefined;
    if (ideal === null) return setErro(new ErroApi('validacao', 'Estoque ideal inválido.'));
    if (ideal !== undefined && Number(ideal) < Number(minimo)) return setErro(new ErroApi('validacao', 'O ideal não pode ser menor que o mínimo.'));
    const prazo = f.prazo.trim() ? Number(f.prazo) : undefined;
    if (prazo !== undefined && !(Number.isInteger(prazo) && prazo >= 0 && prazo <= 90)) return setErro(new ErroApi('validacao', 'O prazo vai de 0 a 90 dias.'));
    setEnviando(true);
    setErro(null);
    try {
      // Campo em branco não é enviado: o backend só muda o que chega. O ideal apagado vai como null (0028: null limpa).
      await estoque.alterarInsumo(i.id, {
        versao: i.versao,
        nome: f.nome.trim(),
        estoque_minimo: minimo,
        ...(ideal !== undefined ? { estoque_ideal: ideal } : comIdeal && i.estoque_ideal != null ? { estoque_ideal: null } : {}),
        ...(prazo !== undefined ? { prazo_reposicao_dias: prazo } : {}),
        ...(i.tipo === 'preparo' ? { controle_preparo: f.controle, ...(f.setor ? { setor: f.setor } : {}) } : {}),
        ...(comReposicao ? await reposicaoParaApi(rep, fator) : {}),
        ativo: f.ativo,
      });
      atualizarEstoque();
      avisar('Cadastro salvo.', 'ok');
      aoTerminar();
    } catch (x) {
      const er = x instanceof ErroApi ? x : new ErroApi('servidor', 'Não foi possível salvar.');
      setErro(er);
      if (er.codigo === 'conflito_versao') atualizarEstoque();
    } finally {
      setEnviando(false);
    }
  }
  return (
    <form class="pilha" onSubmit={salvar} noValidate>
      <h3 class="secao-titulo">Editar cadastro</h3>
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro.message}</Aviso>}
      <div class="grade-campos">
        <Campo rotulo="Nome" class="inteiro" erro={erro?.campos.nome}>{(id) => <input id={id} class="entrada" maxLength={120} value={f.nome} onInput={(e) => setF({ ...f, nome: e.currentTarget.value })} />}</Campo>
        <Campo rotulo="Unidade das quantidades">{(id) => <SeletorUnidade id={id} base={i.unidade_base} valor={fator} aoMudar={setFator} />}</Campo>
        <Campo rotulo={`Estoque mínimo (${rotuloU})`} ajuda={AJUDA_MINIMO}>{(id, d) => <input id={id} class="entrada num" inputMode="decimal" aria-describedby={d} aria-required="true" value={f.minimo} onInput={(e) => setF({ ...f, minimo: e.currentTarget.value })} />}</Campo>
        <CampoIdeal ativo={comIdeal} rotuloU={rotuloU} valor={f.ideal} aoMudar={(v) => setF({ ...f, ideal: v })} erro={erro?.campos.estoque_ideal} />
        <Campo rotulo="Prazo de entrega do fornecedor (dias)" opcional>{(id) => <input id={id} class="entrada num" type="number" min={0} max={90} value={f.prazo} onInput={(e) => setF({ ...f, prazo: e.currentTarget.value })} />}</Campo>
        {i.tipo === 'preparo' && (
          <Campo rotulo="Controle do preparo" ajuda="Sai a cada venda: os ingredientes saem quando o produto é vendido. Lote: saem quando a produção é registrada.">
            {(id, d) => (
              <select id={id} class="selecao" aria-describedby={d} value={f.controle} onChange={(e) => setF({ ...f, controle: e.currentTarget.value as 'explodir' | 'lote' })}>
                <option value="explodir">{CONTROLE.explodir}</option>
                <option value="lote">{CONTROLE.lote}</option>
              </select>
            )}
          </Campo>
        )}
        {i.tipo === 'preparo' && i.setor !== undefined && (
          <Campo rotulo="Quem produz">
            {(id) => (
              <select id={id} class="selecao" value={f.setor} onChange={(e) => setF({ ...f, setor: e.currentTarget.value as Setor | '' })}>
                {!i.setor && <option value="">Pelos produtos que usam</option>}
                <option value="bar">Bar</option>
                <option value="confeitaria">Confeitaria</option>
                <option value="cozinha">Cozinha</option>
              </select>
            )}
          </Campo>
        )}
        {comReposicao && <CamposReposicao i={i} f={rep} setF={setRep} rotuloU={rotuloU} />}
        <label class="marcar inteiro"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.currentTarget.checked })} /> Insumo ativo</label>
      </div>
      <p class="fraco">
        Unidade cadastrada: {UNIDADE[i.unidade_base]}.
        {i.tipo === 'comprado' && i.setor !== undefined && <> É feito na casa? <button type="button" class="link" onClick={virarProducao}>Mudar para produção</button></>}
      </p>
      {elemento}
      <div class="linha" style={{ justifyContent: 'flex-end' }}>
        <Botao onClick={aoTerminar} disabled={enviando}>Voltar</Botao>
        <Botao type="submit" variante="primario" carregando={enviando}>Salvar</Botao>
      </div>
    </form>
  );
}

/** O que cada número quer dizer, igual no cadastro e na edição. */
const AJUDA_MINIMO = 'Abaixo dele, o insumo aparece como baixo.';

/** Estoque ideal: ligado só quando o backend guarda o campo (aceitaEstoqueIdeal). Desligado, diz por quê — nunca finge
 *  que salvou. */
function CampoIdeal({ ativo, rotuloU, valor, aoMudar, erro }: { ativo: boolean; rotuloU: string; valor: string; aoMudar: (v: string) => void; erro?: string | null }) {
  return (
    <Campo rotulo={`Estoque ideal (${rotuloU})`} opcional erro={erro} ajuda={ativo ? 'Até onde repor depois de comprar.' : 'Ainda não é salvo pelo sistema.'}>
      {(id, d) => <input id={id} class="entrada num" inputMode="decimal" aria-describedby={d} value={ativo ? valor : ''} disabled={!ativo} onInput={(e) => aoMudar(e.currentTarget.value)} />}
    </Campo>
  );
}

const VAZIO_NOVO = { nome: '', unidade: 'kg' as UnidadeCadastro, minimo: '', ideal: '', tipo: 'comprado' as 'comprado' | 'preparo' };
const UNIDADE_DA_BASE: Record<UnidadeBase, UnidadeCadastro> = { g: 'kg', ml: 'L', un: 'un' };

/** Cadastro rápido aberto pelo seletor de insumos (Compras, Fichas): um insumo só, já com o nome digitado; ao cadastrar,
 *  devolve o insumo ao fluxo que abriu e fecha. */
export interface PedidoCadastroRapido {
  nome: string;
  unidade?: UnidadeBase | null;
  aoConcluir: (i: InsumoEscolhido | null) => void;
}

/** Cadastro de insumo: nome, unidade (g, kg, ml, L ou un), tipo, mínimo (obrigatório: é ele que liga o alerta) e ideal.
 *  Sem quantidade nem custo inicial (11/11/2026): a quantidade vem das entradas e contagens; o custo, das compras
 *  conferidas — o cadastro não cria movimentação nem despesa. Em sequência: cadastrou, o formulário limpa (mantém a
 *  unidade) e volta ao nome; a lista "Cadastrados agora" abre cada um. Insumos parecidos
 *  aparecem como aviso (nunca bloqueio). Tipo "preparo da casa" não muda depois (o backend não deixa): campo discreto. No
 *  modo rápido (`rapido`), cadastra um só e devolve ao fluxo que pediu. */
export function NovoInsumo({ aberto, aoFechar, aoAbrir, rapido, tipo = 'comprado' }: { aberto: boolean; tipo?: 'comprado' | 'preparo'; aoFechar: () => void; aoAbrir: (id: string) => void; rapido?: PedidoCadastroRapido | null }) {
  const [f, setF] = useState(VAZIO_NOVO);
  // Uma chave por cadastro: reenviar depois de uma falha de rede não cria (nem abre o estoque) duas vezes.
  const chave = useRef(novaChave());
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [feitos, setFeitos] = useState<{ id: string; nome: string; aviso?: boolean }[]>([]);
  const nome = useRef<HTMLInputElement>(null);
  // Backend 0028: ideal, quantidade e custo inicial gravados no próprio cadastro (uma transação só).
  const novo = useEstoque0028(aberto) === true;
  const comIdeal = novo;
  // Antes de a gaveta aparecer (layout effect): com useEffect, o que se digitasse logo ao abrir era apagado em seguida.
  useLayoutEffect(() => {
    if (aberto) {
      setErro(null);
      setFeitos([]);
      setF(rapido ? { ...VAZIO_NOVO, nome: rapido.nome, unidade: rapido.unidade ? UNIDADE_DA_BASE[rapido.unidade] : VAZIO_NOVO.unidade } : { ...VAZIO_NOVO, tipo });
    }
  }, [aberto, rapido, tipo]);
  const u = unidadeCadastro(f.unidade);
  const preparo = f.tipo === 'preparo';
  // Antes de cadastrar, insumos que parecem o mesmo (0028): só aviso — a pessoa decide usar o existente ou criar.
  const [nomeEspera, setNomeEspera] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setNomeEspera(f.nome.trim()), 400);
    return () => clearTimeout(t);
  }, [f.nome]);
  const parecidos = useConsulta(aberto && novo && nomeEspera.length >= 3 ? `estoque/insumos/semelhantes?${u.base}:${nomeEspera}` : null, () => estoque.semelhantes(nomeEspera, u.base));
  const semelhantes = (parecidos.dados ?? []).filter((s) => s.nome.toLowerCase() !== f.nome.trim().toLowerCase()).slice(0, 3);
  const fechar = () => {
    rapido?.aoConcluir(null);
    aoFechar();
  };

  function proximo(id: string, nomeFeito: string, aviso?: boolean) {
    setFeitos((x) => [{ id, nome: nomeFeito, aviso }, ...x]);
    setF({ ...VAZIO_NOVO, unidade: f.unidade, tipo });
    setTimeout(() => nome.current?.focus(), 0);
  }

  async function criar(e: Event) {
    e.preventDefault();
    if (enviando) return;
    if (!f.nome.trim()) return setErro(new ErroApi('validacao', 'Informe o nome do insumo.', 0, null, { nome: 'Informe o nome.' }));
    const conv = (t: string, rotulo: string) => {
      if (!t.trim()) return { v: null as string | null };
      const v = paraBase(t, u.fator);
      return v === null ? { erro: `${rotulo} inválido.` } : { v };
    };
    const minimo = conv(f.minimo, 'Estoque mínimo');
    const ideal = comIdeal ? conv(f.ideal, 'Estoque ideal') : { v: null };
    const falha = minimo.erro ?? ideal.erro;
    if (falha) return setErro(new ErroApi('validacao', falha));
    if (!minimo.v) return setErro(new ErroApi('validacao', 'Informe o estoque mínimo: é ele que dispara o alerta.', 0, null, { estoque_minimo: 'Informe o mínimo (pode ser 0).' }));
    if (ideal.v && Number(ideal.v) < Number(minimo.v)) return setErro(new ErroApi('validacao', 'O ideal não pode ser menor que o mínimo.'));
    setEnviando(true);
    setErro(null);
    const nomeFeito = f.nome.trim();
    try {
      const r = await estoque.criarInsumo(
        {
          nome: nomeFeito, unidade_base: u.base, tipo: f.tipo, controle_preparo: preparo ? 'lote' : null,
          estoque_minimo: minimo.v, ...(comIdeal && ideal.v ? { estoque_ideal: ideal.v } : {}),
        },
        chave.current,
      );
      chave.current = novaChave();
      if (r.semelhantes?.length) avisar(`${r.nome} cadastrado. Parece com: ${r.semelhantes.map((s) => s.nome).join(', ')} — confira se não é o mesmo.`, 'info');
      if (rapido) {
        atualizarEstoque();
        if (!r.semelhantes?.length) avisar(`${r.nome} cadastrado.`, 'ok');
        rapido.aoConcluir({ id: r.id, nome: r.nome, unidade_base: r.unidade_base, tipo: r.tipo, custo_medio: null });
        aoFechar();
        return;
      }
      atualizarEstoque();
      proximo(r.id, nomeFeito);
    } catch (x) {
      setErro(x instanceof ErroApi ? x : new ErroApi('servidor', 'Não foi possível cadastrar.'));
    } finally {
      setEnviando(false);
    }
  }
  // 409 nome_ja_existe traz o id do insumo que já existe em dados.insumo_id: no modo rápido, usar o que já existe.
  const existente = erro?.codigo === 'nome_ja_existe' && typeof erro.dados?.insumo_id === 'string' ? erro.dados.insumo_id : null;
  async function usarExistente(id: string) {
    try {
      const i = await estoque.insumo(id);
      rapido?.aoConcluir(escolhidoDe(i));
      aoFechar();
    } catch (x) {
      setErro(x instanceof ErroApi ? x : new ErroApi('servidor', 'Não foi possível abrir o insumo existente.'));
    }
  }
  return (
    <Gaveta
      aberta={aberto}
      aoFechar={fechar}
      titulo={rapido ? 'Cadastrar insumo' : tipo === 'preparo' ? 'Nova produção' : 'Novo insumo'}
      rodape={<><Botao onClick={fechar}>{feitos.length ? 'Concluir' : 'Cancelar'}</Botao><Botao variante="primario" type="submit" form="form-novo-insumo" carregando={enviando}>{rapido ? 'Cadastrar e usar' : 'Cadastrar'}</Botao></>}
    >
      <form id="form-novo-insumo" class="pilha" onSubmit={criar} noValidate>
        {erro && (
          <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>
            {erro.message}
            {existente && (
              <div style={{ marginTop: '6px' }}>
                {rapido ? <Botao tamanho="p" onClick={() => usarExistente(existente)}>Usar o insumo existente</Botao> : <Botao tamanho="p" onClick={() => aoAbrir(existente)}>Abrir o insumo existente</Botao>}
              </div>
            )}
          </Aviso>
        )}
        <div class="grade-campos">
          <Campo rotulo="Nome" class="inteiro" erro={erro?.campos.nome}>{(id) => <input id={id} ref={nome} class="entrada" maxLength={120} value={f.nome} placeholder={preparo ? 'Ex.: Molho da casa' : 'Ex.: Leite integral'} onInput={(e) => setF({ ...f, nome: e.currentTarget.value })} data-autofoco />}</Campo>
          <Campo rotulo="Unidade">
            {(id) => (
              <select id={id} class="selecao" value={f.unidade} onChange={(e) => setF({ ...f, unidade: e.currentTarget.value as UnidadeCadastro })}>
                {UNIDADES_CADASTRO.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
              </select>
            )}
          </Campo>
          <Campo rotulo="Tipo">
            {(id) => (
              <select id={id} class="selecao" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.currentTarget.value as 'comprado' | 'preparo' })}>
                <option value="comprado">Comprado</option>
                <option value="preparo">Preparo da casa</option>
              </select>
            )}
          </Campo>
          <Campo rotulo={`Estoque mínimo (${u.valor})`} ajuda={AJUDA_MINIMO} erro={erro?.campos.estoque_minimo}>{(id, d) => <input id={id} class="entrada num" inputMode="decimal" aria-describedby={d} aria-required="true" value={f.minimo} onInput={(e) => setF({ ...f, minimo: e.currentTarget.value })} />}</Campo>
          <CampoIdeal ativo={comIdeal} rotuloU={u.valor} valor={f.ideal} aoMudar={(v) => setF({ ...f, ideal: v })} erro={erro?.campos.estoque_ideal} />
        </div>
        {semelhantes.length > 0 && (
          <p class="fraco cadastro-semelhantes" data-teste="semelhantes" role="status">
            Parecido com o que já existe:{' '}
            {semelhantes.map((s, k) => (
              <span key={s.insumo_id}>
                {k > 0 && ', '}
                <button type="button" class="link" onClick={() => (rapido ? usarExistente(s.insumo_id) : aoAbrir(s.insumo_id))}>{s.nome}</button>
              </span>
            ))}
            {rapido ? ' — toque para usar.' : ' — confira antes de criar outro.'}
          </p>
        )}
        {feitos.length > 0 && (
          <section class="pilha pilha--p" aria-label="Cadastrados agora" aria-live="polite">
            <h3 class="secao-titulo">Cadastrados agora ({feitos.length})</h3>
            <ul class="lista" style={{ border: '1px solid var(--borda)', borderRadius: '12px' }}>
              {feitos.map((x) => (
                <li key={x.id}>
                  <button type="button" class="lista__item lista__item--botao" onClick={() => aoAbrir(x.id)}>
                    <span class="lista__texto"><strong>{x.nome}</strong>{x.aviso && <span class="fraco">quantidade inicial não registrada</span>}</span>
                    <span class="lista__fim fraco">Abrir</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </form>
    </Gaveta>
  );
}
