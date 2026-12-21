// Fuso fixo do produto.
const OFFSET = "-03:00";
const shift = (date: Date) => new Date(date.getTime() - 3 * 3_600_000).toISOString();

export function parseLocal(input: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) return null;
  const date = new Date(`${input}:00${OFFSET}`);
  // Rejeita datas que "transbordam" (ex.: 31 de fevereiro).
  return Number.isNaN(date.getTime()) || shift(date).slice(0, 16) !== input ? null : date;
}

export const toIso = (date: Date) => `${shift(date).slice(0, 19)}${OFFSET}`;
export const toInput = (date: Date) => shift(date).slice(0, 16);

export function formatDate(date: Date) {
  const [day, time] = shift(date).split("T");
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y} às ${time.slice(0, 5)}`;
}
