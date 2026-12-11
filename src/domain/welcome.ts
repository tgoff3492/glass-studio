/**
 * The welcome plays in full every time Kathryn opens the app, once per launch; she can
 * tap anywhere to skip it. Coming back from the background isn't a new launch, so it
 * doesn't replay then, and once she's past it, moving around the app never brings it back.
 *
 * The version is still recorded when she finishes it, so the record of which welcome a
 * device has seen stays meaningful if it's ever needed again.
 */
export const WELCOME_VERSION = 'katharos-2';

let playedThisLaunch = false;

/** True until the welcome has started in this launch of the app. */
export function welcomeIsDue(): boolean {
  return !playedThisLaunch;
}

/** Called as the welcome starts, so leaving it doesn't send her straight back to it. */
export function markWelcomePlayed(): void {
  playedThisLaunch = true;
}
