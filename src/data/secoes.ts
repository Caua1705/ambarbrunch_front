// Títulos das seções que continuam com o desenho do Conceito B (2026-12-11): a comanda de reserva e o convite do Clube.
// As copies das páginas novas (home, reservas, eventos, delivery, bio, cardápio) ficam em data/paginas.ts.
// `linhas` = linhas do mega título (a 2ª vai para a direita, salvo `direita`); `sub` = subtítulo manuscrito (scribble).
export const secoes = {
  reserva: { id: 'reservar', linhas: ['Reserve', 'sua mesa'], sub: 'Escolha o ambiente, o dia e o horário.' },
  // 2026-10-20: convite curto ao Clube Âmbar (a página completa é /clube/)
  clube: { id: 'clube', linhas: ['Clube', 'Âmbar'], sub: 'pra quem faz do Âmbar um hábito' },
} as const;
