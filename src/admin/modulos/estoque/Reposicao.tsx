// Reposição (0087), aberta por "Comprar e produzir" em Insumos ("Produzir" é a lista à parte do que a casa faz, 0098): o que comprar hoje (ou para a semana), por fornecedor e com o motivo; o que já foi
// pedido e o que está para chegar; os outros alertas; e o que falta cadastrar ou contar para a conta sair. Tudo vem
// calculado do backend (app/modulos/estoque/reposicao.py). Registrar um pedido NÃO compra, não paga, não envia mensagem e
// não mexe no saldo: serve para não pedir de novo e acompanhar a chegada. A entrada no estoque continua na conferência.
import { useState } from 'preact/hooks';
import { ClipboardCopy, PackageCheck, ShoppingCart, ChefHat, Truck, Info, ListChecks } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { estoque } from '../../lib/api/estoque';
import { ErroApi, novaChave } from '../../lib/api/cliente';
import { moeda, dataCurta, plural, quantidade } from '../../lib/formato';
import { Aviso, Botao, Campo, Cartao, Segmentado, Situacao } from '../../ui/base';
import { Gaveta, avisar, useConfirmacao } from '../../ui/camadas';
import { Dados, EsqueletoTabela, Vazio } from '../../ui/estados';
import type { FaseDoPedido, ItemReposicao, PedidoCompra, Reposicao as Resposta } from '../../lib/tipos/estoque';
import { atualizarEstoque, numeroEm, paraBase, unidadeExibicao } from './comum';

const SALDO: Record<ItemReposicao['saldo_fonte'], string> = { sistema: 'pelo sistema', contagem: 'contado', estimado: 'estimado desde a contagem', ausente: 'sem contagem recente' };
const CONSUMO: Record<NonNullable<ItemReposicao['consumo_fonte']>, string> = { baixa: 'pelas saídas registradas', contagens: 'entre contagens', fichas: 'pelas vendas e fichas' };
const FASE: Record<FaseDoPedido, { titulo: string; tom: 'info' | 'atencao' | 'ok' | 'apagado' }> = {
  solicitado: { titulo: 'Já solicitado', tom: 'info' },
  aguardando_recebimento: { titulo: 'Aguardando recebimento', tom: 'atencao' },
  aguardando_conferencia: { titulo: 'Chegou: conferir a nota', tom: 'atencao' },
  concluido: { titulo: 'Concluído', tom: 'ok' },
  cancelado: { titulo: 'Cancelado', tom: 'apagado' },
};
const ABERTAS: FaseDoPedido[] = ['aguardando_recebimento', 'solicitado', 'aguardando_conferencia'];

type Grupo = { fornecedor_id: string | null; fornecedor: string | null; itens: ItemReposicao[] };

export function Reposicao({ aoAbrirInsumo, aoPendentes }: { aoAbrirInsumo: (id: string) => void; aoPendentes: () => void }) {
  const [ver, setVer] = useState<'hoje' | 'semana' | 'produzir'>('hoje');
  const semana = ver === 'semana';
  const [pedir, setPedir] = useState<Grupo | null>(null);
  const [chegou, setChegou] = useState<PedidoCompra | null>(null);
  const { confirmar, elemento } = useConfirmacao();
  const c = useConsulta(`estoque/reposicao:${semana ? 'semana' : 'hoje'}`, () => estoque.reposicaoDoDia(semana));

  const cancelar = (p: PedidoCompra) =>
    confirmar({
      titulo: 'Cancelar este pedido?',
      texto: 'O insumo volta a ser recomendado se estiver acabando. O histórico fica guardado e ninguém é avisado: combine com o fornecedor.',
      confirmar: 'Cancelar pedido',
      perigo: true,
      motivo: { rotulo: 'Por quê?', minimo: 3, maximo: 200 },
      acao: async (motivo) => { await estoque.cancelarPedido(p.id, p.versao, motivo); atualizarEstoque(); },
      sucesso: 'Pedido cancelado.',
    });

  return (
    <>
      <div class="barra-ferramentas">
        <Segmentado rotulo="Para quando" valor={ver} aoMudar={setVer} opcoes={[{ valor: 'hoje', rotulo: 'Comprar hoje' }, { valor: 'semana', rotulo: 'Planejar a semana' }, { valor: 'produzir', rotulo: 'Produzir' }]} />
      </div>
      <Dados consulta={c} recurso="A reposição" esqueleto={<EsqueletoTabela />}>
        {(d) => ver === 'produzir' ? <Produzir d={d} aoAbrirInsumo={aoAbrirInsumo} /> : (
          <>
            <Comprar d={d} semana={semana} aoPedir={setPedir} aoAbrirInsumo={aoAbrirInsumo} />
            <Pedidos pedidos={d.pedidos} aoChegou={setChegou} aoCancelar={cancelar} aoPendentes={aoPendentes} />
            <AvisosDaEquipe d={d} />
            <OutrosAlertas d={d} aoAbrirInsumo={aoAbrirInsumo} />
            <Faltam d={d} />
            <details class="fraco">
              <summary>Como a conta é feita</summary>
              <ul>{d.premissas.map((p) => <li key={p}>{p}</li>)}</ul>
              <p>{d.aviso}</p>
            </details>
          </>
        )}
      </Dados>
      {pedir && <RegistrarPedido grupo={pedir} aoFechar={() => setPedir(null)} />}
      {chegou && <RegistrarChegada pedido={chegou} aoFechar={() => setChegou(null)} />}
      {elemento}
    </>
  );
}

/** O que a casa faz e está acabando: quanto fazer, quanto há e por quê. */
function Produzir({ d, aoAbrirInsumo }: { d: Resposta; aoAbrirInsumo: (id: string) => void }) {
  const itens = d.produzir ?? [];
  return (
    <Cartao justo={itens.length > 0} titulo="Produzir">
      {itens.length ? (
        <ul class="lista" aria-label="Produzir">{itens.map((i) => <Linha key={i.insumo_id} i={i} aoAbrir={aoAbrirInsumo} />)}</ul>
      ) : (
        <Vazio compacto icone={<ChefHat aria-hidden="true" />} titulo="Nada para produzir agora">Aparece aqui a produção contada que está abaixo do mínimo ou não cobre o consumo.</Vazio>
      )}
    </Cartao>
  );
}

function porFornecedor(d: Resposta): Grupo[] {
  return d.por_fornecedor.map((g) => ({ fornecedor_id: g.fornecedor_id, fornecedor: g.fornecedor, itens: g.insumos.map((id) => d.comprar.find((i) => i.insumo_id === id)!).filter(Boolean) }));
}

function Comprar({ d, semana, aoPedir, aoAbrirInsumo }: { d: Resposta; semana: boolean; aoPedir: (g: Grupo) => void; aoAbrirInsumo: (id: string) => void }) {
  if (!d.comprar.length)
    return (
      <Cartao titulo="Comprar">
        <Vazio compacto icone={<ShoppingCart aria-hidden="true" />} titulo={d.disponivel ? 'Nada para repor agora' : 'Ainda não dá para recomendar compras'}>
          {d.disponivel ? 'O que há e o que já foi pedido cobrem o período.' : 'Nenhum insumo foi contado recentemente. Comece por “Contar estoque”, em Insumos.'}
        </Vazio>
      </Cartao>
    );
  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      avisar('Lista copiada.', 'ok');
    } catch {
      avisar('O navegador não deixou copiar.', 'erro');
    }
  };
  return (
    <>
      {porFornecedor(d).map((g, n) => {
        const resumo = d.por_fornecedor[n];
        return (
          <Cartao
            key={g.fornecedor_id ?? g.fornecedor ?? 'sem'}
            justo
            titulo={g.fornecedor ?? 'Sem fornecedor definido'}
            descricao={[plural(g.itens.length, 'insumo', 'insumos') + (semana ? ' para a semana' : ''), resumo.custo_estimado ? `cerca de ${moeda(resumo.custo_estimado)} pelo último preço` : null].filter(Boolean).join(' · ')}
            acoes={
              <>
                <Botao tamanho="p" variante="fantasma" icone={<ClipboardCopy aria-hidden="true" />} onClick={() => copiar(resumo.texto)}>Copiar lista</Botao>
                <Botao tamanho="p" variante="primario" aria-label={`Registrar pedido: ${g.fornecedor ?? 'sem fornecedor'}`} onClick={() => aoPedir(g)}>Registrar pedido</Botao>
              </>
            }
          >
            <ul class="lista" aria-label={`Comprar de ${g.fornecedor ?? 'fornecedor não definido'}`}>
              {g.itens.map((i) => <Linha key={i.insumo_id} i={i} aoAbrir={aoAbrirInsumo} />)}
            </ul>
          </Cartao>
        );
      })}
    </>
  );
}

/** Um insumo com o que a pessoa precisa para decidir: quanto comprar, quanto há, quanto dura e por quê. */
function Linha({ i, aoAbrir, tipos }: { i: ItemReposicao; aoAbrir: (id: string) => void; tipos?: string[] }) {
  const alertas = tipos ? i.alertas.filter((a) => tipos.includes(a.tipo)) : i.alertas;
  const numeros = [
    i.saldo !== null ? `${quantidade(i.saldo, i.unidade_base)} (${SALDO[i.saldo_fonte]})` : null,
    i.consumo_diario && i.consumo_fonte ? `usa ${quantidade(i.consumo_diario, i.unidade_base)} por dia, ${CONSUMO[i.consumo_fonte]}` : null,
    i.dura_dias !== null ? `dura ${plural(i.dura_dias, 'dia', 'dias')}` : null,
  ].filter(Boolean);
  return (
    <li class="lista__item reposicao-item">
      <span class="lista__texto">
        <button type="button" class="link" onClick={() => aoAbrir(i.insumo_id)}><strong>{i.insumo}</strong></button>
        {numeros.length > 0 && <span class="num">{numeros.join(' · ')}</span>}
        {alertas.map((a) => <span key={a.tipo} class="reposicao-item__motivo"><Situacao tom={a.tom}>{a.rotulo}</Situacao> {a.motivo}</span>)}
        {i.observacoes.map((o) => <span key={o} class="fraco">{o}</span>)}
      </span>
      {!tipos && i.quantidade !== null && (
        <span class="lista__fim reposicao-item__qtd">
          <strong class="num">{quantidade(i.quantidade, i.unidade_base)}</strong>
          {i.embalagens && <span class="sub">{i.embalagens}</span>}
          {i.custo_estimado && <span class="sub num">{moeda(i.custo_estimado)}</span>}
        </span>
      )}
    </li>
  );
}

/** O que a equipe escreveu no checklist: aparece como foi escrito, para alguém conferir a prateleira. */
function AvisosDaEquipe({ d }: { d: Resposta }) {
  if (!d.avisos_da_equipe.length) return null;
  return (
    <Cartao justo titulo="A equipe avisou que falta" descricao="Escrito nos checklists dos últimos 3 dias">
      <ul class="lista" aria-label="Faltas avisadas pela equipe">
        {d.avisos_da_equipe.map((a, n) => (
          <li key={n} class="lista__item reposicao-item">
            <span class="lista__texto"><span>{a.produtos?.length ? a.produtos.map((p) => p.insumo ?? p.produto).join(', ') : a.aviso}</span><span class="fraco">{dataCurta(a.dia)} · {a.checklist} · {a.tarefa}</span></span>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

function OutrosAlertas({ d, aoAbrirInsumo }: { d: Resposta; aoAbrirInsumo: (id: string) => void }) {
  const comprando = new Set(d.comprar.map((i) => i.insumo_id));
  // Quem já está em "Comprar" mostra todos os seus alertas lá.
  const outros = d.alertas.filter((i) => !comprando.has(i.insumo_id));
  if (!outros.length) return null;
  return (
    <Cartao justo titulo="Outros alertas" descricao="Esgotados, saldo negativo, preço, validade, excesso e consumo que não bate">
      <ul class="lista" aria-label="Outros alertas do estoque">
        {outros.map((i) => <Linha key={i.insumo_id} i={i} aoAbrir={aoAbrirInsumo} tipos={i.alertas.map((a) => a.tipo)} />)}
      </ul>
    </Cartao>
  );
}

function Faltam({ d }: { d: Resposta }) {
  if (!d.pendencias.length) return null;
  return (
    <Cartao titulo={<span class="linha"><ListChecks size={16} aria-hidden="true" /> O que falta para a conta sair</span>} descricao={`${d.resumo.avaliados} de ${plural(d.resumo.insumos, 'insumo', 'insumos')} com saldo, consumo e entrega conhecidos`}>
      <ul class="pilha pilha--p reposicao-faltam">
        {d.pendencias.map((p) => (
          <li key={p.codigo}>
            <details>
              <summary>{p.texto} <span class="contador">{p.total}</span></summary>
              <p class="fraco">{p.insumos.join(', ')}</p>
            </details>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

function Pedidos({ pedidos, aoChegou, aoCancelar, aoPendentes }: { pedidos: PedidoCompra[]; aoChegou: (p: PedidoCompra) => void; aoCancelar: (p: PedidoCompra) => void; aoPendentes: () => void }) {
  const abertos = pedidos.filter((p) => ABERTAS.includes(p.fase)).sort((a, b) => ABERTAS.indexOf(a.fase) - ABERTAS.indexOf(b.fase));
  if (!abertos.length) return null;
  return (
    <Cartao justo titulo={<span class="linha"><Truck size={16} aria-hidden="true" /> Pedidos em andamento</span>}>
      <ul class="lista" aria-label="Pedidos em andamento">
        {abertos.map((p) => (
          <li key={p.id} class="lista__item reposicao-item">
            <span class="lista__texto">
              <strong>{p.fornecedor ?? 'Fornecedor não informado'}</strong>
              <span>{p.itens.map((i) => `${i.insumo} ${quantidade(i.quantidade_base, i.unidade_base)}${p.status === 'recebido_parcial' ? ` (chegou ${quantidade(i.quantidade_recebida, i.unidade_base)})` : ''}`).join(' · ')}</span>
              <span class="fraco">Pedido em {dataCurta(p.criado_em.slice(0, 10))}{p.previsto_para ? ` · chega ${dataCurta(p.previsto_para)}` : ' · sem data prevista'}{p.origem === 'muse' ? ' · pela Muse' : ''}</span>
              <span><Situacao tom={FASE[p.fase].tom}>{p.status === 'recebido_parcial' ? 'Chegou uma parte' : FASE[p.fase].titulo}</Situacao></span>
            </span>
            <span class="lista__fim reposicao-item__acoes">
              {p.fase === 'aguardando_conferencia' ? (
                <Botao tamanho="p" onClick={aoPendentes}>Conferir a nota</Botao>
              ) : (
                <>
                  <Botao tamanho="p" icone={<PackageCheck aria-hidden="true" />} onClick={() => aoChegou(p)}>Chegou</Botao>
                  <Botao tamanho="p" variante="fantasma" onClick={() => aoCancelar(p)}>Cancelar</Botao>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

const erroDe = (x: unknown) => (x instanceof ErroApi ? x.message : 'Não foi possível salvar.');

function RegistrarPedido({ grupo, aoFechar }: { grupo: Grupo; aoFechar: () => void }) {
  const [chave] = useState(novaChave);
  const [linhas, setLinhas] = useState(() => grupo.itens.map((i) => {
    const u = unidadeExibicao(i.unidade_base, i.quantidade);
    return { i, u, incluir: true, qtd: numeroEm(i.quantidade, u.fator).replace(/\./g, '') };
  }));
  const [previsto, setPrevisto] = useState(grupo.itens.map((i) => i.proxima_entrega).filter((x): x is string => !!x).sort()[0] ?? '');
  const [nome, setNome] = useState(grupo.fornecedor ?? '');
  const [observacao, setObservacao] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const mudar = (n: number, m: Partial<(typeof linhas)[number]>) => setLinhas(linhas.map((l, k) => (k === n ? { ...l, ...m } : l)));
  async function salvar(e: Event) {
    e.preventDefault();
    const itens = [];
    for (const l of linhas.filter((x) => x.incluir)) {
      const q = paraBase(l.qtd, l.u.fator);
      if (q === null || !(Number(q) > 0)) return setErro(`Quantidade inválida em ${l.i.insumo}.`);
      itens.push({ insumo_id: l.i.insumo_id, quantidade_base: q, ...(l.i.embalagens && Number(q) === Number(l.i.quantidade) ? { descricao_compra: l.i.embalagens } : {}) });
    }
    if (!itens.length) return setErro('Escolha ao menos um insumo.');
    setEnviando(true);
    setErro(null);
    try {
      await estoque.criarPedido({ itens, fornecedor_id: grupo.fornecedor_id, fornecedor_nome: grupo.fornecedor_id ? null : nome.trim() || null, previsto_para: previsto || null, observacao: observacao.trim() }, chave);
      atualizarEstoque();
      avisar('Pedido registrado.', 'ok');
      aoFechar();
    } catch (x) {
      setErro(erroDe(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <Gaveta
      aberta
      aoFechar={aoFechar}
      titulo="Registrar pedido"
      subtitulo={grupo.fornecedor ?? 'Sem fornecedor definido'}
      rodape={<><Botao onClick={aoFechar} disabled={enviando}>Voltar</Botao><Botao type="submit" form="form-pedido" variante="primario" carregando={enviando}>Registrar</Botao></>}
    >
      <form id="form-pedido" class="pilha" onSubmit={salvar} noValidate>
        <Aviso icone={<Info aria-hidden="true" />}>Só anota que você pediu. Nada é comprado, pago nem enviado ao fornecedor, e o estoque muda apenas quando a nota for conferida.</Aviso>
        {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
        {!grupo.fornecedor_id && <Campo rotulo="Fornecedor" opcional>{(id) => <input id={id} class="entrada" maxLength={120} value={nome} onInput={(e) => setNome(e.currentTarget.value)} />}</Campo>}
        {linhas.map((l, n) => (
          <div key={l.i.insumo_id} class="reposicao-pedido">
            <label class="marcar"><input type="checkbox" checked={l.incluir} onChange={(e) => mudar(n, { incluir: e.currentTarget.checked })} /> {l.i.insumo}</label>
            <span class="linha" style={{ flexWrap: 'nowrap' }}>
              <input class="entrada num" inputMode="decimal" aria-label={`Quantidade de ${l.i.insumo} (${l.u.rotulo})`} disabled={!l.incluir} value={l.qtd} onInput={(e) => mudar(n, { qtd: e.currentTarget.value })} />
              <span class="fraco">{l.u.rotulo}</span>
            </span>
          </div>
        ))}
        <Campo rotulo="Quando deve chegar" opcional>{(id) => <input id={id} class="entrada" type="date" value={previsto} onInput={(e) => setPrevisto(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Observação" opcional>{(id) => <input id={id} class="entrada" maxLength={500} value={observacao} onInput={(e) => setObservacao(e.currentTarget.value)} />}</Campo>
      </form>
    </Gaveta>
  );
}

function RegistrarChegada({ pedido, aoFechar }: { pedido: PedidoCompra; aoFechar: () => void }) {
  const [linhas, setLinhas] = useState(() => pedido.itens.map((i) => {
    const u = unidadeExibicao(i.unidade_base, i.quantidade_base);
    return { i, u, qtd: numeroEm(i.quantidade_base, u.fator).replace(/\./g, '') };
  }));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function salvar(e: Event) {
    e.preventDefault();
    const itens = [];
    for (const l of linhas) {
      const q = paraBase(l.qtd || '0', l.u.fator);
      if (q === null) return setErro(`Quantidade inválida em ${l.i.insumo}.`);
      itens.push({ insumo_id: l.i.insumo_id, quantidade_recebida: q });
    }
    setEnviando(true);
    setErro(null);
    try {
      const r = await estoque.receberPedido(pedido.id, pedido.versao, itens);
      atualizarEstoque();
      avisar(r.status === 'recebido' ? 'Chegada registrada. Falta conferir a nota.' : 'Chegada parcial registrada.', 'ok');
      aoFechar();
    } catch (x) {
      setErro(erroDe(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <Gaveta
      aberta
      aoFechar={aoFechar}
      titulo="O que chegou?"
      subtitulo={pedido.fornecedor ?? undefined}
      rodape={<><Botao onClick={aoFechar} disabled={enviando}>Voltar</Botao><Botao type="submit" form="form-chegada" variante="primario" carregando={enviando}>Registrar chegada</Botao></>}
    >
      <form id="form-chegada" class="pilha" onSubmit={salvar} noValidate>
        <Aviso icone={<Info aria-hidden="true" />}>O estoque entra quando a nota for conferida em Pendentes. Aqui fica só o que chegou, para saber se faltou algo.</Aviso>
        {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
        {linhas.map((l, n) => (
          <Campo key={l.i.insumo_id} rotulo={`${l.i.insumo} (${l.u.rotulo})`} ajuda={`Pedido: ${quantidade(l.i.quantidade_base, l.i.unidade_base)}`}>
            {(id, x) => <input id={id} class="entrada num" inputMode="decimal" aria-describedby={x} value={l.qtd} onInput={(e) => setLinhas(linhas.map((y, k) => (k === n ? { ...y, qtd: e.currentTarget.value } : y)))} />}
          </Campo>
        ))}
      </form>
    </Gaveta>
  );
}
