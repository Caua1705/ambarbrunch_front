// Medição e publicidade no BUILD (2026-10-30; Clarity, Meta Pixel e consentimento em 2026-12-03). Todos os valores daqui
// são públicos por natureza (vão no HTML de qualquer site que usa a ferramenta) — nenhum segredo: a chave secreta do
// Measurement Protocol do GA4 e o token da Conversions API da Meta NUNCA entram no frontend (este site não os usa).
// Valor inválido derruba o build (melhor que publicar o site medindo errado). Sem o valor, a ferramenta fica desligada.
import { medicao, privacidade } from '../../data/privacidade';
import { REVISAO } from '../conteudo';

const ler = (v: string | undefined) => (v ?? '').trim();

const ga4 = ler(import.meta.env.PUBLIC_GA4_ID);
if (ga4 && !/^G-[A-Z0-9]{6,14}$/.test(ga4)) {
  throw new Error(`PUBLIC_GA4_ID inválido (“${ga4}”): use o ID de medição do fluxo da Web do GA4, no formato G-XXXXXXXXXX.`);
}
const clarity = ler(import.meta.env.PUBLIC_CLARITY_ID);
if (clarity && !/^[a-z0-9]{6,16}$/.test(clarity)) {
  throw new Error(`PUBLIC_CLARITY_ID inválido (“${clarity}”): use o ID do projeto do Microsoft Clarity (Settings → Overview → Project ID, letras minúsculas e números).`);
}
const meta = ler(import.meta.env.PUBLIC_META_PIXEL_ID);
if (meta && !/^\d{10,20}$/.test(meta)) {
  throw new Error(`PUBLIC_META_PIXEL_ID inválido (“${meta}”): use o ID do conjunto de dados (pixel) do Gerenciador de Eventos da Meta — só números.`);
}
const gsc = ler(import.meta.env.PUBLIC_GSC_VERIFICACAO);
if (gsc && !/^[A-Za-z0-9_-]{20,80}$/.test(gsc)) {
  throw new Error('PUBLIC_GSC_VERIFICACAO inválido: use só o valor de content="…" da meta google-site-verification.');
}

/** ID de medição do GA4 (G-…), ou '' sem ele. */
export const GA4_ID = ga4;
/** ID do projeto do Microsoft Clarity, ou ''. */
export const CLARITY_ID = clarity;
/** ID do pixel (conjunto de dados) da Meta, ou ''. */
export const META_PIXEL_ID = meta;

/**
 * As ferramentas só entram nas páginas com o ID, com a seção de medição da política aprovada (src/data/privacidade.ts)
 * e num build de produção — nunca no `astro dev` nem no build de revisão, para não misturar testes com visitas reais.
 * Mesmo ligadas, nenhuma carrega antes do consentimento da pessoa (components/Medicao.astro).
 */
const pode = !!privacidade.aprovada && medicao.aprovada && !REVISAO;
export const FERRAMENTAS = {
  ga4: pode && !!GA4_ID,
  clarity: pode && !!CLARITY_ID,
  meta: pode && !!META_PIXEL_ID,
  // aviso de reserva confirmada pelo servidor (Conversions API): só descrito na política depois do texto aprovado
  capi: pode && !!META_PIXEL_ID && medicao.capi.aprovada,
};
/** Categorias de consentimento oferecidas: “medição” (GA4 e Clarity) e “publicidade” (Meta Pixel). */
export const CATEGORIAS = {
  analise: FERRAMENTAS.ga4 || FERRAMENTAS.clarity,
  publicidade: FERRAMENTAS.meta,
};
/** Há alguma ferramenta no site? Sem nenhuma: nem script de medição, nem aviso de cookies, e a política de sempre. */
export const MEDICAO_LIGADA = CATEGORIAS.analise || CATEGORIAS.publicidade;

if ((GA4_ID || CLARITY_ID || META_PIXEL_ID) && !medicao.aprovada) {
  console.warn('[medição] IDs definidos, mas a seção de medição da política não está aprovada: nenhuma ferramenta entra no site.');
}

/** Token da meta de verificação do Search Console (só se a verificação por DNS não for usada). */
export const GSC_VERIFICACAO = gsc;

/** Páginas medidas: tudo, menos o Clube (área de membro, link de convite com token) e páginas internas. */
export const paginaMedida = (caminho: string) => !caminho.startsWith('/clube') && !caminho.startsWith('/design-system') && !caminho.startsWith('/admin');
