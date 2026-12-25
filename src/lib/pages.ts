export interface PageSetup { size: string; landscape: boolean; marginX: number; marginY: number; numbers: boolean; sheet: boolean }
export const PAPERS: Record<string, { label: string; width: number; height: number }> = {
  A4: { label: 'A4 (210 × 297 mm)', width: 210, height: 297 },
  A5: { label: 'A5 (148 × 210 mm)', width: 148, height: 210 },
  B5: { label: 'B5 (176 × 250 mm)', width: 176, height: 250 },
  '6x9': { label: 'Book 6 × 9 in (152 × 229 mm)', width: 152, height: 229 },
  Letter: { label: 'Letter (216 × 279 mm)', width: 216, height: 279 },
}
export const DEFAULT_PAGE: PageSetup = { size: 'A4', landscape: false, marginX: 23, marginY: 23, numbers: false, sheet: false }
export const paper = (p: PageSetup) => PAPERS[p.size] ?? PAPERS.A4
