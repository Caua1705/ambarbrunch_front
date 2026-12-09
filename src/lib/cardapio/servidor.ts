// Catálogo de cada renderização de /cardapio/ no servidor (09/12/2026; ver integracao.mjs). Uma leitura da API pública por
// renderização — a CDN da Vercel guarda a página 30 s, então são no máximo ~2 leituras por minuto por região, não uma por visita.
// API fora ou resposta fora do contrato: o último catálogo bom desta instância, ou o do build; a página nunca quebra.
import reserva from 'virtual:ambar-cardapio-reserva';
import { validarCatalogo, type Catalogo } from './contrato';
import { API_CARDAPIO } from './endereco';

/** acima disso a página sai com a reserva: o cliente não espera a API */
const LIMITE_MS = 3000;
/** Página com o catálogo da API: a CDN guarda 30 s. Com a reserva: 5 s, para tentar a API de novo logo. */
export const CDN_FRESCO = 'max-age=30';
export const CDN_RESERVA = 'max-age=5';

let ultimoBom: Catalogo | undefined;

export interface Leitura { catalogo: Catalogo; fresco: boolean }

export async function catalogoDaRequisicao(fonte: string = process.env.CARDAPIO_FONTE_SERVIDOR || API_CARDAPIO): Promise<Leitura> {
  try {
    const r = await fetch(fonte, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(LIMITE_MS) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    ultimoBom = validarCatalogo(await r.json());
    return { catalogo: ultimoBom, fresco: true };
  } catch (e) {
    console.warn(`[cardápio] API sem resposta na renderização (${e instanceof Error ? e.message : String(e)}): página com ${ultimoBom ? 'o último catálogo lido' : 'o catálogo do build'}.`);
    return { catalogo: ultimoBom ?? validarCatalogo(reserva), fresco: false };
  }
}
