import type { FastifyInstance } from "fastify";
import type { Html } from "./html.ts";

export type EventRow = {
  id: string;
  organizer_id: string;
  name: string;
  starts_at: Date;
  venue: string;
  capacity: number;
  price_cents: number;
  published_at: Date | null;
  cancelled_at: Date | null;
};

export type Module = {
  routes?: (app: FastifyInstance) => void;
  /** Trecho da página de gestão do evento; só é chamado para o dono. */
  manageSection?: (event: EventRow) => Promise<Html>;
  /** Tarefa de fundo; devolve a função que a encerra. */
  background?: () => () => void;
};
