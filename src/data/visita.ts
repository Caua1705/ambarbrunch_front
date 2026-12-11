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
  // Horário PRESENCIAL (salão). O delivery tem horário próprio, informado no Rapidex — nunca usar este para ele.
  // 2026-12-11: o intervalo de reabertura (checklist das 13h no painel) não é divulgado até o dono decidir — ver pendências.
  horarios: [{ dias: 'Terça a domingo', horas: '07h30 às 18h' }, { dias: 'Segunda-feira', horas: 'Fechado' }],
  horarioCurto: 'terça a domingo · 07h30–18h · segunda fechado',
  horarioHero: 'Ter. a dom. · 07h30–18h',
  // WhatsApp: números e mensagens só em data/whatsapp.ts (2026-12-11).
  instagram: { handle: '@ambarbrunch', url: 'https://www.instagram.com/ambarbrunch/' },
  /** Primeira data de VISITA reservável pelo site (decisão do responsável, 29/10/2026), inclusive. O backend aplica a
   *  mesma regra (AMBAR_RESERVAS_ABERTURA); a comanda também a impõe, para nada antes dela ser oferecido nem enviado. */
  reservasDesde: '2026-11-09',
};
