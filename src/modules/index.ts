import type { Module } from "../module.ts";
import { accounts } from "./accounts.ts";
import { cancel } from "./cancel.ts";
import { eventsModule } from "./events.ts";
import { sales } from "./sales.ts";

// Cada feature registra o seu módulo aqui.
export const modules: Module[] = [accounts, eventsModule(() => modules.map((m) => m.manageSection)), sales, cancel];
