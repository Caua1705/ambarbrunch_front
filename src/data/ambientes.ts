// Os quatro ambientes do Âmbar (2026-10-17): Jardim, Salão principal, Lounge e Sala privativa (a sala do andar de cima).
// Fotos conferidas uma a uma em 2026-12-11 contra o espaço atual: Jardim = _MG_2083 (profissional, ago/2026, o mesmo
// enquadramento já publicado, agora em resolução maior); Salão principal e Sala privativa do kit v2 (out/2026); Lounge =
// sala-01. Fotos do conceito antigo de cocktail bar não entram. Descrições: só o que se vê nas fotos.
//
// Capacidade: a da RESERVA de mesa vem da API (a comanda só oferece o que o backend libera). A capacidade de EVENTO
// (orçamento) é outra coisa e só aparece no site quando confirmada — ver `capacidadeEventos`.
export const ambientes = {
  jardim: { id: 'jardim', nome: 'Jardim', tagline: 'jardim', clima: 'mesas de madeira entre as plantas, ao ar livre', foto: 'ambientes/jardim-mesas.webp', alt: 'Jardim com mesas e cadeiras de madeira entre bananeiras e plantas' },
  salao: { id: 'salao', nome: 'Salão principal', tagline: 'salão principal', clima: 'parede âmbar, luz baixa e ar-condicionado', foto: 'ambientes/salao-principal.webp', alt: 'Salão principal de paredes cor de âmbar, mesas redondas e luminárias pendentes acesas' },
  lounge: { id: 'lounge', nome: 'Lounge', tagline: 'lounge', clima: 'sofá e conversa sem pressa', foto: 'ambientes/sala-01-lounge.webp', alt: 'Lounge com banco estofado verde, mesas redondas e poltronas' },
  privativa: { id: 'privativa', nome: 'Sala privativa', tagline: 'sala privativa', clima: 'no andar de cima, com sofá, poltronas e tapete', foto: 'ambientes/sala-privativa.webp', alt: 'Sala privativa no andar de cima, com sofá, poltronas, mesa de centro e tapete' },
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
