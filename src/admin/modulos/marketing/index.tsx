// Marketing em quatro abas: Visão Geral, Clientes, Públicos e Campanhas. Um Marketing só (07/12/2026): a base é ÚNICA,
// sem escolher Âmbar ou Roll antes — marca é coluna e filtro opcional ("Todas as marcas" é o padrão). Tudo vem do backend
// (app/modulos/marketing): números reais, sem estimativa. "% da base que já comprou" é isso — não é conversão de campanha.
// Interesse (delivery, reservas, eventos, atendimento geral) é outra dimensão: não é classificação nem resultado; os
// resultados (pedido pago, reserva confirmada, evento fechado) aparecem cada um com o seu número, nunca somados.
// Sem `marketing.ver_contato` o backend já manda telefone mascarado e nome abreviado; a ficha nem abre. Compra não é
// consentimento: o arquivo para a Meta é sempre de UMA marca (a do anúncio) e só leva quem autorizou anúncios nela.
// Nada aqui dispara mensagem ou fala com a Meta. A aba vive na URL (?aba=visao|clientes|publicos|campanhas).
import { useEffect, useState } from 'preact/hooks';
import { Download, Megaphone, Search, ShoppingBag, Users, UserCheck, Repeat, ShieldCheck, MessageCircle } from 'lucide-preact';
import type { ContextoPainel, Usuario } from '../../lib/sessao';
import { pode } from '../../lib/permissoes';
import { useConsulta, invalidar } from '../../lib/consulta';
import { marketing, baixarPublicoMeta, type FiltroClientes } from '../../lib/api/marketing';
import { moeda, inteiro, plural, dataCurta, dataHora, decimal, hojeISO, somarDias, pct } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { Raiz, Gaveta, useConfirmacao, avisar, avisarErro } from '../../ui/camadas';
import { Abas, Botao, Cartao, Indicador, Segmentado, Situacao, Aviso, Campo } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { Tabela, type Coluna } from '../../ui/tabela';
import { Ranking } from '../../ui/graficos';
import type {
  CampanhaEntrada, CampanhaMarketing, CanalCampanha, CanalCompra, Classificacao, ContatoMarketing, FaturamentoMarketing, FiltroInteresse,
  FiltrosPublico, Interesse, Marca, OrdemClientes, OrigemContato, PublicoMarketing, StatusCampanha, TipoObjetivo,
} from '../../lib/tipos/marketing';

type Aba = 'visao' | 'clientes' | 'publicos' | 'campanhas';
const ABAS: Aba[] = ['visao', 'clientes', 'publicos', 'campanhas'];
export const MARCAS: { valor: Marca; rotulo: string }[] = [{ valor: 'ambar', rotulo: 'Âmbar' }, { valor: 'roll', rotulo: 'Roll' }];
const NOME_MARCA: Record<Marca, string> = { ambar: 'Âmbar', roll: 'Roll' };
const nomeMarcas = (m: Marca[] | Marca | null) => (m === null ? 'Todas' : Array.isArray(m) ? m.map((x) => NOME_MARCA[x]).join(' · ') || '—' : NOME_MARCA[m]);
export const ORIGEM: Record<OrigemContato, string> = {
  cadastro: 'Cadastro do Âmbar', historico_giardini: 'Histórico Giardini', reserva: 'Reserva', eyemobile: 'Venda no salão (Eyemobile)',
  rapidex: 'Rapidex', whatsapp_antigo_roll: 'WhatsApp antigo da Roll', whatsapp: 'WhatsApp do Atendimento', evento: 'Pedido de evento',
};
export const INTERESSE: Record<Interesse, string> = { delivery: 'Delivery', reservas: 'Reservas', eventos: 'Eventos', atendimento_geral: 'Atendimento geral' };
const CANAL_COMPRA: Record<CanalCompra, string> = { presencial: 'Presencial', delivery: 'Delivery', retirada: 'Retirada' };
const CLASSE: Record<Classificacao, string> = { cliente: 'Cliente', cliente_comprador: 'Cliente Comprador' };
const CANAL: Record<CanalCampanha, string> = { whatsapp: 'WhatsApp', meta_ads: 'Meta Ads', instagram: 'Instagram', google_ads: 'Google Ads', email: 'E-mail', presencial: 'Presencial', outro: 'Outro' };
const OBJETIVO: Record<TipoObjetivo, string> = { vendas_delivery: 'Vendas no delivery', reservas: 'Reservas', eventos: 'Eventos', remarketing: 'Remarketing', reconhecimento: 'Reconhecimento de marca', outro: 'Outro' };
const STATUS: Record<StatusCampanha, { rotulo: string; tom: 'neutro' | 'info' | 'ok' | 'apagado' | 'atencao' }> = {
  rascunho: { rotulo: 'Rascunho', tom: 'neutro' }, planejada: { rotulo: 'Planejada', tom: 'info' }, ativa: { rotulo: 'Ativa', tom: 'ok' },
  encerrada: { rotulo: 'Encerrada', tom: 'apagado' }, cancelada: { rotulo: 'Cancelada', tom: 'atencao' },
};

/** Filtro de marca da aba (não é seletor global): "" = todas as marcas. */
function FiltroMarca({ valor, aoMudar, rotulo = 'Marca', id }: { valor: Marca | ''; aoMudar: (m: Marca | '') => void; rotulo?: string; id?: string }) {
  return (
    <select id={id} class="selecao" aria-label={id ? undefined : rotulo} value={valor} onChange={(e) => aoMudar(e.currentTarget.value as Marca | '')}>
      <option value="">Todas as marcas</option>
      {MARCAS.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}
    </select>
  );
}

export interface PermissoesMarketing { verContato: boolean; exportar: boolean; campanhas: boolean }
export function permissoesMarketing(u: Usuario): PermissoesMarketing {
  const lista = Array.isArray(u.permissoes) ? u.permissoes : null;
  const tem = (p: string, reserva: boolean) => (lista ? lista.includes(p) : reserva);
  return {
    verContato: tem('marketing.ver_contato', pode(u.papel, 'marketing.ver_contato')),
    exportar: tem('marketing.exportar', pode(u.papel, 'marketing.exportar')),
    campanhas: tem('marketing.campanhas', pode(u.papel, 'marketing.campanhas')),
  };
}

export default function Marketing({ contexto }: { contexto: ContextoPainel }) {
  const perm = permissoesMarketing(contexto.usuario);
  const [aba, setAba] = useState<Aba | null>(null);
  useEffect(() => {
    const a = lerParam('aba') as Aba | null;
    setAba(a && ABAS.includes(a) ? a : 'visao');
  }, []);
  // `marca` saiu da URL: links antigos com ?marca= abrem a visão consolidada.
  useEffect(() => { if (aba) gravarParams({ aba: aba === 'visao' ? null : aba, marca: null }); }, [aba]);
  if (!aba) return <Esqueleto linhas={6} altura={28} />;
  return (
    <Raiz>
      <Abas<Aba> atual={aba} aoMudar={setAba} abas={[{ id: 'visao', rotulo: 'Visão Geral' }, { id: 'clientes', rotulo: 'Clientes' }, { id: 'publicos', rotulo: 'Públicos' }, { id: 'campanhas', rotulo: 'Campanhas' }]} />
      {aba === 'visao' && <VisaoGeral />}
      {aba === 'clientes' && <Clientes perm={perm} />}
      {aba === 'publicos' && <Publicos perm={perm} />}
      {aba === 'campanhas' && <Campanhas perm={perm} />}
    </Raiz>
  );
}

// ---- Visão Geral ---------------------------------------------------------------------------------------------------

type Periodo = '7' | '30' | '90';
const CANAL_FAT: { chave: 'salao' | 'delivery' | 'retirada'; rotulo: string }[] = [
  { chave: 'salao', rotulo: 'Presencial' }, { chave: 'delivery', rotulo: 'Delivery' }, { chave: 'retirada', rotulo: 'Retirada' },
];

/** Faturamento por origem pela mesma apuração do Financeiro. Fonte sem sincronização: "—" e o motivo, nunca R$ 0,00. */
function FaturamentoPorOrigem({ f }: { f: FaturamentoMarketing }) {
  if (!f.disponivel || !f.totais) return <Vazio compacto titulo="Faturamento indisponível para esta unidade" />;
  const presencialFora = f.totais.presencial ? f.totais.presencial.faturamento === null : false;
  const deliveryFora = f.totais.delivery ? f.totais.delivery.faturamento === null : false;
  return (
    <>
      <ul class="lista" aria-label="Faturamento por origem">
        <li class="lista__item"><span class="lista__texto"><strong>Total{f.completo ? '' : ' (parcial)'}</strong><span>{plural(f.totais.vendas, 'venda', 'vendas')}{f.totais.ticket_medio ? ` · ticket ${moeda(f.totais.ticket_medio)}` : ''}</span></span><span class="lista__fim num">{moeda(f.totais.faturamento)}</span></li>
        {CANAL_FAT.map(({ chave, rotulo }) => {
          const c = f.canais?.[chave];
          const fora = chave === 'salao' ? presencialFora : deliveryFora;
          const ok = c && !fora;
          return (
            <li key={chave} class="lista__item"><span class="lista__texto"><strong>{rotulo}</strong>
              <span>{ok ? `${plural(c.vendas, 'venda', 'vendas')}${c.ticket_medio ? ` · ticket ${moeda(c.ticket_medio)}` : ''}` : 'sem dado sincronizado'}</span></span>
              <span class="lista__fim num">{ok ? moeda(c.faturamento) : '—'}</span></li>
          );
        })}
      </ul>
      <p class="fraco" data-situacao-fontes>{(f.fontes ?? []).map((x) => `${x.nome}: ${x.texto}`).join(' · ') || 'Nenhuma fonte de vendas configurada'}</p>
      {f.identificacao && f.identificacao.pct_identificado !== null && (
        <p class="fraco" title={f.identificacao.definicao}>
          <strong class="num">{pct(f.identificacao.pct_identificado)}</strong> do faturamento com cliente identificado ({moeda(f.identificacao.identificado)} de {moeda(f.identificacao.faturamento)})
          {(['presencial', 'delivery'] as const).map((g) => {
            const x = f.identificacao?.por_grupo[g];
            return x && x.pct_identificado !== null ? <span key={g}> · {g === 'presencial' ? 'Presencial' : 'Delivery'} {pct(x.pct_identificado)}</span> : null;
          })}
        </p>
      )}
    </>
  );
}

function VisaoGeral() {
  const [marca, setMarca] = useState<Marca | ''>('');
  const [periodo, setPeriodo] = useState<Periodo>('30');
  const ate = hojeISO();
  const de = somarDias(ate, -(Number(periodo) - 1));
  const consulta = useConsulta(`marketing/visao-geral:${marca}:${de}:${ate}`, () => marketing.visaoGeral(marca || null, de, ate));
  const origem = useConsulta(marca !== 'roll' ? `marketing/reservas-origem:${de}:${ate}` : null, () => marketing.reservasOrigem(de, ate));
  const pedidos = useConsulta(marca !== 'ambar' ? `marketing/pedidos-origem:${de}:${ate}` : null, () => marketing.pedidosOrigem(de, ate));
  return (
    <>
      <div class="filtros">
        <FiltroMarca valor={marca} aoMudar={setMarca} />
        <Segmentado<Periodo> rotulo="Período" valor={periodo} aoMudar={setPeriodo} opcoes={[{ valor: '7', rotulo: '7 dias' }, { valor: '30', rotulo: '30 dias' }, { valor: '90', rotulo: '90 dias' }]} />
      </div>
      <Dados consulta={consulta} recurso="A visão geral do Marketing" esqueleto={<Esqueleto linhas={6} altura={28} />}>
        {(v) => (
          <>
            <section class="indicadores" aria-label="Base de clientes">
              <Indicador rotulo="Contatos" medio icone={<Users aria-hidden="true" />} valor={inteiro(v.contatos)} rodape={`${plural(v.novos_no_periodo, 'novo no período', 'novos no período')} · ${plural(v.com_conflito, 'com conflito', 'com conflito')}`} />
              <Indicador rotulo="Clientes Compradores" medio icone={<UserCheck aria-hidden="true" />} valor={inteiro(v.compradores)}
                rodape={<>{v.pct_compradores !== null ? `${decimal(v.pct_compradores)}% da base já comprou` : 'Base vazia'} · {inteiro(v.nao_compradores)} ainda não</>} />
              <Indicador rotulo="Conversaram sem comprar" medio icone={<MessageCircle aria-hidden="true" />} valor={inteiro(v.conversaram_sem_comprar)} rodape="WhatsApp do Atendimento ou do Rapidex" />
              <Indicador rotulo="Recorrentes" medio icone={<Repeat aria-hidden="true" />} valor={inteiro(v.recorrentes)} rodape="Duas ou mais compras registradas" />
              <Indicador rotulo="Compras registradas" medio icone={<ShoppingBag aria-hidden="true" />} valor={moeda(v.valor_registrado)} rodape={plural(v.compras_registradas, 'compra identificada', 'compras identificadas')} />
              <Indicador rotulo="Com autorização" medio icone={<ShieldCheck aria-hidden="true" />} valor={inteiro(v.com_whatsapp_marketing)} rodape={`WhatsApp de marketing · ${inteiro(v.com_publicidade)} para anúncios`} />
            </section>
            <p class="fraco">“% da base que já comprou” não é conversão de campanha. Compras e valores vêm só dos pedidos e vendas registrados com telefone; a base histórica classifica, mas não cria valor nem data.</p>
            <div class="colunas-iguais">
              <Cartao titulo="Faturamento por origem" descricao={`${dataCurta(v.de)} a ${dataCurta(v.ate)} · mesma apuração do Financeiro`}>
                <FaturamentoPorOrigem f={v.faturamento} />
              </Cartao>
              <Cartao titulo="Resultados no período" descricao="Cada resultado pela sua fonte, nunca somados numa “conversão”">
                {v.resultados_periodo ? (
                  <ul class="lista">
                    <li class="lista__item"><span class="lista__texto"><strong>Reservas confirmadas</strong><span>{plural(v.resultados_periodo.reservas.total, 'registrada', 'registradas')} · {inteiro(v.resultados_periodo.reservas.compareceram)} compareceram</span></span><span class="lista__fim num">{inteiro(v.resultados_periodo.reservas.confirmadas)}</span></li>
                    <li class="lista__item"><span class="lista__texto"><strong>Eventos fechados</strong><span>{plural(v.resultados_periodo.eventos.novos, 'pedido de evento', 'pedidos de evento')}</span></span><span class="lista__fim num">{inteiro(v.resultados_periodo.eventos.fechados)}</span></li>
                  </ul>
                ) : <Vazio compacto titulo="Sem período" />}
              </Cartao>
            </div>
            <div class="colunas-iguais">
              <Cartao titulo="Interesses" descricao="Pelo que o cliente fez ou escreveu; um contato pode ter vários">
                {v.contatos ? (
                  <Ranking rotulo="Contatos por interesse" itens={[
                    ...v.por_interesse.map((o) => ({ nome: INTERESSE[o.interesse] ?? o.interesse, valor: o.contatos, texto: inteiro(o.contatos) })),
                    { nome: 'Não identificado', valor: v.interesse_nao_identificado, texto: inteiro(v.interesse_nao_identificado) },
                  ]} />
                ) : <Vazio compacto titulo="Nenhum contato" />}
              </Cartao>
              <Cartao titulo="De onde vêm os contatos" descricao="Um contato pode ter várias origens">
                {v.por_origem.length ? (
                  <Ranking rotulo="Contatos por origem" itens={v.por_origem.map((o) => ({ nome: ORIGEM[o.origem] ?? o.origem, valor: o.contatos, texto: inteiro(o.contatos) }))} />
                ) : <Vazio compacto titulo="Nenhum contato" />}
              </Cartao>
            </div>
            <Cartao titulo="Campanhas e públicos">
              <ul class="lista">
                {(Object.keys(STATUS) as StatusCampanha[]).map((s) => (
                  <li key={s} class="lista__item"><span class="lista__texto"><strong>{STATUS[s].rotulo}</strong></span><span class="lista__fim num">{inteiro(v.campanhas[s] ?? 0)}</span></li>
                ))}
                <li class="lista__item"><span class="lista__texto"><strong>Públicos salvos</strong></span><span class="lista__fim num">{inteiro(v.publicos)}</span></li>
              </ul>
            </Cartao>
            {marca !== 'roll' && (
              <Cartao titulo="Reservas do site por origem" descricao="Como o site informou (sem dado = sem atribuição)">
                <Dados consulta={origem} recurso="As reservas por origem" esqueleto={<Esqueleto linhas={4} />} compacto>
                  {(r) => r.total ? (
                    <Tabela rotulo="Reservas do site por origem" linhas={r.itens} chave={(i) => `${i.origem_sessao}:${i.utm_source}:${i.utm_medium}:${i.utm_campaign}`}
                      ordemInicial={{ coluna: 'reservas', desc: true }}
                      colunas={[
                        { id: 'origem', titulo: 'Origem', celula: (i) => (i.origem_sessao === 'sem_dado' ? <Situacao tom="apagado">sem dado</Situacao> : i.origem_sessao) },
                        { id: 'campanha', titulo: 'Campanha', celula: (i) => [i.utm_source, i.utm_medium, i.utm_campaign].filter(Boolean).join(' · ') || '—' },
                        { id: 'reservas', titulo: 'Reservas', numero: true, ordenar: (i) => i.reservas, celula: (i) => <span class="num">{inteiro(i.reservas)}</span> },
                        { id: 'confirmadas', titulo: 'Confirmadas', numero: true, prioridade: 'media', celula: (i) => <span class="num">{inteiro(i.confirmadas)}</span> },
                        { id: 'compareceram', titulo: 'Compareceram', numero: true, prioridade: 'media', celula: (i) => <span class="num">{inteiro(i.compareceram)}</span> },
                        { id: 'pessoas', titulo: 'Pessoas', numero: true, prioridade: 'baixa', celula: (i) => <span class="num">{inteiro(i.pessoas)}</span> },
                      ]} />
                  ) : <Vazio compacto titulo="Nenhuma reserva do site no período" />}
                </Dados>
              </Cartao>
            )}
            {marca !== 'ambar' && (
              <Cartao titulo="Pedidos da Roll por origem" descricao="Pedidos pagos no Rapidex, pela origem gravada no pedido (sem dado = sem atribuição; nunca campanha)">
                <Dados consulta={pedidos} recurso="Os pedidos por origem" esqueleto={<Esqueleto linhas={4} />} compacto>
                  {(r) => r.total ? (
                    <Tabela rotulo="Pedidos da Roll por origem" linhas={r.itens} chave={(i) => `${i.origem}:${i.utm_source}:${i.utm_medium}:${i.utm_campaign}`}
                      ordemInicial={{ coluna: 'pedidos', desc: true }}
                      colunas={[
                        { id: 'origem', titulo: 'Origem', celula: (i) => (i.origem === 'sem_dado' ? <Situacao tom="apagado">sem dado</Situacao> : i.origem === 'site_ambar' ? 'site do Âmbar' : i.origem) },
                        { id: 'campanha', titulo: 'Campanha', celula: (i) => [i.utm_source, i.utm_medium, i.utm_campaign].filter(Boolean).join(' · ') || '—' },
                        { id: 'pedidos', titulo: 'Pedidos', numero: true, ordenar: (i) => i.pedidos, celula: (i) => <span class="num">{inteiro(i.pedidos)}</span> },
                        { id: 'faturado', titulo: 'Faturado', numero: true, prioridade: 'media', ordenar: (i) => Number(i.faturado), celula: (i) => <span class="num">{moeda(Number(i.faturado))}</span> },
                      ]} />
                  ) : <Vazio compacto titulo="Nenhum pedido pago no período" />}
                </Dados>
              </Cartao>
            )}
          </>
        )}
      </Dados>
    </>
  );
}

// ---- Clientes -------------------------------------------------------------------------------------------------------

const POR_PAGINA = 50;

function Clientes({ perm }: { perm: PermissoesMarketing }) {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [marca, setMarca] = useState<Marca | ''>('');
  const [classe, setClasse] = useState<Classificacao | ''>('');
  const [interesse, setInteresse] = useState<FiltroInteresse | ''>('');
  const [canal, setCanal] = useState<CanalCompra | ''>('');
  const [origem, setOrigem] = useState<OrigemContato | ''>('');
  const [semComprar, setSemComprar] = useState(false);
  const [ordem, setOrdem] = useState<OrdemClientes>('recente');
  const [pagina, setPagina] = useState(0);
  const [aberto, setAberto] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => { setTermo(busca.trim()); setPagina(0); }, 350); return () => clearTimeout(t); }, [busca]);
  useEffect(() => setPagina(0), [marca, classe, interesse, canal, origem, semComprar, ordem]);
  const f: FiltroClientes = {
    busca: termo || undefined, classificacao: classe || undefined, interesse: interesse || undefined, canal_compra: canal || undefined,
    origem: origem || undefined, conversou_sem_comprar: semComprar, ordem, limite: POR_PAGINA, deslocamento: pagina * POR_PAGINA,
  };
  const consulta = useConsulta(`marketing/clientes:${marca}:${JSON.stringify(f)}`, () => marketing.clientes(marca || null, f));
  const colunas: Coluna<ContatoMarketing>[] = [
    { id: 'nome', titulo: 'Contato', celula: (c) => <span><strong>{c.nome ?? 'Sem nome'}</strong><br /><span class="fraco num">{c.telefone}</span></span> },
    { id: 'marcas', titulo: 'Marca', prioridade: 'media', celula: (c) => nomeMarcas(c.marcas) },
    { id: 'classe', titulo: 'Classe', celula: (c) => <Situacao tom={c.classificacao === 'cliente_comprador' ? 'ok' : 'neutro'}>{CLASSE[c.classificacao]}{c.comprador_por === 'historico' ? ' (histórico)' : ''}</Situacao> },
    { id: 'interesses', titulo: 'Interesses', prioridade: 'media', celula: (c) => (c.interesses.length ? c.interesses.map((i) => INTERESSE[i]).join(', ') : <span class="fraco">Não identificado</span>) },
    { id: 'canais', titulo: 'Comprou em', prioridade: 'baixa', celula: (c) => c.canais_compra.map((x) => CANAL_COMPRA[x]).join(', ') || '—' },
    { id: 'compras', titulo: 'Compras', numero: true, prioridade: 'media', celula: (c) => <span class="num">{inteiro(c.compras)}</span> },
    { id: 'valor', titulo: 'Valor', numero: true, prioridade: 'media', celula: (c) => <span class="num">{c.compras ? moeda(c.valor_compras) : '—'}</span> },
    { id: 'ultima', titulo: 'Última compra', prioridade: 'baixa', celula: (c) => (c.ultima_compra ? dataCurta(c.ultima_compra, { ano: true }) : '—') },
    { id: 'origens', titulo: 'Origens', prioridade: 'baixa', celula: (c) => c.origens.map((o) => ORIGEM[o] ?? o).join(', ') },
    { id: 'sinais', titulo: 'Sinais', prioridade: 'baixa', celula: (c) => (
      <>{c.conflitos.length > 0 && <Situacao tom="atencao">Conferir identidade</Situacao>} {c.nono_digito_inferido && <Situacao tom="apagado">9º dígito inferido</Situacao>}</>
    ) },
  ];
  return (
    <>
      <div class="filtros">
        <label class="busca"><Search aria-hidden="true" /><input class="entrada" type="search" aria-label="Buscar por nome ou telefone" placeholder={perm.verContato ? 'Nome ou telefone' : 'Nome'} value={busca} onInput={(e) => setBusca(e.currentTarget.value)} /></label>
        <FiltroMarca valor={marca} aoMudar={setMarca} />
        <select class="selecao" aria-label="Classe" value={classe} onChange={(e) => setClasse(e.currentTarget.value as Classificacao | '')}>
          <option value="">Todas as classes</option><option value="cliente_comprador">Cliente Comprador</option><option value="cliente">Cliente</option>
        </select>
        <select class="selecao" aria-label="Interesse" value={interesse} onChange={(e) => setInteresse(e.currentTarget.value as FiltroInteresse | '')}>
          <option value="">Todos os interesses</option>
          {(Object.keys(INTERESSE) as Interesse[]).map((i) => <option key={i} value={i}>{INTERESSE[i]}</option>)}
          <option value="nao_identificado">Não identificado</option>
        </select>
        <select class="selecao" aria-label="Comprou em" value={canal} onChange={(e) => setCanal(e.currentTarget.value as CanalCompra | '')}>
          <option value="">Qualquer canal de compra</option>
          {(Object.keys(CANAL_COMPRA) as CanalCompra[]).map((x) => <option key={x} value={x}>{CANAL_COMPRA[x]}</option>)}
        </select>
        <select class="selecao" aria-label="Origem" value={origem} onChange={(e) => setOrigem(e.currentTarget.value as OrigemContato | '')}>
          <option value="">Todas as origens</option>
          {(Object.keys(ORIGEM) as OrigemContato[]).map((o) => <option key={o} value={o}>{ORIGEM[o]}</option>)}
        </select>
        <select class="selecao" aria-label="Ordenar por" value={ordem} onChange={(e) => setOrdem(e.currentTarget.value as OrdemClientes)}>
          <option value="recente">Atividade mais recente</option><option value="ultima_compra">Última compra</option><option value="compras">Mais compras</option>
          <option value="valor">Maior valor</option><option value="nome">Nome</option><option value="primeiro_registro">Mais antigos</option>
        </select>
        <label class="opcao"><input type="checkbox" checked={semComprar} onChange={(e) => setSemComprar(e.currentTarget.checked)} /> Conversou e não comprou</label>
      </div>
      {!perm.verContato && <p class="fraco">Telefones mascarados e nomes abreviados: seu perfil não abre o contato completo.</p>}
      <Dados consulta={consulta} recurso="A lista de clientes" esqueleto={<Esqueleto linhas={8} altura={28} />}>
        {(l) => (
          <Cartao titulo={plural(l.total, 'contato', 'contatos')} justo>
            <Tabela rotulo="Clientes" colunas={colunas} linhas={l.itens} chave={(c) => c.chave ?? c.telefone_mascarado + (c.nome ?? '')} porPagina={POR_PAGINA}
              aoAbrir={perm.verContato ? (c) => c.chave && setAberto(c.chave) : undefined}
              vazio={<Vazio compacto titulo="Nenhum contato com esses filtros" />} />
            {l.total > POR_PAGINA && (
              <div class="paginacao" aria-label="Páginas">
                <Botao disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>Anterior</Botao>
                <span class="fraco">{inteiro(pagina * POR_PAGINA + 1)}–{inteiro(Math.min(l.total, (pagina + 1) * POR_PAGINA))} de {inteiro(l.total)}</span>
                <Botao disabled={(pagina + 1) * POR_PAGINA >= l.total} onClick={() => setPagina((p) => p + 1)}>Próxima</Botao>
              </div>
            )}
          </Cartao>
        )}
      </Dados>
      {perm.verContato && <Ficha telefone={aberto} podeCorrigir={perm.campanhas} aoFechar={() => setAberto(null)} />}
    </>
  );
}

const ACAO_INTERESSE = { detectado: 'detectado na mensagem', adicionado: 'adicionado', removido: 'removido' } as const;

function Ficha({ telefone, podeCorrigir, aoFechar }: { telefone: string | null; podeCorrigir: boolean; aoFechar: () => void }) {
  const consulta = useConsulta(telefone ? `marketing/ficha:${telefone}` : null, () => marketing.ficha(telefone!));
  const [salvando, setSalvando] = useState<Interesse | null>(null);
  const corrigir = async (interesse: Interesse, acao: 'adicionado' | 'removido') => {
    setSalvando(interesse);
    try {
      await marketing.corrigirInteresse(telefone!, { interesse, acao });
      invalidar('marketing');
      avisar(`Interesse “${INTERESSE[interesse]}” ${acao}.`, 'ok');
    } catch (e) { avisarErro(e); } finally { setSalvando(null); }
  };
  return (
    <Gaveta aberta={!!telefone} aoFechar={aoFechar} titulo={consulta.dados?.nome ?? 'Contato'} subtitulo={telefone ?? undefined} largura="media">
      <Dados consulta={consulta} recurso="A ficha do contato" esqueleto={<Esqueleto linhas={8} />}>
        {(c) => (
          <div class="pilha" data-clarity-mask="true">
            <p><Situacao tom={c.classificacao === 'cliente_comprador' ? 'ok' : 'neutro'}>{CLASSE[c.classificacao]}</Situacao> {c.comprador_por === 'historico' && <span class="fraco">pela base histórica (sem valor nem data)</span>} <span class="fraco">· {nomeMarcas(c.marcas)}</span></p>
            {c.conflitos.length > 0 && <Aviso tom="atencao">Conferir identidade: {c.conflitos.map((x) => (x === 'varios_cadastros' ? 'há mais de um cadastro com este telefone' : 'o vínculo depende do 9º dígito inferido')).join('; ')}. Nada foi unificado automaticamente.</Aviso>}
            <dl class="dados">
              <div><dt>Compras registradas</dt><dd>{inteiro(c.compras)} · {moeda(c.valor_compras)}{c.canais_compra.length ? ` · ${c.canais_compra.map((x) => CANAL_COMPRA[x]).join(', ')}` : ''}</dd></div>
              <div><dt>Primeira / última</dt><dd>{c.primeira_compra ? dataCurta(c.primeira_compra, { ano: true }) : '—'} / {c.ultima_compra ? dataCurta(c.ultima_compra, { ano: true }) : '—'}</dd></div>
              <div><dt>Resultados</dt><dd>{plural(c.resultados.pedidos_pagos, 'pedido pago', 'pedidos pagos')} · {plural(c.resultados.reservas_confirmadas, 'reserva confirmada', 'reservas confirmadas')} · {plural(c.resultados.eventos_fechados, 'evento fechado', 'eventos fechados')}</dd></div>
              <div><dt>WhatsApp de marketing</dt><dd>{c.permissoes.whatsapp_marketing ? 'Autorizado' : 'Sem autorização'}</dd></div>
              <div><dt>Anúncios personalizados</dt><dd>{c.permissoes.publicidade_personalizada ? 'Autorizado' : 'Sem autorização'}</dd></div>
            </dl>
            <h3 class="subtitulo">Interesses</h3>
            <p class="fraco">Interesse não é compra nem resultado. As mensagens são classificadas em silêncio: nada é respondido e o atendimento não muda.</p>
            <ul class="lista" aria-label="Interesses do contato">
              {(Object.keys(INTERESSE) as Interesse[]).map((i) => {
                const tem = c.interesses.includes(i);
                return (
                  <li key={i} class="lista__item"><span class="lista__texto"><strong>{INTERESSE[i]}</strong><span>{tem ? 'Sim' : 'Não'}</span></span>
                    {podeCorrigir && <span class="lista__fim"><Botao tamanho="p" carregando={salvando === i} aria-label={`${tem ? 'Remover' : 'Adicionar'} interesse ${INTERESSE[i]}`} onClick={() => corrigir(i, tem ? 'removido' : 'adicionado')}>{tem ? 'Remover' : 'Adicionar'}</Botao></span>}</li>
                );
              })}
            </ul>
            {c.interesses_historico.length > 0 && (
              <ul class="lista" aria-label="Histórico de interesses">
                {c.interesses_historico.slice(0, 20).map((h, k) => (
                  <li key={k} class="lista__item"><span class="lista__texto"><strong>{INTERESSE[h.interesse]} · {ACAO_INTERESSE[h.acao]}</strong><span>{dataHora(h.registrado_em)}{h.motivo ? ` · ${h.motivo}` : ''}{h.origem === 'manual' ? ` · ${h.registrado_por}` : ''}</span></span></li>
                ))}
              </ul>
            )}
            <h3 class="subtitulo">Origens e evidências</h3>
            <ul class="lista">
              {c.fontes.map((f) => (
                <li key={`${f.fonte}:${f.id_externo}`} class="lista__item"><span class="lista__texto"><strong>{ORIGEM[f.fonte as OrigemContato] ?? f.fonte}</strong>
                  <span>Telefone original {f.telefone_original ?? '—'}{f.telefone_regra === 'nono_digito_inferido' ? ' (9º dígito inferido)' : ''}{f.evidencias?.length ? ` · ${f.evidencias.join(', ')}` : ''}</span></span></li>
              ))}
              {c.cadastros.map((k) => (
                <li key={k.id} class="lista__item"><span class="lista__texto"><strong>{k.legado_origem ? 'Histórico Giardini' : 'Cadastro do Âmbar'}</strong><span>{k.nome ?? 'Sem nome'} · desde {dataCurta(k.criado_em.slice(0, 10), { ano: true })}</span></span></li>
              ))}
            </ul>
            {c.compras_registradas.length > 0 && (
              <>
                <h3 class="subtitulo">Compras</h3>
                <ul class="lista">
                  {c.compras_registradas.map((x, i) => (
                    <li key={i} class="lista__item"><span class="lista__texto"><strong>{dataCurta(x.dia, { ano: true })}</strong><span>{x.fonte === 'rapidex' ? 'Rapidex' : 'Salão'} · {NOME_MARCA[x.marca] ?? x.marca} · {x.canal}{x.fatura ? '' : ' · não conta como compra'}</span></span><span class="lista__fim num">{moeda(x.valor)}</span></li>
                  ))}
                </ul>
              </>
            )}
            {c.reservas_registradas.length > 0 && (
              <>
                <h3 class="subtitulo">Reservas</h3>
                <ul class="lista">
                  {c.reservas_registradas.map((r) => (
                    <li key={r.codigo} class="lista__item"><span class="lista__texto"><strong>{dataCurta(r.data, { ano: true })} · {r.hora.slice(0, 5)}</strong><span>{plural(r.pessoas, 'pessoa', 'pessoas')} · {r.status}{r.comparecimento ? ` · ${r.comparecimento}` : ''}</span></span></li>
                  ))}
                </ul>
              </>
            )}
            {c.eventos_registrados.length > 0 && (
              <>
                <h3 class="subtitulo">Eventos</h3>
                <ul class="lista">
                  {c.eventos_registrados.map((e) => (
                    <li key={e.id} class="lista__item"><span class="lista__texto"><strong>{e.tipo ?? 'Evento'}</strong><span>{e.data_pretendida ? dataCurta(e.data_pretendida, { ano: true }) : 'sem data'}{e.convidados ? ` · ${plural(e.convidados, 'convidado', 'convidados')}` : ''} · {e.status}</span></span></li>
                  ))}
                </ul>
              </>
            )}
            {c.permissoes_historico.length > 0 && (
              <>
                <h3 class="subtitulo">Histórico de autorizações</h3>
                <ul class="lista">
                  {c.permissoes_historico.map((h) => (
                    <li key={h.id} class="lista__item"><span class="lista__texto"><strong>{h.acao === 'concedida' ? 'Concedida' : 'Revogada'} · {h.canal} ({h.finalidade})</strong><span>{dataHora(h.registrado_em)} · {h.origem}{h.texto_versao ? ` · texto ${h.texto_versao}` : ''}</span></span></li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </Dados>
    </Gaveta>
  );
}

// ---- Públicos -------------------------------------------------------------------------------------------------------

function Publicos({ perm }: { perm: PermissoesMarketing }) {
  const consulta = useConsulta('marketing/publicos:todas', () => marketing.publicos());
  const historico = useConsulta('marketing/exportacoes', () => marketing.exportacoes());
  const { confirmar, elemento } = useConfirmacao();
  const [novo, setNovo] = useState(false);
  const [exportando, setExportando] = useState<PublicoMarketing | null>(null);
  const arquivar = (p: PublicoMarketing) => confirmar({
    titulo: `Arquivar “${p.nome}”?`, texto: 'O público sai da lista; o histórico de exportações continua.', confirmar: 'Arquivar', perigo: true,
    acao: async () => { await marketing.arquivarPublico(p.id); invalidar('marketing'); }, sucesso: 'Público arquivado.',
  });
  return (
    <>
      {perm.campanhas && <div class="acoes-topo"><Botao variante="primario" onClick={() => setNovo(true)}>Novo público</Botao></div>}
      <Dados consulta={consulta} recurso="Os públicos" esqueleto={<Esqueleto linhas={5} altura={28} />}>
        {(lista) => lista.length ? (
          <Cartao titulo="Públicos salvos" descricao="Tamanho calculado agora, com a base de hoje" justo>
            <Tabela rotulo="Públicos" linhas={lista} chave={(p) => String(p.id)} colunas={[
              { id: 'nome', titulo: 'Público', celula: (p) => <span><strong>{p.nome}</strong>{p.descricao && <><br /><span class="fraco">{p.descricao}</span></>}</span> },
              { id: 'marca', titulo: 'Marca', prioridade: 'media', celula: (p) => nomeMarcas(p.marca) },
              { id: 'contatos', titulo: 'Contatos', numero: true, ordenar: (p) => p.contatos, celula: (p) => <span class="num">{inteiro(p.contatos)}</span> },
              { id: 'publicidade', titulo: 'Autorizaram anúncios', numero: true, celula: (p) => <span class="num">{inteiro(p.com_publicidade)}</span> },
              { id: 'whatsapp', titulo: 'WhatsApp marketing', numero: true, prioridade: 'media', celula: (p) => <span class="num">{inteiro(p.com_whatsapp_marketing)}</span> },
              { id: 'ultima', titulo: 'Última exportação', prioridade: 'baixa', celula: (p) => (p.ultima_exportacao ? dataHora(p.ultima_exportacao) : '—') },
              { id: 'acoes', titulo: 'Ações', celula: (p) => (
                <span class="acoes-linha">
                  {perm.exportar && <Botao tamanho="p" icone={<Download aria-hidden="true" />} disabled={!p.com_publicidade} title={p.com_publicidade ? undefined : 'Ninguém deste público autorizou anúncios personalizados'} onClick={() => setExportando(p)}>CSV Meta</Botao>}
                  {perm.campanhas && <Botao tamanho="p" onClick={() => arquivar(p)}>Arquivar</Botao>}
                </span>
              ) },
            ]} />
          </Cartao>
        ) : <Cartao><Vazio icone={<Users aria-hidden="true" />} titulo="Nenhum público salvo">Um público é um filtro da base (marca, classe, interesse, canal, recorrência, autorização…) guardado com nome.</Vazio></Cartao>}
      </Dados>
      <Cartao titulo="Exportações registradas" descricao="Quem gerou, quando, para qual marca, quantos saíram e quantos ficaram fora por falta de autorização">
        <Dados consulta={historico} recurso="O histórico de exportações" esqueleto={<Esqueleto linhas={3} />} compacto>
          {(h) => h.length ? (
            <ul class="lista">
              {h.map((e) => (
                <li key={e.id} class="lista__item"><span class="lista__texto"><strong>{e.publico} · {nomeMarcas(e.marca)}</strong><span>{dataHora(e.gerado_em)} · {plural(e.exportados, 'contato exportado', 'contatos exportados')} de {inteiro(e.elegiveis)} · {inteiro(e.excluidos.sem_permissao_publicidade ?? 0)} sem autorização</span></span></li>
              ))}
            </ul>
          ) : <Vazio compacto titulo="Nenhuma exportação" />}
        </Dados>
      </Cartao>
      {perm.campanhas && <NovoPublico aberto={novo} aoFechar={() => setNovo(false)} />}
      {perm.exportar && exportando && <ExportarMeta publico={exportando} aoFechar={() => setExportando(null)} />}
      {elemento}
    </>
  );
}

/** O arquivo para a Meta é de UMA marca (a do anúncio): o consentimento de publicidade é por marca. */
function ExportarMeta({ publico, aoFechar }: { publico: PublicoMarketing; aoFechar: () => void }) {
  const [marca, setMarca] = useState<Marca | ''>(publico.marca ?? '');
  const [enviando, setEnviando] = useState(false);
  const gerar = async () => {
    if (!marca) return;
    setEnviando(true);
    try {
      await baixarPublicoMeta(publico.id, marca);
      invalidar('marketing');
      avisar('Arquivo gerado.', 'ok');
      aoFechar();
    } catch (e) { avisarErro(e); } finally { setEnviando(false); }
  };
  return (
    <Gaveta aberta aoFechar={aoFechar} titulo={`Gerar o arquivo de “${publico.nome}” para a Meta`}
      rodape={<><Botao onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={enviando} disabled={!marca} onClick={gerar}>Gerar e baixar</Botao></>}>
      <div class="pilha">
        {publico.marca ? <p>Marca do anúncio: <strong>{NOME_MARCA[publico.marca]}</strong> (a do público).</p> : (
          <Campo rotulo="Marca do anúncio" ajuda="O público vale para todas as marcas; o arquivo sai só com quem autorizou anúncios desta marca.">
            {(id, descr) => (
              <select id={id} aria-describedby={descr} class="selecao" value={marca} onChange={(e) => setMarca(e.currentTarget.value as Marca | '')}>
                <option value="">Escolha a marca</option>
                {MARCAS.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}
              </select>
            )}
          </Campo>
        )}
        <p>{publico.marca ? `Só entram os ${inteiro(publico.com_publicidade)} contatos que autorizaram anúncios personalizados (de ${inteiro(publico.contatos)} do público)` : `Só entram os contatos do público (${inteiro(publico.contatos)}) que autorizaram anúncios personalizados na marca escolhida`}, sem repetição, com o telefone em SHA-256. A exportação fica registrada; o arquivo não é guardado. Suba-o à mão no Gerenciador de Anúncios.</p>
      </div>
    </Gaveta>
  );
}

function NovoPublico({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [marca, setMarca] = useState<Marca | ''>('');
  const [filtros, setFiltros] = useState<FiltrosPublico>({});
  const [enviando, setEnviando] = useState(false);
  const chave = JSON.stringify(filtros);
  const tamanho = useConsulta(aberto ? `marketing/tamanho:${marca}:${chave}` : null, () => marketing.tamanho(marca || null, filtros));
  const mudar = (k: keyof FiltrosPublico, v: unknown) => setFiltros((f) => ({ ...f, [k]: v === '' ? undefined : v }));
  const salvar = async () => {
    setEnviando(true);
    try {
      await marketing.criarPublico({ nome: nome.trim(), marca: marca || null, descricao: descricao.trim() || null, filtros });
      invalidar('marketing');
      avisar('Público salvo.', 'ok');
      setNome(''); setDescricao(''); setFiltros({}); setMarca('');
      aoFechar();
    } catch (e) { avisarErro(e); } finally { setEnviando(false); }
  };
  return (
    <Gaveta aberta={aberto} aoFechar={aoFechar} titulo="Novo público"
      rodape={<><Botao onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={enviando} disabled={!nome.trim()} onClick={salvar}>Salvar público</Botao></>}>
      <div class="pilha">
        <Campo rotulo="Nome">{(id) => <input id={id} class="entrada" maxLength={80} value={nome} onInput={(e) => setNome(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Descrição" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Marca">{(id) => <FiltroMarca id={id} valor={marca} aoMudar={setMarca} />}</Campo>
        <Campo rotulo="Classe">{(id) => (
          <select id={id} class="selecao" value={filtros.classificacao ?? ''} onChange={(e) => mudar('classificacao', e.currentTarget.value)}>
            <option value="">Todas</option><option value="cliente_comprador">Cliente Comprador</option><option value="cliente">Cliente</option>
          </select>
        )}</Campo>
        <Campo rotulo="Interesse">{(id) => (
          <select id={id} class="selecao" value={filtros.interesse ?? ''} onChange={(e) => mudar('interesse', e.currentTarget.value)}>
            <option value="">Qualquer</option>{(Object.keys(INTERESSE) as Interesse[]).map((i) => <option key={i} value={i}>{INTERESSE[i]}</option>)}<option value="nao_identificado">Não identificado</option>
          </select>
        )}</Campo>
        <Campo rotulo="Comprou em">{(id) => (
          <select id={id} class="selecao" value={filtros.canal_compra ?? ''} onChange={(e) => mudar('canal_compra', e.currentTarget.value)}>
            <option value="">Qualquer canal</option>{(Object.keys(CANAL_COMPRA) as CanalCompra[]).map((x) => <option key={x} value={x}>{CANAL_COMPRA[x]}</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Origem">{(id) => (
          <select id={id} class="selecao" value={filtros.origem ?? ''} onChange={(e) => mudar('origem', e.currentTarget.value)}>
            <option value="">Todas</option>{(Object.keys(ORIGEM) as OrigemContato[]).map((o) => <option key={o} value={o}>{ORIGEM[o]}</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Autorização">{(id) => (
          <select id={id} class="selecao" value={filtros.permissao ?? ''} onChange={(e) => mudar('permissao', e.currentTarget.value)}>
            <option value="">Qualquer</option><option value="publicidade">Autorizou anúncios</option><option value="whatsapp_marketing">Autorizou WhatsApp de marketing</option><option value="sem_permissao">Sem autorização</option>
          </select>
        )}</Campo>
        <Campo rotulo="Sem comprar desde" opcional>{(id) => <input id={id} class="entrada" type="date" max={hojeISO()} value={filtros.sem_compra_desde ?? ''} onChange={(e) => mudar('sem_compra_desde', e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Novos desde" opcional>{(id) => <input id={id} class="entrada" type="date" max={hojeISO()} value={filtros.novos_desde ?? ''} onChange={(e) => mudar('novos_desde', e.currentTarget.value)} />}</Campo>
        <label class="opcao"><input type="checkbox" checked={!!filtros.recorrente} onChange={(e) => mudar('recorrente', e.currentTarget.checked || undefined)} /> Só recorrentes (2+ compras)</label>
        <label class="opcao"><input type="checkbox" checked={!!filtros.conversou_sem_comprar} onChange={(e) => mudar('conversou_sem_comprar', e.currentTarget.checked || undefined)} /> Conversou e não comprou</label>
        <label class="opcao"><input type="checkbox" checked={!!filtros.reservou} onChange={(e) => mudar('reservou', e.currentTarget.checked || undefined)} /> Já reservou</label>
        <label class="opcao"><input type="checkbox" checked={!!filtros.evento} onChange={(e) => mudar('evento', e.currentTarget.checked || undefined)} /> Pediu orçamento de evento</label>
        <Dados consulta={tamanho} recurso="O tamanho do público" esqueleto={<Esqueleto linhas={1} />} compacto>
          {(t) => <p aria-live="polite"><strong>{plural(t.contatos, 'contato', 'contatos')}</strong> · {inteiro(t.compradores)} compradores · {inteiro(t.com_publicidade)} autorizaram anúncios · {inteiro(t.com_whatsapp_marketing)} WhatsApp de marketing</p>}
        </Dados>
        <p class="fraco">Compra não é autorização: no arquivo para a Meta só entra quem autorizou anúncios personalizados na marca do anúncio.</p>
      </div>
    </Gaveta>
  );
}

// ---- Campanhas ------------------------------------------------------------------------------------------------------

function Indicadores({ c }: { c: CampanhaMarketing }) {
  const i = c.indicadores;
  if (!i) return <>—</>;
  const partes = [
    i.custo_por_resultado && `${moeda(i.custo_por_resultado.valor)} por ${i.custo_por_resultado.resultado}`,
    i.roas && `ROAS ${decimal(i.roas.valor, 2)}`,
  ].filter(Boolean);
  return (
    <span>{partes.length ? partes.join(' · ') : '—'}{i.limitacoes.length > 0 && <><br /><span class="fraco">{i.limitacoes.join('; ')}</span></>}</span>
  );
}

function Campanhas({ perm }: { perm: PermissoesMarketing }) {
  const consulta = useConsulta('marketing/campanhas:todas', () => marketing.campanhas());
  const [editando, setEditando] = useState<CampanhaMarketing | 'nova' | null>(null);
  return (
    <>
      {perm.campanhas && <div class="acoes-topo"><Botao variante="primario" onClick={() => setEditando('nova')}>Nova campanha</Botao></div>}
      <p class="fraco">Registro e planejamento: nenhuma mensagem sai daqui. No WhatsApp, só modelos oficiais aprovados; resultados entram com a fonte (informado, Gerenciador de Anúncios, GA4 ou sistema). Custo por resultado e ROAS só aparecem com os dois lados informados, e sempre com o que limita a leitura.</p>
      <Dados consulta={consulta} recurso="As campanhas" esqueleto={<Esqueleto linhas={5} altura={28} />}>
        {(lista) => lista.length ? (
          <Cartao justo>
            <Tabela rotulo="Campanhas" linhas={lista} chave={(c) => String(c.id)} aoAbrir={perm.campanhas ? (c) => setEditando(c) : undefined} colunas={[
              { id: 'nome', titulo: 'Campanha', celula: (c) => <span><strong>{c.nome}</strong>{c.objetivo && <><br /><span class="fraco">{c.objetivo}</span></>}</span> },
              { id: 'marca', titulo: 'Marca', prioridade: 'media', celula: (c) => nomeMarcas(c.marca) },
              { id: 'tipo', titulo: 'Objetivo', prioridade: 'media', celula: (c) => (c.tipo_objetivo ? OBJETIVO[c.tipo_objetivo] : '—') },
              { id: 'canal', titulo: 'Canal', celula: (c) => CANAL[c.canal] },
              { id: 'status', titulo: 'Situação', celula: (c) => <Situacao tom={STATUS[c.status].tom}>{STATUS[c.status].rotulo}</Situacao> },
              { id: 'periodo', titulo: 'Período', prioridade: 'media', celula: (c) => (c.inicio ? `${dataCurta(c.inicio)}${c.fim ? ` a ${dataCurta(c.fim)}` : ''}` : '—') },
              { id: 'publico', titulo: 'Público', prioridade: 'baixa', celula: (c) => c.publico ?? '—' },
              { id: 'orcamento', titulo: 'Orçamento', numero: true, prioridade: 'baixa', celula: (c) => <span class="num">{c.orcamento !== null ? moeda(c.orcamento) : '—'}</span> },
              { id: 'investimento', titulo: 'Investido', numero: true, prioridade: 'media', celula: (c) => <span class="num">{c.investimento !== null ? moeda(c.investimento) : '—'}</span> },
              { id: 'resultados', titulo: 'Resultados', prioridade: 'baixa', celula: (c) => Object.entries(c.resultados).map(([k, r]) => `${k}: ${r!.valor} (${r!.fonte})`).join(' · ') || '—' },
              { id: 'indicadores', titulo: 'Indicadores', prioridade: 'baixa', celula: (c) => <Indicadores c={c} /> },
            ]} />
          </Cartao>
        ) : <Cartao><Vazio icone={<Megaphone aria-hidden="true" />} titulo="Nenhuma campanha registrada" /></Cartao>}
      </Dados>
      {perm.campanhas && editando && <EditarCampanha campanha={editando === 'nova' ? null : editando} aoFechar={() => setEditando(null)} />}
    </>
  );
}

function EditarCampanha({ campanha, aoFechar }: { campanha: CampanhaMarketing | null; aoFechar: () => void }) {
  const [c, setC] = useState<CampanhaEntrada>(() => campanha
    ? { nome: campanha.nome, canal: campanha.canal, status: campanha.status, objetivo: campanha.objetivo, tipo_objetivo: campanha.tipo_objetivo, conteudo: campanha.conteudo, template_nome: campanha.template_nome, orcamento: campanha.orcamento, investimento: campanha.investimento, inicio: campanha.inicio, fim: campanha.fim, publico_id: campanha.publico_id }
    : { nome: '', canal: 'meta_ads', status: 'rascunho' });
  const [marca, setMarca] = useState<Marca | ''>(campanha?.marca ?? '');
  const publicos = useConsulta('marketing/publicos:todas', () => marketing.publicos());
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const mudar = (k: keyof CampanhaEntrada, v: unknown) => setC((x) => ({ ...x, [k]: v === '' ? null : v }));
  // Público de uma marca só cabe em campanha da mesma marca; público de todas as marcas cabe em qualquer uma.
  const compativeis = (publicos.dados ?? []).filter((p) => p.marca === null || !marca || p.marca === marca);
  const salvar = async () => {
    setEnviando(true);
    setErros({});
    try {
      if (campanha) await marketing.alterarCampanha(campanha.id, c);
      else await marketing.criarCampanha({ ...c, marca: marca || null });
      invalidar('marketing');
      avisar(campanha ? 'Campanha atualizada.' : 'Campanha registrada.', 'ok');
      aoFechar();
    } catch (e) {
      const campos = (e as { campos?: Record<string, string> }).campos;
      if (campos && Object.keys(campos).length) setErros(campos);
      avisarErro(e);
    } finally { setEnviando(false); }
  };
  return (
    <Gaveta aberta aoFechar={aoFechar} titulo={campanha ? campanha.nome : 'Nova campanha'} subtitulo={campanha ? nomeMarcas(campanha.marca) : undefined}
      rodape={<><Botao onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={enviando} disabled={!c.nome?.trim()} onClick={salvar}>Salvar</Botao></>}>
      <div class="pilha">
        <Campo rotulo="Nome" erro={erros.nome}>{(id) => <input id={id} class="entrada" maxLength={120} value={c.nome ?? ''} onInput={(e) => mudar('nome', e.currentTarget.value)} />}</Campo>
        {!campanha && <Campo rotulo="Marca" ajuda="Opcional: deixe “Todas as marcas” quando a campanha não for de uma marca só.">{(id) => <FiltroMarca id={id} valor={marca} aoMudar={setMarca} />}</Campo>}
        <Campo rotulo="Canal">{(id) => (
          <select id={id} class="selecao" value={c.canal} disabled={!!campanha} onChange={(e) => mudar('canal', e.currentTarget.value)}>
            {(Object.keys(CANAL) as CanalCampanha[]).map((k) => <option key={k} value={k}>{CANAL[k]}</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Tipo de objetivo" opcional erro={erros.tipo_objetivo}>{(id) => (
          <select id={id} class="selecao" value={c.tipo_objetivo ?? ''} onChange={(e) => mudar('tipo_objetivo', e.currentTarget.value)}>
            <option value="">Não definido</option>{(Object.keys(OBJETIVO) as TipoObjetivo[]).map((k) => <option key={k} value={k}>{OBJETIVO[k]}</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Situação">{(id) => (
          <select id={id} class="selecao" value={c.status} onChange={(e) => mudar('status', e.currentTarget.value)}>
            {(Object.keys(STATUS) as StatusCampanha[]).map((k) => <option key={k} value={k}>{STATUS[k].rotulo}</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Público" opcional erro={erros.publico_id}>{(id) => (
          <select id={id} class="selecao" value={c.publico_id ?? ''} onChange={(e) => mudar('publico_id', e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
            <option value="">Sem público salvo</option>{compativeis.map((p) => <option key={p.id} value={p.id}>{p.nome} ({nomeMarcas(p.marca)})</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Objetivo" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={c.objetivo ?? ''} onInput={(e) => mudar('objetivo', e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Conteúdo" opcional>{(id) => <textarea id={id} class="area" maxLength={2000} value={c.conteudo ?? ''} onInput={(e) => mudar('conteudo', e.currentTarget.value)} />}</Campo>
        {c.canal === 'whatsapp' && (
          <Campo rotulo="Modelo oficial do WhatsApp" opcional erro={erros.template_nome} ajuda="Nome do modelo aprovado pela Meta; o backend recusa modelo que não esteja na lista oficial.">
            {(id, descr) => <input id={id} class="entrada" aria-describedby={descr} value={c.template_nome ?? ''} onInput={(e) => mudar('template_nome', e.currentTarget.value)} />}
          </Campo>
        )}
        <div class="duas-colunas">
          <Campo rotulo="Orçamento (R$)" opcional erro={erros.orcamento}>{(id) => <input id={id} class="entrada" inputMode="decimal" value={c.orcamento ?? ''} onInput={(e) => mudar('orcamento', e.currentTarget.value.replace(',', '.'))} />}</Campo>
          <Campo rotulo="Investimento (R$)" opcional erro={erros.investimento}>{(id) => <input id={id} class="entrada" inputMode="decimal" value={c.investimento ?? ''} onInput={(e) => mudar('investimento', e.currentTarget.value.replace(',', '.'))} />}</Campo>
        </div>
        <div class="duas-colunas">
          <Campo rotulo="Início" opcional>{(id) => <input id={id} class="entrada" type="date" value={c.inicio ?? ''} onChange={(e) => mudar('inicio', e.currentTarget.value)} />}</Campo>
          <Campo rotulo="Fim" opcional erro={erros.fim}>{(id) => <input id={id} class="entrada" type="date" min={c.inicio ?? undefined} value={c.fim ?? ''} onChange={(e) => mudar('fim', e.currentTarget.value)} />}</Campo>
        </div>
      </div>
    </Gaveta>
  );
}
