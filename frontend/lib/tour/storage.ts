// Completion survives browser restarts; in-progress steps are scoped to the current tab.
// All state belongs to an authenticated user. Legacy global keys are deliberately
// ignored: they cannot tell us which account completed or started the tour.
const PREFIX = "neofax.tour.v1";
const CHANGE_EVENT = "neofax:tour-change";

type UserId = string | null | undefined;

function userKey(userId: UserId, kind: "done" | "step" | "paths"): string | null {
  if (typeof userId !== "string" || !userId.trim()) return null;
  return `${PREFIX}.${encodeURIComponent(userId)}.${kind}`;
}

function localStore(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function sessionStore(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function emitChange(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** useSyncExternalStore subscription: our own writes plus other tabs' writes. */
export function subscribeToTour(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

// Server snapshots hide the tour; the real values arrive right after hydration.
export function getServerTourDoneSnapshot(): boolean {
  return true;
}

export function getServerTourStepSnapshot(): number {
  return 0;
}

export function getTourDoneSnapshot(userId: UserId): boolean {
  // Without an identity writes are no-ops, so defer rather than trap the user
  // in a modal they cannot dismiss or advance.
  return userKey(userId, "done") === null || isTourDone(userId);
}

export function getTourStepSnapshot(userId: UserId): number {
  return getTourStep(userId) ?? 0;
}

export function isTourDone(userId: UserId, store: Storage | null = localStore()): boolean {
  const key = userKey(userId, "done");
  try {
    return key !== null && store?.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function markTourDone(
  userId: UserId,
  store: Storage | null = localStore(),
  session: Storage | null = sessionStore()
): void {
  const doneKey = userKey(userId, "done");
  const stepKey = userKey(userId, "step");
  const pathsKey = userKey(userId, "paths");
  try {
    if (doneKey) store?.setItem(doneKey, "1");
  } catch {}
  try {
    if (stepKey) session?.removeItem(stepKey);
    if (pathsKey) session?.removeItem(pathsKey);
  } catch {}
  emitChange();
}

export function getTourStep(userId: UserId, store: Storage | null = sessionStore()): number | null {
  const key = userKey(userId, "step");
  try {
    const raw = key ? store?.getItem(key) : null;
    if (raw == null) return null;
    const index = Number(raw);
    return Number.isInteger(index) && index >= 0 ? index : null;
  } catch {
    return null;
  }
}

export function setTourStep(userId: UserId, index: number, store: Storage | null = sessionStore()): void {
  const key = userKey(userId, "step");
  try {
    if (key) store?.setItem(key, String(index));
  } catch {}
  emitChange();
}

/** Remembers the last step used on each page, so back/forward can resume it. */
export function getTourPathStep(
  userId: UserId,
  path: string,
  store: Storage | null = sessionStore()
): number | null {
  const key = userKey(userId, "paths");
  try {
    const raw = key ? store?.getItem(key) : null;
    if (!raw) return null;
    const saved = JSON.parse(raw) as Record<string, unknown>;
    const index = saved[path];
    return typeof index === "number" && Number.isInteger(index) && index >= 0 ? index : null;
  } catch {
    return null;
  }
}

export function setTourPathStep(
  userId: UserId,
  path: string,
  index: number,
  store: Storage | null = sessionStore()
): void {
  const key = userKey(userId, "paths");
  try {
    if (key) {
      const raw = store?.getItem(key);
      const saved = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      store?.setItem(key, JSON.stringify({ ...saved, [path]: index }));
    }
  } catch {}
  emitChange();
}

export function clearTour(
  userId: UserId,
  local: Storage | null = localStore(),
  session: Storage | null = sessionStore()
): void {
  const doneKey = userKey(userId, "done");
  const stepKey = userKey(userId, "step");
  const pathsKey = userKey(userId, "paths");
  try {
    if (doneKey) local?.removeItem(doneKey);
  } catch {}
  try {
    if (stepKey) session?.removeItem(stepKey);
    if (pathsKey) session?.removeItem(pathsKey);
  } catch {}
  emitChange();
}

export function restartTour(userId: UserId): void {
  clearTour(userId);
}
