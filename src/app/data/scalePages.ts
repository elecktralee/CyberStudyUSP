import { STORAGE_KEYS } from "../utils/storage";

// Páginas de cada escala (índices de itens [início, fim)) e onde ficam as respostas no aparelho
export const SCALE_INDEX = [
  {
    key: "css33" as const,
    title: "CSS-33",
    draftKey: STORAGE_KEYS.CSS33,
    pages: [[0, 5], [5, 10], [10, 15], [15, 20], [20, 25], [25, 29], [29, 33]] as [number, number][],
  },
  { key: "gad7" as const, title: "GAD-7", draftKey: STORAGE_KEYS.GAD7, pages: [[0, 7]] as [number, number][] },
  { key: "gse" as const, title: "GSE", draftKey: STORAGE_KEYS.GSE, pages: [[0, 5], [5, 10]] as [number, number][] },
];

export function scalePages(key: "css33" | "gad7" | "gse"): [number, number][] {
  return SCALE_INDEX.find((s) => s.key === key)!.pages;
}
