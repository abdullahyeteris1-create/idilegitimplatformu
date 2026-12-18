export const SUPABASE_DEFAULT_MAX_ROWS = 1_000;

type PageResult<T, E> = {
  data: T | null;
  error: E | null;
};

/** Fetch every row from a Supabase query by using inclusive, zero-based ranges. */
export async function fetchAllSupabasePages<T, E = unknown>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T[], E>>,
  pageSize = SUPABASE_DEFAULT_MAX_ROWS,
): Promise<PageResult<T[], E>> {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > SUPABASE_DEFAULT_MAX_ROWS) {
    throw new RangeError(`pageSize must be between 1 and ${SUPABASE_DEFAULT_MAX_ROWS}`);
  }

  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) return { data: null, error };
    if (!Array.isArray(data)) return { data: null, error: null };
    rows.push(...data);
    if (data.length < pageSize) return { data: rows, error: null };
  }
}
