import { ChristmasEventSceneNumber } from '../../data/christmasEvent';

export const CHRISTMAS_EVENT_STORAGE_KEY = 'lofi_quest_event_last_christmas_gift_v1';

export interface ChristmasEventProgress {
  eventId: 'event-last-christmas-gift';
  highestSceneReached: ChristmasEventSceneNumber;
  checkpointScene: ChristmasEventSceneNumber;
  cluesFound: string[];
  sentinelDefeated: boolean;
  behemothDefeated: boolean;
  santaFreed: boolean;
  completed: boolean;
  /** Guard against duplicate completion reward grants on reload or replay. */
  rewardGranted: boolean;
  completionBadgeLabel: string | null;
  bestDurationSec: number | null;
  bestGiftsFound: number;
  attempts: number;
  lastPlayedIso: string | null;
}

export interface ChristmasEventCompletionInput {
  durationSec: number;
  giftsFound: number;
  cluesFound: string[];
  sentinelDefeated: boolean;
  behemothDefeated: boolean;
  santaFreed: boolean;
}

export function createDefaultChristmasEventProgress(): ChristmasEventProgress {
  return {
    eventId: 'event-last-christmas-gift',
    highestSceneReached: 1,
    checkpointScene: 1,
    cluesFound: [],
    sentinelDefeated: false,
    behemothDefeated: false,
    santaFreed: false,
    completed: false,
    rewardGranted: false,
    completionBadgeLabel: null,
    bestDurationSec: null,
    bestGiftsFound: 0,
    attempts: 0,
    lastPlayedIso: null,
  };
}

export function loadChristmasEventProgress(): ChristmasEventProgress {
  if (typeof window === 'undefined') return createDefaultChristmasEventProgress();
  try {
    const raw = window.localStorage.getItem(CHRISTMAS_EVENT_STORAGE_KEY);
    if (!raw) return createDefaultChristmasEventProgress();
    const parsed = JSON.parse(raw) as Partial<ChristmasEventProgress>;
    const defaults = createDefaultChristmasEventProgress();
    const sceneVal =
      parsed.highestSceneReached === 2 || parsed.highestSceneReached === 3
        ? parsed.highestSceneReached
        : 1;
    const cpVal =
      parsed.checkpointScene === 2 || parsed.checkpointScene === 3
        ? parsed.checkpointScene
        : 1;
    return {
      ...defaults,
      ...parsed,
      eventId: 'event-last-christmas-gift',
      highestSceneReached: sceneVal,
      checkpointScene: cpVal,
      cluesFound: Array.isArray(parsed.cluesFound)
        ? parsed.cluesFound.filter((id): id is string => typeof id === 'string')
        : [],
      bestDurationSec:
        typeof parsed.bestDurationSec === 'number' && Number.isFinite(parsed.bestDurationSec)
          ? parsed.bestDurationSec
          : null,
      bestGiftsFound:
        typeof parsed.bestGiftsFound === 'number' && Number.isFinite(parsed.bestGiftsFound)
          ? parsed.bestGiftsFound
          : 0,
      attempts:
        typeof parsed.attempts === 'number' && Number.isFinite(parsed.attempts)
          ? parsed.attempts
          : 0,
    };
  } catch {
    return createDefaultChristmasEventProgress();
  }
}

export function saveChristmasEventProgress(progress: ChristmasEventProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CHRISTMAS_EVENT_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota failures cleanly.
  }
}

export function recordChristmasEventSceneReached(
  progress: ChristmasEventProgress,
  scene: ChristmasEventSceneNumber,
  cluesFound: string[]
): ChristmasEventProgress {
  const highest = Math.max(progress.highestSceneReached, scene) as ChristmasEventSceneNumber;
  const next: ChristmasEventProgress = {
    ...progress,
    highestSceneReached: highest,
    checkpointScene: Math.max(progress.checkpointScene, scene) as ChristmasEventSceneNumber,
    cluesFound: Array.from(new Set([...progress.cluesFound, ...cluesFound])),
    lastPlayedIso: new Date().toISOString(),
  };
  saveChristmasEventProgress(next);
  return next;
}

export function recordChristmasEventCompletion(
  progress: ChristmasEventProgress,
  input: ChristmasEventCompletionInput
): { progress: ChristmasEventProgress; newlyCompleted: boolean } {
  const allCleared = input.sentinelDefeated && input.behemothDefeated && input.santaFreed;
  if (!allCleared) {
    return { progress, newlyCompleted: false };
  }

  const newlyCompleted = !progress.rewardGranted;
  const bestDurationSec =
    progress.bestDurationSec === null
      ? Math.max(1, Math.round(input.durationSec))
      : Math.min(progress.bestDurationSec, Math.max(1, Math.round(input.durationSec)));

  const next: ChristmasEventProgress = {
    ...progress,
    highestSceneReached: 3,
    checkpointScene: 3,
    cluesFound: Array.from(new Set([...progress.cluesFound, ...input.cluesFound])),
    sentinelDefeated: true,
    behemothDefeated: true,
    santaFreed: true,
    completed: true,
    rewardGranted: true,
    completionBadgeLabel: 'Santa Rescuer — New Year Hero',
    bestDurationSec,
    bestGiftsFound: Math.max(progress.bestGiftsFound, input.giftsFound),
    attempts: progress.attempts + 1,
    lastPlayedIso: new Date().toISOString(),
  };
  saveChristmasEventProgress(next);
  return { progress: next, newlyCompleted };
}
