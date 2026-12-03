// Recortes das fontes para a 1ª pintura da home (2026-12-03). A lista de caracteres é a mesma usada para gerar os
// arquivos (scripts/fontes-iniciais.mjs) e para o unicode-range da face (layouts/Base.astro): mudou aqui, regenere.

/** Bricolage da abertura: maiúsculas, acentos maiúsculos e pontuação — o título, os botões e a faixa são em caixa alta. */
export const MAIUSCULAS = '  ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÄÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜ!"&\'(),-./:;?·–—‘’“”…→+%';
/** Fraunces da abertura: só o “&” do título. */
export const E_COMERCIAL = ' &';

/** unicode-range de um conjunto de caracteres (faixas contíguas juntas). */
export function faixaUnicode(texto: string): string {
  const cps = [...new Set([...texto].map((c) => c.codePointAt(0)!))].sort((a, b) => a - b);
  const faixas: [number, number][] = [];
  for (const c of cps) {
    const ultima = faixas[faixas.length - 1];
    if (ultima && ultima[1] === c - 1) ultima[1] = c; else faixas.push([c, c]);
  }
  const hex = (n: number) => n.toString(16).toUpperCase();
  return faixas.map(([a, b]) => (a === b ? `U+${hex(a)}` : `U+${hex(a)}-${hex(b)}`)).join(',');
}
