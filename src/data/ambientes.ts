// Os quatro ambientes do Âmbar (2026-10-17): Jardim, Salão principal, Lounge e Sala privativa (a sala do andar de cima).
// Fotos conferidas uma a uma em 2026-12-11 contra o espaço atual: Jardim = _MG_2083 (profissional, ago/2026, o mesmo
// enquadramento já publicado, agora em resolução maior); Salão principal e Sala privativa do kit v2 (out/2026); Lounge =
// sala-01. 2026-12-12: descrições curtas do brief; Lounge passa à foto de 27/11 (IMG_7614, a sala inteira, como está hoje).
// V3 (2026-12-12): Salão principal e Sala privativa passam às fotos de 27/11 (as anteriores mostravam a casa antes da
// reforma); Lounge volta à foto profissional (mesma configuração de hoje). Curadoria: docs/design/v3/MIDIA.md.
// Fotos do conceito antigo de cocktail bar não entram. Descrições: só o que se vê nas fotos.
//
// Capacidade: a da RESERVA de mesa vem da API (a comanda só oferece o que o backend libera). A capacidade de EVENTO
// (orçamento) é outra coisa e só aparece no site quando confirmada — ver `capacidadeEventos`.
export const ambientes = {
  jardim: { id: 'jardim', nome: 'Jardim', tagline: 'jardim', clima: 'Ao ar livre, entre plantas.', foto: 'ambientes/jardim-mesas.webp', alt: 'Mesas e cadeiras de madeira no jardim, entre bananeiras e trepadeiras, com sol filtrado pelas folhas' },
  salao: { id: 'salao', nome: 'Salão principal', tagline: 'salão principal', clima: 'Aconchegante e climatizado.', foto: 'v3/ambientes/salao.webp', alt: 'Salão de paredes terracota com mesa longa de madeira e bancos, sofá, poltronas e duas janelas abertas para o jardim' },
  lounge: { id: 'lounge', nome: 'Lounge', tagline: 'lounge', clima: 'Conforto para bons encontros.', foto: 'ambientes/sala-01-lounge.webp', alt: 'Sofá curvo de veludo verde com duas mesas redondas e poltronas claras, diante de janelas com cortina' },
  privativa: { id: 'privativa', nome: 'Sala privativa', tagline: 'sala privativa', clima: 'Um espaço reservado, com piano.', foto: 'v3/ambientes/privativa.webp', alt: 'Sala com sofá em L, mesa de centro com tabuleiro de xadrez, tapete, quadros de paisagem e piano de madeira à direita' },
};

export const listaAmbientes = [ambientes.jardim, ambientes.salao, ambientes.lounge, ambientes.privativa];

/** Ambientes da comanda: a lista e as regras reais vêm da API; estes são os nomes e a ordem de exibição. */
export const reservaveis = {
  opcoes: listaAmbientes.map(({ id, nome }) => ({ id, nome })),
};

/**
 * Capacidade comercial para EVENTOS (orçamento), por ambiente. `confirmada: false` = não aparece em produção.
 * 2026-12-11: o briefing traz Jardim até 30, Salão até 50, Lounge até 15 e Sala privativa de 15 a 25; o backend
 * (giardini_back, atendimento/conhecimento.py `AMBIENTES`, “capacidades oficiais, dono, 3/11/2026”) diz 20, 30, 15 e 20 —
 * é o que a assistente responde hoje. Até o dono confirmar qual vale para eventos, o site não publica número nenhum.
 */
export const capacidadeEventos = {
  confirmada: false,
  porAmbiente: { jardim: 'até 30 pessoas', salao: 'até 50 pessoas', lounge: 'até 15 pessoas', privativa: 'de 15 a 25 pessoas' } as Record<string, string>,
  divergencia: 'Backend (assistente): Jardim 20 · Salão 30 · Lounge 15 · Sala privativa 20',
};
