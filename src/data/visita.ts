// Dados oficiais de visita (confirmados pelo responsável do projeto em 2026-10-17).
// Estacionamento/acessibilidade: ainda sem informação — o site simplesmente não fala disso.
// 2026-10-23: número corrigido pelo responsável — 1580 (não 180), bairro Meireles.
const enderecoBusca = 'Rua Tavares Coutinho, 1580, Meireles, Fortaleza, CE';

export const visita = {
  dominio: 'ambarbrunch.com',
  endereco: 'Rua Tavares Coutinho, 1580',
  cidade: 'Meireles, Fortaleza - CE',
  /** 1ª tela (2026-12-02): onde fica, em destaque na nota ao lado de “Reservar mesa” */
  bairro: 'Meireles · Fortaleza',
  mapaUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoBusca)}`,
  // 2026-11-08: o café funciona de terça a domingo; segunda é fechado (responsável).
  // 2026-11-25: horário dos dias abertos passa a 07h30 às 18h (responsável).
  horarios: [{ dias: 'Terça a domingo', horas: '07h30 às 18h' }, { dias: 'Segunda-feira', horas: 'Fechado' }],
  horarioCurto: 'terça a domingo · 07h30–18h · segunda fechado',
  horarioHero: 'Ter. a dom. · 07h30–18h',
  // Número OFICIAL do Âmbar (WhatsApp Business Platform da Meta). Saiu do site em 29/10, voltou em 01/12/2026 no rodapé e,
  // em 02/12/2026, também na abertura, perto da reserva (fora da comanda), em Eventos e junto do botão fixo — sempre com a
  // mensagem do contexto (data/whatsapp.ts, components/WhatsApp.astro). O Clube segue sem botão de WhatsApp.
  // 2026-12-08 (finalização Âmbar × Roll): número comercial ÚNICO (Âmbar Café no salão, Roll no delivery), atendido no Rapidex (triagem “Quero pedir” /
  // “Outro assunto”). O antigo, (85) 95855-0369, segue só nas notificações de reserva (docs/ATENDIMENTO-TRANSICAO-ROLL.md do
  // backend) e no canal de privacidade da política vigente (data/privacidade.ts), que só muda com nova versão aprovada.
  // 2026-12-10 (dono): números SEPARADOS em definitivo. Âmbar Café volta ao número original (assistente próprio e
  // Atendimento no painel); a Roll fica com o dela (data/roll.ts) e o pedido no Rapidex.
  whatsapp: { numero: '(85) 95855-0369', url: 'https://wa.me/5585958550369' },
  instagram: { handle: '@ambarbrunch', url: 'https://www.instagram.com/ambarbrunch/' },
  /** Primeira data de VISITA reservável pelo site (decisão do responsável, 29/10/2026), inclusive. O backend aplica a
   *  mesma regra (AMBAR_RESERVAS_ABERTURA); a comanda também a impõe, para nada antes dela ser oferecido nem enviado. */
  reservasDesde: '2026-11-09',
};
