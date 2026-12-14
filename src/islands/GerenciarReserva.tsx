/** @jsxImportSource preact */
// /reservar/gerenciar/ — autoatendimento (13/12/2026): a pessoa abre a PRÓPRIA reserva e altera data, horário, ambiente ou
// pessoas — a mesma reserva, mesmo código —, cancela ou confirma a presença. Três jeitos de abrir:
//  1. link privado do botão “Gerenciar minha reserva” (WhatsApp, ?token=…): a página tira o token da barra de endereço
//     ANTES de qualquer ferramenta de medição carregar (script no <head> de reservar/gerenciar.astro → window
//     .__ambarLinkReserva) e o troca por um token de sessão (POST /gerenciar/link). Abrir o link não muda nada sozinho;
//  2. telefone + código enviado pelo WhatsApp (config `gerenciarPorTelefone`): /gerenciar/codigo responde SEMPRE a mesma
//     coisa (não revela se há reserva) e /gerenciar/verificar devolve as reservas em aberto, cada uma com o seu token;
//  3. sem a verificação pelo telefone ligada: código da reserva + telefone (/gerenciar/acesso), como antes.
// Toda alteração, cancelamento ou confirmação de presença exige um clique explícito. O token de sessão (30 min) fica só
// na memória desta página (nada no navegador). Medição: reservation_changed / _cancelled / _presence_confirmed — nunca
// reservation_confirmed (a conversão é só a reserva nova) e nunca código, token ou telefone.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErroReserva, type ReservaConfig, type ReservaGerenciada } from '../lib/reservas/contrato';
import { criarApiHttp, criarGerenciarHttp } from '../lib/reservas/http';
import { dataPermitida, ehSegunda, hojeNoFuso, MSG_SEGUNDA } from '../lib/reservas/datas';
import { mascaraTel, telefoneNacional } from '../lib/telefone';
import { medirGestaoReserva } from '../lib/medicao/eventos';
import { linkWhatsApp } from '../data/whatsapp';
import { Calendario } from '../components/reserva/Calendario';
import { Escolha } from '../components/reserva/Escolha';

type Etapa = 'iniciando' | 'telefone' | 'codigo' | 'escolher' | 'acesso' | 'reserva' | 'alterar' | 'cancelar' | 'pronto';
const FUSO = 'America/Fortaleza';
const dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const longa = (d: string) => dataLonga.format(new Date(`${d}T12:00:00`));
const MSG_LINK_EXPIRADO = 'Este link não vale mais (venceu ou foi substituído). Abra a reserva por aqui.';
const MSG_CODIGO_INVALIDO = 'Código incorreto ou vencido. Confira o código recebido no WhatsApp ou peça outro.';
const MSG_GENERICA = 'Não foi possível concluir. Tente de novo em instantes.';
/** Situações em que a pessoa ainda pode confirmar a presença (backend estados.py: pendente só a equipe confirma). */
const CONFIRMAVEIS = new Set(['confirmada', 'lembrada']);

const mensagem = (e: unknown) => (e instanceof ErroReserva ? e.message : MSG_GENERICA);

/** “AAAA-MM-DD HH:MM” agora, no fuso do café — para saber se a reserva ainda não começou. */
function agoraNoFuso(fuso: string): string {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
  } catch {
    return new Date().toISOString().slice(0, 16).replace('T', ' ');
  }
}

/** Token do link do WhatsApp, deixado pelo script do <head> (já fora da barra de endereço). Lido uma vez e apagado. */
function tokenDoLink(): string {
  try {
    const w = window as unknown as { __ambarLinkReserva?: string };
    const t = w.__ambarLinkReserva ?? '';
    delete w.__ambarLinkReserva;
    return t;
  } catch {
    return '';
  }
}

export default function GerenciarReserva({ apiUrl }: { apiUrl?: string }) {
  const api = useMemo(() => (apiUrl ? criarGerenciarHttp(apiUrl) : null), [apiUrl]);
  const site = useMemo(() => (apiUrl ? criarApiHttp(apiUrl) : null), [apiUrl]);
  const [etapa, setEtapa] = useState<Etapa>('iniciando');
  /** jeito de abrir sem o link: pelo telefone (código no WhatsApp) ou com o código da reserva + telefone */
  const [porTelefone, setPorTelefone] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [telefone, setTelefone] = useState('');
  const [codigoVerificacao, setCodigoVerificacao] = useState('');
  const [enviado, setEnviado] = useState('');
  const [opcoes, setOpcoes] = useState<ReservaGerenciada[]>([]);
  const [token, setToken] = useState('');
  const [reserva, setReserva] = useState<ReservaGerenciada | null>(null);
  const [cfg, setCfg] = useState<ReservaConfig | null>(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // alteração
  const [ambiente, setAmbiente] = useState('');
  const [pessoas, setPessoas] = useState(2);
  const [data, setData] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const [horarios, setHorarios] = useState<{ hora: string; disponivel: boolean }[] | null>(null);

  const fuso = cfg?.fusoHorario ?? FUSO;
  const hoje = useMemo(() => hojeNoFuso(cfg?.fusoHorario), [cfg]);
  const amb = cfg?.ambientes.find((a) => a.id === ambiente);
  const fechadas = useMemo(() => new Set(amb?.datasFechadas ?? []), [amb]);

  const abrir = (r: ReservaGerenciada) => { setToken(r.token ?? ''); setReserva(r); setErro(''); setAviso(''); setEtapa('reserva'); };
  const irPara = (e: Etapa) => { setErro(''); setEtapa(e); };

  // 1ª carga: a configuração (diz se a verificação pelo telefone está ligada) e, se veio do WhatsApp, o link privado
  useEffect(() => {
    if (!api || !site) return;
    const link = tokenDoLink();
    let vivo = true;
    (async () => {
      const c = await site.config().catch(() => null);
      if (!vivo) return;
      if (c) setCfg(c);
      const telefoneLigado = !!c?.gerenciarPorTelefone;
      setPorTelefone(telefoneLigado);
      if (link) {
        try {
          const r = await api.link(link);
          if (vivo) abrir(r);
          return;
        } catch (e) {
          if (!vivo) return;
          setErro(e instanceof ErroReserva && e.codigo === 'acesso_expirado' ? MSG_LINK_EXPIRADO : mensagem(e));
        }
      }
      setEtapa(telefoneLigado ? 'telefone' : 'acesso');
    })();
    return () => { vivo = false; };
  }, [api, site]);

  const falhou = (e: unknown) => {
    if (e instanceof ErroReserva && e.codigo === 'acesso_expirado') {
      setToken(''); setReserva(null); setEtapa(porTelefone ? 'telefone' : 'acesso');
      setErro(porTelefone ? 'O acesso à reserva expirou. Confirme seu telefone de novo.' : e.message);
      return;
    }
    setErro(mensagem(e));
  };

  // 3. código da reserva + telefone (como antes)
  const acessar = async (ev: Event) => {
    ev.preventDefault();
    if (!api || ocupado) return;
    setErro(''); setOcupado(true);
    try { abrir(await api.acessar(codigo.trim(), telefone)); } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  // 2. telefone → código pelo WhatsApp → reservas em aberto
  const pedirCodigo = async (ev?: Event) => {
    ev?.preventDefault();
    if (!api || ocupado) return;
    setErro(''); setOcupado(true);
    try {
      const r = await api.pedirCodigo(telefoneNacional(telefone));
      setEnviado(r.mensagem || 'Se houver reserva em aberto para esse número, enviaremos um código pelo WhatsApp.');
      setCodigoVerificacao(''); setEtapa('codigo');
    } catch (e) {
      // a verificação pelo WhatsApp ainda não está ligada no backend: volta ao jeito antigo (código da reserva + telefone)
      if (e instanceof ErroReserva && e.codigo === 'verificacao_indisponivel') {
        setPorTelefone(false); setEtapa('acesso');
        setErro('A verificação pelo WhatsApp não está disponível agora. Abra a reserva com o código que chegou na confirmação.');
        return;
      }
      falhou(e);
    } finally { setOcupado(false); }
  };

  const verificar = async (ev: Event) => {
    ev.preventDefault();
    if (!api || ocupado) return;
    setErro(''); setOcupado(true);
    try {
      const { reservas } = await api.verificar(telefoneNacional(telefone), codigoVerificacao.trim());
      if (reservas.length === 1) abrir(reservas[0]);
      else { setOpcoes(reservas); setEtapa('escolher'); }
    } catch (e) {
      if (e instanceof ErroReserva && e.codigo === 'codigo_invalido') setErro(MSG_CODIGO_INVALIDO); else falhou(e);
    } finally { setOcupado(false); }
  };

  const abrirAlteracao = () => {
    if (!reserva) return;
    setAmbiente(reserva.ambienteId); setPessoas(reserva.pessoas); setData(reserva.data); setHora(reserva.hora.slice(0, 5));
    setErro(''); setAviso(''); setEtapa('alterar');
  };

  // horários da combinação escolhida, sem contar a própria reserva
  useEffect(() => {
    if (etapa !== 'alterar' || !api || !token || !data || !ambiente) { setHorarios(null); return; }
    if (ehSegunda(data)) { setHorarios([]); setAviso(MSG_SEGUNDA); return; }
    const ctrl = new AbortController();
    setHorarios(null);
    api.disponibilidade(token, { data, pessoas, ambienteId: ambiente }, ctrl.signal)
      .then((d) => { setHorarios(d.horarios); setAviso(d.horarios.some((h) => h.disponivel) ? '' : 'Sem horários nesta data para este ambiente. Tente outro dia ou outro ambiente.'); })
      .catch((e) => { if (!(e instanceof DOMException)) { setHorarios([]); falhou(e); } });
    return () => ctrl.abort();
  }, [etapa, data, ambiente, pessoas, token]);

  const salvar = async () => {
    if (!api || !reserva || !data || !hora || ocupado) return;
    const mudancas = {
      ...(ambiente !== reserva.ambienteId ? { ambienteId: ambiente } : {}),
      ...(pessoas !== reserva.pessoas ? { pessoas } : {}),
      ...(data !== reserva.data ? { data } : {}),
      ...(hora !== reserva.hora.slice(0, 5) ? { hora } : {}),
    };
    if (!Object.keys(mudancas).length) { setEtapa('reserva'); return; }
    setErro(''); setOcupado(true);
    try {
      const r = await api.alterar(token, mudancas);
      setReserva(r); setAviso('Reserva alterada. Os lembretes passam a valer para o novo horário.'); setEtapa('pronto');
      medirGestaoReserva('reservation_changed', r, fuso);
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  const cancelar = async () => {
    if (!api || ocupado) return;
    setErro(''); setOcupado(true);
    try {
      const r = await api.cancelar(token);
      setReserva(r); setAviso('Reserva cancelada.'); setEtapa('pronto');
      medirGestaoReserva('reservation_cancelled', r, fuso);
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  const confirmarPresenca = async () => {
    if (!api || ocupado) return;
    setErro(''); setOcupado(true);
    try {
      const r = await api.confirmarPresenca(token);
      setReserva(r); setAviso('Presença confirmada. Até breve!'); setEtapa('pronto');
      medirGestaoReserva('reservation_presence_confirmed', r, fuso);
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  // ajuda humana em toda etapa: o número comercial único, com a mensagem de reserva existente
  const ajuda = (
    <p class="ticket__slots">Precisa de ajuda? <a href={linkWhatsApp('gerenciar')} target="_blank" rel="noopener" data-wa="gerenciar" data-marca="ambar" data-origem="gerenciar_reserva">Fale com a equipe no WhatsApp</a>.</p>
  );

  if (!api) return <article class="ticket"><h1 class="ticket__title">Gerenciar reserva</h1><p class="ticket__slots">Indisponível no momento.</p>{ajuda}</article>;

  const naoComecou = !!reserva && `${reserva.data} ${reserva.hora.slice(0, 5)}` > agoraNoFuso(fuso);
  // o backend decide (podeConfirmarPresenca); sem o campo (backend anterior), a situação e o horário decidem
  const podeConfirmar = !!reserva && (typeof reserva.podeConfirmarPresenca === 'boolean' ? reserva.podeConfirmarPresenca : CONFIRMAVEIS.has(reserva.status) && naoComecou);
  const telefoneValido = telefone.replace(/\D/g, '').length >= 10;

  const resumo = reserva && (
    <dl class="ticket__review">
      <div><dt>Código</dt><dd>{reserva.codigo}</dd></div>
      <div><dt>Ambiente</dt><dd>{reserva.ambienteNome}</dd></div>
      <div><dt>Pessoas</dt><dd>{reserva.pessoas}</dd></div>
      <div><dt>Data</dt><dd>{longa(reserva.data)}</dd></div>
      <div><dt>Horário</dt><dd>{reserva.hora.slice(0, 5)}</dd></div>
      {reserva.status === 'pendente' && <div><dt>Situação</dt><dd>Aguardando aprovação da equipe</dd></div>}
      {reserva.status === 'reconfirmada' && <div><dt>Situação</dt><dd>Presença confirmada</dd></div>}
    </dl>
  );

  return (
    <article class="ticket" aria-labelledby="gr-titulo" data-clarity-mask="true">
      <h1 class="ticket__title" id="gr-titulo">{etapa === 'pronto' && reserva?.status === 'cancelada' ? 'Reserva cancelada' : 'Gerenciar reserva'}</h1>
      {erro && <p class="ticket__status" data-tone="error" role="alert">{erro}</p>}

      {etapa === 'iniciando' && <p class="ticket__slots" role="status">Abrindo…</p>}

      {etapa === 'telefone' && (
        <form onSubmit={pedirCodigo} noValidate>
          <p class="ticket__slots">Informe o telefone da reserva. Enviaremos um código pelo WhatsApp para abrir sua reserva.</p>
          <div class="ticket__fields">
            <label class="field">
              <span class="field__label">WhatsApp ou telefone</span>
              <input class="field__input" type="tel" inputMode="tel" autocomplete="tel-national" placeholder="(00) 00000-0000" value={telefone} onInput={(e) => setTelefone(mascaraTel((e.target as HTMLInputElement).value))} required />
            </label>
          </div>
          <div class="ticket__actions">
            <button class="btn btn--wine btn--block" type="submit" disabled={ocupado || !telefoneValido}>{ocupado ? 'Enviando…' : 'Receber código no WhatsApp'}</button>
            <button class="ticket__link" type="button" onClick={() => irPara('acesso')}>Tenho o código da reserva</button>
            <a class="ticket__link" href="/reservar/#reservar">Fazer uma reserva nova</a>
          </div>
        </form>
      )}

      {etapa === 'codigo' && (
        <form onSubmit={verificar} noValidate>
          <p class="ticket__slots" role="status">{enviado}</p>
          <div class="ticket__fields">
            <label class="field">
              <span class="field__label">Código recebido</span>
              <input class="field__input" inputMode="numeric" autocomplete="one-time-code" maxLength={10} value={codigoVerificacao} onInput={(e) => setCodigoVerificacao((e.target as HTMLInputElement).value.replace(/\s/g, ''))} required />
            </label>
          </div>
          <div class="ticket__actions">
            <button class="btn btn--wine btn--block" type="submit" disabled={ocupado || codigoVerificacao.trim().length < 4}>{ocupado ? 'Conferindo…' : 'Abrir minha reserva'}</button>
            <button class="ticket__link" type="button" disabled={ocupado} onClick={() => pedirCodigo()}>Enviar outro código</button>
            <button class="ticket__link" type="button" onClick={() => irPara('telefone')}>Trocar o telefone</button>
          </div>
        </form>
      )}

      {etapa === 'escolher' && (opcoes.length ? (
        <>
          <p class="ticket__slots">Este telefone tem {opcoes.length} reservas em aberto. Qual você quer abrir?</p>
          <div class="ticket__actions">
            {opcoes.map((r) => (
              <button class="btn btn--butter btn--block" type="button" onClick={() => abrir(r)}>
                {longa(r.data)} · {r.hora.slice(0, 5)} · {r.ambienteNome} · {r.pessoas} {r.pessoas === 1 ? 'pessoa' : 'pessoas'}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p class="ticket__status" role="status">Não encontramos reserva em aberto para este telefone.</p>
          <div class="ticket__actions">
            <a class="btn btn--wine btn--block" href="/reservar/#reservar">Fazer uma reserva</a>
            <button class="ticket__link" type="button" onClick={() => irPara('telefone')}>Tentar outro telefone</button>
          </div>
        </>
      ))}

      {etapa === 'acesso' && (
        <form onSubmit={acessar} noValidate>
          <p class="ticket__slots">Use o código que chegou no WhatsApp de confirmação (ex.: AMB-3K7Q2P) e o telefone da reserva.</p>
          <div class="ticket__fields">
            <label class="field">
              <span class="field__label">Código da reserva</span>
              <input class="field__input" autocomplete="off" autocapitalize="characters" maxLength={20} value={codigo} onInput={(e) => setCodigo((e.target as HTMLInputElement).value.toUpperCase())} required />
            </label>
            <label class="field">
              <span class="field__label">WhatsApp ou telefone</span>
              <input class="field__input" type="tel" inputMode="tel" autocomplete="tel-national" placeholder="(00) 00000-0000" value={telefone} onInput={(e) => setTelefone(mascaraTel((e.target as HTMLInputElement).value))} required />
            </label>
          </div>
          <div class="ticket__actions">
            <button class="btn btn--wine btn--block" type="submit" disabled={ocupado || codigo.trim().length < 4 || !telefoneValido}>{ocupado ? 'Procurando…' : 'Abrir minha reserva'}</button>
            {porTelefone && <button class="ticket__link" type="button" onClick={() => irPara('telefone')}>Receber um código no WhatsApp</button>}
            <a class="ticket__link" href="/reservar/#reservar">Fazer uma reserva nova</a>
          </div>
        </form>
      )}

      {etapa === 'reserva' && reserva && (
        <>
          {resumo}
          <div class="ticket__actions">
            {podeConfirmar && <button class="btn btn--wine btn--block" type="button" disabled={ocupado} onClick={confirmarPresenca}>{ocupado ? 'Confirmando…' : 'Confirmar presença'}</button>}
            <button class={podeConfirmar ? 'btn btn--butter btn--block' : 'btn btn--wine btn--block'} type="button" onClick={abrirAlteracao}>Alterar data, horário, ambiente ou pessoas</button>
            <button class="btn btn--butter btn--block" type="button" onClick={() => irPara('cancelar')}>Cancelar reserva</button>
            <a class="ticket__link" href="/reservar/#reservar">Fazer outra reserva</a>
          </div>
        </>
      )}

      {etapa === 'cancelar' && reserva && (
        <>
          {resumo}
          <p class="ticket__status" role="status">Cancelar libera o lugar para outras pessoas. Quer mesmo cancelar?</p>
          <div class="ticket__actions">
            <button class="btn btn--wine btn--block" type="button" disabled={ocupado} onClick={cancelar}>{ocupado ? 'Cancelando…' : 'Sim, cancelar reserva'}</button>
            <button class="ticket__link" type="button" onClick={() => setEtapa('reserva')}>Voltar</button>
          </div>
        </>
      )}

      {etapa === 'alterar' && reserva && (
        <>
          <div class="ticket__fields">
            <label class="field">
              <span class="field__label">Ambiente</span>
              <select class="field__input" value={ambiente} onChange={(e) => { setAmbiente((e.target as HTMLSelectElement).value); setHora(null); }}>
                {(cfg?.ambientes ?? [{ id: reserva.ambienteId, nome: reserva.ambienteNome }]).map((a) => <option value={a.id}>{a.nome}</option>)}
              </select>
            </label>
            <label class="field">
              <span class="field__label">Pessoas</span>
              <input class="field__input" type="number" inputMode="numeric" min={amb?.pessoasMin ?? 1} max={amb?.pessoasMax ?? 30} value={pessoas}
                onInput={(e) => { const n = Number((e.target as HTMLInputElement).value); if (n > 0) { setPessoas(n); setHora(null); } }} />
            </label>
          </div>
          {cfg && (
            <Calendario id="gr-cal" hoje={hoje} diasMax={cfg.antecedencia.diasMax} fechadas={fechadas} valor={data}
              aoEscolher={(v) => { if (dataPermitida(v, hoje, cfg.antecedencia.diasMax, fechadas)) { setData(v); setHora(null); } }} />
          )}
          {horarios === null && data && <p class="ticket__slots">Carregando horários…</p>}
          {horarios && horarios.length > 0 && (
            <Escolha id="gr-horas" rotulo="Horário" valor={hora}
              opcoes={horarios.map((h) => ({ valor: h.hora, texto: h.hora, desabilitado: !h.disponivel }))}
              aoEscolher={(v) => setHora(v)} />
          )}
          {aviso && <p class="ticket__slots">{aviso}</p>}
          <div class="ticket__actions">
            <button class="btn btn--wine btn--block" type="button" disabled={ocupado || !data || !hora} onClick={salvar}>{ocupado ? 'Salvando…' : 'Salvar alteração'}</button>
            <button class="ticket__link" type="button" onClick={() => { setErro(''); setAviso(''); setEtapa('reserva'); }}>Voltar sem alterar</button>
          </div>
        </>
      )}

      {etapa === 'pronto' && reserva && (
        <>
          <p class="ticket__status" role="status">{aviso}</p>
          {reserva.status !== 'cancelada' && resumo}
          <div class="ticket__actions">
            <a class="ticket__link" href="/">Voltar ao início</a>
          </div>
        </>
      )}

      {ajuda}
    </article>
  );
}
