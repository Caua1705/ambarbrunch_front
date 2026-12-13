/** @jsxImportSource preact */
// /reservar/gerenciar/ — autoatendimento (13/12/2026): a pessoa abre a PRÓPRIA reserva com o código (enviado no WhatsApp
// de confirmação) + o telefone da reserva, e altera data, horário, ambiente ou pessoas — a mesma reserva, mesmo código —
// ou cancela. A API confere agenda, antecedência e lotação na mesma transação; os horários mostrados não contam a própria
// reserva como ocupação. O token (30 min) fica só na memória desta página.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErroReserva, type ReservaConfig, type ReservaGerenciada } from '../lib/reservas/contrato';
import { criarApiHttp, criarGerenciarHttp } from '../lib/reservas/http';
import { dataPermitida, ehSegunda, hojeNoFuso, MSG_SEGUNDA } from '../lib/reservas/datas';
import { mascaraTel } from '../lib/telefone';
import { Calendario } from '../components/reserva/Calendario';
import { Escolha } from '../components/reserva/Escolha';

type Etapa = 'acesso' | 'reserva' | 'alterar' | 'cancelar' | 'pronto';
const dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const longa = (d: string) => dataLonga.format(new Date(`${d}T12:00:00`));

export default function GerenciarReserva({ apiUrl }: { apiUrl?: string }) {
  const api = useMemo(() => (apiUrl ? criarGerenciarHttp(apiUrl) : null), [apiUrl]);
  const site = useMemo(() => (apiUrl ? criarApiHttp(apiUrl) : null), [apiUrl]);
  const [etapa, setEtapa] = useState<Etapa>('acesso');
  const [codigo, setCodigo] = useState('');
  const [telefone, setTelefone] = useState('');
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

  const hoje = useMemo(() => hojeNoFuso(cfg?.fusoHorario), [cfg]);
  const amb = cfg?.ambientes.find((a) => a.id === ambiente);
  const fechadas = useMemo(() => new Set(amb?.datasFechadas ?? []), [amb]);

  const falhou = (e: unknown) => {
    const msg = e instanceof ErroReserva ? e.message : 'Não foi possível concluir. Tente de novo em instantes.';
    if (e instanceof ErroReserva && e.codigo === 'acesso_expirado') { setEtapa('acesso'); setToken(''); }
    setErro(msg);
  };

  const acessar = async (ev: Event) => {
    ev.preventDefault();
    if (!api || ocupado) return;
    setErro(''); setOcupado(true);
    try {
      const r = await api.acessar(codigo.trim(), telefone);
      setToken(r.token ?? ''); setReserva(r); setEtapa('reserva');
      if (!cfg && site) site.config().then(setCfg).catch(() => setCfg(null));
    } catch (e) { falhou(e); } finally { setOcupado(false); }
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
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  const cancelar = async () => {
    if (!api || ocupado) return;
    setErro(''); setOcupado(true);
    try {
      const r = await api.cancelar(token);
      setReserva(r); setAviso('Reserva cancelada.'); setEtapa('pronto');
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  if (!api) return <article class="ticket"><h1 class="ticket__title">Gerenciar reserva</h1><p class="ticket__slots">Indisponível no momento. Fale com a equipe pelo WhatsApp.</p></article>;

  const resumo = reserva && (
    <dl class="ticket__review">
      <div><dt>Código</dt><dd>{reserva.codigo}</dd></div>
      <div><dt>Ambiente</dt><dd>{reserva.ambienteNome}</dd></div>
      <div><dt>Pessoas</dt><dd>{reserva.pessoas}</dd></div>
      <div><dt>Data</dt><dd>{longa(reserva.data)}</dd></div>
      <div><dt>Horário</dt><dd>{reserva.hora.slice(0, 5)}</dd></div>
      {reserva.status === 'pendente' && <div><dt>Situação</dt><dd>Aguardando aprovação da equipe</dd></div>}
    </dl>
  );

  return (
    <article class="ticket" aria-labelledby="gr-titulo" data-clarity-mask="true">
      <h1 class="ticket__title" id="gr-titulo">{etapa === 'pronto' && reserva?.status === 'cancelada' ? 'Reserva cancelada' : 'Gerenciar reserva'}</h1>
      {erro && <p class="ticket__status" data-tone="error" role="alert">{erro}</p>}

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
            <button class="btn btn--wine btn--block" type="submit" disabled={ocupado || codigo.trim().length < 4 || telefone.replace(/\D/g, '').length < 10}>{ocupado ? 'Procurando…' : 'Abrir minha reserva'}</button>
            <a class="ticket__link" href="/reservar/#reservar">Fazer uma reserva nova</a>
          </div>
        </form>
      )}

      {etapa === 'reserva' && reserva && (
        <>
          {resumo}
          <div class="ticket__actions">
            <button class="btn btn--wine btn--block" type="button" onClick={abrirAlteracao}>Alterar data, horário, ambiente ou pessoas</button>
            <button class="btn btn--butter btn--block" type="button" onClick={() => { setErro(''); setEtapa('cancelar'); }}>Cancelar reserva</button>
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
    </article>
  );
}
