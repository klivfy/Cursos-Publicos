import { PrismaClient } from "@prisma/client";

const globalDatabase = globalThis as unknown as { database?: PrismaClient };

export function runtimeDatabaseUrl(connection: string, vercel: boolean) {
  if (!vercel) return connection;
  const url = URL.parse(connection);
  if (!url || !["postgres:", "postgresql:"].includes(url.protocol) ||
      !url.hostname.endsWith(".pooler.supabase.com") ||
      !["", "5432", "6543"].includes(url.port)) return connection;

  // Supavisor deve compartilhar conexões entre instâncias da Vercel.
  // O Prisma CLI continua usando DIRECT_URL para migrations.
  url.port = "6543";
  url.searchParams.set("pgbouncer", "true");
  if (!url.searchParams.has("connection_limit"))
    url.searchParams.set("connection_limit", "2");
  return url.toString();
}

export function database(): PrismaClient {
  const connection = process.env.DATABASE_URL;
  if (!connection)
    throw new Error(
      "DATABASE_URL ausente. Configure o PostgreSQL antes de iniciar a aplicação.",
    );
  return (globalDatabase.database ??= new PrismaClient({
    datasourceUrl: runtimeDatabaseUrl(connection, process.env.VERCEL === "1"),
  }));
}
