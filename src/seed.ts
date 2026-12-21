import { createUser, type Role } from "./auth.ts";

export const SEED_PASSWORD = "catraca123";
export const SEED_USERS: [name: string, email: string, role: Role][] = [
  ["Organizador A", "org.a@catraca.test", "organizer"],
  ["Organizador B", "org.b@catraca.test", "organizer"],
  ["Participante Seed", "participante@catraca.test", "participant"],
];

/** Idempotente: contas já existentes são mantidas. */
export async function seed() {
  for (const [name, email, role] of SEED_USERS) await createUser(name, email, SEED_PASSWORD, role);
}
