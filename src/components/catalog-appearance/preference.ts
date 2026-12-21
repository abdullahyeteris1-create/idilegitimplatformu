export const CATALOG_APPEARANCES = ["classic", "dynamic", "modern", "explore"] as const;
export type CatalogAppearance = (typeof CATALOG_APPEARANCES)[number];
export function parseCatalogAppearance(value: unknown): CatalogAppearance {
  return CATALOG_APPEARANCES.includes(value as CatalogAppearance) ? value as CatalogAppearance : "classic";
}
export function catalogAppearanceKey(studentId: string): string {
  return `idil-student-catalog-appearance-v1:${encodeURIComponent(studentId)}`;
}
export function readCatalogAppearance(storage: Pick<Storage, "getItem">, studentId: string | null): CatalogAppearance {
  if (!studentId) return "classic";
  try { return parseCatalogAppearance(storage.getItem(catalogAppearanceKey(studentId))); } catch { return "classic"; }
}
export function writeCatalogAppearance(storage: Pick<Storage, "setItem">, studentId: string | null, value: CatalogAppearance): void {
  if (!studentId) return;
  try { storage.setItem(catalogAppearanceKey(studentId), value); } catch { /* The current selection still works when storage is unavailable. */ }
}
