// Dépense OpenAI du mois pour la page d'administration (roadmap V2 P6.25). OpenAI ne donne pas le solde de crédits
// prépayés par API, seulement les coûts : API « organization/costs », qui demande une clé Admin distincte
// (OPENAI_ADMIN_KEY), pas la clé des réponses.

export type OpenAiCosts =
  | { ok: true; total: number; currency: string; days: { date: string; amount: number }[] }
  | { ok: false; reason: 'no_key' | 'error'; message?: string };

interface CostsPage {
  data?: { start_time: number; results?: { amount?: { value?: number; currency?: string } }[] }[];
  has_more?: boolean;
  next_page?: string | null;
}

/** Additionne les montants des tranches d'une journée renvoyées par l'API. */
export function sumCosts(pages: CostsPage[]): { total: number; currency: string; days: { date: string; amount: number }[] } {
  let currency = 'usd';
  const days: { date: string; amount: number }[] = [];
  for (const page of pages) {
    for (const bucket of page.data ?? []) {
      let amount = 0;
      for (const r of bucket.results ?? []) {
        amount += Number(r.amount?.value ?? 0) || 0;
        if (r.amount?.currency) currency = r.amount.currency;
      }
      days.push({ date: new Date(bucket.start_time * 1000).toISOString().slice(0, 10), amount });
    }
  }
  const total = days.reduce((sum, d) => sum + d.amount, 0);
  return { total, currency, days };
}

export async function loadOpenAiMonthCosts(now: Date = new Date(), key: string | undefined = process.env.OPENAI_ADMIN_KEY): Promise<OpenAiCosts> {
  if (!key) return { ok: false, reason: 'no_key' };
  const start = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000);
  const pages: CostsPage[] = [];
  let pageToken: string | null | undefined = undefined;
  try {
    for (let i = 0; i < 3; i++) {
      const url = new URL('https://api.openai.com/v1/organization/costs');
      url.searchParams.set('start_time', String(start));
      url.searchParams.set('bucket_width', '1d');
      url.searchParams.set('limit', '31');
      if (pageToken) url.searchParams.set('page', pageToken);
      const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' });
      if (!res.ok) return { ok: false, reason: 'error', message: `OpenAI a répondu ${res.status}.` };
      const page = (await res.json()) as CostsPage;
      pages.push(page);
      if (!page.has_more || !page.next_page) break;
      pageToken = page.next_page;
    }
  } catch {
    return { ok: false, reason: 'error', message: 'OpenAI injoignable.' };
  }
  return { ok: true, ...sumCosts(pages) };
}
