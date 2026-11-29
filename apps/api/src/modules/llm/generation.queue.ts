import { getEnv } from "../../config/env.js";

/**
 * File d'attente globale en mémoire : borne le nombre de générations LLM
 * simultanées pour ne pas saturer le quota du fournisseur.
 * Une génération en file n'a pas encore démarré ; le test reste GENERATING.
 */

interface QueueEntry {
  run: () => Promise<void>;
  resolve: () => void;
  reject: (err: unknown) => void;
}

const waiting: QueueEntry[] = [];
let running = 0;

function pump(): void {
  const limit = getEnv().LLM_GENERATION_CONCURRENCY;
  while (running < limit && waiting.length > 0) {
    const entry = waiting.shift();
    if (!entry) return;
    running += 1;
    void entry
      .run()
      .then(() => {
        entry.resolve();
      })
      .catch((err: unknown) => {
        entry.reject(err);
      })
      .finally(() => {
        running -= 1;
        pump();
      });
  }
}

/**
 * Ajoute une génération à la file et retourne une promesse résolue quand
 * elle est terminée (succès ou échec — l'échec est géré en amont par
 * runTestGeneration qui marque le test FAILED).
 */
export function enqueueGeneration(run: () => Promise<void>): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    waiting.push({ run, resolve, reject });
    pump();
  });
}

export interface GenerationQueueStatus {
  running: number;
  waiting: number;
  concurrency: number;
}

export function generationQueueStatus(): GenerationQueueStatus {
  return {
    running,
    waiting: waiting.length,
    concurrency: getEnv().LLM_GENERATION_CONCURRENCY,
  };
}
