// Small search helpers keep admin table filters consistent.
export function matchesSearch(
  search: string,
  ...values: (string | null)[]
): boolean {
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const text = values.join(' ').toLowerCase();
  return terms.every(term => text.includes(term));
}
