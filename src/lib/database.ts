import { PrismaClient } from "@prisma/client";
const globalDatabase = globalThis as unknown as { database?: PrismaClient };
export function database(): PrismaClient {
  if (!process.env.DATABASE_URL)
    throw new Error(
      "DATABASE_URL ausente. Configure o PostgreSQL antes de iniciar a aplicação.",
    );
  return (globalDatabase.database ??= new PrismaClient());
}
