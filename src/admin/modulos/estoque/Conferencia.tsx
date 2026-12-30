// Conferência de compra, numa gaveta larga: documento original à esquerda, fornecedor, data, total e itens à direita (no
// celular, em coluna, com o documento recolhível). A compra vem do Financeiro (comprovante enviado à Júlia, lançamento do
// painel) ou de uma nota lida; o Estoque só confere os produtos — não cria outra despesa. Abrir a conferência não movimenta
// nada: o estoque só muda em "Confirmar recebimento", e só depois que cada item tem um insumo conferido por uma pessoa
// (sugestão da leitura não passa sozinha). Os botões do rodapé têm key própria: sem ela o Preact reaproveitaria o
// elemento de "Continuar" como o submit e o mesmo clique confirmaria a compra.
import { useEffect, useState } from 'preact/hooks';
import { FileText, ScanLine, RotateCw, ExternalLink, CheckCircle2, AlertTriangle, Info, PackageX, ArrowLeft, Check, FileCode, Link2, Unlink, ListChecks } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { estoque } from '../../lib/api/estoque';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { moeda, dataCurta, dataHora, quantidade, hojeISO, plural, num } from '../../lib/formato';
import { Gaveta, useConfirmacao, avisar, avisarErro } from '../../ui/camadas';
import { Botao, Aviso, Etiqueta, Campo } from '../../ui/base';
import { Dados, Esqueleto, Falha } from '../../ui/estados';
import { EnvioArquivo } from '../../ui/entradas';
import type { CompraDetalhe, NotaGuardada } from '../../lib/tipos/estoque';
import { ETAPA, LENDO, FONTE, ERRO_LEITURA, PENDENCIA, atualizarEstoque, textoProblemas, type PermissoesEstoque } from './comum';
import { ItemConferencia } from './ItemConferencia';
import { ConfirmarCompra, MOTIVO_DIFERENCA, type Confirmado } from './ConfirmarCompra';
import { LinhasItens, linhaVazia, validarLinhas, somaLinhas, type LinhaManual } from './LinhasCompra';

export function Conferencia({ id, perm, aoFechar, aoAbrir }: { id: string | null; perm: PermissoesEstoque; aoFechar: () => void; aoAbrir: (id: string) => void }) {
  const [lendo, setLendo] = useState(false);
  const consulta = useConsulta(id ? `estoque/compras/${id}` : null, () => estoque.compra(id!), { intervalo: lendo ? 1500 : undefined });
  const c = consulta.dados;
  const [passo, setPasso] = useState<'itens' | 'confirmar'>('itens');
  const [recibo, setRecibo] = useState<Confirmado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [corrigindo, setCorrigindo] = useState(false);
  const { confirmar, elemento } = useConfirmacao();

  useEffect(() => {
    setPasso('itens');
    setRecibo(null);
    setCorrigindo(false);
  }, [id]);
  useEffect(() => setLendo(!!c && LENDO.includes(c.etapa)), [c?.etapa]);

  const titulo = c ? c.fornecedor?.nome ?? c.fornecedor_lido?.nome ?? (LENDO.includes(c.etapa) ? 'Lendo a nota…' : 'Fornecedor não identificado') : 'Compra';
  const sub = c ? [c.numero ? `Nota ${c.numero}` : null, c.emitida_em ? dataCurta(c.emitida_em.slice(0, 10), { ano: true }) : null, c.totais.total ? moeda(c.totais.total) : null].filter(Boolean).join(' · ') : undefined;
  const arquivada = !!c?.arquivada_em;
  const aguardando = c?.etapa === 'aguardando_conferencia' && !arquivada;
  const semItens = aguardando && (!c!.itens.length || corrigindo);
  // Rascunho digitado de um pagamento (ainda sem estoque): pode ser refeito ou trocado pela nota.
  // 19/12/2026: leitura parcial da IA (foto/PDF) também se corrige aqui, com as linhas lidas já preenchidas.
  const rascunho = !!c && aguardando && c.itens.length > 0 && ((c.fonte_leitura === 'manual' && !!c.despesa_origem_id) || c.fonte_leitura === 'foto_ia' || c.fonte_leitura === 'pdf_texto');
  // Sugestão da leitura (situação "sugerido") entraria no estoque ao confirmar sem ninguém olhar: o painel só segue
  // depois que uma pessoa confirma cada uma.
  const sugeridas = c?.itens.filter((i) => i.situacao === 'sugerido').length ?? 0;
  // A gerência pode confirmar uma nota que não fecha (com motivo) e produtos que não somam o pagamento (justificando a
  // diferença na confirmação); os itens precisam estar resolvidos. O backend confere as duas coisas de novo.
  const podeSeguir = !!c && aguardando && !sugeridas && (c.pode_confirmar || (perm.editar && c.pendencias.every((p) => p === 'conferencia_aritmetica' || p === 'total_diverge_do_financeiro') && c.itens.length > 0));
  // O backend (e78d36a) também manda item_N_sugestao_nao_confirmada: a contagem acima já diz o mesmo, sem repetir.
  const pendenciasTexto = c ? [...(sugeridas ? [plural(sugeridas, 'sugestão a confirmar', 'sugestões a confirmar')] : []), ...c.pendencias.filter((p) => !/_sugestao_nao_confirmada$/.test(p)).map(PENDENCIA)] : [];

  // Ler de novo cria uma compra NOVA a partir do mesmo arquivo (a antiga é cancelada): a gaveta passa para ela.
  const reprocessar = () =>
    confirmar({
      titulo: 'Ler o documento de novo?',
      texto: 'A leitura atual é substituída por uma nova, do mesmo arquivo. Nada entra no estoque até a conferência.',
      confirmar: 'Ler de novo',
      acao: async () => {
        setOcupado(true);
        try {
          const r = await estoque.reprocessar(c!.id);
          aoAbrir(r.id);
        } finally {
          setOcupado(false);
          atualizarEstoque();
        }
      },
      sucesso: 'Lendo o documento de novo…',
    });
  // Nota do grupo ligada à compra errada: volta a pendência do pagamento e a nota fica guardada de novo.
  const desligarNota = () =>
    confirmar({
      titulo: 'Desligar esta nota da compra?',
      texto: 'A leitura desta nota é cancelada, a compra volta a esperar os produtos do pagamento e a nota fica guardada para a compra certa. Nada muda no Financeiro.',
      confirmar: 'Desligar a nota',
      perigo: true,
      motivo: { rotulo: 'Por que esta nota não é desta compra?' },
      acao: async (m) => {
        try {
          const r = await estoque.desligarNota(c!.id, m);
          if (r.id !== c!.id) aoAbrir(r.id);
        } finally {
          atualizarEstoque();
        }
      },
      sucesso: 'Nota desligada. A compra voltou a esperar os produtos.',
    });
  async function confirmarSugestoes() {
    setOcupado(true);
    try {
      await estoque.confirmarSugestoes(c!.id, c!.versao);
      avisar('Sugestões confirmadas. Confira o resto e siga para o recebimento.', 'ok');
    } catch (x) {
      avisarErro(x);
    } finally {
      setOcupado(false);
      consulta.recarregar();
      atualizarEstoque();
    }
  }
  const cancelar = () =>
    confirmar({
      titulo: 'Cancelar esta compra?',
      texto: c?.etapa === 'confirmada' ? 'As entradas saem do estoque ao mesmo custo e a conta da compra é cancelada. Se a conta já foi paga, estorne o pagamento no Financeiro antes.' : 'A compra sai da lista de conferência. Nada foi lançado ainda.',
      confirmar: 'Cancelar compra',
      perigo: true,
      motivo: { rotulo: 'Motivo do cancelamento' },
      acao: async (m) => {
        try {
          await estoque.cancelarCompra(c!.id, m);
        } finally {
          atualizarEstoque();
        }
      },
      sucesso: 'Compra cancelada.',
    });
  // 0088: já estava na contagem — sai da fila; despesa, pagamento e comprovante ficam como estão.
  const arquivar = () =>
    confirmar({
      titulo: 'Arquivar esta compra?',
      texto: 'Use quando a mercadoria já estava no estoque contado. Ela sai de Pendentes e fica no Histórico; nada muda no estoque nem no Financeiro.',
      confirmar: 'Arquivar',
      motivo: { rotulo: 'Motivo' },
      acao: async (m) => {
        try {
          await estoque.arquivarCompra(c!.id, m);
        } finally {
          consulta.recarregar();
          atualizarEstoque();
        }
      },
      sucesso: 'Compra arquivada.',
    });
  // 0098: nota antiga (mercadoria já contada) — aproveita só o preço dos itens conferidos.
  const conferidos = c?.itens.filter((x) => x.situacao === 'confirmado').length ?? 0;
  const soCusto = () =>
    confirmar({
      titulo: 'Usar só o custo desta nota?',
      texto: `O preço de ${conferidos === 1 ? '1 item conferido' : `${conferidos} itens conferidos`} vira o custo do insumo, se for o mais recente. Nada entra no estoque; a despesa, o pagamento e o documento não mudam.`,
      confirmar: 'Usar só o custo',
      acao: async () => {
        try {
          const r = await estoque.aproveitarCusto(c!.id, c!.versao);
          avisar(`${r.aplicados} de ${r.custos} ${r.custos === 1 ? 'custo atualizado' : 'custos atualizados'}${r.itens_abertos ? '. A nota continua em Pendentes: há itens por conferir' : ''}.`, 'ok');
        } finally {
          consulta.recarregar();
          atualizarEstoque();
        }
      },
    });
  async function reabrir() {
    setOcupado(true);
    try {
      await estoque.reabrirCompra(c!.id);
      avisar('A compra voltou para Pendentes.', 'ok');
    } catch (x) {
      avisarErro(x);
    } finally {
      setOcupado(false);
      consulta.recarregar();
      atualizarEstoque();
    }
  }
  const desfazer = () =>
    confirmar({
      titulo: 'Desfazer a conferência?',
      texto: 'As entradas saem do estoque ao mesmo custo, o custo e as associações aprendidas nesta conferência voltam ao que eram e a conta da compra é cancelada. A compra volta para conferir de novo, com os itens lidos. O comprovante, a nota e o pagamento não mudam. Se a conta da compra já foi paga, estorne o pagamento no Financeiro antes.',
      confirmar: 'Desfazer a conferência',
      perigo: true,
      motivo: { rotulo: 'Motivo' },
      acao: async (m) => {
        try {
          await estoque.desfazerConferencia(c!.id, m);
        } finally {
          consulta.recarregar();
          atualizarEstoque();
        }
      },
      sucesso: 'Conferência desfeita. Confira os itens de novo.',
    });

  // Conferir e confirmar: estoque.conferir. Cancelar (inclusive uma compra confirmada, que estorna): estoque.editar.
  let rodape = null;
  if (c && arquivada) rodape = perm.editar ? <Botao carregando={ocupado} onClick={reabrir}>Voltar para Pendentes</Botao> : null;
  else if (c && recibo) rodape = <Botao variante="primario" onClick={aoFechar}>Concluir</Botao>;
  else if (c && aguardando && !semItens && passo === 'itens' && perm.conferir)
    rodape = (
      <>
        <span class="fraco" style={{ marginRight: 'auto', alignSelf: 'center' }} data-teste="pendencias-conferencia">
          {pendenciasTexto.length ? pendenciasTexto.slice(0, 2).join(' · ') : 'Tudo conferido'}
        </span>
        {perm.editar && conferidos > 0 && <Botao variante="fantasma" onClick={soCusto}>Usar só o custo</Botao>}
        {perm.editar && <Botao variante="fantasma" onClick={arquivar}>Arquivar</Botao>}
        {perm.editar && <Botao variante="fantasma" onClick={cancelar}>Cancelar compra</Botao>}
        <Botao key="continuar" variante="primario" icone={<Check aria-hidden="true" />} disabled={!podeSeguir} onClick={() => setPasso('confirmar')}>Continuar</Botao>
      </>
    );
  else if (c && aguardando && passo === 'confirmar' && perm.conferir)
    rodape = (
      <>
        <Botao key="voltar" icone={<ArrowLeft aria-hidden="true" />} onClick={() => setPasso('itens')} disabled={enviando}>Voltar aos itens</Botao>
        <Botao key="confirmar" variante="primario" type="submit" form="form-confirmar-compra" carregando={enviando} icone={<CheckCircle2 aria-hidden="true" />}>Confirmar recebimento</Botao>
      </>
    );
  else if (c && semItens && (perm.editar || (perm.conferir && c.arquivo_id)))
    rodape = (
      <>
        {perm.editar && <Botao variante="fantasma" onClick={arquivar}>Arquivar</Botao>}
        {perm.editar && <Botao variante="fantasma" onClick={cancelar}>Cancelar compra</Botao>}
        {perm.conferir && c.arquivo_id && <Botao icone={<RotateCw aria-hidden="true" />} carregando={ocupado} onClick={reprocessar}>Ler o documento de novo</Botao>}
      </>
    );
  else if (c?.etapa === 'confirmada' && perm.editar)
    rodape = (
      <>
        <Botao variante="fantasma" onClick={cancelar}>Cancelar compra (estorna o estoque)</Botao>
        <Botao icone={<RotateCw aria-hidden="true" />} onClick={desfazer}>Desfazer a conferência</Botao>
      </>
    );
  else if (c?.etapa === 'falhou' && c.erro_codigo !== 'nota_ja_registrada' && (perm.conferir || perm.editar))
    rodape = (
      <>
        {perm.editar && <Botao variante="fantasma" onClick={cancelar}>Descartar</Botao>}
        {perm.conferir && c.arquivo_id && <Botao variante="primario" icone={<RotateCw aria-hidden="true" />} carregando={ocupado} onClick={reprocessar}>Ler de novo</Botao>}
      </>
    );

  return (
    <Gaveta aberta={!!id} aoFechar={aoFechar} titulo={titulo} subtitulo={sub} largura="larga" rodape={rodape} acoesTopo={c && <EtapaSelo c={c} />}>
      <Dados consulta={consulta} recurso="A compra" esqueleto={<Esqueleto linhas={10} />}>
        {(c: CompraDetalhe) => {
          if (recibo) return <Recibo c={c} r={recibo} />;
          if (LENDO.includes(c.etapa)) return <Leitura c={c} />;
          if (c.etapa === 'falhou') return <Falhou c={c} />;
          if (c.etapa === 'cancelada')
            return (
              <Aviso tom="atencao" icone={<PackageX aria-hidden="true" />}>
                <strong>Compra cancelada</strong> {c.cancelada_em ? `em ${dataHora(c.cancelada_em)}` : ''}. {c.cancelada_motivo ? `Motivo: ${c.cancelada_motivo}` : ''}
              </Aviso>
            );
          if (arquivada)
            return (
              <div class="conferencia">
                <Documento c={c} />
                <div class="conferencia__dados">
                  <Cabeca c={c} />
                  <Aviso tom="info" icone={<Info aria-hidden="true" />}>
                    <strong>Compra arquivada</strong> em {dataHora(c.arquivada_em!)}. Motivo: {c.arquivada_motivo?.replace(/[.\s]+$/, '')}. O pagamento segue no Financeiro.
                  </Aviso>
                </div>
              </div>
            );
          return (
            <div class="conferencia">
              <Documento c={c} />
              <div class="conferencia__dados">
                <Cabeca c={c} />
                {c.nota_do_grupo && c.etapa !== 'confirmada' && <NotaDoGrupo c={c} podeDesligar={perm.editar && c.nota_do_grupo.pode_desligar} aoDesligar={desligarNota} />}
                {c.etapa === 'confirmada' ? (
                  <Confirmada c={c} />
                ) : semItens ? (
                  perm.conferir ? <PreencherItens c={c} gerencia={perm.editar} aoAbrir={(n) => { setCorrigindo(false); aoAbrir(n); }} aoSalvar={() => setCorrigindo(false)} /> : <Aviso tom="atencao" icone={<PackageX aria-hidden="true" />}>Faltam os produtos desta compra. Quem confere compras precisa informá-los.</Aviso>
                ) : passo === 'confirmar' ? (
                  <ConfirmarCompra c={c} perm={perm} form="form-confirmar-compra" aoEnviando={setEnviando} aoAbrir={aoAbrir} aoConfirmar={(r) => { setRecibo(r); avisar('Compra confirmada. Estoque atualizado.', 'ok'); }} />
                ) : (
                  <>
                    <Status c={c} />
                    {c.conferencia && !c.conferencia.ok && (
                      <Aviso tom="atencao" icone={<AlertTriangle aria-hidden="true" />}>
                        <strong>A nota não fecha{c.divergencia_aceita ? ` (aceita: ${c.divergencia_aceita})` : ''}.</strong> {textoProblemas(c.conferencia.problemas)}
                      </Aviso>
                    )}
                    <section class="pilha pilha--p" aria-label="Itens da nota">
                      <div class="linha linha--entre">
                        <h3 class="secao-titulo">Itens ({c.itens.length})</h3>
                        <span class="linha" style={{ gap: '6px' }}>
                          {perm.conferir && (c.sugestoes_confiaveis ?? 0) > 1 && (
                            <Botao tamanho="p" icone={<ListChecks aria-hidden="true" />} carregando={ocupado} onClick={confirmarSugestoes} data-teste="confirmar-sugestoes">
                              Confirmar {c.sugestoes_confiaveis} sugestões
                            </Botao>
                          )}
                          {rascunho && perm.conferir && <Botao tamanho="p" variante="fantasma" onClick={() => setCorrigindo(true)}>{c.fonte_leitura === 'manual' ? 'Corrigir itens ou enviar a nota' : 'Corrigir quantidades e itens'}</Botao>}
                        </span>
                      </div>
                      <ul class="itens-tabela" aria-label="Itens lidos">
                        <li class="itens-tabela__cabeca itens-tabela__linha" aria-hidden="true">
                          <span>Insumo</span><span class="num">Quantidade</span><span>Unidade</span><span class="num">Valor unitário</span><span class="num">Subtotal</span><span />
                        </li>
                        {[...c.itens].sort((a, b) => peso(a.situacao) - peso(b.situacao) || a.ordem - b.ordem).map((it) => (
                          <ItemConferencia key={`${it.id}:${it.versao}`} compraId={c.id} it={it} editavel={perm.conferir} aoMudar={consulta.recarregar} />
                        ))}
                      </ul>
                    </section>
                    <Totais
                      itens={c.financeiro ? Number(c.financeiro.total_itens) : c.itens.filter((i) => i.situacao !== 'ignorado').reduce((s, i) => s + Number(i.valor_liquido), 0)}
                      financeiro={c.financeiro ? Number(c.financeiro.valor_financeiro) : null}
                      gerencia={perm.editar}
                    />
                  </>
                )}
              </div>
            </div>
          );
        }}
      </Dados>
      {elemento}
    </Gaveta>
  );
}

function EtapaSelo({ c }: { c: CompraDetalhe }) {
  if (c.arquivada_em && c.etapa !== 'cancelada') return <Etiqueta tom="apagado">Arquivada</Etiqueta>;
  if (c.etapa === 'aguardando_conferencia' && !c.itens.length) return <Etiqueta tom="atencao">Faltam os produtos</Etiqueta>;
  const e = ETAPA[c.etapa_painel] ?? ETAPA[c.etapa];
  const tom = e.tom === 'apagado' ? 'neutro' : e.tom;
  return <Etiqueta tom={tom}>{e.rotulo}</Etiqueta>;
}

/** Fornecedor, data e total; o documento e a nota numa linha pequena embaixo. */
function Cabeca({ c }: { c: CompraDetalhe }) {
  const t = c.totais;
  const s = c.subtotais;
  return (
    <dl class="nota-cabeca">
      <div>
        <dt>Fornecedor</dt>
        <dd>{c.fornecedor?.nome ?? c.fornecedor_lido?.nome ?? '—'}</dd>
        <dd class="nota-cabeca__sub">{[c.fonte_leitura ? FONTE[c.fonte_leitura] : null, c.numero ? `nº ${c.numero}${c.serie ? `/${c.serie}` : ''}` : null, c.origem === 'julia' ? 'via Júlia' : null].filter(Boolean).join(' · ')}</dd>
      </div>
      <div>
        <dt>Data</dt>
        <dd class="num">{c.emitida_em ? dataCurta(c.emitida_em.slice(0, 10), { ano: true }) : '—'}</dd>
      </div>
      <div>
        <dt>Total</dt>
        <dd class="num nota-cabeca__total">{moeda(t.total)}</dd>
        {(num(t.desconto) || num(t.frete)) ? <dd class="nota-cabeca__sub num">{num(t.desconto) ? `desconto ${moeda(t.desconto)}` : ''}{num(t.desconto) && num(t.frete) ? ' · ' : ''}{num(t.frete) ? `frete ${moeda(t.frete)}` : ''}</dd> : null}
      </div>
      {s && s.categorias.length > 1 && (
        <div data-teste="subtotais-compra">
          <dt>Por categoria</dt>
          {s.categorias.map((x) => <dd key={x.categoria} class="nota-cabeca__sub"><span>{x.nome}</span> <span class="num">{moeda(x.valor)}</span></dd>)}
          <dd class="nota-cabeca__sub">Entra no estoque só a parte de insumos ({moeda(s.insumos)}); a despesa continua uma só{s.total_financeiro ? ` (${moeda(s.total_financeiro)})` : ''}.</dd>
        </div>
      )}
    </dl>
  );
}

/** A nota fiscal desta compra chegou pelo grupo Financeiro e foi ligada sozinha (mesmo dia e total do pagamento). Uma
 *  linha discreta; a gerência pode desligar se a ligação estiver errada (antes de confirmar). */
function NotaDoGrupo({ c, podeDesligar, aoDesligar }: { c: CompraDetalhe; podeDesligar: boolean; aoDesligar: () => void }) {
  const n = c.nota_do_grupo!;
  return (
    <p class="conferencia-status linha linha--entre" data-teste="nota-do-grupo">
      <span><Link2 size={14} aria-hidden="true" /> Nota fiscal recebida pelo grupo Financeiro em {dataHora(n.recebida_em)}.</span>
      {podeDesligar && <Botao tamanho="p" variante="fantasma" icone={<Unlink aria-hidden="true" />} onClick={aoDesligar}>Não é desta compra</Botao>}
    </p>
  );
}

/** Situação da conferência numa linha discreta (nada de faixa colorida para o trabalho normal). */
function Status({ c }: { c: CompraDetalhe }) {
  const pendentes = c.itens.filter((i) => i.situacao === 'pendente').length;
  const sugeridas = c.itens.filter((i) => i.situacao === 'sugerido').length;
  const partes = [
    pendentes ? plural(pendentes, 'item sem insumo', 'itens sem insumo') : null,
    sugeridas ? plural(sugeridas, 'sugestão a confirmar', 'sugestões a confirmar') : null,
    c.fonte_leitura === 'foto_ia' ? 'lido de foto por IA: confira quantidades e unidades' : null,
  ].filter(Boolean);
  return (
    <p class="conferencia-status" role="status" data-teste="status-conferencia">
      {partes.length ? partes.join(' · ') : 'Itens conferidos'}
      {c.aviso && <span class="fraco"> — {c.aviso}</span>}
    </p>
  );
}

/** Ordem das linhas: o que precisa de alguém primeiro. */
const peso = (s: CompraDetalhe['itens'][number]['situacao']) => ({ pendente: 0, sugerido: 1, confirmado: 2, nao_estoque: 3, ignorado: 4 })[s] ?? 5;

/** Total dos itens × total registrado no Financeiro; a diferença só aparece quando existe. A confirmação segue as regras
 *  do backend (corrigir, ou a gerência justifica ao confirmar). */
function Totais({ itens, financeiro: fin, gerencia }: { itens: number; financeiro: number | null; gerencia: boolean }) {
  const diferenca = fin === null ? 0 : Math.round((itens - fin) * 100) / 100;
  const diverge = fin !== null && Math.abs(diferenca) > 0.009;
  return (
    <div class="pilha pilha--p" role="status" aria-live="polite" data-teste="soma-produtos">
      <dl class="conf-totais" data-diverge={diverge ? '' : undefined}>
        <div><dt>Total dos itens</dt><dd class="num">{moeda(itens)}</dd></div>
        <div><dt>Registrado no Financeiro</dt><dd class="num">{fin === null ? <span class="fraco">Definido ao confirmar</span> : moeda(fin)}</dd></div>
        {diverge ? (
          <div class="conf-totais__dif"><dt>Diferença</dt><dd class="num">{moeda(Math.abs(diferenca))} {diferenca > 0 ? 'a mais' : 'a menos'}</dd></div>
        ) : fin !== null ? (
          <div class="conf-totais__ok"><dt class="sr">Situação</dt><dd><Check size={14} aria-hidden="true" /> Confere</dd></div>
        ) : null}
      </dl>
      {diverge && (
        <p class="conf-totais__aviso">
          <AlertTriangle size={14} aria-hidden="true" /> Os itens não batem com o Financeiro. {gerencia ? 'Corrija os itens ou justifique a diferença ao confirmar.' : 'Corrija os itens ou peça à gerência para justificar.'} Nada entrou no estoque.
        </p>
      )}
    </div>
  );
}

/** Documento original: imagem ou PDF por URL temporária do backend (5 min); XML não tem prévia (os dados vieram dele). */
function Documento({ c }: { c: CompraDetalhe }) {
  const largo = typeof matchMedia !== 'undefined' && matchMedia('(min-width: 901px)').matches;
  const [aberto, setAberto] = useState(largo);
  const url = useConsulta(c.arquivo_id && aberto ? `arquivos/${c.arquivo_id}/url` : null, () => financeiro.urlArquivo(c.arquivo_id!));
  return (
    <details class="conferencia__doc" open={aberto} onToggle={(e) => setAberto((e.currentTarget as HTMLDetailsElement).open)}>
      <summary><FileText size={16} aria-hidden="true" /> {aberto ? 'Esconder o documento' : 'Ver o documento original'}</summary>
      <div class="documento documento--nota">
        {!c.arquivo_id ? (
          <div class="estado estado--compacto"><span class="estado__icone"><FileText aria-hidden="true" /></span><h3>Sem documento</h3><p>Compra digitada no painel.</p></div>
        ) : url.erro ? (
          <Falha erro={url.erro} compacto recurso="O documento" aoTentar={url.recarregar} />
        ) : !url.dados ? (
          <div style={{ padding: '20px', width: '100%' }}><Esqueleto linhas={8} /></div>
        ) : url.dados.mime.startsWith('image/') ? (
          <a href={url.dados.url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', width: '100%' }} aria-label="Abrir o documento em tamanho real">
            <img src={url.dados.url} alt={`Documento da compra${c.fornecedor ? ` de ${c.fornecedor.nome}` : ''}`} />
          </a>
        ) : url.dados.mime.includes('pdf') ? (
          <iframe src={url.dados.url} title="Documento da compra (PDF)" />
        ) : url.dados.mime.includes('xml') ? (
          <div class="estado estado--compacto">
            <span class="estado__icone"><FileCode aria-hidden="true" /></span>
            <h3>Nota fiscal eletrônica (XML)</h3>
            <p>Os dados ao lado vieram direto do arquivo da nota, sem leitura de foto.</p>
            <a class="btn btn--p" href={url.dados.url} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" /> Abrir o arquivo</a>
          </div>
        ) : (
          <a href={url.dados.url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', width: '100%' }} aria-label="Abrir o documento em tamanho real">
            <img src={url.dados.url} alt={`Documento da compra${c.fornecedor ? ` de ${c.fornecedor.nome}` : ''}`} />
          </a>
        )}
      </div>
    </details>
  );
}

const PASSOS: [string, string][] = [
  ['recebida', 'Documento recebido'],
  ['processando', 'Lendo o documento'],
  ['itens_extraidos', 'Itens lidos'],
  ['associacoes_sugeridas', 'Associando aos insumos'],
  ['aguardando_conferencia', 'Pronto para conferir'],
];

/** Leitura em andamento: animada pela etapa REAL gravada pelo backend (não há porcentagem inventada). */
function Leitura({ c }: { c: CompraDetalhe }) {
  const atual = PASSOS.findIndex(([e]) => e === c.etapa);
  return (
    <div class="leitura" role="status" aria-live="polite">
      <span class="estado__icone" style={{ width: '56px', height: '56px' }}><ScanLine aria-hidden="true" /></span>
      <div>
        <h3 style={{ fontSize: '17px' }}>{PASSOS[atual]?.[1] ?? 'Processando'}…</h3>
        <p class="suave">{c.etapa_detalhe ?? 'Isso costuma levar alguns segundos. Pode fechar e voltar depois: a leitura continua.'}</p>
      </div>
      <div class="leitura__barra" aria-hidden="true"><i style={{ width: `${((atual + 1) / PASSOS.length) * 100}%` }} /></div>
      <ol class="passos passos--vertical">
        {PASSOS.map(([e, r], k) => (
          <li key={e} aria-current={k === atual ? 'step' : undefined} data-feito={k < atual ? '' : undefined}>
            <b>{k < atual ? '✓' : k + 1}</b>
            {r}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Abre o documento original em outra aba (URL assinada do backend, vale 5 min). */
function DocumentoLink({ c, rotulo = 'Ver o documento' }: { c: CompraDetalhe; rotulo?: string }) {
  const [abrindo, setAbrindo] = useState(false);
  async function abrir() {
    // A janela abre já no clique (senão o navegador bloqueia) e recebe a URL quando ela chega.
    const janela = window.open('', '_blank');
    if (janela) janela.opener = null;
    setAbrindo(true);
    try {
      const r = await financeiro.urlArquivo(c.arquivo_id!);
      if (janela) janela.location.href = r.url;
      else window.open(r.url, '_blank', 'noopener');
    } catch (e) {
      janela?.close();
      avisarErro(e);
    } finally {
      setAbrindo(false);
    }
  }
  return <Botao tamanho={rotulo === 'Ver o documento' ? undefined : 'p'} style={{ alignSelf: 'flex-start' }} icone={<ExternalLink aria-hidden="true" />} carregando={abrindo} onClick={abrir}>{rotulo}</Botao>;
}

function Falhou({ c }: { c: CompraDetalhe }) {
  const repetida = c.erro_codigo === 'nota_ja_registrada';
  return (
    <div class="pilha">
      <Aviso tom={repetida ? 'atencao' : 'perigo'} icone={<AlertTriangle aria-hidden="true" />}>
        <strong>{ERRO_LEITURA[c.erro_codigo ?? ''] ?? 'Não foi possível ler este documento.'}</strong>
        {c.etapa_detalhe && <div style={{ marginTop: '4px' }}>{c.etapa_detalhe}</div>}
        {repetida ? (
          <div style={{ marginTop: '6px' }}>Nada foi lançado em dobro. Procure a compra original na lista (mesmo fornecedor e número).</div>
        ) : (
          <div style={{ marginTop: '6px' }}>Tente ler de novo. Se não der, peça uma foto mais nítida, o PDF ou o XML a quem lançou a compra no Financeiro.</div>
        )}
      </Aviso>
      {c.arquivo_id && <DocumentoLink c={c} />}
      {c.observacoes.length > 0 && <p class="fraco">Detalhes técnicos: {c.observacoes.join(', ')}</p>}
    </div>
  );
}

/** Linhas iniciais: as do rascunho digitado (para corrigir) ou duas em branco. */
function linhasDe(c: CompraDetalhe): LinhaManual[] {
  if (!c.itens.length) return [linhaVazia(), linhaVazia()];
  return [...c.itens].sort((a, b) => a.ordem - b.ordem).map((i) => {
    const q = Number(i.quantidade);
    const unit = q > 0 ? Number(i.valor_liquido) / q : 0;
    const s = i.sugestao;
    return {
      insumo: s?.insumo_id && s.insumo && s.unidade_base ? { id: s.insumo_id, nome: s.insumo, unidade_base: s.unidade_base } : null,
      lido: s?.insumo_id ? undefined : i.descricao,
      quantidade: String(q).replace('.', ','),
      unidade: i.unidade,
      unitario: unit.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      total: Number(i.valor_liquido).toFixed(2),
    };
  });
}

/** Compra que veio só do comprovante do pagamento (ou rascunho digitado): a pessoa informa os itens aqui, cada um com o
 *  insumo do cadastro, sem reenviar o comprovante — ou lê a nota fiscal (opcional). O total de referência é o do
 *  pagamento no Financeiro; nenhuma despesa nova nasce daqui. */
function PreencherItens({ c, gerencia, aoAbrir, aoSalvar }: { c: CompraDetalhe; gerencia: boolean; aoAbrir: (id: string) => void; aoSalvar: () => void }) {
  const [linhas, setLinhas] = useState<LinhaManual[]>(() => linhasDe(c));
  const [data, setData] = useState(c.emitida_em?.slice(0, 10) ?? hojeISO());
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [notaEnviando, setNotaEnviando] = useState<string | null>(null);
  const [invalida, setInvalida] = useState<number | null>(null);
  const soma = somaLinhas(linhas);
  // Pagamento que esta compra confere: o valor da despesa no Financeiro (a pendência nasce com ele).
  const pago = c.financeiro ? Number(c.financeiro.valor_financeiro) : c.despesa_origem_id && c.totais.total ? Number(c.totais.total) : null;
  const diferenca = pago !== null ? Math.round((soma - pago) * 100) / 100 : 0;
  const diverge = pago !== null && Math.abs(diferenca) > 0.009;
  async function salvar(e: Event) {
    e.preventDefault();
    if (enviando) return;
    const { itens, erro: er, linha } = validarLinhas(linhas);
    setInvalida(linha ?? null);
    if (er) return setErro(er);
    setEnviando(true);
    setErro(null);
    try {
      const r = await estoque.preencherManual(c.id, { versao: c.versao, emitida_em: data, valor_total: soma.toFixed(2), itens });
      avisar(diverge ? 'Itens salvos. Eles não somam o valor do Financeiro: corrija, ou a gerência justifica a diferença ao confirmar.' : 'Itens salvos.', diverge ? 'info' : 'ok');
      if (r.id !== c.id) aoAbrir(r.id);
      else aoSalvar();
    } catch (x) {
      setErro(x instanceof ErroApi ? x.message : 'Não foi possível salvar.');
    } finally {
      setEnviando(false);
      atualizarEstoque();
    }
  }
  async function enviarNota(f: File) {
    if (f.size > 15 * 1024 * 1024) return setErro('O arquivo passa de 15 MB. Tire a foto de novo ou envie o PDF/XML.');
    setNotaEnviando(f.name);
    setErro(null);
    try {
      const r = await estoque.anexarNota(c.id, f);
      avisar('Nota recebida. Lendo os produtos… O pagamento continua o mesmo.', 'ok');
      aoAbrir(r.id);
    } catch (x) {
      setErro(x instanceof ErroApi ? x.message : 'Não foi possível enviar a nota.');
    } finally {
      setNotaEnviando(null);
      atualizarEstoque();
    }
  }
  return (
    <form class="pilha" onSubmit={salvar} noValidate>
      <p class="conferencia-status" role="status" data-teste="status-conferencia">{c.itens.length ? 'Corrija os itens desta compra.' : 'Itens ainda não informados.'}</p>
      {!!c.notas_guardadas?.length && <NotasGuardadas c={c} aoAbrir={aoAbrir} aoErro={setErro} />}
      <section class="pilha pilha--p" aria-label="Itens da compra">
        <div class="linha linha--entre">
          <h3 class="secao-titulo">Itens</h3>
          <Campo rotulo="Data da compra" class="campo--linha">{(id) => <input id={id} type="date" class="entrada" max={hojeISO()} value={data} onChange={(e) => setData(e.currentTarget.value)} />}</Campo>
        </div>
        <LinhasItens linhas={linhas} aoMudar={setLinhas} invalida={invalida} />
      </section>
      <Totais itens={soma} financeiro={pago} gerencia={gerencia} />
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
      <Botao type="submit" variante="primario" carregando={enviando} style={{ alignSelf: 'flex-start' }}>Salvar itens</Botao>
      {c.despesa_origem_id && (
        <details class="mais-opcoes" aria-label="Ler a nota fiscal (opcional)">
          <summary>Ler a nota fiscal (opcional)</summary>
          <EnvioArquivo
            aceitar="image/jpeg,image/png,image/webp,image/heic,application/pdf,.xml,text/xml,application/xml"
            captura
            desativado={!!notaEnviando}
            titulo={notaEnviando ? `Enviando ${notaEnviando}…` : 'Foto, PDF ou XML da nota desta compra'}
            detalhe="A leitura sugere os itens; cada um é confirmado por você. Não cria outra despesa."
            aoEscolher={enviarNota}
          />
        </details>
      )}
    </form>
  );
}

/** Notas que chegaram pelo grupo Financeiro com o mesmo dia e total desta compra, mas não puderam ser ligadas sozinhas
 *  (duas compras iguais no dia, por exemplo). A pessoa vê a nota e escolhe: a leitura sugere os itens, sem novo envio
 *  e sem outra despesa. */
function NotasGuardadas({ c, aoAbrir, aoErro }: { c: CompraDetalhe; aoAbrir: (id: string) => void; aoErro: (m: string) => void }) {
  const [usando, setUsando] = useState<string | null>(null);
  async function usar(n: NotaGuardada) {
    setUsando(n.comprovante_id);
    try {
      const r = await estoque.ligarNotaGuardada(c.id, n.comprovante_id);
      avisar('Nota ligada. Lendo os produtos… O pagamento continua o mesmo.', 'ok');
      aoAbrir(r.id);
    } catch (x) {
      aoErro(x instanceof ErroApi ? x.message : 'Não foi possível usar esta nota.');
    } finally {
      setUsando(null);
      atualizarEstoque();
    }
  }
  return (
    <section class="pilha pilha--p" aria-label="Notas recebidas no grupo" data-teste="notas-guardadas">
      <h3 class="secao-titulo">{c.notas_guardadas!.length === 1 ? 'Nota recebida no grupo para esta compra' : 'Notas recebidas no grupo para esta compra'}</h3>
      <ul class="lista" style={{ border: '1px solid var(--borda)', borderRadius: '12px' }}>
        {c.notas_guardadas!.map((n) => (
          <li key={n.comprovante_id} class="linha linha--entre" style={{ padding: '10px 14px', gap: '8px', flexWrap: 'wrap' }}>
            <span>
              <strong style={{ fontWeight: 500 }}>{n.fornecedor ?? 'Fornecedor não lido'}</strong>
              <span class="fraco"> · {n.dia ? dataCurta(n.dia, { ano: true }) : 'sem data'}{n.valor ? ` · ${moeda(n.valor)}` : ''}{n.do_pagamento ? ' · enviada junto com este pagamento' : ''}</span>
            </span>
            <span class="linha" style={{ gap: '6px' }}>
              <DocumentoLink c={{ ...c, arquivo_id: n.arquivo_id }} rotulo="Ver a nota" />
              <Botao tamanho="p" variante="primario" icone={<Link2 aria-hidden="true" />} carregando={usando === n.comprovante_id} disabled={!!usando} onClick={() => usar(n)}>Usar esta nota</Botao>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ListaEntradas({ c }: { c: CompraDetalhe }) {
  // "sugerido" fica de propósito: compras confirmadas antes de e78d36a deram entrada em sugestões, e o histórico mostra
  // o que de fato entrou.
  const entraram = c.itens.filter((i) => (i.situacao === 'confirmado' || i.situacao === 'sugerido') && i.sugestao?.insumo_id);
  return (
    <ul class="lista" style={{ border: '1px solid var(--borda)', borderRadius: '12px' }}>
      {entraram.map((i) => (
        <li key={i.id} class="linha linha--entre" style={{ padding: '10px 14px' }}>
          <span><strong style={{ fontWeight: 500 }}>{i.sugestao!.insumo}</strong> <span class="fraco">· {i.descricao}</span></span>
          <span class="num">+{quantidade(i.sugestao!.quantidade_base, i.sugestao!.unidade_base)}</span>
        </li>
      ))}
      {c.itens.filter((i) => i.situacao === 'nao_estoque').map((i) => (
        <li key={i.id} class="linha linha--entre" style={{ padding: '10px 14px' }}>
          <span>{i.descricao}</span>
          <span class="fraco">despesa · {moeda(i.valor_liquido)}</span>
        </li>
      ))}
      {/* Item ignorado não entrou no estoque. O backend não guarda "falta chegar": não há saldo pendente a mostrar. */}
      {c.itens.filter((i) => i.situacao === 'ignorado').map((i) => (
        <li key={i.id} class="linha linha--entre" style={{ padding: '10px 14px' }} data-teste="item-nao-recebido">
          <span class="fraco">{i.descricao}</span>
          <span class="fraco">não entrou no estoque</span>
        </li>
      ))}
    </ul>
  );
}

/** Diferença produtos × pagamento justificada na confirmação: o que foi dito e o que ficou no Financeiro. */
function DiferencaRegistrada({ c }: { c: CompraDetalhe }) {
  const j = c.diferenca_justificada;
  if (!j) return null;
  const restante = Number(j.restante_em_aberto ?? 0);
  return (
    <Aviso tom="info" icone={<Info aria-hidden="true" />}>
      <strong>Diferença de {moeda(Math.abs(Number(j.diferenca)))} justificada: {MOTIVO_DIFERENCA[j.motivo]?.rotulo.toLowerCase() ?? j.motivo}.</strong> {j.observacao}
      <div class="fraco" style={{ marginTop: '4px' }}>
        Produtos {moeda(j.total_itens)} · pagamento {moeda(j.valor_financeiro)}
        {restante > 0 ? ` · ${moeda(restante)} em aberto na mesma despesa` : ' · despesa mantida no valor do pagamento'}
        {j.em ? ` · ${dataHora(j.em)}` : ''}
      </div>
    </Aviso>
  );
}

function Confirmada({ c }: { c: CompraDetalhe }) {
  return (
    <div class="pilha">
      <Aviso tom="ok" icone={<CheckCircle2 aria-hidden="true" />}>
        <strong>Compra confirmada</strong>{c.confirmada_em ? ` em ${dataHora(c.confirmada_em)}` : ''}.{c.divergencia_aceita ? ` Diferença aceita: ${c.divergencia_aceita}.` : ''}
      </Aviso>
      <DiferencaRegistrada c={c} />
      <h3 class="secao-titulo">O que entrou</h3>
      <ListaEntradas c={c} />
      {c.despesa.despesa_id && <a class="btn btn--p" style={{ alignSelf: 'flex-start' }} href={`/admin/financeiro?aba=lancamentos&despesa=${c.despesa.despesa_id}`}>Ver a despesa no Financeiro</a>}
    </div>
  );
}

function Recibo({ c, r }: { c: CompraDetalhe; r: Confirmado }) {
  return (
    <div class="pilha" style={{ maxWidth: '720px' }}>
      <div class="estado" style={{ paddingBottom: '8px' }}>
        <span class="estado__icone" style={{ background: 'var(--ok-suave)', color: 'var(--ok)' }}><CheckCircle2 aria-hidden="true" /></span>
        <h3>{r.ja_estava_confirmada ? 'Esta compra já estava confirmada' : 'Compra confirmada'}</h3>
        <p>{plural(r.movimentos, 'entrada registrada', 'entradas registradas')} no estoque{r.despesa_id ? ' e a despesa ligada no Financeiro' : ''}.</p>
      </div>
      <DiferencaRegistrada c={c} />
      <ListaEntradas c={c} />
      {r.despesa_id && <a class="btn btn--p" style={{ alignSelf: 'flex-start' }} href={`/admin/financeiro?aba=lancamentos&despesa=${r.despesa_id}`}>Ver a despesa no Financeiro</a>}
    </div>
  );
}
