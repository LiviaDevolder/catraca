/** "100", "100,5" ou "100,50" (reais) para centavos; null se inválido. */
export function parsePrice(input: string): number | null {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

export const formatPrice = (cents: number) =>
  `R$ ${Math.trunc(cents / 100).toLocaleString("pt-BR")},${String(cents % 100).padStart(2, "0")}`;
