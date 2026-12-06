import type { QueryDb } from './glassRepo.ts';

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs several writes as one: if anything throws partway (the app is closed, the disk is
 * full), none of them stay. Without this, taking glass for a project could take it out of
 * the inventory and never add it to the project.
 *
 * One at a time: two of these overlapping on the same connection would tangle their
 * savepoints, so each waits for the one before. Don't call one from inside another; call
 * the inner steps directly instead.
 */
export function atomically<T>(db: QueryDb, steps: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    await db.runAsync('SAVEPOINT atomic_steps', []);
    try {
      const result = await steps();
      await db.runAsync('RELEASE atomic_steps', []);
      return result;
    } catch (e) {
      await db.runAsync('ROLLBACK TO atomic_steps', []);
      await db.runAsync('RELEASE atomic_steps', []);
      throw e;
    }
  });
  queue = run.catch(() => {});
  return run;
}
