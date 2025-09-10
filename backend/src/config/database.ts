import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../db/schema";

// Configuration de la base de données
const isDevelopment = process.env.NODE_ENV === "development";

/* Debug: afficher les variables d'environnement
console.log("🔍 [DEBUG] NODE_ENV:", process.env.NODE_ENV);
console.log("🔍 [DEBUG] isDevelopment:", isDevelopment);
console.log(
  "🔍 [DEBUG] DATABASE_PUBLIC_URL:",
  process.env.DATABASE_PUBLIC_URL ? "SET" : "NOT SET"
);
console.log(
  "🔍 [DEBUG] DATABASE_URL:",
  process.env.DATABASE_URL ? "SET" : "NOT SET"
);*/

// En développement, utiliser l'URL publique Railway
// En production, utiliser l'URL interne Railway
const connectionString = isDevelopment
  ? process.env.DATABASE_PUBLIC_URL || process.env.DATABASE_URL!
  : process.env.DATABASE_URL!;

/*console.log(
  "🔍 [DEBUG] Final connectionString:",
  connectionString ? connectionString.substring(0, 50) + "..." : "UNDEFINED"
);*/

if (!connectionString) {
  throw new Error(
    "DATABASE_URL or DATABASE_PUBLIC_URL environment variable is required"
  );
}

// Client PostgreSQL avec configuration adaptée à l'environnement
const client = postgres(connectionString, {
  max: 10, // Pool de 10 connexions max
  idle_timeout: 20, // Timeout de 20s pour connexions idle
  connect_timeout: 10, // Timeout de 10s pour connexion
  ssl: "require", // SSL requis pour Railway (même en dev)
});

// Instance Drizzle ORM
export const db = drizzle(client, {
  schema,
});

// Health check de la DB
export async function checkDatabaseConnection() {
  try {
    await client`SELECT 1`;
    //console.log("✅ Database connection successful");
    return true;
  } catch (error) {
    console.error("❌ Database connection failed:", error);
    return false;
  }
}

// Graceful shutdown
export async function closeDatabaseConnection() {
  try {
    await client.end();
    //console.log("✅ Database connection closed");
  } catch (error) {
    console.error("❌ Error closing database connection:", error);
  }
}
