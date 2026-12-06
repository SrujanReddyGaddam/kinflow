import { PrismaKinFlowRepository } from "./prisma-repository";
import { KinFlowRepository } from "./repository";

let repositoryInstance: KinFlowRepository | null = null;

/**
 * Returns the active KinFlowRepository implementation.
 * Swap here if connecting to Supabase PostgreSQL in production.
 */
export function getRepository(): KinFlowRepository {
  if (!repositoryInstance) {
    repositoryInstance = new PrismaKinFlowRepository();
  }
  return repositoryInstance;
}

export type { KinFlowRepository } from "./repository";
