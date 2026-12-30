// Fichas técnicas: catálogo visual dos produtos vendidos na Eyemobile (GET /admin/estoque/fichas: só os que tiveram venda
// no período), dos mais vendidos para os menos — são a prioridade para cadastrar. Só a busca por produto, sem filtros.
// Cada cartão: foto (só quando o produto está vinculado ao catálogo oficial pelo id estável; o vínculo ainda não existe no
// backend, e a falta dele fica na gaveta, não repetida em cada cartão), nome, vendidos em 30 dias, preço, custo calculado
// e a situação da ficha. Ao abrir, a ficha: preço, custo dos ingredientes e margem de
// contribuição parcial (não é lucro), ingredientes e versões. Filtros: setor (Bar, Confeitaria, Cozinha) e situação (0098). Custo e margem vêm prontos do backend e só aparecem com todos
// os ingredientes com preço conhecido. Editar cria uma versão nova a partir de agora (as vendas passadas não mudam).
// Só gerência (estoque.editar; o backend confere: 403).
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Search, Lock, Pencil, Plus, Trash2, Info, FileText, History, UtensilsCrossed, Link2, Link2Off } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { estoque } from '../../lib/api/estoque';
import { moeda, pct, quantidade, dataCurta, num, decimal, custoBase, plural } from '../../lib/formato';
import { Gaveta, avisar, useConfirmacao } from '../../ui/camadas';
import { ErroApi } from '../../lib/api/cliente';
import type { ComponentChildren } from 'preact';
import { Botao, Campo, Segmentado, Situacao, Aviso } from '../../ui/base';
import { Dados, Esqueleto, Vazio, Falha } from '../../ui/estados';
import type { Dec } from '../../lib/tipos/comum';
import type { FichaDetalhe, FichaLista, Setor, SituacaoFicha, UnidadeBase } from '../../lib/tipos/estoque';
import { UNIDADE, UNIDADE_CURTA, atualizarEstoque, paraBase, quantidadeDigitada, unidadesDaBase } from './comum';
import { fotoDoCatalogo } from './fotos';
import { DetalhesDaProducao } from './Producoes';
import { SeletorInsumo, type InsumoEscolhido } from './SeletorInsumo';

/** A situação vem do backend (0098); no anterior, só dá para saber se há ficha e se falta preço. */
export const situacaoFicha = (f: FichaLista): SituacaoFicha => (!f.ficha ? 'sem_ficha' : f.situacao ?? (f.ficha.custo_incompleto ? 'sem_custo' : 'completa'));
/** "Completa" = todos os ingredientes listados têm receita e preço. Se faltou listar um ingrediente, quem cadastra marca
 *  "Ainda falta ingrediente" (vira Incompleta). */
export const SITUACAO_FICHA: Record<SituacaoFicha, { rotulo: string; tom: 'ok' | 'atencao' | 'neutro' }> = {
  sem_ficha: { rotulo: 'Sem ficha', tom: 'atencao' },
  incompleta: { rotulo: 'Incompleta', tom: 'atencao' },
  producao_sem_receita: { rotulo: 'Produção sem receita', tom: 'atencao' },
  sem_custo: { rotulo: 'Sem custo', tom: 'neutro' },
  completa: { rotulo: 'Completa', tom: 'ok' },
};

export interface FiltroDasFichas { busca: string; setor: Setor | 'todos'; situacao: SituacaoFicha | '' }
export const FILTRO_INICIAL: FiltroDasFichas = { busca: '', setor: 'todos', situacao: '' };
export function passaNoFiltro(f: FiltroDasFichas, x: { setor?: Setor | null; situacao: SituacaoFicha }, ...textos: (string | null)[]) {
  const t = f.busca.trim().toLowerCase();
  return (f.setor === 'todos' || x.setor === f.setor) && (!f.situacao || x.situacao === f.situacao) && (!t || textos.some((s) => s?.toLowerCase().includes(t)));
}
/** Setor, situação e busca: a mesma barra em Produtos e Produções. */
export function FiltroFichas({ valor, aoMudar, buscar, acao }: { valor: FiltroDasFichas; aoMudar: (f: FiltroDasFichas) => void; buscar: string; acao?: ComponentChildren }) {
  return (
    <div class="barra-ferramentas">
      <Segmentado<Setor | 'todos'> rotulo="Setor" valor={valor.setor} aoMudar={(setor) => aoMudar({ ...valor, setor })} opcoes={[{ valor: 'todos', rotulo: 'Todos' }, { valor: 'bar', rotulo: 'Bar' }, { valor: 'confeitaria', rotulo: 'Confeitaria' }, { valor: 'cozinha', rotulo: 'Cozinha' }]} />
      <select class="selecao fichas-situacao" aria-label="Situação da ficha" value={valor.situacao} onChange={(e) => aoMudar({ ...valor, situacao: e.currentTarget.value as SituacaoFicha | '' })}>
        <option value="">Todas as situações</option>
        {Object.entries(SITUACAO_FICHA).map(([k, s]) => <option key={k} value={k}>{s.rotulo}</option>)}
      </select>
      <div class="entrada-grupo fichas-busca">
        <Search aria-hidden="true" />
        <input class="entrada" type="search" placeholder={buscar} aria-label={buscar} value={valor.busca} onInput={(e) => aoMudar({ ...valor, busca: e.currentTarget.value })} />
      </div>
      {acao}
    </div>
  );
}
/** Mais vendidos primeiro (quantidade em 30 dias; empate pela receita). */
export const porVendas = (a: FichaLista, b: FichaLista) =>
  num(b.quantidade_periodo)! - num(a.quantidade_periodo)! || num(b.receita_periodo)! - num(a.receita_periodo)! || a.produto.localeCompare(b.produto, 'pt-BR');

/** O que a gaveta da ficha precisa saber de quem a abriu (a lista de produtos ou o detalhe de um preparo). */
export interface AlvoFicha {
  alvo: 'produto' | 'preparo';
  id: string;
  nome: string;
  grupo?: string | null;
  preco?: Dec | null;
  /** Cardápios com preços diferentes para o mesmo produto. */
  precosDivergentes?: Dec[];
  /** Margem a preço de hoje, calculada pelo backend (lista de fichas). */
  margem?: Dec | null;
  /** Unidade-base do preparo (o rendimento é medido nela). */
  unidade?: UnidadeBase;
  /** A lista já disse que não há ficha: não consulta (evita o 404 esperado). */
  semFicha?: boolean;
  /** Vínculo com o catálogo oficial: undefined = o backend ainda não informa; null = não vinculado. */
  catalogo?: string | null;
}

export const alvoDoProduto = (f: FichaLista): AlvoFicha => ({
  alvo: 'produto', id: f.eye_product_id, nome: f.produto, grupo: f.grupo, preco: f.preco_pdv, precosDivergentes: f.precos_divergentes,
  margem: f.ficha && !f.ficha.custo_incompleto ? f.ficha.margem_hoje_pct : null, semFicha: !f.ficha, catalogo: f.catalogo_item_id,
});

/** Lista de produtos com ficha (30 dias): a mesma consulta para o catálogo e para Custos e CMV. */
/** `semVenda` (0028): também os produtos do cardápio da loja e os que já têm ficha, mesmo sem venda — para cadastrar a
 *  ficha antes de vender. Custos e CMV continua só com os vendidos (os números de lá não mudam). */
export const useFichas = (pode: boolean, semVenda = false) =>
  useConsulta(pode ? `estoque/fichas?30${semVenda ? ':todos' : ''}` : null, () => estoque.fichas('todas', 30, semVenda));

export function Fichas({ pode, responsavel }: { pode: boolean; responsavel: (r: string | null | undefined, nome?: string | null) => string | null }) {
  const [filtro, setFiltro] = useState(FILTRO_INICIAL);
  const [aberta, setAberta] = useState<AlvoFicha | null>(null);
  const lista = useFichas(pode, true);

  // Camiseta e embalagem não têm receita: só aparecem se alguém cadastrou uma.
  const todos = useMemo(() => (lista.dados ?? []).filter((f) => f.ficha || f.tem_receita !== false).sort(porVendas), [lista.dados]);
  const linhas = useMemo(() => todos.filter((f) => passaNoFiltro(filtro, { setor: f.setor, situacao: situacaoFicha(f) }, f.produto, f.grupo)), [todos, filtro]);

  if (!pode) return <Vazio icone={<Lock aria-hidden="true" />} titulo="Fichas técnicas são da gerência">Custos dos produtos ficam com a gerência.</Vazio>;

  return (
    <>
      <FiltroFichas valor={filtro} aoMudar={setFiltro} buscar="Buscar produto" />
      <Dados consulta={lista} recurso="Os produtos" esqueleto={<div class="produtos-grade">{[0, 1, 2, 3, 4, 5].map((k) => <span key={k} class="esqueleto" style={{ height: '150px' }} />)}</div>}>
        {() =>
          linhas.length ? (
            <ul class="produtos-grade" aria-label="Produtos da Eyemobile">
              {linhas.map((f) => <li key={f.eye_product_id}><CartaoProduto f={f} aoAbrir={() => setAberta(alvoDoProduto(f))} /></li>)}
            </ul>
          ) : todos.length ? (
            <Vazio compacto titulo="Nenhum produto com esse filtro" />
          ) : (
            <Vazio icone={<UtensilsCrossed aria-hidden="true" />} titulo="Nenhum produto da Eyemobile ainda">Os produtos aparecem quando o cardápio da loja ou as vendas chegam da Eyemobile.</Vazio>
          )
        }
      </Dados>
      <GavetaFicha alvo={aberta} aoFechar={() => setAberta(null)} responsavel={responsavel} />
    </>
  );
}

function CartaoProduto({ f, aoAbrir }: { f: FichaLista; aoAbrir: () => void }) {
  const s = situacaoFicha(f);
  const foto = fotoDoCatalogo(f.catalogo_item_id);
  return (
    <button type="button" class="produto-cartao" data-situacao={s} onClick={aoAbrir} aria-label={`${f.produto}: ${SITUACAO_FICHA[s].rotulo}`}>
      {foto && <span class="produto-cartao__foto"><img src={foto.src} alt="" loading="lazy" decoding="async" width={320} height={320} /></span>}
      <span class="produto-cartao__corpo">
        <span class="produto-cartao__nome">{f.produto}</span>
        {f.vendido_no_periodo === false || num(f.quantidade_periodo) === 0 ? (
          <span class="produto-cartao__vendidos fraco">Sem venda em 30 dias{f.no_cardapio_pdv ? ' · no cardápio da loja' : ''}</span>
        ) : (
          <span class="produto-cartao__vendidos"><strong class="num">{decimal(f.quantidade_periodo, 0)}</strong> vendidos em 30 dias{num(f.quantidade_rapidex) ? <span class="fraco"> ({decimal(f.quantidade_rapidex, 0)} no delivery)</span> : null}</span>
        )}
        <span class="produto-cartao__numeros">
          <span><span class="produto-cartao__rotulo">Preço de venda</span><strong class="num">{moeda(f.preco_pdv)}</strong></span>
          <span><span class="produto-cartao__rotulo">Custo calculado</span><strong class={`num${s === 'completa' ? '' : ' fraco'}`}>{s === 'completa' ? moeda(f.ficha!.custo_porcao_hoje) : '—'}</strong></span>
        </span>
        <Situacao tom={SITUACAO_FICHA[s].tom} destaque={s === 'sem_ficha'}>{SITUACAO_FICHA[s].rotulo}</Situacao>
      </span>
    </button>
  );
}

/** Ficha de um produto do PDV ou de um preparo: preço, custo, margem parcial, ingredientes, versões e o editor. */
export function GavetaFicha({ alvo, aoFechar, responsavel }: { alvo: AlvoFicha | null; aoFechar: () => void; responsavel?: (r: string | null | undefined) => string | null }) {
  const [salvou, setSalvou] = useState(false);
  const chave = alvo ? `estoque/fichas/${alvo.alvo}/${alvo.id}` : null;
  const consulta = useConsulta(chave && (!alvo!.semFicha || salvou) ? chave : null, () => estoque.ficha(alvo!.alvo, alvo!.id));
  const [editando, setEditando] = useState(false);
  useEffect(() => {
    setEditando(false);
    setSalvou(false);
  }, [alvo?.alvo, alvo?.id]);
  // 404 `sem_ficha` é o estado normal de quem ainda não tem ficha.
  const semFicha = (alvo?.semFicha && !salvou) || consulta.erro?.codigo === 'sem_ficha' || (consulta.erro?.tipo === 'nao_encontrado' && !consulta.dados);
  const f = semFicha ? null : consulta.dados ?? null;
  const preparo = alvo?.alvo === 'preparo';

  return (
    <Gaveta
      aberta={!!alvo}
      aoFechar={aoFechar}
      titulo={alvo?.nome ?? 'Ficha técnica'}
      subtitulo={alvo ? (preparo ? `Preparo da casa${alvo.unidade ? ` · em ${UNIDADE[alvo.unidade]}` : ''}` : `Produto da Eyemobile · ${alvo.grupo ?? 'sem grupo'}`) : undefined}
      largura="media"
      rodape={!editando && alvo && (semFicha || f) ? <Botao variante="primario" icone={f ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />} onClick={() => setEditando(true)}>{f ? 'Editar ficha' : 'Cadastrar ficha'}</Botao> : undefined}
    >
      {!alvo ? null : editando ? (
        <EditorFicha alvo={alvo} atual={f} aoTerminar={(ok) => { setEditando(false); if (ok) { setSalvou(true); consulta.recarregar(); } }} />
      ) : semFicha ? (
        <div class="pilha">
          {!preparo && <Vinculo alvo={alvo} />}
          <Vazio icone={<FileText aria-hidden="true" />} titulo={preparo ? 'Este preparo ainda não tem ficha técnica' : 'Este produto ainda não tem ficha técnica'}>
            {preparo ? 'Liste os ingredientes. Sem isso, os produtos que a usam ficam sem custo.' : `Liste os ingredientes do estoque e a quantidade de cada um. Preço de venda: ${moeda(alvo.preco)}.`}
          </Vazio>
          {preparo && <DetalhesDaProducao id={alvo.id} />}
        </div>
      ) : consulta.erro && !consulta.dados ? (
        <Falha erro={consulta.erro} aoTentar={consulta.recarregar} recurso="A ficha" />
      ) : (
        <Dados consulta={consulta} recurso="A ficha" esqueleto={<Esqueleto linhas={8} />}>
          {(f: FichaDetalhe) => {
            const nomes = new Map(f.itens.map((i) => [i.insumo_id, i.insumo]));
            const semReceita = (f.pendencias ?? []).filter((p) => p.tipo === 'producao_sem_receita').map((p) => p.nome);
            const semPreco = f.pendencias ? f.pendencias.filter((p) => p.tipo === 'sem_custo').map((p) => p.nome) : f.insumos_sem_custo.map((id) => nomes.get(id) ?? 'insumo');
            const aguarda = (f.pendencias ?? []).filter((p) => p.tipo === 'aguarda_producao').map((p) => p.nome);
            const varia = f.itens.some((i) => i.mesma_quantidade);
            const semMedida = preparo && f.rendimento === null;
            const real = f.rendimento_real;
            const custoOk = !f.insumos_sem_custo.length && f.custo_porcao !== null;
            const preco = num(alvo.preco);
            const contribuicao = custoOk && preco !== null && !salvou ? preco - Number(f.custo_porcao) : null;
            return (
              <>
                {!preparo && <Vinculo alvo={alvo} />}
                <section class="ficha-numeros" aria-label="Custo e margem">
                  {preparo ? (
                    <>
                      <div><span class="ficha-numeros__rotulo">Custo</span><strong class="num">{custoOk ? custoBase(f.custo_porcao, alvo.unidade ?? 'un') : <span class="fraco">{semMedida && f.custo_receita !== null ? 'Após produzir' : 'Indisponível'}</span>}</strong></div>
                      <div><span class="ficha-numeros__rotulo">Custo da receita</span><strong class="num">{!f.insumos_sem_custo.length && f.custo_receita !== null ? moeda(f.custo_receita) : <span class="fraco">Indisponível</span>}</strong></div>
                    </>
                  ) : (
                    <>
                      <div><span class="ficha-numeros__rotulo">Preço de venda</span><strong class="num">{moeda(alvo.preco)}</strong></div>
                      <div><span class="ficha-numeros__rotulo">Custo dos ingredientes</span><strong class="num">{custoOk ? moeda(f.custo_porcao) : <span class="fraco">{varia ? 'Varia com a bebida' : 'Indisponível'}</span>}</strong></div>
                      <div>
                        <span class="ficha-numeros__rotulo">Margem de contribuição parcial</span>
                        <strong class="num">{contribuicao !== null ? <>{moeda(contribuicao)} <span class="fraco">({pct(alvo.margem)})</span></> : <span class="fraco">—</span>}</strong>
                      </div>
                    </>
                  )}
                  <div><span class="ficha-numeros__rotulo">Rendimento</span><strong class="num">{f.rendimento === null ? (real && alvo.unidade ? `cerca de ${quantidade(real.media, alvo.unidade)}` : <span class="fraco">A medir</span>) : preparo && alvo.unidade ? quantidade(f.rendimento, alvo.unidade) : `${decimal(f.rendimento, 2)} ${num(f.rendimento) === 1 ? 'porção' : 'porções'}`}</strong></div>
                </section>
                {!preparo && contribuicao !== null && <p class="fraco" data-teste="aviso-margem">Preço de venda − custo dos ingredientes. Não é lucro líquido: não inclui mão de obra, embalagens, taxas nem despesas fixas.</p>}
                {preparo && real && alvo.unidade && <p class="fraco" data-teste="rendimento-real">Na prática: {quantidade(real.media, alvo.unidade)} por receita em {plural(real.lotes, 'produção', 'produções')}{real.lotes > 1 && ` (de ${quantidade(real.menor, alvo.unidade)} a ${quantidade(real.maior, alvo.unidade)})`}.</p>}
                {semMedida && !real && <p class="fraco">O rendimento é medido em cada produção; o custo por {alvo.unidade ? UNIDADE_CURTA[alvo.unidade] : 'unidade'} aparece depois da primeira.</p>}
                {!preparo && (alvo.precosDivergentes?.length ?? 0) > 1 && <p class="fraco" data-teste="precos-divergentes">Preços diferentes nos cardápios da loja: {alvo.precosDivergentes!.map((p) => moeda(p)).join(' e ')}. A margem usa o menor.</p>}
                {!preparo && salvou && <p class="fraco">Margem atualizada na lista de produtos.</p>}
                {f.incompleta && <Aviso tom="atencao" icone={<Info aria-hidden="true" />}>Marcada como incompleta: ainda falta ingrediente.</Aviso>}
                {semReceita.length > 0 && (
                  <Aviso tom="atencao" icone={<Info aria-hidden="true" />}>
                    <strong>Falta a receita de:</strong> {semReceita.join(', ')}. Cadastre em Produções.
                  </Aviso>
                )}
                {aguarda.length > 0 && (
                  <Aviso tom="atencao" icone={<Info aria-hidden="true" />}>
                    <strong>Aguarda a primeira produção:</strong> {aguarda.join(', ')}. O custo aparece quando ela for registrada no tablet.
                  </Aviso>
                )}
                {semPreco.length > 0 && (
                  <Aviso tom="atencao" icone={<Info aria-hidden="true" />}>
                    <strong>Sem custo:</strong> {semPreco.join(', ')}. Informe em Insumos → Atualizar custo ou confira uma nota.
                  </Aviso>
                )}
                <div class="tabela-rolagem" style={{ border: '1px solid var(--borda)', borderRadius: '12px' }}>
                  <table class="tabela" aria-label="Ingredientes">
                    <thead><tr><th>Ingrediente</th><th class="num">Quantidade</th><th class="num" data-prioridade="baixa">Perda</th><th class="num">Custo</th></tr></thead>
                    <tbody>
                      {f.itens.map((i) => (
                        <tr key={i.insumo_id}>
                          <td>{i.insumo}{i.opcional && <span class="sub">opcional (fora do custo)</span>}{i.substitui_insumo && <span class="sub">no lugar de {i.substitui_insumo}</span>}</td>
                          <td class="num">{i.mesma_quantidade ? 'a mesma' : quantidade(i.quantidade, i.unidade_base)}</td>
                          <td class="num" data-prioridade="baixa">{num(i.perda_percentual) ? pct(i.perda_percentual) : '—'}</td>
                          <td class="num">{i.custo === null ? <span class="fraco">{i.mesma_quantidade ? 'varia' : 'sem preço'}</span> : moeda(i.custo)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p class="fraco" data-teste="aviso-ingredientes">O custo considera só os ingredientes listados: confira se a receita está completa.{f.observacao ? ` · ${f.observacao}` : ''}</p>
                {preparo && <DetalhesDaProducao id={alvo.id} />}
                <section class="pilha pilha--p">
                  <h3 class="secao-titulo linha" style={{ gap: '6px' }}><History size={13} aria-hidden="true" /> Versões</h3>
                  <ul class="lista" style={{ border: '1px solid var(--borda)', borderRadius: '12px' }}>
                    {f.versoes.map((v) => (
                      <li key={v.versao} class="linha linha--entre" style={{ padding: '10px 14px' }}>
                        <span><strong style={{ fontWeight: 500 }}>Versão {v.versao}</strong>{v.vigente_ate === null && <span class="fraco"> · em uso</span>}</span>
                        <span class="fraco">desde {dataCurta(v.vigente_de.slice(0, 10), { ano: true })}{v.vigente_ate ? ` até ${dataCurta(v.vigente_ate.slice(0, 10), { ano: true })}` : ''} · {v.rendimento === null ? 'rendimento a medir' : `rend. ${decimal(v.rendimento, 2)}`}{v.criada_por && responsavel ? ` · ${responsavel(v.criada_por)}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            );
          }}
        </Dados>
      )}
    </Gaveta>
  );
}

/** Vínculo do produto da Eyemobile com o catálogo oficial do site (0028). Nunca deduzido por nome ou preço: só o id que
 *  a pessoa escolher e o backend guardar (PUT …/fichas/produto/{id}/catalogo, auditado). As sugestões por nome do backend
 *  (`sugestao_nao_confirmada`) só aparecem como opção — nada é aplicado sozinho. O vínculo não muda preço, nome nem foto do
 *  cardápio público. Backend anterior (sem a chave `catalogo_item_id`): uma linha discreta, sem seleção. */
function Vinculo({ alvo }: { alvo: AlvoFicha }) {
  const suportado = alvo.catalogo !== undefined;
  const painel = useConsulta(suportado ? 'estoque/vinculos-cardapio' : null, () => estoque.vinculosCardapio());
  const [escolha, setEscolha] = useState('');
  const [trocando, setTrocando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const produto = painel.dados?.produtos.find((p) => p.eye_product_id === alvo.id);
  // O que o backend diz agora (depois de vincular, a lista recarrega); antes de carregar, o que veio na lista de fichas.
  const atual = produto ? produto.catalogo_item_id : alvo.catalogo ?? null;
  const foto = fotoDoCatalogo(atual);
  useEffect(() => {
    setEscolha('');
    setTrocando(false);
    setErro(null);
  }, [alvo.id]);

  if (!suportado)
    return (
      <p class="ficha-vinculo fraco">
        <Link2Off aria-hidden="true" size={14} />
        <span>Sem vínculo com o cardápio do site: o sistema publicado ainda não guarda esse vínculo.</span>
      </p>
    );

  async function vincular(catalogo: string | null) {
    setOcupado(true);
    setErro(null);
    try {
      await estoque.vincularCatalogo(alvo.id, catalogo);
      avisar(catalogo ? 'Produto ligado ao cardápio do site.' : 'Vínculo desfeito.', 'ok');
      setTrocando(false);
      setEscolha('');
      atualizarEstoque();
    } catch (x) {
      setErro(x instanceof ErroApi ? x.message : 'Não foi possível salvar o vínculo.');
    } finally {
      setOcupado(false);
    }
  }

  const nomeAtual = produto?.catalogo_item?.nome ?? null;
  const livres = painel.dados?.catalogo_sem_produto ?? [];
  const porCategoria = livres.reduce<Record<string, typeof livres>>((m, i) => ((m[i.categoria] ??= []).push(i), m), {});
  return (
    <section class="ficha-vinculo-bloco" aria-label="Cardápio do site">
      {atual && !trocando ? (
        <div class="ficha-vinculo-atual">
          {foto && <img class="ficha-foto" src={foto.src} alt={foto.alt} width={320} height={320} />}
          <p class="ficha-vinculo">
            <Link2 aria-hidden="true" size={14} />
            <span>No cardápio do site: <strong>{nomeAtual ?? atual}</strong></span>
            <button type="button" class="link" onClick={() => setTrocando(true)}>Trocar</button>
            <button type="button" class="link" disabled={ocupado} onClick={() => vincular(null)}>Desfazer</button>
          </p>
        </div>
      ) : painel.erro && !painel.dados ? (
        <p class="ficha-vinculo fraco"><Link2Off aria-hidden="true" size={14} /><span>Não foi possível carregar o cardápio do site.</span> <button type="button" class="link" onClick={painel.recarregar}>Tentar de novo</button></p>
      ) : !painel.dados ? (
        <Esqueleto linhas={1} />
      ) : (
        <div class="pilha pilha--p">
          <p class="ficha-vinculo fraco"><Link2Off aria-hidden="true" size={14} /><span>{atual ? 'Trocar o item do cardápio do site' : 'Sem vínculo com o cardápio do site'}</span></p>
          {!!produto?.sugestoes.length && (
            <div class="linha ficha-vinculo-sugestoes" role="group" aria-label="Sugestões do cardápio do site">
              <span class="fraco">Sugestão (confirme):</span>
              {produto.sugestoes.map((s) => (
                <Botao key={s.catalogo_item_id} tamanho="p" disabled={ocupado} onClick={() => vincular(s.catalogo_item_id)}>{s.nome}</Botao>
              ))}
            </div>
          )}
          <div class="linha" style={{ gap: '8px' }}>
            <select class="selecao" aria-label="Item do cardápio do site" value={escolha} onChange={(e) => setEscolha(e.currentTarget.value)} style={{ flex: '1 1 220px', width: 'auto' }}>
              <option value="">Escolher no cardápio do site…</option>
              {Object.entries(porCategoria).map(([cat, itens]) => (
                <optgroup key={cat} label={cat}>
                  {itens.map((i) => <option key={i.catalogo_item_id} value={i.catalogo_item_id}>{i.nome}</option>)}
                </optgroup>
              ))}
            </select>
            <Botao tamanho="p" variante="primario" disabled={!escolha} carregando={ocupado} onClick={() => vincular(escolha)}>Vincular</Botao>
            {trocando && <Botao tamanho="p" variante="fantasma" onClick={() => setTrocando(false)}>Voltar</Botao>}
          </div>
        </div>
      )}
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
    </section>
  );
}

interface LinhaFicha {
  /** Insumo do cadastro (id real, nome e unidade cadastrada). */
  insumo: InsumoEscolhido | null;
  /** Unidade em que a quantidade foi digitada: 1000 = kg/L, 1 = g/ml/un. */
  fator: 1 | 1000;
  quantidade: string;
  perda: string;
  opcional: boolean;
  /** 0069 (E5): troca — este ingrediente entra no lugar deste outro de um prato da mesma venda ("Troca Pão", "Leite de aveia"). */
  substitui: InsumoEscolhido | null;
  /** 0098: entra o mesmo tanto que deixou de sair (leites). */
  mesma: boolean;
}
const linhaNova = (): LinhaFicha => ({ insumo: null, fator: 1, quantidade: '', perda: '', opcional: false, substitui: null, mesma: false });
const decimalDigitado = (t: string) => quantidadeDigitada(t) ?? String(Number(t.replace(',', '.')));

function EditorFicha({ alvo, atual, aoTerminar }: { alvo: AlvoFicha; atual: FichaDetalhe | null; aoTerminar: (salvou: boolean) => void }) {
  const [linhas, setLinhas] = useState<LinhaFicha[]>(() =>
    atual?.itens.length
      ? atual.itens.map((i) => ({ insumo: { id: i.insumo_id, nome: i.insumo, unidade_base: i.unidade_base, custo_medio: i.custo_unitario }, fator: 1, quantidade: String(Number(i.quantidade)).replace('.', ','), perda: Number(i.perda_percentual) ? String(Number(i.perda_percentual)).replace('.', ',') : '', opcional: i.opcional,
          substitui: i.substitui_insumo_id ? { id: i.substitui_insumo_id, nome: i.substitui_insumo ?? 'Insumo', unidade_base: i.unidade_base } : null, mesma: !!i.mesma_quantidade }))
      : [linhaNova()],
  );
  const [rendimento, setRendimento] = useState(atual ? (atual.rendimento === null ? '' : String(Number(atual.rendimento)).replace('.', ',')) : alvo.alvo === 'preparo' ? '' : '1');
  const [obs, setObs] = useState(atual?.observacao ?? '');
  // Rendimento, perda, opcional e observação ficam em "Opções avançadas" (receitas em lote). Abertas de saída só quando a
  // ficha já usa alguma delas, para ninguém editar sem ver. O preparo da casa mede o rendimento na sua unidade: fica à vista.
  const preparo = alvo.alvo === 'preparo';
  const [avancado, setAvancado] = useState(() => !!atual && ((alvo.alvo === 'produto' && Number(atual.rendimento) !== 1) || !!atual.observacao || atual.itens.some((i) => Number(i.perda_percentual) > 0 || i.opcional || !!i.substitui_insumo_id)));
  const [incompleta, setIncompleta] = useState(!!atual?.incompleta);
  const [erro, setErro] = useState<string | null>(null);
  const [invalida, setInvalida] = useState<number | null>(null);
  const { confirmar, elemento } = useConfirmacao();
  const set = (k: number, m: Partial<LinhaFicha>) => setLinhas(linhas.map((l, i) => (i === k ? { ...l, ...m } : l)));

  function salvar(e: Event) {
    e.preventDefault();
    const usadas = linhas.map((l, k) => ({ l, k })).filter(({ l }) => l.insumo || l.quantidade);
    if (!usadas.length) return setErro('Adicione pelo menos um ingrediente.');
    const itens: { insumo_id: string; quantidade: string; perda_percentual: string; opcional: boolean; substitui_insumo_id?: string; mesma_quantidade?: boolean }[] = [];
    for (const { l, k } of usadas) {
      setInvalida(k);
      if (!l.insumo) return setErro(`Linha ${k + 1}: escolha o ingrediente no cadastro de insumos.`);
      const mesma = l.mesma && !!l.substitui && !preparo;
      if (mesma && l.substitui!.unidade_base !== l.insumo.unidade_base) return setErro(`${l.insumo.nome}: "mesma quantidade" só entre ingredientes medidos na mesma unidade.`);
      const q = mesma ? '1' : paraBase(l.quantidade, l.fator);
      if (!q || !(Number(q) > 0)) return setErro(`${l.insumo.nome}: informe a quantidade.`);
      const p = Number(decimalDigitado(l.perda || '0'));
      if (!(p >= 0 && p < 100)) return setErro(`${l.insumo.nome}: a perda vai de 0 a 99%.`);
      if (l.substitui && l.substitui.id === l.insumo.id) return setErro(`${l.insumo.nome}: a troca precisa ser por outro ingrediente.`);
      // Só vai quando há troca: backend anterior à 0069 não conhece o campo.
      itens.push({ insumo_id: l.insumo.id, quantidade: q, perda_percentual: decimalDigitado(l.perda || '0'), opcional: l.opcional,
        ...(l.substitui && !preparo ? { substitui_insumo_id: l.substitui.id } : {}), ...(mesma ? { mesma_quantidade: true } : {}) });
    }
    setInvalida(null);
    if (new Set(itens.map((l) => l.insumo_id)).size !== itens.length) return setErro('Cada ingrediente entra uma vez só: some as quantidades na mesma linha.');
    const semRendimento = preparo && !rendimento.trim();
    if (!semRendimento && !(Number(decimalDigitado(rendimento)) > 0)) return setErro('O rendimento precisa ser maior que zero.');
    setErro(null);
    const semPreco = usadas.filter(({ l }) => l.insumo && !l.opcional && l.insumo.custo_medio === null).map(({ l }) => l.insumo!.nome);
    confirmar({
      titulo: atual ? `Salvar a versão ${atual.versao + 1} da ficha?` : 'Cadastrar a ficha técnica?',
      texto: `${plural(itens.length, 'ingrediente', 'ingredientes')}. Vale a partir de agora; vendas passadas não mudam.${semPreco.length ? ` Sem preço ainda: ${semPreco.join(', ')} — o custo aparece quando o preço for informado.` : ''}`,
      confirmar: 'Salvar ficha',
      acao: async () => {
        try {
          await estoque.salvarFicha(alvo.alvo, alvo.id, { rendimento: semRendimento ? null : decimalDigitado(rendimento), itens, observacao: obs.trim() || undefined, ...(incompleta || atual?.incompleta ? { incompleta } : {}) });
        } finally {
          atualizarEstoque();
        }
        aoTerminar(true);
      },
      sucesso: 'Ficha técnica salva.',
    });
  }

  const rendimentoCampo = (
    <Campo
      rotulo={preparo ? `Quanto rende (${alvo.unidade ? UNIDADE_CURTA[alvo.unidade] : 'unidade do preparo'})` : 'Rendimento (porções)'}
      opcional={preparo}
      ajuda={preparo ? 'Não sabe? Deixe vazio: é medido em cada produção.' : 'Feito na hora: 1.'}
    >
      {(id, d) => <input id={id} class="entrada num" inputMode="decimal" aria-describedby={d} value={rendimento} onInput={(e) => setRendimento(e.currentTarget.value)} />}
    </Campo>
  );

  return (
    <form class="pilha" onSubmit={salvar} noValidate>
      <h3 class="secao-titulo">{atual ? `Editar ficha (versão ${atual.versao + 1})` : 'Nova ficha técnica'}</h3>
      <div class={`itens-tabela itens-tabela--ficha${avancado ? ' itens-tabela--ficha-avancada' : ''}`} role="group" aria-label="Ingredientes da ficha">
        <div class="itens-tabela__cabeca itens-tabela__linha" aria-hidden="true">
          <span>Ingrediente</span><span class="num">{preparo ? 'Quantidade (receita)' : 'Quantidade (porção)'}</span><span>Unidade</span>
          {avancado && <span class="num">Perda %</span>}{avancado && <span>Opcional</span>}<span />
        </div>
        {linhas.map((l, k) => {
          const unidades = l.insumo ? unidadesDaBase(l.insumo.unidade_base) : [];
          return (
            <div class="itens-tabela__linha" key={k} data-invalida={invalida === k ? '' : undefined}>
              <div class="itens-tabela__insumo">
                <SeletorInsumo
                  rotulo={`Ingrediente ${k + 1}`}
                  placeholder="Buscar insumo"
                  valor={l.insumo}
                  excluir={preparo ? alvo.id : undefined}
                  mostrarCusto
                  invalido={invalida === k}
                  aoEscolher={(i) => set(k, { insumo: i, fator: 1 })}
                />
                {l.insumo && <span class="item-lido__conv">{l.insumo.custo_medio != null ? `Preço médio ${custoBase(l.insumo.custo_medio, l.insumo.unidade_base)}` : 'Sem preço ainda: o custo fica incompleto'}</span>}
                {avancado && !preparo && l.insumo && (
                  <SeletorInsumo
                    rotulo={`Troca da linha ${k + 1}: no lugar de`}
                    placeholder="Troca: no lugar de… (opcional)"
                    valor={l.substitui}
                    excluir={l.insumo.id}
                    descr="Para itens de troca (Troca Pão, leite vegetal): na venda, este ingrediente deixa de sair de um prato que o use."
                    aoEscolher={(i) => set(k, { substitui: i, ...(i ? {} : { mesma: false }) })}
                  />
                )}
                {avancado && !preparo && l.substitui && <label class="marcar"><input type="checkbox" checked={l.mesma} onChange={(e) => set(k, { mesma: e.currentTarget.checked })} /> A mesma quantidade que sair</label>}
              </div>
              <label class="itens-tabela__celula">
                <span class="itens-tabela__rotulo">Quantidade</span>
                <input class="entrada num" inputMode="decimal" aria-label="Quantidade" disabled={l.mesma} placeholder={l.mesma ? 'igual' : undefined} value={l.mesma ? '' : l.quantidade} onInput={(e) => set(k, { quantidade: e.currentTarget.value })} />
              </label>
              <label class="itens-tabela__celula">
                <span class="itens-tabela__rotulo">Unidade</span>
                {unidades.length > 1 ? (
                  <select class="selecao" aria-label="Unidade" value={String(l.fator)} onChange={(e) => set(k, { fator: Number(e.currentTarget.value) as 1 | 1000 })}>
                    {unidades.map((u) => <option key={u.valor} value={String(u.fator)}>{u.valor}</option>)}
                  </select>
                ) : (
                  <output class="entrada fraco itens-tabela__fixo" aria-label="Unidade">{l.insumo ? UNIDADE_CURTA[l.insumo.unidade_base] : '—'}</output>
                )}
              </label>
              {avancado && (
                <label class="itens-tabela__celula">
                  <span class="itens-tabela__rotulo">Perda %</span>
                  <input class="entrada num" inputMode="decimal" aria-label="Perda %" placeholder="0" value={l.perda} onInput={(e) => set(k, { perda: e.currentTarget.value })} />
                </label>
              )}
              {avancado && <label class="marcar ficha-opcional"><input type="checkbox" checked={l.opcional} onChange={(e) => set(k, { opcional: e.currentTarget.checked })} /> Opcional</label>}
              <Botao so_icone variante="fantasma" aria-label={`Remover o ingrediente ${k + 1}`} icone={<Trash2 aria-hidden="true" />} disabled={linhas.length === 1} onClick={() => setLinhas(linhas.filter((_, i) => i !== k))} />
            </div>
          );
        })}
        <Botao tamanho="p" icone={<Plus aria-hidden="true" />} style={{ alignSelf: 'flex-start' }} onClick={() => setLinhas([...linhas, linhaNova()])}>Adicionar ingrediente</Botao>
      </div>
      <p class="fraco">Produto pronto (água, refrigerante): o item do estoque e 1 un.</p>
      {preparo && <div class="grade-campos">{rendimentoCampo}</div>}
      <label class="marcar"><input type="checkbox" checked={incompleta} onChange={(e) => setIncompleta(e.currentTarget.checked)} /> Ainda falta ingrediente</label>
      <details class="mais-opcoes" open={avancado} onToggle={(e) => setAvancado((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>Opções avançadas</summary>
        <div class="grade-campos">
          {!preparo && rendimentoCampo}
          <Campo rotulo="Observação" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={obs} onInput={(e) => setObs(e.currentTarget.value)} />}</Campo>
        </div>
      </details>
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
      <div class="linha" style={{ justifyContent: 'flex-end' }}>
        <Botao onClick={() => aoTerminar(false)}>Voltar</Botao>
        <Botao type="submit" variante="primario">Revisar e salvar</Botao>
      </div>
      {elemento}
    </form>
  );
}
