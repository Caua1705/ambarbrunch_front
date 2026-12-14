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
  jardim: { id: 'jardim', nome: 'Jardim', tagline: 'jardim', clima: 'Ao ar livre, entre plantas.', foto: 'ambientes/jardim-dia.webp', alt: 'Jardim do Âmbar de dia: mesas redondas de madeira sob a copa das árvores e o pergolado, com plantas ao fundo' }, // 14/12/2026: jardim-mesas abre os vídeos de reservas e da home
  salao: { id: 'salao', nome: 'Salão principal', tagline: 'salão principal', clima: 'Aconchegante e climatizado.', foto: 'v3/ambientes/salao.webp', alt: 'Salão de paredes terracota com mesa longa de madeira e bancos, sofá, poltronas e duas janelas abertas para o jardim' },
  lounge: { id: 'lounge', nome: 'Lounge', tagline: 'lounge', clima: 'Conforto para bons encontros.', foto: 'ambientes/sala-01-lounge.webp', alt: 'Sofá curvo de veludo verde com duas mesas redondas e poltronas claras, diante de janelas com cortina' },
  privativa: { id: 'privativa', nome: 'Sala privativa', tagline: 'sala privativa', clima: 'Um espaço reservado, com piano.', foto: 'v3/ambientes/privativa.webp', alt: 'Sala com sofá em L, mesa de centro com tabuleiro de xadrez, tapete, quadros de paisagem e piano de madeira à direita' },
};

export const listaAmbientes = [ambientes.jardim, ambientes.salao, ambientes.lounge, ambientes.privativa];

/** Home · “Um lugar para ficar”: as quatro miniaturas com nome (14/12/2026). Fotos escolhidas para NÃO repetir os quadros
 *  do vídeo da seção (data/videos.ts `experiencia`). */
export const MINIATURAS_LUGAR: { id: keyof typeof ambientes; foto: string; alt: string }[] = [
  { id: 'jardim', foto: ambientes.jardim.foto, alt: ambientes.jardim.alt },
  { id: 'salao', foto: ambientes.salao.foto, alt: ambientes.salao.alt },
  { id: 'lounge', foto: ambientes.lounge.foto, alt: ambientes.lounge.alt },
  { id: 'privativa', foto: 'v3/ambientes/piano.webp', alt: 'Piano vertical de madeira encostado na parede, sob um quadro colorido' },
];

/** Ambientes da comanda: a lista e as regras reais vêm da API; estes são os nomes e a ordem de exibição. */
export const reservaveis = {
  opcoes: listaAmbientes.map(({ id, nome }) => ({ id, nome })),
};

/**
 * Capacidade comercial para EVENTOS (orçamento), por ambiente — CONFIRMADA pelo dono em 14/12/2026 (refinamento final):
 * Salão principal até 50, Lounge até 15, Sala privativa de 15 a 25 e Jardim até 30 pessoas. Vale só para eventos sob
 * orçamento; a lotação da RESERVA de mesa continua vindo da API. (O antigo atendimento/conhecimento.py do backend, com
 * 20/30/15/20, era a base da assistente de atendimento, desligada desde 13/12/2026.) Sem condição de exclusividade.
 */
export const capacidadeEventos = {
  confirmada: true,
  porAmbiente: { jardim: 'Até 30 pessoas', salao: 'Até 50 pessoas', lounge: 'Até 15 pessoas', privativa: 'De 15 a 25 pessoas' } as Record<string, string>,
  divergencia: '',
};
