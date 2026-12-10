// Atribuição de campanha ao longo da jornada da reserva (2026-12-02). O GA4 lê os utm_* do page_location da página de
// entrada (Medicao.astro deixa só eles na URL). A confirmação é outra página (/reserva-confirmada/, aberta com
// location.replace), então os utm_* da entrada seguem até ela: guardados na sessão do navegador ao chegar e devolvidos
// como query da confirmação. Só utm_* — nada da pessoa. Nunca lança erro.

const CHAVE = 'ambar:utm';
const UTM = /^utm_(source|medium|campaign|term|content|id)$/;

/** Os utm_* da URL atual (guardados na sessão), ou os guardados antes nesta sessão. '' sem campanha. */
export function utmDaVisita(): string {
  try {
    const q = new URLSearchParams();
    new URLSearchParams(location.search).forEach((v, k) => { if (UTM.test(k) && v.length <= 200) q.append(k, v); });
    const atual = q.toString();
    if (atual) { sessionStorage.setItem(CHAVE, atual); return atual; }
    return sessionStorage.getItem(CHAVE) ?? '';
  } catch {
    return '';
  }
}

/** Caminho com os utm_* da visita (ex.: /reserva-confirmada/?utm_source=instagram). */
export const comUtm = (caminho: string) => { const u = utmDaVisita(); return u ? `${caminho}?${u}` : caminho; };

// ---- origem da visita para o BACKEND (2026-12-05; backend 0047, reservas_atribuicao) --------------------------------
// Guardada na sessão do navegador na 1ª página da visita (a 1ª origem da sessão vale; navegar dentro do site não troca):
// utm_*, ids de campanha/conjunto/anúncio dos parâmetros dinâmicos dos anúncios, ids de clique, o CAMINHO da página de
// entrada (sem query nem fragmento) e o DOMÍNIO de quem indicou. Vai só ao backend, junto da reserva — nunca ao GA4,
// Clarity ou Meta. Ids de clique (gclid, fbclid, gbraid, wbraid, msclkid) só seguem com o consentimento de publicidade
// dado no aviso; sem ele, nem são enviados (e o backend os descarta de qualquer forma). Nunca inventa origem: sem dado,
// a reserva vai sem `atribuicao`. Nunca lança erro.

const CHAVE_ORIGEM = 'ambar:origem';
const IDS: Record<string, 'campanhaId' | 'conjuntoId' | 'anuncioId'> = {
  utm_id: 'campanhaId', campaign_id: 'campanhaId', adset_id: 'conjuntoId', ad_id: 'anuncioId',
};
const CLIQUES = ['gclid', 'fbclid', 'gbraid', 'wbraid', 'msclkid'] as const;
const PROPRIO = /(^|\.)ambarbrunch\.com$/;

export interface AtribuicaoReserva {
  utmSource?: string; utmMedium?: string; utmCampaign?: string; utmContent?: string; utmTerm?: string;
  campanhaId?: string; conjuntoId?: string; anuncioId?: string;
  consentimentoMedicao: boolean;
  gclid?: string; fbclid?: string; gbraid?: string; wbraid?: string; msclkid?: string;
  paginaEntrada?: string; referenciador?: string; primeiroAcessoEm?: string;
  /** Cookies do Pixel, só com consentimento de publicidade: o backend os usa no Schedule da Conversions API e não os grava. */
  fbp?: string; fbc?: string;
}
type Origem = Omit<AtribuicaoReserva, 'consentimentoMedicao'>;

const camel = (k: string) => k.replace(/_(\w)/g, (_, l: string) => l.toUpperCase()) as keyof Origem;

/** Registra a origem desta visita, se ainda não houver uma nesta sessão. Chamado em toda página (scripts/site.js). */
export function registrarOrigem(): void {
  try {
    if (sessionStorage.getItem(CHAVE_ORIGEM)) return;
    const o: Partial<Record<keyof Origem, string>> = {};
    new URLSearchParams(location.search).forEach((v, k) => {
      if (!v || v.length > 500) return;
      if (/^utm_(source|medium|campaign|content|term)$/.test(k)) o[camel(k)] = v.slice(0, 150);
      else if (IDS[k] && /^[A-Za-z0-9_.:-]{1,64}$/.test(v)) o[IDS[k]] = v;
      else if ((CLIQUES as readonly string[]).includes(k) && /^[A-Za-z0-9_.-]{1,500}$/.test(v)) o[k as keyof Origem] = v;
    });
    let ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, '') : ''; } catch { ref = ''; }
    if (ref && !PROPRIO.test(ref) && ref !== location.hostname) o.referenciador = ref;
    o.paginaEntrada = location.pathname.slice(0, 300);
    o.primeiroAcessoEm = new Date().toISOString();
    sessionStorage.setItem(CHAVE_ORIGEM, JSON.stringify(o));
  } catch { /* sem armazenamento: a reserva vai sem origem */ }
}

/** Consentimento de publicidade dado no aviso (components/Medicao.astro). Sem a central ou com GPC: não. */
const publicidadeAceita = (): boolean => {
  try {
    const c = (window as unknown as { ambarConsentimento?: { gpc: boolean; escolha(): { publicidade?: boolean } | null } }).ambarConsentimento;
    return !!c && !c.gpc && c.escolha()?.publicidade === true;
  } catch {
    return false;
  }
};

/** A origem desta sessão para o POST /reservas, ou undefined sem nenhuma. */
export function atribuicaoDaVisita(): AtribuicaoReserva | undefined {
  try {
    const o = JSON.parse(sessionStorage.getItem(CHAVE_ORIGEM) || 'null') as Origem | null;
    if (!o || typeof o !== 'object') return undefined;
    const consentimentoMedicao = publicidadeAceita();
    const saida: AtribuicaoReserva = { ...o, consentimentoMedicao };
    if (!consentimentoMedicao) for (const c of CLIQUES) delete saida[c];
    else {
      const cookie = (nome: string) => document.cookie.split('; ').find((c) => c.startsWith(nome + '='))?.slice(nome.length + 1);
      const fbp = cookie('_fbp'), fbc = cookie('_fbc');
      if (fbp && /^fb\.\d\.\d{10,16}\.\d{1,25}$/.test(fbp)) saida.fbp = fbp;
      if (fbc && /^fb\.\d\.\d{10,16}\.[A-Za-z0-9_-]{10,500}$/.test(fbc)) saida.fbc = fbc;
    }
    return saida;
  } catch {
    return undefined;
  }
}

// ---- origem até o Rapidex (2026-12-10) -----------------------------------------------------------------------------
// O pedido da Roll é no Rapidex (outro domínio): sem isto, a compra chega lá "sem origem". O link de pedido leva a origem
// desta visita: os utm_* da campanha que trouxe a pessoa ao site (se houver) ou, sem campanha, só o fato verdadeiro —
// veio do site do Âmbar (utm_source=ambarbrunch.com, utm_medium=referral, utm_content = o ponto do site). Nunca inventa
// campanha. Ids de clique só com o consentimento de publicidade. O Rapidex grava a origem no pedido (atribuição genérica).
const RAPIDEX = /^https:\/\/pederapidex\.com\//;

export function linkDePedido(url: string, pontoDoSite?: string | null): string {
  try {
    if (!RAPIDEX.test(url)) return url;
    const u = new URL(url);
    const utm = new URLSearchParams(utmDaVisita());
    if ([...utm.keys()].length) utm.forEach((v, k) => u.searchParams.set(k, v));
    else {
      u.searchParams.set('utm_source', 'ambarbrunch.com');
      u.searchParams.set('utm_medium', 'referral');
      if (pontoDoSite && /^[a-z0-9_-]{1,40}$/.test(pontoDoSite)) u.searchParams.set('utm_content', pontoDoSite);
    }
    const a = atribuicaoDaVisita();
    if (a?.consentimentoMedicao) for (const c of CLIQUES) { const v = a[c]; if (v) u.searchParams.set(c, v); }
    return u.toString();
  } catch {
    return url;
  }
}
