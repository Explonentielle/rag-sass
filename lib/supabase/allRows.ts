// Supabase renvoie 1 000 lignes au plus par requête, sans signaler la coupure : on lit page par page.
export const ROWS_PAGE = 1000;

/** Toutes les lignes d'une requête triée ; une erreur arrête la lecture et garde ce qui a déjà été lu. */
export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<{ rows: T[]; error: string | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += ROWS_PAGE) {
    const { data, error } = await page(from, from + ROWS_PAGE - 1);
    if (error) return { rows, error: error.message };
    rows.push(...(data ?? []));
    if (!data || data.length < ROWS_PAGE) return { rows, error: null };
  }
}
