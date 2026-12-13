/** @jsxImportSource preact */
// Comanda de reserva — ilha Preact (única parte com estado real do site).
// Modos:
//  - "indisponivel" (padrão): mostra a comanda, mas deixa claro que as reservas online ainda não estão ativas. Nada é enviado.
//  - "simulado": só para testes e demonstração interna, com aviso visível de simulação. Nada sai do navegador.
//  - "api" (produção): a API do Âmbar é a fonte de tudo — ambientes, limites, janela de 60 dias, dias fechados (inclusive
//    os anteriores à abertura, AMBAR_RESERVAS_ABERTURA) e horários. Reservas fechadas na API (503 reservas_indisponiveis):
//    a comanda diz isso, sem datas nem horários, e confere de novo quando a pessoa volta à aba.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ErroReserva, type ReservaConfig, type ReservaCriada, type ReservasApi } from '../lib/reservas/contrato';
import { criarApiSimulada } from '../lib/reservas/simulado';
import { criarApiHttp } from '../lib/reservas/http';
import { mascaraTel, telefoneNacional, uuid } from '../lib/telefone';
import { FUSO_CAFE, linkGoogleAgenda, type ReservaAgenda } from '../lib/reservas/agenda';
import { guardarConfirmacao, ROTA_CONFIRMADA, ROTA_GERENCIAR } from '../lib/reservas/confirmacao';
import { medirAmbiente, medirData, medirDataHora, medirErroReserva, medirInicioReserva, medirReserva } from '../lib/medicao/eventos';
import { atribuicaoDaVisita, comUtm } from '../lib/medicao/utm';
import { dataPermitida, ehSegunda, hojeNoFuso, MSG_SEGUNDA, primeiraDataAberta } from '../lib/reservas/datas';
import { NOME_MAX, validar, type DadosContato } from '../lib/reservas/validacao';
import { linkWhatsApp } from '../data/whatsapp';
import { Calendario } from '../components/reserva/Calendario';
import { Escolha } from '../components/reserva/Escolha';

type Modo = 'indisponivel' | 'simulado' | 'api';
export type Etapa = 'escolha' | 'revisao' | 'enviando' | 'confirmada' | 'falha';
type Horarios = { estado: 'ocioso' | 'carregando' | 'ok' | 'vazio' | 'erro'; lista: { hora: string; disponivel: boolean }[]; msg?: string };
/**
 * Estado inicial forçado — SÓ para a página interna /design-system/ (nunca no site): mostra cada etapa da comanda
 * com a API simulada (o aviso de simulação aparece). Sem esta prop, o comportamento é o de sempre.
 */
export interface DemoComanda {
  etapa?: Etapa;
  horarios?: Exclude<Horarios['estado'], 'ocioso'>;
  hora?: string;
  dados?: Partial<DadosContato>;
  erros?: Record<string, string>;
  falha?: string;
  resultado?: ReservaCriada;
}
interface Props {
  modo: Modo;
  apiUrl?: string;
  ambientes: { id: string; nome: string }[];
  privacidadeUrl: string;
  /** prefixo dos ids (várias comandas na mesma página) */
  ids?: string;
  demo?: DemoComanda;
}
const HORAS_DEMO = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'].map((hora, i) => ({ hora, disponivel: i % 3 !== 1 }));
function horariosDemo(estado: DemoComanda['horarios']): Horarios {
  if (estado === 'ok') return { estado, lista: HORAS_DEMO };
  if (estado === 'erro') return { estado, lista: [], msg: 'Não foi possível carregar os horários.' };
  return { estado: estado ?? 'ocioso', lista: [] };
}

/** Janela de datas sem API: dois meses à frente (calendário mensal; a API define a dela em config()). */
const DIAS_PADRAO = 60;
const dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

export default function ReservaFlow({ modo: modoPedido, apiUrl, ambientes, privacidadeUrl, ids: px = 'rf', demo }: Props) {
  const nota = px === 'rf' ? 'ticket-note' : `${px}-note`;
  const api: ReservasApi | null = useMemo(() => {
    if (demo || modoPedido === 'simulado') return criarApiSimulada();
    if (modoPedido === 'api' && apiUrl) return criarApiHttp(apiUrl);
    return null;
  }, [modoPedido, apiUrl]);
  const modo: Modo = api ? api.modo : 'indisponivel';
  /** Medição (GA4) só na comanda de verdade: API real, fora da demonstração. Sem GA4 ligado, medir() não faz nada. */
  const real = modo === 'api' && !demo;
  /** begin_reservation uma vez por carregamento: na 1ª interação com a comanda (toque ou foco) */
  const iniciou = useRef(false);
  /** Na API real, calendário e horários só existem com a configuração vinda dela (ambientes, janela, dias fechados —
   *  inclusive os dias antes da abertura). Até lá, nada de janela padrão: nenhuma data ou horário é oferecido por conta
   *  própria. `fechado` = a API respondeu que as reservas online estão fechadas (503 reservas_indisponiveis). */
  const precisaCfg = modo === 'api' && !demo;
  const [estadoCfg, setEstadoCfg] = useState<'carregando' | 'ok' | 'fechado' | 'erro'>(precisaCfg ? 'carregando' : 'ok');
  const [cfgTentativa, setCfgTentativa] = useState(0);
  const pronto = estadoCfg === 'ok';
  /** Um envio por vez: o clique duplo não manda dois pedidos (a mesma Idempotency-Key já protege no servidor). */
  const enviandoAgora = useRef(false);
  /** 409 `reserva_existente`: o telefone já tem reserva em aberto. A pessoa escolhe alterar a que tem (página
   *  /reservar/gerenciar/) ou fazer OUTRA de propósito (criarOutra) — nunca uma segunda sem querer. */
  const [jaTemReserva, setJaTemReserva] = useState(false);
  const criarOutra = useRef(false);

  const [cfg, setCfg] = useState<ReservaConfig>({ ambientes, pessoas: { min: 1, max: 20 }, antecedencia: { diasMax: DIAS_PADRAO }, exigeEmail: false });
  const [hoje, setHoje] = useState<Date | null>(null);
  const [ambiente, setAmbiente] = useState<string>(ambientes[0]?.id ?? '');
  /** ambiente que veio da seção “Escolha seu lugar”: o chip dele acende por um instante quando a comanda aparece */
  const [destaque, setDestaque] = useState(0);
  const [pessoas, setPessoas] = useState(2);
  const [data, setData] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(demo?.hora ?? null);
  const [horarios, setHorarios] = useState<Horarios>(horariosDemo(demo?.horarios));
  const [dados, setDados] = useState<DadosContato>({ nome: '', telefone: '', email: '', observacoes: '', consentimento: false, ...demo?.dados });
  const [erros, setErros] = useState<Record<string, string>>(demo?.erros ?? {});
  const [etapa, setEtapa] = useState<Etapa>(demo?.etapa ?? 'escolha');
  const [resultado, setResultado] = useState<ReservaCriada | null>(demo?.resultado ?? null);
  const [falha, setFalha] = useState<string>(demo?.falha ?? '');
  const [anuncio, setAnuncio] = useState('');
  /** Aviso junto do calendário (toque numa segunda-feira; data salva que deixou de valer por ser segunda). */
  const [avisoData, setAvisoData] = useState('');
  /** “Continuar” sem horário: o aviso aparece no passo do horário (antes, só o leitor de tela ouvia). */
  const [avisoHora, setAvisoHora] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const chave = useRef<string>(uuid());
  /** pedido (JSON) para o qual a chave atual foi criada */
  const chaveDe = useRef('');
  const topo = useRef<HTMLParagraphElement>(null);
  const passo4 = useRef<HTMLLegendElement>(null);
  // Campo de data (celular): o calendário começa fechado e abre dentro da comanda; um toque num dia escolhe e fecha.
  // No desktop (≥ 960 px) o calendário fica sempre aberto e o campo some (CSS: .data-campo / .data-painel).
  const [calAberto, setCalAberto] = useState(false);
  const campoData = useRef<HTMLButtonElement>(null);
  const passo3 = useRef<HTMLFieldSetElement>(null);
  /** fim do fieldset da data ANTES de o calendário abrir ou fechar (para o deslize do que vem abaixo) */
  const fimDaDataAntes = useRef<number | null>(null);
  /** horários + dados + botão: o bloco que desliza quando o calendário fecha */
  const resto = useRef<HTMLDivElement>(null);
  const mudarCal = (aberto: boolean) => {
    // só o fechamento (toque no dia) desliza; ao abrir, o calendário aparece e empurra o resto, como um menu
    fimDaDataAntes.current = aberto ? null : passo3.current?.getBoundingClientRect().bottom ?? null;
    setCalAberto(aberto);
  };
  // deslizarDepoisDaData — fechar o calendário muda a altura de uma vez (sem animar a altura quadro a quadro, que sobre o
  // papel com textura repinta a página toda e engasga no iPhone). O que vem abaixo do campo — um bloco só (.ticket__resto)
  // e a nota — volta à posição antiga e desliza até a nova só com transform: nada pula, e são poucas camadas a pintar.
  useLayoutEffect(() => {
    const antes = fimDaDataAntes.current;
    fimDaDataAntes.current = null;
    const fs = passo3.current;
    if (antes == null || !fs || typeof fs.animate !== 'function') return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'paused') return;
    const desvio = antes - fs.getBoundingClientRect().bottom;
    if (Math.abs(desvio) < 2) return;   // desktop: o calendário fica sempre aberto
    for (let e = fs.nextElementSibling; e; e = e.nextElementSibling) {
      (e as HTMLElement).animate([{ transform: `translateY(${desvio}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2, .7, .2, 1)' });
    }
  }, [calAberto]);
  const fecharCal = () => {
    mudarCal(false);
    const campo = campoData.current;
    if (!campo || !campo.offsetParent) return;
    // O foco volta ao campo SEM a rolagem que o focus() faz (no Safari, ela pulava a página no toque do dia). Só se o
    // campo ficou acima da tela (calendário rolado até o fim do mês) a página o traz de volta, com a rolagem do site.
    requestAnimationFrame(() => {
      campo.focus({ preventScroll: true });
      if (campo.getBoundingClientRect().top < 0) campo.scrollIntoView({ block: 'start' });
    });
  };
  /** O formulário de dados, depois de aberto, fica na tela: trocar a data (que zera o horário) não o desmonta. */
  const dadosAbertos = useRef(false);
  if (hora) dadosAbertos.current = true;
  const menos = useRef<HTMLButtonElement>(null);
  const mais = useRef<HTMLButtonElement>(null);

  const amb = cfg.ambientes.find((a) => a.id === ambiente);
  // nunca o id cru na tela: sem o ambiente na configuração, vale o nome que o próprio site dá a ele (cards da página)
  const nomeAmbiente = amb?.nome ?? ambientes.find((a) => a.id === ambiente)?.nome ?? '';
  const cfgAtual = useRef(cfg);
  cfgAtual.current = cfg;
  /** Limites de UMA reserva online no ambiente escolhido, vindos da API (pessoasMin/pessoasMax de /reservas/config).
   *  A vaga em cada horário (lotação somando as reservas) não é presumida aqui: vem de /reservas/disponibilidade, já com
   *  o número de pessoas, e o backend reconfere no envio. */
  const minPessoas = amb?.pessoasMin ?? cfg.pessoas.min;
  const maxPessoas = amb?.pessoasMax ?? cfg.pessoas.max;
  /** Dias sem nenhum horário neste ambiente (dia fechado, feriado, evento), segundo a API. */
  const fechadas = useMemo(() => new Set(amb?.datasFechadas ?? []), [amb]);
  /** No máximo do ambiente o “+” some; nada passa do limite (nem pelo estado: o envio confere `pessoasOk`). */
  const noMaximo = pessoas >= maxPessoas;
  const pessoasOk = pessoas >= minPessoas && pessoas <= maxPessoas;

  // Datas só no navegador (o HTML estático foi gerado em outro dia). Nenhuma data vem escolhida (2026-10-22): o campo
  // começa em “Escolher uma data” e os horários só são buscados depois da escolha.
  // Os estados de demonstração (/design-system/) continuam com hoje marcado, para mostrar horários e revisão completos.
  useEffect(() => { const d = hojeNoFuso(cfg.fusoHorario); setHoje(d); if (demo) setData(primeiraDataAberta(d)); }, [cfg.fusoHorario]);
  // Ambiente pedido por um “reservar aqui” (mesmo antes de a ilha carregar). Só vale se a comanda OFERECE esse ambiente
  // (a lista vem da API): um id que ela não conhece não desmarca a escolha atual nem chega à revisão (2026-12-12).
  useEffect(() => {
    const escolher = (id: string | undefined, trocouNaTela: boolean) => {
      if (!id || !cfgAtual.current.ambientes.some((a) => a.id === id)) return;
      setAmbiente(id);
      if (trocouNaTela) setHora(null);
      setDestaque((n) => n + 1);
    };
    escolher((window as unknown as { __ambarAmbiente?: string }).__ambarAmbiente, false);
    const ouvir = (ev: Event) => escolher((ev as CustomEvent<string>).detail, true);
    window.addEventListener('ambar:ambiente', ouvir);
    return () => window.removeEventListener('ambar:ambiente', ouvir);
  }, []);
  // Configuração vinda da API (ambientes, limites, antecedência, dias fechados). Fechada ou com erro, a comanda diz isso
  // e confere de novo quando a pessoa volta para a aba — abrir as reservas no backend não exige novo build do site.
  useEffect(() => {
    if (!api) return;
    let vivo = true;
    if (precisaCfg) setEstadoCfg('carregando');
    api.config()
      .then((c) => {
        if (!vivo) return;
        setCfg(c);
        setEstadoCfg('ok');
        setAmbiente((atual) => (c.ambientes.some((a) => a.id === atual) ? atual : c.ambientes[0]?.id ?? ''));
      })
      .catch((e) => { if (vivo && precisaCfg) setEstadoCfg(e instanceof ErroReserva && e.tipo === 'fechado' ? 'fechado' : 'erro'); });
    return () => { vivo = false; };
  }, [api, cfgTentativa]);
  useEffect(() => {
    if (real && (estadoCfg === 'fechado' || estadoCfg === 'erro')) medirErroReserva(estadoCfg === 'fechado' ? 'reservas_fechadas' : 'agenda_indisponivel', 'configuracao');
  }, [estadoCfg]);
  useEffect(() => {
    if (estadoCfg !== 'fechado' && estadoCfg !== 'erro') return;
    const conferir = () => { if (document.visibilityState === 'visible') setCfgTentativa((t) => t + 1); };
    document.addEventListener('visibilitychange', conferir);
    return () => document.removeEventListener('visibilitychange', conferir);
  }, [estadoCfg]);
  // Ao trocar de ambiente, o número de pessoas entra na faixa dele.
  useEffect(() => { setPessoas((n) => Math.min(maxPessoas, Math.max(minPessoas, n))); }, [minPessoas, maxPessoas]);
  /** A data escolhida ainda vale? (antes de PRIMEIRA_DATA, fora da janela ou fechada no ambiente: não) */
  const dataOk = !!data && !!hoje && (!!demo || dataPermitida(data, hoje, cfg.antecedencia.diasMax, fechadas));
  // A data escolhida deixou de valer (outro ambiente fechado nesse dia, virou o dia, estado antigo): volta a “Escolher uma data”.
  useEffect(() => {
    if (!data || !hoje || dataOk) return;
    setData(null); setHora(null); setHorarios({ estado: 'ocioso', lista: [] });
    const motivo = ehSegunda(data) ? MSG_SEGUNDA : 'Esta data não pode mais ser reservada. Escolha outra.';
    if (ehSegunda(data)) setAvisoData(MSG_SEGUNDA);
    if (etapa === 'revisao' || etapa === 'falha') { setEtapa('escolha'); setFalha(motivo); }
  }, [dataOk, data, hoje]);
  // Horários: buscados a cada mudança de ambiente, pessoas ou data. Requisições antigas são canceladas.
  useEffect(() => {
    if (!api || !pronto || !data || !dataOk || !ambiente || demo?.horarios) return;
    if (pessoas < minPessoas || pessoas > maxPessoas) { setHora(null); setHorarios({ estado: 'ocioso', lista: [] }); return; }
    const ctrl = new AbortController();
    setHora(null);
    // Troca de data, pessoas ou ambiente com horários na tela: a lista anterior fica (apagada e inerte) até a nova
    // chegar, sem esqueleto no lugar — a seção não encolhe nem cresce no meio da troca. Na 1ª busca, o esqueleto.
    setHorarios((h) => ({ estado: 'carregando', lista: h.estado === 'ok' || h.estado === 'carregando' ? h.lista : [] }));
    setAnuncio('Carregando horários…');
    api.disponibilidade({ data, pessoas, ambienteId: ambiente }, ctrl.signal)
      .then((d) => {
        const livres = d.horarios.filter((h) => h.disponivel).length;
        setHorarios({ estado: livres ? 'ok' : 'vazio', lista: d.horarios });
        setAnuncio(livres ? `${livres} horários disponíveis.` : 'Sem horários nesta data.');
        if (!livres && real) medirErroReserva('sem_horarios', 'horarios');
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        if (e instanceof ErroReserva && e.tipo === 'fechado') { setEstadoCfg('fechado'); return; }
        setHorarios({ estado: 'erro', lista: [], msg: e instanceof ErroReserva ? e.message : 'Não foi possível carregar os horários.' });
        if (real) medirErroReserva('horarios_falha', 'horarios', { codigo: e instanceof ErroReserva ? e.codigo : undefined });
      });
    return () => ctrl.abort();
  }, [api, pronto, data, dataOk, pessoas, ambiente, tentativa, minPessoas, maxPessoas]);
  // Revisão ("Confira sua reserva"), envio, falha e confirmação na comanda: a comanda sozinha na tela (CSS:
  // html[data-comanda-sozinha]), sem a landing acima para onde rolar — como a página /reserva-confirmada/. Ao voltar à
  // escolha ("Editar", 409, 422), a landing volta e a página fica na comanda. Rolagem sem a animação do site (o salto
  // é a troca de tela, não um passeio pela landing).
  const comanda = useRef<HTMLFormElement>(null);
  const sozinha = etapa !== 'escolha';
  useLayoutEffect(() => {
    if (demo) return;
    const raiz = document.documentElement;
    const semAnimar = (rolar: () => void) => { const antes = raiz.style.scrollBehavior; raiz.style.scrollBehavior = 'auto'; rolar(); raiz.style.scrollBehavior = antes; };
    if (sozinha) {
      raiz.dataset.comandaSozinha = '';
      semAnimar(() => scrollTo(0, 0));
    } else if (raiz.dataset.comandaSozinha !== undefined) {
      delete raiz.dataset.comandaSozinha;
      semAnimar(() => comanda.current?.scrollIntoView({ block: 'start' }));
    }
  }, [sozinha]);
  // Foco no topo da comanda a cada TROCA de etapa (leitor de tela e teclado); não na montagem.
  const montou = useRef(false);
  useEffect(() => { if (!montou.current) { montou.current = true; return; } if (etapa !== 'escolha') topo.current?.focus(); }, [etapa]);
  // 409/422 na confirmação devolvem à escolha com o aviso no topo: o foco vai para lá (no celular, o aviso fica à vista).
  useEffect(() => { if (etapa === 'escolha' && falha) topo.current?.focus(); }, [falha]);

  const dataTexto = data ? dataLonga.format(new Date(`${data}T12:00:00`)) : '';
  const mudarDado = (campo: keyof DadosContato) => (ev: Event) => {
    const alvo = ev.currentTarget as HTMLInputElement;
    const valor = campo === 'consentimento' ? alvo.checked : campo === 'telefone' ? mascaraTel(alvo.value) : alvo.value;
    setDados((d) => ({ ...d, [campo]: valor }));
    if (erros[campo]) { setErros((e) => { const n = { ...e }; delete n[campo]; return n; }); setAnuncio(''); }
  };

  const comecar = () => {
    if (!real || iniciou.current || etapa !== 'escolha') return;
    iniciou.current = true;
    medirInicioReserva(ambiente);
  };

  const continuar = (ev: Event) => {
    ev.preventDefault();
    if (!api || !pessoasOk) return;
    if (etapa === 'revisao' || etapa === 'falha') { enviar(); return; }
    if (!dataOk) {
      const msg = data && ehSegunda(data) ? MSG_SEGUNDA : 'Escolha uma data para continuar.';
      setAvisoData(msg); setData(null); setHora(null); setAnuncio(msg);
      passo3.current?.scrollIntoView({ block: 'center' });
      // o foco vai ao campo com erro (no celular, o campo da data; no desktop, o dia focável do calendário aberto)
      requestAnimationFrame(() => {
        const campo = campoData.current;
        const alvo = campo?.getClientRects().length ? campo : passo3.current?.querySelector<HTMLElement>('.cal__dia[tabindex="0"]');
        alvo?.focus({ preventScroll: true });
      });
      return;
    }
    if (!hora) {
      setAvisoHora(true); setAnuncio('Escolha um horário para continuar.'); passo4.current?.scrollIntoView({ block: 'center' });
      // o foco vai ao primeiro horário disponível (o aviso aparece logo acima dele)
      requestAnimationFrame(() => passo4.current?.parentElement?.querySelector<HTMLElement>('.chip[tabindex="0"]')?.focus({ preventScroll: true }));
      return;
    }
    const e = validar(dados, cfg.exigeEmail);
    setErros(e);
    if (Object.keys(e).length) {
      setAnuncio('Confira os campos destacados.');
      if (real) medirErroReserva('validacao', 'dados', { campos: Object.keys(e).join(',') });
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`#${px}-${Object.keys(e)[0]}`)?.focus());
      return;
    }
    // Chave nova só quando o pedido muda: voltar de uma falha (tempo esgotado, sem conexão) por "Editar" sem mexer em
    // nada reaproveita a chave, e o backend devolve a mesma reserva em vez de criar outra.
    const assinatura = JSON.stringify(pedido());
    if (assinatura !== chaveDe.current) { chave.current = uuid(); chaveDe.current = assinatura; }
    setEtapa('revisao');
    // a região viva não fica com o aviso da etapa anterior (“N horários disponíveis.”)
    setAnuncio('Confira sua reserva antes de confirmar.');
  };

  const pedido = () => ({
    ambienteId: ambiente, pessoas, data: data ?? '', hora: hora ?? '',
    nome: dados.nome.trim(), telefone: telefoneNacional(dados.telefone),
    email: dados.email.trim() || undefined, observacoes: dados.observacoes.trim() || undefined,
    consentimentoPrivacidade: true as const, origem: 'site' as const,
  });

  const enviar = async () => {
    // Segunda-feira nunca sai daqui, nem na demonstração (onde dataOk não confere a janela).
    if (!api || !data || !hora || !dataOk || ehSegunda(data) || !pessoasOk || enviandoAgora.current) return;
    enviandoAgora.current = true;
    setEtapa('enviando');
    setAnuncio('Enviando a reserva…');
    let saindo = false;
    try {
      // a origem da visita vai junto, fora da assinatura do pedido (não troca a chave de idempotência)
      const r = await api.criar({ ...pedido(), atribuicao: atribuicaoDaVisita(), ...(criarOutra.current ? { criarOutra: true } : {}) }, chave.current);
      // a próxima reserva (outra mesa, outro dia) nasce com chave nova
      chaveDe.current = '';
      criarOutra.current = false;
      // conversão (sem dados pessoais; lib/medicao/eventos.ts) — só aqui, depois da resposta de sucesso da API; nunca lança
      // erro. A troca de página espera o envio (no máximo ~0,9 s, só com ferramenta aceita) para a conversão não se perder.
      const conversao = modo === 'api' && !demo ? medirReserva(r, fusoCafe) : Promise.resolve();
      // No site (API real), a confirmação é uma página própria, sem a landing nem a comanda: a reserva vai para o
      // sessionStorage (sem dados pessoais) e a página é TROCADA (replace) — o “voltar” não reabre a comanda preenchida
      // e recarregar a confirmação não envia nada. Se o navegador recusar o armazenamento, a confirmação fica aqui mesmo.
      if (modo === 'api' && !demo && guardarConfirmacao({ ...agendaDe(r), fuso: fusoCafe })) {
        saindo = true;
        await conversao;
        location.replace(comUtm(ROTA_CONFIRMADA));   // os utm_* da entrada seguem até a confirmação
        return;
      }
      setResultado(r);
      setEtapa('confirmada');
      setAnuncio(r.status === 'confirmada'
        ? 'Reserva confirmada.'
        : 'Pedido de reserva recebido, aguardando a confirmação da equipe.');
    } catch (e) {
      const erro = e instanceof ErroReserva ? e : new ErroReserva('servidor', 'Não foi possível concluir. Tente de novo em instantes.');
      if (real) medirErroReserva(erro.tipo, 'envio', { codigo: erro.codigo });
      // A chave já foi usada com outros dados: a próxima confirmação leva uma chave nova (a antiga nunca passaria).
      if (erro.codigo === 'idempotencia_conflito') { chave.current = uuid(); chaveDe.current = JSON.stringify(pedido()); }
      if (erro.codigo === 'reserva_existente') { setJaTemReserva(true); setFalha(erro.message); setEtapa('falha'); setAnuncio(erro.message); return; }
      // As reservas foram fechadas enquanto a pessoa preenchia: nada foi registrado; a comanda passa ao estado fechado.
      if (erro.tipo === 'fechado') { setEtapa('escolha'); setHora(null); setEstadoCfg('fechado'); setAnuncio(erro.message); return; }
      if (erro.tipo === 'conflito') { setEtapa('escolha'); setHora(null); setTentativa((t) => t + 1); setAnuncio(erro.message); setFalha(erro.message); return; }
      if (erro.tipo === 'validacao' && Object.keys(erro.campos).length) {
        // Erro de um campo que não fica no formulário de dados (pessoas, data, hora…): mostrar no topo da comanda.
        const foraDosDados = ['pessoas', 'data', 'hora', 'ambienteId'].map((c) => erro.campos[c]).find(Boolean);
        setErros(erro.campos); setEtapa('escolha'); setFalha(foraDosDados ?? ''); setAnuncio(foraDosDados ?? erro.message);
        // Data ou horário recusados na confirmação (o prazo de 2 h passou, a agenda mudou): a lista mostrada ficou velha.
        if (erro.campos.data || erro.campos.hora) { setHora(null); setTentativa((t) => t + 1); }
        return;
      }
      // Tempo esgotado ou conexão caída: a reserva pode ter sido registrada. "Tentar de novo" usa a mesma chave e não
      // duplica — a pessoa precisa saber disso para não refazer por outro caminho.
      const incerto = erro.tipo === 'tempo' || erro.tipo === 'rede';
      const texto = incerto
        ? `${erro.message} A reserva pode já ter sido registrada: toque em “Tentar de novo” — se ela existir, não será duplicada.`
        : erro.message;
      setFalha(texto);
      setEtapa('falha');
      setAnuncio(texto);
    } finally {
      // indo para a página de confirmação: nada mais é enviado desta comanda até a troca de página
      if (!saindo) enviandoAgora.current = false;
    }
  };

  /** A reserva confirmada para as agendas e a página de confirmação: só o que o backend devolveu, mais o nome do ambiente. */
  const agendaDe = (r: ReservaCriada): ReservaAgenda => ({
    codigo: r.codigo, status: r.status, pessoas: r.pessoas, data: r.data, hora: r.hora, duracaoMin: r.duracaoMin,
    ambienteNome: cfg.ambientes.find((a) => a.id === r.ambienteId)?.nome ?? nomeAmbiente,
  });
  const fusoCafe = cfg.fusoHorario ?? FUSO_CAFE;

  /** O backend devolveu "pendente" (ambiente com aprovação da equipe): pedido recebido, não mesa garantida. */
  const pendente = etapa === 'confirmada' && resultado?.status === 'pendente';
  const carimbo = etapa === 'confirmada'
    ? { estado: 'reservado', texto: modo === 'simulado' ? 'simulado' : pendente ? 'recebido' : 'reservado' }
    : etapa === 'falha' ? { estado: 'erro', texto: 'tente de novo' }
    : { estado: undefined, texto: modo === 'indisponivel' || estadoCfg === 'fechado' ? 'em breve' : modo === 'simulado' ? 'simulação' : 'reserva' };

  const resumo = (
    <dl class="ticket__review">
      <div><dt>Ambiente</dt><dd>{nomeAmbiente}</dd></div>
      <div><dt>Pessoas</dt><dd>{pessoas}</dd></div>
      <div><dt>Data</dt><dd>{dataTexto}</dd></div>
      <div><dt>Horário</dt><dd>{hora}</dd></div>
      {/* dados pessoais mascarados nas gravações do Microsoft Clarity (o resto da revisão continua legível) */}
      {etapa !== 'confirmada' && <div data-clarity-mask="true"><dt>Nome</dt><dd>{dados.nome}</dd></div>}
      {etapa !== 'confirmada' && <div data-clarity-mask="true"><dt>Telefone</dt><dd>{dados.telefone}</dd></div>}
      {etapa !== 'confirmada' && dados.email.trim() && <div data-clarity-mask="true"><dt>E-mail</dt><dd>{dados.email.trim()}</dd></div>}
    </dl>
  );

  return (
    <form class="ticket" ref={comanda} data-modo={modo} data-etapa={etapa} onSubmit={continuar} onPointerDown={comecar} onFocusIn={comecar} noValidate aria-describedby={nota} aria-busy={etapa === 'enviando'}>
      <div class="stamp ticket__stamp" data-state={carimbo.estado} aria-hidden="true">{carimbo.texto}</div>
      <p class="ticket__title" ref={topo} tabIndex={-1}>
        {etapa === 'confirmada' ? (modo === 'simulado' ? 'Reserva simulada' : pendente ? 'Pedido recebido' : 'Mesa reservada') : etapa === 'escolha' ? 'Comanda de reserva' : 'Confira sua reserva'}
      </p>
      {modo === 'simulado' && <p class="ticket__sim" role="note">Simulação para testes — nenhuma reserva é feita e nada é enviado.</p>}

      {etapa === 'escolha' && estadoCfg === 'fechado' && (
        <p class="ticket__status" role="status">As reservas pelo site não estão abertas no momento.</p>
      )}
      {etapa === 'escolha' && estadoCfg === 'erro' && (
        <p class="ticket__status" data-tone="error" role="alert">
          Não foi possível carregar as reservas agora. <button type="button" class="ticket__link" onClick={() => setCfgTentativa((t) => t + 1)}>Tentar de novo</button>
        </p>
      )}
      {etapa === 'escolha' && (estadoCfg === 'ok' || estadoCfg === 'carregando') && (
        <>
          {falha && <p class="ticket__status" data-tone="error" role="alert">{falha}</p>}
          <fieldset key={`amb-${destaque}`} data-destaque={destaque ? '' : undefined}>
            <legend id={`${px}-l1`} data-done={api && ambiente ? '' : undefined}>01 · ambiente</legend>
            <Escolha id={`${px}-l1`} rotulo="Ambiente" valor={ambiente}
              opcoes={cfg.ambientes.map((a) => ({ valor: a.id, texto: a.nome }))}
              aoEscolher={(v) => { if (real && v !== ambiente) medirAmbiente(v); setAmbiente(v); setFalha(''); }} />
          </fieldset>
          <fieldset>
            <legend id={`${px}-l2`} data-done={api ? '' : undefined}>02 · pessoas</legend>
            <div class="stepper">
              <button type="button" ref={menos} aria-label="Menos uma pessoa" disabled={pessoas <= minPessoas} onClick={() => setPessoas((n) => Math.max(minPessoas, Math.min(n, maxPessoas) - 1))}>−</button>
              <output aria-live="polite" aria-labelledby={`${px}-l2`}>{pessoas}</output>
              {/* no máximo do ambiente o “+” some, sem aviso no lugar; o espaço fica, e o contador não sai do lugar */}
              <button type="button" ref={mais} aria-label="Mais uma pessoa" data-oculto={noMaximo ? '' : undefined} disabled={noMaximo}
                onClick={() => {
                  if (noMaximo) return;
                  setPessoas((n) => Math.min(maxPessoas, n + 1));
                  // quem chegou ao máximo pelo teclado não fica com o foco num botão que sumiu
                  if (pessoas + 1 >= maxPessoas && document.activeElement === mais.current) requestAnimationFrame(() => menos.current?.focus());
                }}>+</button>
            </div>
            {api && minPessoas > 1 && pessoas <= minPessoas && <p class="ticket__slots ticket__slots--after">{nomeAmbiente}: reservas a partir de {minPessoas} pessoas.</p>}
            {/* 2026-12-07: no máximo, o grupo maior tem para onde ir (antes o “+” sumia sem explicar) */}
            {api && noMaximo && <p class="ticket__slots ticket__slots--after" data-grupo-maior="">Mais de {maxPessoas} pessoas? <a href={linkWhatsApp('reserva')} target="_blank" rel="noopener" data-wa="reserva" data-marca="ambar" data-origem="reserva_grupo">Fale com a gente no WhatsApp</a>.</p>}
          </fieldset>
          <fieldset ref={passo3}>
            <legend id={`${px}-l3`} data-done={api && data ? '' : undefined}>03 · data</legend>
            <button type="button" class="data-campo" ref={campoData} aria-expanded={calAberto} aria-controls={`${px}-cal`}
              data-escolhida={data ? '' : undefined} onClick={() => mudarCal(!calAberto)}>
              <svg class="data-campo__icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 5.5h13a1.5 1.5 0 0 1 1.5 1.5v11.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5V7a1.5 1.5 0 0 1 1.5-1.5zM4 10h16M8.5 3.5v4M15.5 3.5v4" /><path class="data-campo__ponto" d="M8 14h.01M12 14h.01M16 14h.01" /></svg>
              <span class="data-campo__texto">{data ? dataTexto : 'Escolher uma data'}</span>
              <span class="data-campo__acao" aria-hidden="true">{data ? 'trocar' : ''}<i /></span>
            </button>
            <div class="data-painel" id={`${px}-cal`} data-aberto={calAberto ? '' : undefined}
              onKeyDown={(ev) => { if (ev.key === 'Escape' && calAberto) { ev.stopPropagation(); fecharCal(); } }}>
              {hoje && pronto
                ? <Calendario id={`${px}-l3`} hoje={hoje} diasMax={cfg.antecedencia.diasMax} fechadas={fechadas} valor={data}
                    aoEscolher={(v) => { if (real && v !== data) medirData({ ambienteId: ambiente, pessoas, data: v }, fusoCafe); setData(v); setFalha(''); setAvisoData(''); }} aoConfirmar={fecharCal}
                    aoRecusar={() => { setAvisoData(MSG_SEGUNDA); setAnuncio(MSG_SEGUNDA); }} />
                : <div class="cal cal--esqueleto" aria-hidden="true"><div class="cal__grade">{Array.from({ length: 35 }, () => <span class="cal__dia chip--skeleton" />)}</div></div>}
            </div>
            {avisoData && <p class="ticket__status ticket__status--data" data-tone="error" role="alert">{avisoData}</p>}
          </fieldset>
          {/* horários, dados e botão num bloco só: ao fechar o calendário, é ele que desliza (um elemento, uma camada) */}
          <div class="ticket__resto" ref={resto}>
          <fieldset aria-busy={horarios.estado === 'carregando'}>
            <legend id={`${px}-l4`} ref={passo4} data-done={hora ? '' : undefined}>04 · horário</legend>
            {!api && <p class="ticket__slots">Os horários aparecem aqui quando as reservas pelo site forem ativadas.</p>}
            {api && !pronto && <p class="ticket__slots">Carregando a agenda…</p>}
            {api && pronto && !data && !demo?.horarios && <p class="ticket__slots">Escolha uma data para ver os horários.</p>}
            {api && horarios.estado === 'carregando' && !horarios.lista.length && <><div class="chips" aria-hidden="true">{[0, 1, 2, 3].map(() => <span class="chip chip--skeleton" />)}</div><p class="ticket__slots ticket__slots--after">Carregando horários…</p></>}
            {api && horarios.estado === 'vazio' && <p class="ticket__slots">Sem horários nesta data para este ambiente. Tente outro dia ou outro ambiente.</p>}
            {avisoHora && !hora && horarios.estado === 'ok' && <p class="ticket__status ticket__status--data" data-tone="error" role="alert">Escolha um horário para continuar.</p>}
            {api && horarios.estado === 'erro' && <p class="ticket__status" data-tone="error" role="alert">{horarios.msg} <button type="button" class="ticket__link" onClick={() => setTentativa((t) => t + 1)}>Tentar de novo</button></p>}
            {api && (horarios.estado === 'ok' || (horarios.estado === 'carregando' && horarios.lista.length > 0)) && (
              <Escolha id={`${px}-l4`} rotulo="Horário" valor={hora} ocupado={horarios.estado === 'carregando'}
                opcoes={horarios.lista.map((h) => ({ valor: h.hora, texto: h.hora, desabilitado: !h.disponivel }))}
                aoEscolher={(v) => { setHora(v); setFalha(''); setAvisoHora(false); setAnuncio(''); if (real && data && v !== hora) medirDataHora({ ambienteId: ambiente, pessoas, data, hora: v }, fusoCafe); }} />
            )}
          </fieldset>
          {api && (hora || dadosAbertos.current) && (
            <fieldset class="ticket__dados" data-clarity-mask="true">
              <legend>05 · seus dados</legend>
              <div class="ticket__fields">
                <label class="field" data-invalid={erros.nome ? '' : undefined}>
                  <span class="field__label">Nome</span>
                  <input id={`${px}-nome`} class="field__input" autocomplete="name" maxLength={NOME_MAX} value={dados.nome} onInput={mudarDado('nome')} aria-invalid={!!erros.nome} aria-describedby={erros.nome ? `${px}-nome-erro` : undefined} />
                  <span class="field__error" id={`${px}-nome-erro`}>{erros.nome}</span>
                </label>
                <label class="field" data-invalid={erros.telefone ? '' : undefined}>
                  <span class="field__label">WhatsApp ou telefone</span>
                  <input id={`${px}-telefone`} class="field__input" type="tel" inputMode="tel" autocomplete="tel-national" placeholder="(00) 00000-0000" value={dados.telefone} onInput={mudarDado('telefone')} aria-invalid={!!erros.telefone} aria-describedby={erros.telefone ? `${px}-telefone-erro` : undefined} />
                  <span class="field__error" id={`${px}-telefone-erro`}>{erros.telefone}</span>
                </label>
                <label class="field" data-invalid={erros.email ? '' : undefined}>
                  <span class="field__label">E-mail {!cfg.exigeEmail && <small>(opcional)</small>}</span>
                  <input id={`${px}-email`} class="field__input" type="email" inputMode="email" autocomplete="email" required={cfg.exigeEmail} aria-required={cfg.exigeEmail} value={dados.email} onInput={mudarDado('email')} aria-invalid={!!erros.email} aria-describedby={erros.email ? `${px}-email-erro` : undefined} />
                  <span class="field__error" id={`${px}-email-erro`}>{erros.email}</span>
                </label>
                <label class="field">
                  <span class="field__label">Observações <small>(opcional)</small></span>
                  <textarea id={`${px}-observacoes`} class="field__input" rows={3} maxLength={300} value={dados.observacoes} onInput={mudarDado('observacoes')} placeholder="Aniversário, cadeirinha, restrição alimentar…" />
                </label>
                <label class="check" data-invalid={erros.consentimento ? '' : undefined}>
                  <input id={`${px}-consentimento`} type="checkbox" checked={dados.consentimento} onChange={mudarDado('consentimento')} aria-invalid={!!erros.consentimento} aria-describedby={`${px}-consentimento-erro`} />
                  <span>Concordo com o uso dos meus dados para esta reserva, conforme a <a href={privacidadeUrl}>política de privacidade</a>.</span>
                </label>
                <p class="ticket__slots">Vale só para esta reserva: não é cadastro no Clube Âmbar nem autorização para promoções.</p>
                {erros.consentimento && <span class="field__error field__error--block" id={`${px}-consentimento-erro`}>{erros.consentimento}</span>}
              </div>
            </fieldset>
          )}
          {api
            ? <button class="btn btn--wine btn--block" type="submit" disabled={!pronto}>Continuar</button>
            : <button class="btn btn--wine btn--block" type="button" disabled>Reservas online em breve</button>}
          </div>
        </>
      )}

      {(etapa === 'revisao' || etapa === 'enviando' || etapa === 'falha') && (
        <>
          {resumo}
          {etapa === 'falha' && <p class="ticket__status" data-tone={jaTemReserva ? undefined : 'error'} role="alert">{falha}</p>}
          {etapa === 'falha' && jaTemReserva ? (
            <div class="ticket__actions">
              <a class="btn btn--wine btn--block" href={ROTA_GERENCIAR}>Alterar minha reserva</a>
              <button class="btn btn--butter btn--block" type="button" onClick={() => { criarOutra.current = true; setJaTemReserva(false); setFalha(''); enviar(); }}>Fazer outra reserva</button>
              <button class="ticket__link" type="button" onClick={() => { setJaTemReserva(false); setEtapa('escolha'); setFalha(''); }}>Voltar</button>
            </div>
          ) : (
          <div class="ticket__actions">
            <button class="btn btn--wine btn--block" type="submit" disabled={etapa === 'enviando'}>
              {etapa === 'enviando' ? 'Enviando…' : etapa === 'falha' ? 'Tentar de novo' : 'Confirmar reserva'}
            </button>
            <button class="ticket__link" type="button" disabled={etapa === 'enviando'} onClick={() => { setEtapa('escolha'); setFalha(''); }}>Editar</button>
          </div>
          )}
        </>
      )}

      {etapa === 'confirmada' && resultado && (
        <>
          {/* o código da reserva não aparece para o cliente (fica no sistema, no UID do .ics e no painel) */}
          <p class="ticket__status" role="status">
            {pendente
              ? 'Recebemos seu pedido. A reserva só vale depois de aprovada pela equipe do Âmbar.'
              : 'Tudo certo! Sua reserva está registrada.'}
          </p>
          {resumo}
          <div class="ticket__actions">
            {/* abre o Google Agenda com o evento preenchido; nada é baixado */}
            <a class="btn btn--wine btn--block" href={linkGoogleAgenda(agendaDe(resultado), fusoCafe)} target="_blank" rel="noopener">Adicionar à agenda</a>
            {/* nova reserva: mesmos nome e telefone, mas o aceite da política é dado de novo */}
            <button class="ticket__link" type="button" onClick={() => { setResultado(null); setHora(null); setDados((d) => ({ ...d, consentimento: false })); setEtapa('escolha'); setTentativa((t) => t + 1); }}>Fazer outra reserva</button>
          </div>
          {resultado.clube?.convite && resultado.clube.url && (
            <aside class="ticket__clube" aria-label="Convite opcional ao Clube Âmbar">
              <p><strong>Conheça o Clube Âmbar.</strong> Pontos a cada compra no café. É opcional e não muda nada na sua reserva.</p>
              <a class="ticket__link" href={resultado.clube.url}>Ver o Clube</a>
            </aside>
          )}
        </>
      )}

      <p class="ticket__note" id={nota}>
        {modo === 'indisponivel' && 'As reservas pelo site ainda não estão ativas. Nada é enviado.'}
        {modo === 'simulado' && 'Simulação: nenhum dado sai deste navegador.'}
        {modo === 'api' && etapa === 'escolha' && estadoCfg !== 'erro' && (estadoCfg === 'fechado' ? 'Nada é enviado por esta comanda enquanto as reservas estão fechadas.' : 'Você confere tudo antes de confirmar.')}
      </p>
      <p class="visually-hidden" aria-live="polite">{anuncio}</p>
    </form>
  );
}
