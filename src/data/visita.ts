// Dados oficiais de visita (confirmados pelo responsável do projeto em 2026-10-17).
// Estacionamento/acessibilidade: ainda sem informação — o site simplesmente não fala disso.
// 2026-10-23: número corrigido pelo responsável — 1580 (não 180), bairro Meireles.
const enderecoBusca = 'Rua Tavares Coutinho, 1580, Meireles, Fortaleza, CE';

export const visita = {
  dominio: 'ambarbrunch.com',
  endereco: 'Rua Tavares Coutinho, 1580',
  cidade: 'Meireles, Fortaleza - CE',
  mapaUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoBusca)}`,
  // 2026-11-08: o café funciona de terça a domingo; segunda é fechado (responsável).
  // 2026-11-25: horário dos dias abertos passa a 07h30 às 18h (responsável).
  horarios: [{ dias: 'Terça a domingo', horas: '07h30 às 18h' }, { dias: 'Segunda-feira', horas: 'Fechado' }],
  horarioCurto: 'terça a domingo · 07h30–18h · segunda fechado',
  // Número OFICIAL do Âmbar (WhatsApp Business Platform da Meta). Saiu do site em 29/10 e voltou em 01/12/2026, só no
  // rodapé, na fileira de contatos (pedido do responsável). A comanda e o Clube seguem sem botão de WhatsApp.
  whatsapp: { numero: '(85) 95855-0369', url: 'https://wa.me/5585958550369' },
  instagram: { handle: '@ambarbrunch', url: 'https://www.instagram.com/ambarbrunch/' },
  /** Primeira data de VISITA reservável pelo site (decisão do responsável, 29/10/2026), inclusive. O backend aplica a
   *  mesma regra (AMBAR_RESERVAS_ABERTURA); a comanda também a impõe, para nada antes dela ser oferecido nem enviado. */
  reservasDesde: '2026-11-09',
};
