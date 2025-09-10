import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Charger les variables d'environnement
import "dotenv/config";

// Connexion à la DB Railway
// En développement, utiliser l'URL publique
// En production, utiliser l'URL interne
const connectionString =
  process.env.NODE_ENV === "production"
    ? process.env.DATABASE_URL
    : process.env.DATABASE_PUBLIC_URL || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL or DATABASE_PUBLIC_URL is not defined in environment variables"
  );
}

// Client Postgres
const client = postgres(connectionString, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
});

// Instance Drizzle
export const db = drizzle(client, { schema });

// Test de connexion
export async function testConnection() {
  try {
    await client`SELECT 1`;
    //console.log("✅ Database connection successful");
    return true;
  } catch (error) {
    console.error("❌ Database connection failed:", error);
    return false;
  }
}
