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
