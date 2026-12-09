/** @jsxImportSource preact */
// /reserva-confirmada/ — a tela final da reserva feita pelo site, fora da landing: o mesmo cartão da comanda com a
// mensagem, ambiente, pessoas, data, horário e as agendas. Os dados vêm do sessionStorage da aba (lib/reservas/confirmacao):
// recarregar mostra a mesma confirmação e não envia nada; sem dados (aba nova, link direto), um aviso e o início.
// O HTML do servidor já traz o cartão inteiro (sem os valores): a página nasce com a altura final e a hidratação só
// preenche textos e links. Trocar um cartão vazio pelo completo logo depois da navegação fazia o WebKit (emulação de
// celular do Playwright) cair numa página que rola.
import { useEffect, useState } from 'preact/hooks';
import { lerConfirmacao, type Confirmacao } from '../lib/reservas/confirmacao';
import { linkGoogleAgenda } from '../lib/reservas/agenda';
import { visita } from '../data/visita';

const dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

export default function ReservaConfirmada() {
  // a hidratação reproduz o HTML do servidor (cartão sem valores); logo depois, os valores e os links entram por uma
  // atualização comum — a hidratação do Preact não corrige atributos (href) diferentes dos do servidor
  const [lendo, setLendo] = useState(true);
  const [c, setC] = useState<Confirmacao | null>(null);
  useEffect(() => {
    setC(lerConfirmacao());
    setLendo(false);
    // a confirmação começa no topo, inclusive ao recarregar
    scrollTo(0, 0);
  }, []);

  if (!lendo && !c) {
    return (
      <article class="ticket" aria-labelledby="rc-titulo">
        <h1 class="ticket__title" id="rc-titulo">Nenhuma reserva recente</h1>
        <p class="ticket__slots">Não encontramos uma reserva feita agora há pouco neste aparelho.</p>
        <div class="ticket__actions">
          <a class="ticket__link" href="/">Voltar ao início</a>
        </div>
      </article>
    );
  }

  const pendente = c?.status === 'pendente';
  return (
    <article class="ticket" data-etapa="confirmada" aria-labelledby="rc-titulo" aria-busy={lendo || undefined}>
      <div class="stamp ticket__stamp" data-state="reservado" aria-hidden="true">{pendente ? 'recebido' : 'reservado'}</div>
      <h1 class="ticket__title" id="rc-titulo">{pendente ? 'Pedido recebido' : 'Mesa reservada'}</h1>
      <p class="ticket__status" role="status">
        {pendente ? 'Recebemos seu pedido. A reserva só vale depois de aprovada pela equipe da Roll Café.' : 'Tudo certo! Sua reserva está registrada.'}
      </p>
      {pendente && <p class="ticket__slots" data-aviso-whatsapp="">A resposta da equipe chega pelo WhatsApp do número informado.</p>}
      <dl class="ticket__review">
        <div><dt>Ambiente</dt><dd>{c?.ambienteNome ?? ' '}</dd></div>
        <div><dt>Pessoas</dt><dd>{c?.pessoas ?? ' '}</dd></div>
        <div><dt>Data</dt><dd>{c ? dataLonga.format(new Date(`${c.data}T12:00:00`)) : ' '}</dd></div>
        <div><dt>Horário</dt><dd>{c?.hora ?? ' '}</dd></div>
      </dl>
      <div class="ticket__actions">
        {/* um botão só: abre o Google Agenda (numa aba, ou no app se o aparelho associar) com o evento preenchido; nada é
            baixado. Sem href até os dados chegarem: um toque nesse instante não abre nada. */}
        <a class="btn btn--wine btn--block" href={c ? linkGoogleAgenda(c, c.fuso) : undefined} target="_blank" rel="noopener">Adicionar à agenda</a>
        <a class="ticket__link" href={visita.mapaUrl} target="_blank" rel="noopener">Como chegar · {visita.endereco}</a>
        <a class="ticket__link" href="/">Voltar ao início</a>
      </div>
    </article>
  );
}
