/**
 * Which welcome this build plays. Change it when the welcome changes enough that she
 * should see it again once: the Katharos rose window replaced the first welcome, and a
 * device that had seen the first one never played the new one.
 */
export const WELCOME_VERSION = 'katharos-1';

/** True when this device hasn't played the current welcome yet. */
export function welcomeIsDue(seenVersion: string | null): boolean {
  return seenVersion !== WELCOME_VERSION;
}
