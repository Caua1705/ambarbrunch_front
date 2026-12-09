// Lê o catálogo oficial no build: a API pública do backend é a única fonte de produtos e preços do site. Nada de produto fica no front.
// Se a API falhar ou responder fora do contrato, o build falha e a Vercel mantém no ar a versão anterior: o cliente nunca vê um cardápio
// incompleto. 08/12/2026 (finalização): o build NÃO depende mais da assinatura do PDF — preço mudou na Eyemobile, o site acompanha sem
// deploy (ao-vivo.ts no navegador). O controle de consistência continua: com o catálogo diferente do que gerou o PDF, a página não oferece
// o PDF (pdfConfere), para site e PDF nunca mostrarem preços diferentes. Ver docs/technical/CARDAPIO.md.
import { assinaturaCatalogo, validarCatalogo, type Catalogo } from './contrato';
import { lerFonte } from './fonte';
import pdf from '../../data/cardapio-pdf.json';

let carga: Promise<Catalogo> | undefined;
/** Uma leitura por build: todas as páginas usam a mesma resposta. */
export function carregarCatalogo(): Promise<Catalogo> {
  carga ??= lerFonte().then((bruto) => {
    const catalogo = validarCatalogo(bruto);
    if (!pdfConfere(catalogo)) {
      console.warn(`[cardápio] O catálogo ${catalogo.versao} não é o do PDF publicado (${pdf.versao}): a página sai sem o botão do PDF até npm run cardapio:pdf (ou cardapio:assinar).`);
    }
    return catalogo;
  });
  return carga;
}

/** O PDF publicado foi feito deste catálogo (mesmos produtos, textos e preços)? */
export function pdfConfere(catalogo: Catalogo): boolean {
  return assinaturaCatalogo(catalogo) === pdf.assinatura;
}
