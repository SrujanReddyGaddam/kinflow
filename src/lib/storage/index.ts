import { PrismaKinFlowRepository } from "./prisma-repository";
import { KinFlowRepository } from "./repository";
import { SupabaseKinFlowRepository } from "./supabase-repository";

let repositoryInstance: KinFlowRepository | null = null;

/**
 * Returns the active KinFlowRepository implementation.
 * Automatically uses Supabase PostgreSQL when SUPABASE_URL + API key env vars are set
 * (e.g. on Vercel), and falls back seamlessly to local SQLite via Prisma in local-first mode.
 */
export function getRepository(): KinFlowRepository {
  if (!repositoryInstance) {
    const supabaseUrl =
      process.env.SUPABASE_URL?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

    if (supabaseUrl && supabaseKey) {
      repositoryInstance = new SupabaseKinFlowRepository(
        supabaseUrl,
        supabaseKey
      );
    } else {
      repositoryInstance = new PrismaKinFlowRepository();
    }
  }
  return repositoryInstance;
}

export type { KinFlowRepository } from "./repository";
