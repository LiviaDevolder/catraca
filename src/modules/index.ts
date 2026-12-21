import type { Module } from "../module.ts";
import { accounts } from "./accounts.ts";
import { eventsModule } from "./events.ts";

// Cada feature registra o seu módulo aqui.
export const modules: Module[] = [accounts, eventsModule(() => modules.map((m) => m.manageSection))];
