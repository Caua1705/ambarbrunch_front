// Configurações → Cardápio (0059, 09/12/2026): fotos da Eyemobile e produtos novos (rascunhos).
// Fotos: a cópia (WebP, no Storage do Âmbar) da foto que está na Eyemobile, lado a lado com a foto atual do site. Nada troca
// sozinho: a pessoa aprova uma, várias ou todas, ou mantém a atual (essa foto da Eyemobile não pede mais decisão; só uma
// foto NOVA lá volta a aparecer aqui).
// Rascunhos: produto do cardápio da loja sem item no catálogo (um por id da Eyemobile). Publicar cria o item numa categoria
// que já existe, com nome e descrição confirmados aqui, e grava o vínculo; nome igual a item existente é recusado (as
// sugestões mostram o item parecido para vincular em vez de duplicar). Descartar tira dos rascunhos (dá para restaurar).
import { useState } from 'preact/hooks';
import { Check, ImageOff } from 'lucide-preact';
import { estoque } from '../../lib/api/estoque';
import { ErroApi } from '../../lib/api/cliente';
import { invalidar } from '../../lib/consulta';
import { moeda } from '../../lib/formato';
import { Gaveta, avisar, avisarErro } from '../../ui/camadas';
import { Aviso, Botao, Campo, Situacao } from '../../ui/base';
import type { CardapioComercial, ItemCardapioComercial, RascunhoCardapio } from '../../lib/tipos/estoque';
import { fotoDoCatalogo } from '../estoque/fotos';

const LADO = 96;

/** A foto que o site mostra hoje: a do catálogo (aprovada/personalizada) ou a do build; senão, nenhuma. */
function fotoAtual(item: ItemCardapioComercial): string | null {
  return item.imagem ?? fotoDoCatalogo(item.chave)?.src ?? null;
}

function Miniatura({ src, alt, rotulo }: { src: string | null; alt: string; rotulo: string }) {
  return (
    <figure class="pilha pilha--p" style={{ margin: 0, alignItems: 'center', gap: '4px' }}>
      {src
        ? <img src={src} alt={alt} width={LADO} height={LADO} loading="lazy" style={{ objectFit: 'cover', borderRadius: '8px', background: 'var(--superficie-2, #eee)' }} />
        : <span class="fraco" style={{ width: `${LADO}px`, height: `${LADO}px`, display: 'grid', placeItems: 'center', borderRadius: '8px', border: '1px dashed currentColor' }}><ImageOff size={20} aria-hidden="true" /></span>}
      <figcaption class="fraco" style={{ fontSize: '12px' }}>{rotulo}</figcaption>
    </figure>
  );
}

const atualizar = () => invalidar('estoque/cardapio-comercial', 'estoque/vinculos-cardapio');

export function FotosEyemobile({ painel }: { painel: CardapioComercial }) {
  const novas = painel.itens.filter((i) => i.foto_eyemobile?.nova);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  if (!novas.length) return null;
  const selecionadas = novas.filter((i) => marcadas.has(i.chave)).map((i) => i.chave);

  async function decidir(acao: 'aprovar' | 'manter', chaves: string[]) {
    if (!chaves.length) return;
    setOcupado(true);
    try {
      const r = await estoque.decidirFotos(acao, chaves);
      avisar(acao === 'aprovar' ? `${r.feitas.length} foto(s) da Eyemobile no site. Aparece em até 1 minuto.` : `${r.feitas.length} foto(s) atual(is) mantida(s).`, 'ok');
      setMarcadas(new Set());
      atualizar();
    } catch (e) {
      avisarErro(e);
    } finally {
      setOcupado(false);
    }
  }

  const alternar = (chave: string) => setMarcadas((m) => { const n = new Set(m); if (n.has(chave)) n.delete(chave); else n.add(chave); return n; });

  return (
    <details class="pilha" open={novas.length <= 12}>
      <summary><strong>Fotos novas da Eyemobile</strong> <Situacao tom="atencao">{novas.length}</Situacao> <span class="fraco">— compare com a do site e escolha; nada troca sozinho</span></summary>
      <div class="linha" style={{ gap: '8px', flexWrap: 'wrap', margin: '8px 0' }}>
        <Botao tamanho="p" variante="primario" disabled={ocupado || !selecionadas.length} onClick={() => decidir('aprovar', selecionadas)}>Usar as da Eyemobile ({selecionadas.length})</Botao>
        <Botao tamanho="p" disabled={ocupado || !selecionadas.length} onClick={() => decidir('manter', selecionadas)}>Manter as atuais ({selecionadas.length})</Botao>
        <Botao tamanho="p" disabled={ocupado} onClick={() => setMarcadas(new Set(marcadas.size === novas.length ? [] : novas.map((i) => i.chave)))}>{marcadas.size === novas.length ? 'Desmarcar todas' : 'Marcar todas'}</Botao>
      </div>
      <ul class="lista" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
        {novas.map((i) => (
          <li key={i.chave} class="cartao" style={{ padding: '10px' }}>
            <label class="linha" style={{ gap: '8px', alignItems: 'flex-start' }}>
              <input type="checkbox" checked={marcadas.has(i.chave)} onChange={() => alternar(i.chave)} aria-label={`Selecionar ${i.nome}`} />
              <span class="pilha pilha--p"><strong>{i.nome}</strong><span class="fraco">{i.categoria}{i.vinculo?.nome_eyemobile ? ` · ${i.vinculo.nome_eyemobile}` : ''}</span></span>
            </label>
            <div class="linha" style={{ gap: '12px', justifyContent: 'center', margin: '8px 0' }}>
              <Miniatura src={fotoAtual(i)} alt={`${i.nome} — foto atual do site`} rotulo={i.imagem_fonte === 'personalizada' ? 'No site (personalizada)' : 'No site hoje'} />
              <a href={i.foto_eyemobile!.ampliada} target="_blank" rel="noopener noreferrer"><Miniatura src={i.foto_eyemobile!.miniatura} alt={`${i.nome} — foto da Eyemobile`} rotulo="Eyemobile" /></a>
            </div>
            <div class="linha" style={{ gap: '6px', justifyContent: 'center' }}>
              <Botao tamanho="p" variante="primario" icone={<Check aria-hidden="true" />} disabled={ocupado} onClick={() => decidir('aprovar', [i.chave])}>Usar esta</Botao>
              <Botao tamanho="p" disabled={ocupado} onClick={() => decidir('manter', [i.chave])}>Manter a atual</Botao>
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Na gaveta do item: trocar para a foto da Eyemobile depois (quando já decidida antes) ou ver qual está em uso. */
export function FotoEyemobileDoItem({ item, aoMudar }: { item: ItemCardapioComercial; aoMudar: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const f = item.foto_eyemobile;
  if (!f) return null;
  async function usar() {
    setOcupado(true);
    try {
      await estoque.decidirFotos('aprovar', [item.chave]);
      avisar('Foto da Eyemobile no site. Aparece em até 1 minuto.', 'ok');
      atualizar();
      aoMudar();
    } catch (e) {
      avisarErro(e);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section class="pilha pilha--p" aria-label="Foto da Eyemobile">
      <h3 class="secao-titulo">Foto</h3>
      <div class="linha" style={{ gap: '12px' }}>
        <Miniatura src={fotoAtual(item)} alt={`${item.nome} — foto atual`} rotulo="No site hoje" />
        <Miniatura src={f.miniatura} alt={`${item.nome} — Eyemobile`} rotulo="Eyemobile" />
      </div>
      {f.em_uso
        ? <p class="fraco">O site usa a foto da Eyemobile. Para voltar à foto do site, apague o endereço em “Foto” e salve.</p>
        : <div><Botao tamanho="p" disabled={ocupado} onClick={usar}>Usar a foto da Eyemobile</Botao></div>}
    </section>
  );
}

export function Rascunhos({ painel }: { painel: CardapioComercial }) {
  const [aberto, setAberto] = useState<RascunhoCardapio | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const rascunhos = painel.rascunhos ?? [];
  const descartados = painel.descartados ?? [];
  if (!rascunhos.length && !descartados.length) return null;

  async function descartar(id: string, sim: boolean) {
    setOcupado(true);
    try {
      await estoque.descartarRascunho(id, sim);
      avisar(sim ? 'Rascunho descartado: não vai para o site.' : 'Rascunho restaurado.', 'ok');
      atualizar();
    } catch (e) {
      avisarErro(e);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      {rascunhos.length > 0 && (
        <details class="pilha" open>
          <summary><strong>Produtos novos na Eyemobile</strong> <Situacao tom="info">{rascunhos.length} rascunho(s)</Situacao> <span class="fraco">— ainda fora do site</span></summary>
          <ul class="lista" style={{ marginTop: '8px' }}>
            {rascunhos.map((r) => (
              <li key={r.eye_product_id} class="linha" style={{ gap: '12px', padding: '6px 0', alignItems: 'center' }}>
                {r.foto ? <img src={r.foto.miniatura} alt="" width={48} height={48} style={{ borderRadius: '6px', objectFit: 'cover' }} /> : <span style={{ width: '48px' }} />}
                <span class="pilha pilha--p" style={{ flex: 1 }}>
                  <strong>{r.nome}</strong>
                  <span class="fraco">{r.grupo ?? 'sem grupo'} · {r.preco !== null ? moeda(r.preco) : 'sem preço'}{!r.disponivel ? ' · indisponível na loja' : ''}{r.sugestoes.length ? ` · parece “${r.sugestoes[0].nome}”` : ''}</span>
                </span>
                <Botao tamanho="p" variante="primario" disabled={ocupado} onClick={() => setAberto(r)}>Revisar</Botao>
                <Botao tamanho="p" disabled={ocupado} onClick={() => descartar(r.eye_product_id, true)}>Descartar</Botao>
              </li>
            ))}
          </ul>
        </details>
      )}
      {descartados.length > 0 && (
        <details>
          <summary class="fraco">Descartados ({descartados.length})</summary>
          <ul class="lista">
            {descartados.map((d) => (
              <li key={d.eye_product_id} class="linha linha--entre" style={{ padding: '4px 0' }}>
                <span>{d.nome}</span>
                <Botao tamanho="p" disabled={ocupado} onClick={() => descartar(d.eye_product_id, false)}>Restaurar</Botao>
              </li>
            ))}
          </ul>
        </details>
      )}
      <PublicarRascunho rascunho={aberto} categorias={painel.categorias ?? []} aoFechar={() => setAberto(null)} />
    </>
  );
}

function PublicarRascunho({ rascunho, categorias, aoFechar }: { rascunho: RascunhoCardapio | null; categorias: NonNullable<CardapioComercial['categorias']>; aoFechar: () => void }) {
  const [forma, setForma] = useState<{ nome: string; descricao: string; categoria: string; usar_foto: boolean } | null>(null);
  const [atual, setAtual] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  if (rascunho && atual !== rascunho.eye_product_id) {
    setAtual(rascunho.eye_product_id);
    setForma({ nome: rascunho.nome, descricao: '', categoria: rascunho.categoria_sugerida ?? '', usar_foto: !!rascunho.foto });
  }
  if (!rascunho && atual !== null) setAtual(null);

  async function executar(fn: () => Promise<unknown>, ok: string) {
    setOcupado(true);
    try {
      await fn();
      avisar(ok, 'ok');
      atualizar();
      aoFechar();
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'nome_ja_no_catalogo') avisar('Já existe um item com esse nome no cardápio: vincule a ele em vez de criar outro.', 'erro');
      else avisarErro(e);
    } finally {
      setOcupado(false);
    }
  }

  const r = rascunho;
  return (
    <Gaveta aberta={!!r && !!forma} aoFechar={aoFechar} titulo={r ? `Novo: ${r.nome}` : ''} subtitulo={r ? `Eyemobile id ${r.eye_product_id}${r.preco !== null ? ` · ${moeda(r.preco)} na loja` : ''}` : ''}
      rodape={<div class="linha linha--fim"><Botao onClick={aoFechar}>Cancelar</Botao>
        <Botao variante="primario" carregando={ocupado} disabled={!forma?.categoria || !forma?.nome.trim()}
          onClick={() => r && forma && executar(() => estoque.publicarRascunho(r.eye_product_id, { categoria: forma.categoria, nome: forma.nome.trim(), descricao: forma.descricao.trim() || null, usar_foto: forma.usar_foto }), 'Produto publicado no cardápio do site.')}>
          Publicar no site
        </Botao></div>}>
      {r && forma && (
        <div class="pilha">
          {r.identidade_suspensa && <Aviso tom="atencao">Este id da Eyemobile mudou de produto: revise antes de publicar.</Aviso>}
          {r.sugestoes.length > 0 && (
            <Aviso tom="info">
              Parece já estar no cardápio. Se for o mesmo produto, vincule em vez de criar outro:
              <span class="linha" style={{ gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                {r.sugestoes.map((s) => (
                  <Botao key={s.catalogo_item_id} tamanho="p" disabled={ocupado}
                    onClick={() => executar(() => estoque.vincularCatalogo(r.eye_product_id, s.catalogo_item_id), `Vinculado a “${s.nome}”.`)}>
                    Vincular a “{s.nome}” ({s.categoria})
                  </Botao>
                ))}
              </span>
            </Aviso>
          )}
          {r.foto && (
            <label class="linha" style={{ gap: '8px' }}>
              <input type="checkbox" checked={forma.usar_foto} onChange={(e) => setForma({ ...forma, usar_foto: e.currentTarget.checked })} />
              <img src={r.foto.miniatura} alt="" width={64} height={64} style={{ borderRadius: '6px' }} /> Usar a foto da Eyemobile
            </label>
          )}
          <Campo rotulo="Nome no cardápio" ajuda="O nome comercial do site (o da Eyemobile só preenche o começo).">{(id, d) => <input id={id} class="entrada" aria-describedby={d} value={forma.nome} maxLength={80} onInput={(e) => setForma({ ...forma, nome: e.currentTarget.value })} />}</Campo>
          <Campo rotulo="Descrição" opcional ajuda={r.descricao_eyemobile ? `Na Eyemobile: “${r.descricao_eyemobile}” (não é copiada sozinha).` : undefined}>{(id, d) => <textarea id={id} class="entrada" aria-describedby={d} rows={3} value={forma.descricao} maxLength={400} onInput={(e) => setForma({ ...forma, descricao: e.currentTarget.value })} />}</Campo>
          <Campo rotulo="Categoria" ajuda="Só as que já existem no site.">
            {(id, d) => (
              <select id={id} class="entrada" aria-describedby={d} value={forma.categoria} onChange={(e) => setForma({ ...forma, categoria: e.currentTarget.value })}>
                <option value="">Escolha…</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.tipo === 'adicional' ? ' (adicional)' : ''}</option>)}
              </select>
            )}
          </Campo>
          <p class="fraco">Ao publicar: entra visível no site com o preço da Eyemobile (que segue sincronizando a cada 5 min) e o vínculo fica gravado.</p>
        </div>
      )}
    </Gaveta>
  );
}
