import { buildApp } from "./app.ts";
import { migrate } from "./db.ts";
import { modules } from "./modules/index.ts";
import { seed } from "./seed.ts";

await migrate();
await seed();
const app = buildApp();
await app.listen({ host: "0.0.0.0", port: Number(process.env.PORT ?? 3400) });
for (const module of modules) module.background?.();
