// Configurações → Cardápio (0057): UMA tabela do catálogo comercial — o que o site mostra. Reaproveita o que existe: o
// catálogo (atendimento_cardapio_itens), o vínculo explícito com o produto da Eyemobile (o mesmo das Fichas) e a
// sincronização do cardápio da loja. Preço presencial vem da Eyemobile (aqui não se edita); disponibilidade também.
// Edita: nome comercial, descrição, foto, nome da categoria, ordem, visibilidade e o vínculo. Divergências ficam
// discretas na linha (sem painel de gráficos). "Sincronizar agora" só funciona com a sincronização ligada no servidor.
// 0059 (09/12/2026): fotos da Eyemobile para comparar/aprovar e produtos novos como rascunhos (FotosERascunhos.tsx).
import { useMemo, useState } from 'preact/hooks';
import { RefreshCw, Search, FileText, ChevronRight } from 'lucide-preact';
import { useConsulta, invalidar } from '../../lib/consulta';
import { estoque } from '../../lib/api/estoque';
import { ErroApi } from '../../lib/api/cliente';
import { dataHora, moeda } from '../../lib/formato';
import { Gaveta, avisar, avisarErro } from '../../ui/camadas';
import { Botao, Cartao, Campo, Situacao, Aviso, type Tom } from '../../ui/base';
import { Dados, EsqueletoTabela } from '../../ui/estados';
import { Tabela } from '../../ui/tabela';
import type { CardapioComercial as Painel, ItemCardapioComercial, SituacaoCardapio, VinculosCardapio } from '../../lib/tipos/estoque';
import { FotoEyemobileDoItem, FotosEyemobile, Rascunhos } from './FotosERascunhos';

const ROTULO: Record<SituacaoCardapio, [string, Tom]> = {
  sem_vinculo: ['Sem vínculo', 'neutro'],
  identidade_suspensa: ['Revisar produto', 'perigo'],
  identidade_nao_validada: ['Produto não validado', 'atencao'],
  nao_lido_no_cardapio: ['Ainda não lido', 'neutro'],
  fora_do_cardapio_da_loja: ['Fora do cardápio da loja', 'atencao'],
  indisponivel_na_loja: ['Indisponível na loja', 'atencao'],
  preco_diferente: ['Preço aguardando sincronização', 'atencao'],
};

const reais = (centavos: number) => moeda(centavos / 100);

export function CardapioComercial({ abrirPdf }: { abrirPdf?: () => void }) {
  const [busca, setBusca] = useState('');
  const [editar, setEditar] = useState<ItemCardapioComercial | null>(null);
  const [sincronizando, setSincronizando] = useState(false);
  const termo = busca.trim();
  const consulta = useConsulta(`estoque/cardapio-comercial:${termo}`, () => estoque.cardapioComercial(termo));

  async function sincronizar() {
    setSincronizando(true);
    try {
      const r = await estoque.sincronizarCardapio();
      avisar(r.ok ? `Cardápio lido: ${r.lidos} produtos, ${r.precos_atualizados} preço(s) atualizado(s). O site mostra em até 1 minuto.` : 'A leitura da Eyemobile falhou; o cardápio anterior continua valendo.', r.ok ? 'ok' : 'erro');
      invalidar('estoque/cardapio-comercial');
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'sincronizacao_desligada') avisar('A sincronização do cardápio está desligada no servidor.', 'erro');
      // 09/12/2026: uma leitura por vez — a automática (a cada 5 min) ou outro clique está lendo agora.
      else if (e instanceof ErroApi && e.codigo === 'sincronizacao_em_andamento') avisar('Uma leitura do cardápio já está em andamento. Aguarde alguns segundos.', 'info');
      else avisarErro(e);
    } finally {
      setSincronizando(false);
    }
  }

  return (
    <>
      <Cartao titulo="Cardápio" justo>
        <div class="pilha">
          <div class="linha" style={{ gap: '6px', flexWrap: 'nowrap' }}>
            <Search size={14} aria-hidden="true" />
            <input class="entrada" type="search" placeholder="Buscar produto, categoria ou descrição" value={busca} maxLength={80} onInput={(e) => setBusca(e.currentTarget.value)} aria-label="Buscar no cardápio" />
          </div>
          <Dados consulta={consulta} recurso="O cardápio" esqueleto={<EsqueletoTabela linhas={8} />}>
            {(p: Painel) => (
              <>
                <div class="linha linha--entre" style={{ flexWrap: 'wrap', gap: '8px' }}>
                  <p class="fraco">
                    {p.visiveis} de {p.total} itens no site · última sincronização com a Eyemobile:{' '}
                    {p.sincronizacao.ultima_ok_em ? dataHora(p.sincronizacao.ultima_ok_em) : 'nenhuma'}
                    {p.sincronizacao.ultima_status === 'erro' && <> · <Situacao tom="perigo">a última tentativa falhou</Situacao></>}
                  </p>
                  <Botao tamanho="p" icone={<RefreshCw aria-hidden="true" />} carregando={sincronizando} disabled={!p.sincronizacao.ativa} onClick={sincronizar}
                    title={p.sincronizacao.ativa ? 'Lê o cardápio da loja agora (só leitura na Eyemobile)' : 'Sincronização desligada no servidor'}>
                    Sincronizar agora
                  </Botao>
                </div>
                {!p.sincronizacao.ativa && (
                  <Aviso tom="info">Sincronização com a Eyemobile ainda desligada: preços e disponibilidade ficam como estão até ela ser ligada.</Aviso>
                )}
                {/* 0059: fotos da Eyemobile para aprovar e produtos novos (rascunhos) */}
                <FotosEyemobile painel={p} />
                <Rascunhos painel={p} />
                <Tabela<ItemCardapioComercial>
                  rotulo="Itens do cardápio"
                  linhas={p.itens}
                  chave={(l) => l.chave}
                  aoAbrir={setEditar}
                  apagada={(l) => !l.visivel}
                  porPagina={100}
                  vazio={<p class="fraco">Nada encontrado.</p>}
                  colunas={[
                    { id: 'produto', titulo: 'Produto', ordenar: (l) => l.nome, celula: (l) => (
                      <span class="pilha pilha--p"><span class="principal-celula">{l.nome}</span><span class="fraco">{l.categoria}{l.tipo === 'adicional' ? ' · adicional' : ''}</span></span>
                    ) },
                    { id: 'preco', titulo: 'Preço', numero: true, ordenar: (l) => l.preco_centavos, celula: (l) => (
                      <span title={l.preco_fonte === 'eyemobile' ? `Da Eyemobile${l.preco_sincronizado_em ? ` · ${dataHora(l.preco_sincronizado_em)}` : ''}` : 'Do catálogo (sem sincronização)'}>
                        {l.tipo === 'adicional' ? '+ ' : ''}{reais(l.preco_centavos)}
                      </span>
                    ) },
                    { id: 'loja', titulo: 'Na loja', prioridade: 'media', celula: (l) => (
                      !l.vinculo || l.vinculo.disponivel === null ? <span class="fraco">—</span>
                        : l.vinculo.disponivel ? <Situacao tom="ok">Disponível</Situacao> : <Situacao tom="atencao">Indisponível</Situacao>
                    ) },
                    { id: 'site', titulo: 'No site', prioridade: 'media', ordenar: (l) => (l.visivel ? 1 : 0), celula: (l) => (l.visivel ? 'Visível' : <span class="fraco">Oculto</span>) },
                    { id: 'vinculo', titulo: 'Eyemobile', prioridade: 'baixa', celula: (l) => (
                      l.vinculo ? <span class="fraco">{l.vinculo.nome_eyemobile ?? l.vinculo.eye_product_id}</span> : <span class="fraco">—</span>
                    ) },
                    { id: 'situacao', titulo: 'Situação', prioridade: 'baixa', celula: (l) => (
                      <span class="linha" style={{ gap: '4px', flexWrap: 'wrap' }}>
                        {l.situacao.filter((s) => s !== 'sem_vinculo').map((s) => <Situacao key={s} tom={ROTULO[s][1]}>{ROTULO[s][0]}</Situacao>)}
                        {l.situacao.includes('sem_vinculo') && <span class="fraco">Sem vínculo</span>}
                      </span>
                    ) },
                  ]}
                />
              </>
            )}
          </Dados>
          {abrirPdf && (
            <ul class="lista">
              <li>
                <button type="button" class="lista__item" onClick={abrirPdf}>
                  <span class="lista__icone"><FileText aria-hidden="true" /></span>
                  <span class="lista__texto"><strong>Cardápio (PDF)</strong><span>O PDF enviado aos clientes; trocar sem deploy, a versão anterior fica guardada</span></span>
                  <span class="lista__fim"><ChevronRight aria-hidden="true" /></span>
                </button>
              </li>
            </ul>
          )}
        </div>
      </Cartao>
      <EditarItem item={editar} aoFechar={() => setEditar(null)} />
    </>
  );
}

function EditarItem({ item, aoFechar }: { item: ItemCardapioComercial | null; aoFechar: () => void }) {
  const [forma, setForma] = useState<{ nome: string; descricao: string; imagem: string; categoria: string; ordem: string; visivel: boolean } | null>(null);
  const [chaveAtual, setChaveAtual] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [produto, setProduto] = useState('');
  const vinculos = useConsulta(item ? 'estoque/vinculos-cardapio' : null, () => estoque.vinculosCardapio());
  if (item && chaveAtual !== item.chave) {
    setChaveAtual(item.chave);
    setForma({ nome: item.nome, descricao: item.descricao ?? '', imagem: item.imagem ?? '', categoria: item.categoria, ordem: String(item.ordem), visivel: item.visivel });
    setProduto('');
  }
  if (!item && chaveAtual !== null) setChaveAtual(null);
  const livres = useMemo(() => (vinculos.dados?.produtos ?? []).filter((p: VinculosCardapio['produtos'][number]) => !p.catalogo_item_id), [vinculos.dados]);

  async function salvar() {
    if (!item || !forma) return;
    const mudancas: Record<string, unknown> = {};
    if (forma.nome.trim() !== item.nome) mudancas.nome = forma.nome.trim();
    if ((forma.descricao.trim() || null) !== item.descricao) mudancas.descricao = forma.descricao.trim() || null;
    if ((forma.imagem.trim() || null) !== item.imagem) mudancas.imagem = forma.imagem.trim() || null;
    if (forma.categoria.trim() !== item.categoria) mudancas.categoria = forma.categoria.trim();
    if (Number(forma.ordem) !== item.ordem) mudancas.ordem = Number(forma.ordem);
    if (forma.visivel !== item.visivel) mudancas.visivel = forma.visivel;
    setOcupado(true);
    try {
      if (Object.keys(mudancas).length) await estoque.editarCardapio(item.chave, mudancas);
      if (produto) await estoque.vincularCatalogo(produto, item.chave);
      avisar('Cardápio atualizado.', 'ok');
      invalidar('estoque/cardapio-comercial', 'estoque/vinculos-cardapio');
      aoFechar();
    } catch (e) {
      avisarErro(e);
    } finally {
      setOcupado(false);
    }
  }

  async function acao(fn: () => Promise<unknown>, ok: string) {
    setOcupado(true);
    try {
      await fn();
      avisar(ok, 'ok');
      invalidar('estoque/cardapio-comercial', 'estoque/vinculos-cardapio');
      aoFechar();
    } catch (e) {
      avisarErro(e);
    } finally {
      setOcupado(false);
    }
  }

  const v = item?.vinculo ?? null;
  return (
    <Gaveta aberta={!!item && !!forma} aoFechar={aoFechar} titulo={item?.nome ?? ''} subtitulo={item ? `${item.categoria} · ${reais(item.preco_centavos)}${item.preco_fonte === 'eyemobile' ? ' (preço da Eyemobile)' : ''}` : ''}
      rodape={<div class="linha linha--fim"><Botao onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={ocupado} onClick={salvar}>Salvar</Botao></div>}>
      {item && forma && (
        <div class="pilha">
          <Campo rotulo="Nome no cardápio">{(id) => <input id={id} class="entrada" value={forma.nome} maxLength={80} onInput={(e) => setForma({ ...forma, nome: e.currentTarget.value })} />}</Campo>
          <Campo rotulo="Descrição" opcional>{(id) => <textarea id={id} class="entrada" rows={3} value={forma.descricao} maxLength={400} onInput={(e) => setForma({ ...forma, descricao: e.currentTarget.value })} />}</Campo>
          <Campo rotulo="Foto" opcional ajuda="Endereço público (https) de uma foto própria. Vazio = a foto do site.">{(id, d) => <input id={id} class="entrada" aria-describedby={d} value={forma.imagem} maxLength={300} onInput={(e) => setForma({ ...forma, imagem: e.currentTarget.value })} />}</Campo>
          <FotoEyemobileDoItem item={item} aoMudar={aoFechar} />
          <div class="linha" style={{ gap: '12px' }}>
            <Campo rotulo="Categoria" ajuda="Renomeia a categoria inteira.">{(id, d) => <input id={id} class="entrada" aria-describedby={d} value={forma.categoria} maxLength={60} onInput={(e) => setForma({ ...forma, categoria: e.currentTarget.value })} />}</Campo>
            <Campo rotulo="Ordem">{(id) => <input id={id} class="entrada" type="number" min={1} max={10000} value={forma.ordem} onInput={(e) => setForma({ ...forma, ordem: e.currentTarget.value })} />}</Campo>
          </div>
          <label class="linha" style={{ gap: '8px' }}>
            <input type="checkbox" checked={forma.visivel} onChange={(e) => setForma({ ...forma, visivel: e.currentTarget.checked })} />
            Visível no site (oculto não apaga nada)
          </label>
          <section class="pilha pilha--p" aria-label="Produto da Eyemobile">
            <h3 class="secao-titulo">Produto da Eyemobile</h3>
            {v ? (
              <>
                <p>
                  {v.nome_eyemobile ?? v.eye_product_id} <span class="fraco">· id {v.eye_product_id}{v.preco_loja ? ` · ${moeda(v.preco_loja)} na loja` : ''}</span>
                </p>
                {v.identidade.suspensa_em && (
                  <Aviso tom="atencao">
                    Este id agora aparece como “{v.identidade.nome_detectado ?? '?'}” (era “{v.identidade.nome}”). Preço e ranking pararam até a revisão.
                    Se continua sendo o mesmo produto, confirme; se é outro sabor, o certo é cadastro novo na Eyemobile e desfazer o vínculo.
                  </Aviso>
                )}
                <div class="linha" style={{ gap: '8px' }}>
                  {v.identidade.suspensa_em && <Botao tamanho="p" disabled={ocupado} onClick={() => acao(() => estoque.validarIdentidade(v.eye_product_id), 'Produto confirmado.')}>É o mesmo produto</Botao>}
                  <Botao tamanho="p" variante="perigo" disabled={ocupado} onClick={() => acao(() => estoque.vincularCatalogo(v.eye_product_id, null), 'Vínculo desfeito.')}>Desfazer vínculo</Botao>
                </div>
              </>
            ) : (
              <Campo rotulo="Vincular a" opcional ajuda="Só produtos ainda sem item no cardápio. Nome parecido nunca vincula sozinho.">
                {(id, d) => (
                  <select id={id} class="entrada" aria-describedby={d} value={produto} onChange={(e) => setProduto(e.currentTarget.value)}>
                    <option value="">Sem vínculo</option>
                    {livres.map((p) => <option key={p.eye_product_id} value={p.eye_product_id}>{p.produto}{p.grupo ? ` (${p.grupo})` : ''}</option>)}
                  </select>
                )}
              </Campo>
            )}
          </section>
        </div>
      )}
    </Gaveta>
  );
}
