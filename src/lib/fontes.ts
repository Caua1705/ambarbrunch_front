// Recortes das fontes para a 1ª pintura (2026-12-03; ampliado em 2026-12-11 para o visual novo). A lista de caracteres é
// a mesma usada para gerar os arquivos (scripts/fontes-iniciais.mjs) e para o unicode-range das faces (layouts/Base.astro):
// mudou aqui, regenere.

/** Português corrente: letras, acentos, algarismos e a pontuação e os símbolos que os textos do site usam (conferido
 *  página a página em 11/12/2026). O resto da faixa latina fica com as famílias completas, logo depois do 1º quadro. */
export const TEXTO_INICIAL =
  ' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' +
  'ÀÁÂÃÄÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜàáâãäçèéêëìíîïñòóôõöùúûü' +
  '!"#$%&\'()*+,-./:;<=>?@[]_|ªº°·×©®–—‘’“”…•«»' +
  '\u00A0\u2009\u200A\u202F';   // espaços sem quebra e finos (vêm do CSS e da tipografia dos textos)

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
