// Semana no tablet (aba "Semana" da agenda do Modo Operação): as reservas de hoje até 6 dias à frente, agrupadas por dia.
// Só consulta: a chegada continua só no dia, pelas abas Próximas/Dia inteiro. Dados de GET /reservas (o backend já
// deixa o Atendente ler de hoje até 14 dias à frente e esconde telefone/e-mail de quem não vê o contato).
import { useState } from 'preact/hooks';
import { Users, MapPin, MessageSquareText, CalendarCheck } from 'lucide-preact';
import type { ReservaPainel } from '../../lib/tipos/reservas';
import { useConsulta } from '../../lib/consulta';
import { reservas } from '../../lib/api/reservas';
import { hojeISO, somarDias, dataLonga, hora, plural } from '../../lib/formato';
import { Gaveta } from '../../ui/camadas';
import { Situacao } from '../../ui/base';
import { Falha, Vazio } from '../../ui/estados';
import { CANAL, STATUS, statusDe } from '../reservas/comum';

export const DIAS_DA_SEMANA = 7;
const RELER_MS = 60_000;

const nomeDe = (r: ReservaPainel) => r.contato_nome?.trim() || 'Cliente';

function tituloDia(d: string, hoje: string) {
  if (d === hoje) return `Hoje · ${dataLonga(d)}`;
  if (d === somarDias(hoje, 1)) return `Amanhã · ${dataLonga(d)}`;
  return dataLonga(d);
}

export function Semana({ unidade, ambiente }: { unidade: string; ambiente: string }) {
  const hoje = hojeISO();
  const ate = somarDias(hoje, DIAS_DA_SEMANA - 1);
  const consulta = useConsulta(`reservas?op-semana:${hoje}:${unidade}`, () => reservas.listarTodas({ data_de: hoje, data_ate: ate, unidade }), { intervalo: RELER_MS });
  const [aberta, setAberta] = useState<string | null>(null);

  if (!consulta.dados && consulta.erro) {
    return (
      <div class="op-cartao">
        <Falha erro={consulta.erro} aoTentar={consulta.recarregar} recurso="As reservas da semana" />
      </div>
    );
  }
  if (!consulta.dados) {
    return (
      <div class="op-cartao op-lista" aria-busy="true" aria-label="Carregando a semana">
        {[0, 1, 2, 3].map((i) => <div key={i} class="op-reserva op-reserva--carregando"><span class="esqueleto" style={{ height: '28px', width: '64px' }} /><span class="esqueleto" style={{ height: '20px', flex: 1 }} /></div>)}
      </div>
    );
  }

  const validas = consulta.dados.itens
    .filter((r) => statusDe(r) !== 'cancelada' && (!ambiente || r.ambiente_id === ambiente))
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  const dias = Array.from({ length: DIAS_DA_SEMANA }, (_, i) => somarDias(hoje, i))
    .map((d) => ({ d, itens: validas.filter((r) => r.data === d) }))
    .filter((g) => g.itens.length);
  const aberto = aberta ? validas.find((r) => r.id === aberta) ?? null : null;

  return (
    <>
      {dias.length ? (
        dias.map(({ d, itens }) => (
          <section key={d} class="op-cartao op-semana__dia" aria-label={tituloDia(d, hoje)}>
            <header class="op-semana__titulo">
              <strong>{tituloDia(d, hoje)}</strong>
              <span class="fraco">{plural(itens.length, 'reserva', 'reservas')} · {plural(itens.reduce((s, r) => s + r.pessoas, 0), 'pessoa', 'pessoas')}</span>
            </header>
            <ul class="op-lista">
              {itens.map((r) => {
                const s = STATUS[statusDe(r)] ?? { rotulo: r.status, tom: 'neutro' as const };
                return (
                  <li key={r.id} class="op-reserva">
                    <button type="button" class="op-reserva__abrir" onClick={() => setAberta(r.id)}>
                      <span class="op-reserva__hora num">{hora(r.hora)}</span>
                      <span class="op-reserva__info">
                        <span class="op-reserva__nome">{nomeDe(r)}</span>
                        <span class="op-reserva__meta">
                          <span><Users aria-hidden="true" /> {plural(r.pessoas, 'pessoa', 'pessoas')}</span>
                          <span><MapPin aria-hidden="true" /> {r.ambiente}</span>
                        </span>
                        {r.observacoes && <span class="op-reserva__obs"><MessageSquareText aria-hidden="true" /> {r.observacoes}</span>}
                      </span>
                      <span class="op-reserva__situacao"><Situacao tom={s.tom} destaque={s.destaque}>{s.rotulo}</Situacao></span>
                      <span class="sr">: ver detalhes</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      ) : (
        <section class="op-cartao">
          <Vazio icone={<CalendarCheck aria-hidden="true" />} titulo={ambiente ? 'Nenhuma reserva neste ambiente na semana' : 'Nenhuma reserva nos próximos 7 dias'}>
            As reservas feitas pelo site aparecem aqui sozinhas.
          </Vazio>
        </section>
      )}

      <Gaveta
        aberta={!!aberto}
        aoFechar={() => setAberta(null)}
        titulo={aberto ? nomeDe(aberto) : 'Reserva'}
        subtitulo={aberto ? `${hora(aberto.hora)} · ${plural(aberto.pessoas, 'pessoa', 'pessoas')} · ${aberto.ambiente}` : undefined}
      >
        {aberto && (
          <>
            <div class="linha linha--entre">
              <Situacao tom={(STATUS[statusDe(aberto)] ?? { tom: 'neutro' as const }).tom} destaque>{STATUS[statusDe(aberto)]?.rotulo ?? aberto.status}</Situacao>
              <span class="fraco num">{aberto.codigo}</span>
            </div>
            <dl class="definicoes op-definicoes">
              <dt>Dia</dt>
              <dd>{dataLonga(aberto.data)}</dd>
              <dt>Horário</dt>
              <dd class="num">{hora(aberto.hora)} <span class="fraco">· {aberto.duracao_min} min</span></dd>
              <dt>Pessoas</dt>
              <dd class="num">{aberto.pessoas}</dd>
              <dt>Ambiente</dt>
              <dd>{aberto.ambiente}</dd>
              <dt>Observações</dt>
              <dd>{aberto.observacoes || <span class="fraco">Nenhuma</span>}</dd>
              <dt>Origem</dt>
              <dd>{CANAL[aberto.canal] ?? aberto.canal}</dd>
            </dl>
            {aberto.data !== hoje && <p class="fraco">A chegada do cliente é registrada no dia da reserva, na aba Próximas.</p>}
          </>
        )}
      </Gaveta>
    </>
  );
}
