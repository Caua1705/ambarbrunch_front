// Formato do preço no cardápio — sem nada de Node: o build, o gerador do PDF e o script do navegador (ao-vivo.ts) usam o mesmo.

/** Numa mesma lista os preços têm o mesmo formato, como nas artes: “R$ 16” e, se algum tem centavos, “R$ 25,00” ao lado de “R$ 24,15”. */
export const temCentavos = (itens: { preco_centavos: number }[]) => itens.some((i) => i.preco_centavos % 100 !== 0);
export function formatarPreco(preco: number, comCentavos = preco % 100 !== 0): string {
  const reais = Math.floor(preco / 100);
  return `R$ ${reais}${comCentavos ? `,${String(preco % 100).padStart(2, '0')}` : ''}`;
}
