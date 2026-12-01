// Atendimento: central única das conversas do WhatsApp oficial do Âmbar (Cloud API da Meta). Caixa de entrada à esquerda
// e conversa à direita; no celular, uma de cada vez. O atendente automático é o "Assistente virtual" — não é a Júlia do
// grupo interno. O servidor decide tudo (estado, dono da conversa, janela de 24 h, bloqueios de campanha); a tela só mostra
// e pede.
// Uma central de mensagens, não um painel de números: quatro estados (Assistente · Esperando · Equipe · Encerradas) e as
// conversas esperando a equipe primeiro (o backend ordena). Cardápio e Campanhas abrem em gavetas, com um botão discreto
// cada. A Base de conhecimento e os Cadastros duplicados ficam em Configurações, seção Atendimento; o Atendente, que não
// entra em Configurações, continua lendo a base por um botão aqui. Não existe mais página Clientes: quem é o contato
// aparece na ficha da própria conversa.
// Tempo real: a caixa é relida a cada 15 s e a conversa aberta a cada 5 s (com a aba visível), sem WebSocket.
// Eventos (backend com a 0023): etiqueta "Evento" na conversa e, acima da lista, o atalho "Eventos" com os que aguardam
// contato — abre a visão compacta das oportunidades (gaveta), que leva de volta à conversa. Sem página nova no menu.
import { useEffect, useState } from 'preact/hooks';
import { Search, Inbox, MessageSquareOff, BookOpen, BotOff, CloudOff, AlertCircle, PartyPopper } from 'lucide-preact';
import type { ContextoPainel } from '../../lib/sessao';
import { useConsulta } from '../../lib/consulta';
import { atendimento } from '../../lib/api/atendimento-clube';
import { telefone, relativo, plural, quandoCurto, dataHora } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { pode } from '../../lib/permissoes';
import { Raiz, Gaveta, useConfirmacao } from '../../ui/camadas';
import { Botao, Etiqueta } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import type { ConversaResumo, EstadoConversa } from '../../lib/tipos/atendimento-clube';
import { ESTADO, PREFIXO_ORIGEM } from './comum';
import { Conversa } from './Conversa';
import { NovaConversa, type DestinoInicial } from './NovaConversa';
import { Cardapio } from './Cardapio';
import { Campanhas } from './Campanhas';
import { Conhecimento } from './Conhecimento';
import { Oportunidades } from './Evento';

// Filtros compactos (11/11/2026): Todas | Pendentes (esperando a equipe) | Em atendimento (assistente ou equipe);
// Encerradas fica num botão discreto ao lado. Os estados do backend não mudam.
type Filtro = 'todas' | 'esperando' | 'atendimento' | 'encerrada';
type Gestao = 'cardapio' | 'campanhas' | 'conhecimento' | null;
const EM_ATENDIMENTO: EstadoConversa[] = ['automatico', 'em_atendimento'];
const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'esperando', rotulo: 'Pendentes' },
  { valor: 'atendimento', rotulo: 'Em atendimento' },
  { valor: 'encerrada', rotulo: 'Encerradas' },
];

/** Filtro da URL, aceitando os nomes antigos (links do sino e favoritos de antes). */
function filtroInicial(): Filtro {
  const f = lerParam('filtro');
  const antigos: Record<string, Filtro> = { aguardando: 'esperando', robo: 'atendimento', humano: 'atendimento', automatico: 'atendimento', em_atendimento: 'atendimento' };
  if (f && antigos[f]) return antigos[f];
  return f && ['esperando', 'atendimento', 'encerrada'].includes(f) ? (f as Filtro) : 'todas';
}

export default function Atendimento({ contexto }: { contexto: ContextoPainel }) {
  const papel = contexto.usuario.papel;
  const [filtro, setFiltro] = useState<Filtro>(filtroInicial);
  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [aberta, setAberta] = useState<string | null>(lerParam('conversa'));
  const [verFalhas, setVerFalhas] = useState(false);
  const [nova, setNova] = useState<DestinoInicial | null>(null);
  const [gestao, setGestao] = useState<Gestao>(null);
  const veCampanhas = pode(papel, 'atendimento.campanhas');
  const [verEventos, setVerEventos] = useState(lerParam('eventos') === '1');
  const { confirmar, elemento: dialogo } = useConfirmacao();

  useEffect(() => gravarParams({ filtro: filtro === 'todas' ? null : filtro, conversa: aberta, eventos: verEventos ? '1' : null }), [filtro, aberta, verEventos]);
  useEffect(() => {
    const t = setTimeout(() => setBuscaAplicada(busca.trim()), 300);
    return () => clearTimeout(t);
  }, [busca]);

  const resumo = useConsulta('atendimento/resumo', () => atendimento.resumo(), { intervalo: 30_000 });
  // "Em atendimento" junta dois estados: busca sem estado e filtra aqui (a lista do backend já vem ordenada).
  const q = { estado: filtro === 'todas' || filtro === 'atendimento' ? undefined : filtro, busca: buscaAplicada || undefined } as { estado?: EstadoConversa; busca?: string };
  // Caixa de entrada: revalida a cada 15 s com a aba visível (mensagens chegam sem a tela saber).
  const lista = useConsulta(`atendimento/conversas?${JSON.stringify(q)}`, () => atendimento.conversas(q), { intervalo: 15_000 });

  const r = resumo.dados;
  const config = r?.configuracao;
  // Backend anterior à 0023 não manda `eventos` no resumo: nada de evento aparece (nem chamada a rota que não existe).
  const eventos = r?.eventos;
  const comEventos = !!eventos;
  const abrirConversa = (id: string) => {
    setNova(null);
    setVerEventos(false);
    setAberta(id);
  };

  return (
    <Raiz>
      <div class="caixa" data-aberta={aberta ? '1' : undefined}>
        <div class="caixa__lista">
          <div class="caixa__filtros">
            {config && !config.assistente_ativo && (
              <p class="caixa__aviso" role="note"><BotOff aria-hidden="true" /> Assistente virtual desligado: as conversas vão direto para a equipe.</p>
            )}
            {config && !config.envio_configurado && (
              <p class="caixa__aviso caixa__aviso--perigo" role="note"><CloudOff aria-hidden="true" /> Envio pelo WhatsApp não configurado no servidor (respostas não saem).</p>
            )}
            {/* Filtros em linha, como abas (Encerradas volta para Todas quando clicada de novo). */}
            <div class="caixa__abas" role="group" aria-label="Filtrar conversas">
              {FILTROS.map((f) => (
                <button
                  key={f.valor}
                  type="button"
                  aria-pressed={filtro === f.valor}
                  title={f.valor === 'atendimento' ? 'Com o assistente virtual ou com alguém da equipe' : undefined}
                  onClick={() => setFiltro(f.valor === 'encerrada' && filtro === 'encerrada' ? 'todas' : f.valor)}
                >
                  {f.rotulo}
                  {f.valor === 'esperando' && r?.por_estado?.esperando ? <span class="contador">{r.por_estado.esperando}</span> : null}
                </button>
              ))}
            </div>
            <div class="caixa__busca">
              <div class="entrada-grupo">
                <Search aria-hidden="true" />
                <input class="entrada" type="search" placeholder="Buscar por nome ou telefone" aria-label="Buscar conversa" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
              </div>
              {!veCampanhas && <Botao tamanho="p" variante="fantasma" so_icone aria-label="Base de conhecimento" title="Base de conhecimento" icone={<BookOpen aria-hidden="true" />} onClick={() => setGestao('conhecimento')} />}
            </div>
            {r?.falhas_de_envio_24h ? (
              <button type="button" class="caixa__falhas" onClick={() => setVerFalhas(true)}>
                <MessageSquareOff aria-hidden="true" /> {plural(r.falhas_de_envio_24h, 'falha de envio', 'falhas de envio')} (24 h)
              </button>
            ) : null}
          </div>
          <Dados consulta={lista} recurso="A caixa de entrada" compacto esqueleto={<div style={{ padding: '16px' }}><Esqueleto linhas={6} altura={36} /></div>}>
            {(todas) => {
              const conversas = filtro === 'atendimento' ? todas.filter((c) => EM_ATENDIMENTO.includes(c.estado)) : todas;
              return conversas.length ? (
                <ul class="lista" aria-label="Conversas">
                  {conversas.map((c) => (
                    <li key={c.id}>
                      <ItemConversa c={c} ativa={c.id === aberta} evento={comEventos && c.assunto === 'evento'} aoAbrir={() => setAberta(c.id)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Vazio compacto icone={<Inbox aria-hidden="true" />} titulo={buscaAplicada ? 'Nenhuma conversa encontrada' : filtro === 'esperando' ? 'Ninguém esperando a equipe' : 'Nenhuma conversa aqui'}>
                  {filtro === 'esperando' && !buscaAplicada ? 'Quando o assistente encaminhar alguém, a conversa aparece aqui.' : undefined}
                </Vazio>
              );
            }}
          </Dados>
        </div>
        <div class="caixa__conversa">
          {aberta ? (
            <Conversa
              id={aberta}
              meuId={contexto.usuario.id}
              assistenteAtivo={config?.assistente_ativo}
              eventos={comEventos}
              podeMudarStatus={pode(papel, 'atendimento.eventos')}
              aoVoltar={() => setAberta(null)}
              aoEnviarTemplate={(destino) => setNova(destino)}
              confirmar={confirmar}
            />
          ) : (
            <Vazio icone={<MessageSquareOff aria-hidden="true" />} titulo="Escolha uma conversa">As conversas esperando a equipe aparecem primeiro.</Vazio>
          )}
        </div>
      </div>

      <NovaConversa aberta={nova !== null} inicial={nova ?? {}} aoFechar={() => setNova(null)} aoAbrirConversa={abrirConversa} />
      {comEventos && <Oportunidades aberta={verEventos} aoFechar={() => setVerEventos(false)} aoAbrirConversa={abrirConversa} />}
      <Falhas aberta={verFalhas} aoFechar={() => setVerFalhas(false)} aoAbrir={(id) => { setVerFalhas(false); setAberta(id); }} />
      <Cardapio aberta={gestao === 'cardapio'} aoFechar={() => setGestao(null)} podeEditar={pode(papel, 'atendimento.conhecimento')} />
      {veCampanhas
        ? <Campanhas aberta={gestao === 'campanhas'} aoFechar={() => setGestao(null)} aoAbrirConversa={(id) => { setGestao(null); setAberta(id); }} confirmar={confirmar} />
        : <Conhecimento aberta={gestao === 'conhecimento'} aoFechar={() => setGestao(null)} podeEditar={false} confirmar={confirmar} />}
      {dialogo}
    </Raiz>
  );
}

/** Estado na lista, discreto: só o que pede atenção (esperando), quem atende e as encerradas. Com o assistente, nada. */
function situacaoNaLista(c: ConversaResumo): { texto: string; tom: 'atencao' | 'fraco' } | null {
  if (c.estado === 'esperando') return { texto: 'Esperando', tom: 'atencao' };
  if (c.estado === 'em_atendimento') return { texto: c.atendente_nome?.split(' ')[0] ?? 'Equipe', tom: 'fraco' };
  if (c.estado === 'encerrada') return { texto: 'Encerrada', tom: 'fraco' };
  return null;
}

function ItemConversa({ c, ativa, evento, aoAbrir }: { c: ConversaResumo; ativa: boolean; evento: boolean; aoAbrir: () => void }) {
  const esperando = c.estado === 'esperando';
  // Não respondidas: só o que importa agora (numa conversa encerrada, não cobra ninguém).
  const pendentes = c.estado !== 'encerrada' ? c.nao_respondidas : 0;
  const prefixo = c.ultima_origem && c.ultima_origem !== 'cliente' ? PREFIXO_ORIGEM[c.ultima_origem] : '';
  const situacao = situacaoNaLista(c);
  const rotuloEstado = ESTADO[c.estado]?.rotulo;
  return (
    <button
      type="button"
      class={`conversa-item${ativa ? ' conversa-item--ativa' : ''}${pendentes ? ' conversa-item--nova' : ''}${esperando ? ' conversa-item--esperando' : ''}`}
      onClick={aoAbrir}
      aria-current={ativa ? 'true' : undefined}
      data-estado={c.estado}
    >
      <span class="conversa-item__topo">
        <strong>{c.nome_contato || telefone(c.telefone_e164)}</strong>
        {/* Evento esperando a equipe é a prioridade comercial: a etiqueta ganha o tom de atenção. */}
        {evento && <Etiqueta tom={esperando ? 'atencao' : 'neutro'} icone={<PartyPopper aria-hidden="true" />}>Evento</Etiqueta>}
        <span class="conversa-item__meta">
          {situacao && (
            <span class={`conversa-item__situacao conversa-item__situacao--${situacao.tom}`} title={c.estado === 'em_atendimento' ? `Com ${c.atendente_nome ?? 'a equipe'}` : rotuloEstado}>
              {situacao.texto}
            </span>
          )}
          {!situacao && rotuloEstado && <span class="sr">{rotuloEstado}</span>}
          <span class="conversa-item__quando" title={dataHora(c.ultima_atividade_em)}>{quandoCurto(c.ultima_atividade_em)}</span>
        </span>
      </span>
      <span class="conversa-item__linha">
        <span class="conversa-item__ultima">
          {prefixo && <span class="fraco">{prefixo}</span>}
          {c.ultima_mensagem ?? 'Sem mensagens'}
        </span>
        {pendentes > 0 && (
          <span class="contador conversa-item__conta" title={plural(pendentes, 'mensagem sem resposta', 'mensagens sem resposta')}>
            {pendentes > 99 ? '99+' : pendentes}
            <span class="sr"> {pendentes === 1 ? 'mensagem sem resposta' : 'mensagens sem resposta'}</span>
          </span>
        )}
      </span>
    </button>
  );
}

function Falhas({ aberta, aoFechar, aoAbrir }: { aberta: boolean; aoFechar: () => void; aoAbrir: (id: string) => void }) {
  const consulta = useConsulta(aberta ? 'atendimento/falhas' : null, () => atendimento.falhas(30));
  return (
    <Gaveta aberta={aberta} aoFechar={aoFechar} titulo="Mensagens que não saíram" subtitulo="Do assistente, da equipe, de campanhas e automações, mais novas primeiro">
      <Dados consulta={consulta} recurso="A lista de falhas">
        {(itens) =>
          itens.length ? (
            <ul class="lista" style={{ margin: '-8px -20px' }}>
              {itens.map((f) => (
                <li key={f.id}>
                  <button type="button" class="lista__item" onClick={() => aoAbrir(f.conversa_id)}>
                    <span class="lista__icone lista__icone--perigo" aria-hidden="true"><AlertCircle /></span>
                    <span class="lista__texto">
                      <strong>{f.nome_contato ?? telefone(f.telefone_e164)}</strong>
                      <span>{f.erro ?? 'Falha na entrega'} · {relativo(f.criado_em)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Vazio titulo="Nenhuma falha recente">Nenhuma mensagem com problema.</Vazio>
          )
        }
      </Dados>
    </Gaveta>
  );
}
