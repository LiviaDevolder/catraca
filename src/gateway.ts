// Gateway de pagamento simulado: o final do cartão decide resultado e prazo.
import { randomInt } from "node:crypto";
import { pool } from "./db.ts";

const TABLE: Record<string, { outcome: "confirmed" | "declined"; min: number; max: number }> = {
  "0001": { outcome: "confirmed", min: 2000, max: 5000 },
  "0002": { outcome: "declined", min: 2000, max: 5000 },
  "0003": { outcome: "confirmed", min: 30000, max: 40000 },
  "0004": { outcome: "declined", min: 30000, max: 40000 },
};
const OTHER = { outcome: "declined" as const, min: 2000, max: 5000 };
const POLL_MS = 500;

export function gatewayDecision(cardNumber: string) {
  const { outcome, min, max } = TABLE[cardNumber.slice(-4)] ?? OTHER;
  // Folga no topo para o intervalo do laço não estourar a faixa.
  const delay = randomInt(min, max - 2 * POLL_MS);
  return { outcome, delayMs: Math.round(delay * Number(process.env.GATEWAY_DELAY_SCALE ?? 1)) };
}

/** Aplica as respostas vencidas. Só muda ingresso ainda pendente (resposta tardia é ignorada). */
export async function settleDue() {
  await pool.query(
    `UPDATE tickets t SET status = t.gateway_outcome
       FROM events e
      WHERE e.id = t.event_id AND e.cancelled_at IS NULL
        AND t.status = 'pending' AND t.gateway_due_at <= now()`,
  );
}

export function startGateway() {
  let timer: NodeJS.Timeout;
  let stopped = false;
  const loop = async () => {
    await settleDue().catch((error) => console.error("gateway:", error.message));
    if (!stopped) timer = setTimeout(loop, POLL_MS);
  };
  loop();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
