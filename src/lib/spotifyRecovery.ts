let activeRecoveryPromise: Promise<string> | null = null;
let isActiveRecoveryQuiet = false;
let connectStartedAt = -Infinity;
let lastQuietAt = -Infinity;
let registeredPlayer: any = null;
let registeredDeviceIdRef: { current: string | null } | null = null;
let registeredNotReadyFiredRef: { current: boolean } | null = null;
let internalNotReadyFired = false;

export interface RecoveryStateListener {
  onReconnectingChange?: (isReconnecting: boolean) => void;
  onErrorChange?: (error: string | null) => void;
  onDeviceIdChange?: (deviceId: string | null) => void;
}

const listeners: Set<RecoveryStateListener> = new Set();
let needsRecoveryFlag = false;

export function registerPlayerForRecovery(
  player: any,
  deviceIdRef: { current: string | null },
  notReadyFiredRef?: { current: boolean }
) {
  registeredPlayer = player;
  registeredDeviceIdRef = deviceIdRef;
  registeredNotReadyFiredRef = notReadyFiredRef || null;
  internalNotReadyFired = false;
  connectStartedAt = -Infinity;
  lastQuietAt = -Infinity;

  if (player && typeof player.addListener === 'function') {
    try {
      player.addListener('not_ready', () => {
        internalNotReadyFired = true;
        if (registeredNotReadyFiredRef) {
          registeredNotReadyFiredRef.current = true;
        }
      });
      player.addListener('ready', () => {
        internalNotReadyFired = false;
        if (registeredNotReadyFiredRef) {
          registeredNotReadyFiredRef.current = false;
        }
      });
    } catch {}
  }
}

export function subscribeRecoveryState(listener: RecoveryStateListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyReconnecting(isReconnecting: boolean) {
  listeners.forEach((l) => l.onReconnectingChange?.(isReconnecting));
}

export function notifyRecoveryError(error: string | null) {
  listeners.forEach((l) => l.onErrorChange?.(error));
}

export function setNotReadyFired(fired: boolean) {
  internalNotReadyFired = fired;
  if (registeredNotReadyFiredRef) {
    registeredNotReadyFiredRef.current = fired;
  }
}

export function markNotReady(fired: boolean = true) {
  setNotReadyFired(fired);
}

export function isNotReadyFired(): boolean {
  if (registeredNotReadyFiredRef) {
    return !!registeredNotReadyFiredRef.current;
  }
  return internalNotReadyFired;
}

export function notifyDeviceId(deviceId: string | null) {
  if (registeredDeviceIdRef) {
    registeredDeviceIdRef.current = deviceId;
  }
  if (deviceId) {
    setNotReadyFired(false);
  }
  listeners.forEach((l) => l.onDeviceIdChange?.(deviceId));
}

export function markNeedsRecovery() {
  needsRecoveryFlag = true;
}

export function getNeedsRecovery(): boolean {
  return needsRecoveryFlag;
}

export function clearNeedsRecovery() {
  needsRecoveryFlag = false;
}

/** The page has just told the player to connect. A press in the next seconds waits for that and does not start again. */
export function noteConnect() {
  connectStartedAt = Date.now();
}

/** A connect that has not finished by then counts as stuck, and a press starts a new one. */
const CONNECT_MS = 5_000;
/** Shorter waits show no bar: it would only flash. */
const BAR_AFTER_MS = 600;
/** Spotify needs a moment after a transfer. The player's own report ends the wait sooner. */
const SETTLE_MS = 600;
/** A return to the page can come many times a minute. */
const QUIET_EVERY_MS = 60_000;

/** Waits for one event of the player. `null` when it did not come in time. */
function waitForPlayer(player: any, event: string, ms: number): Promise<any> {
  return new Promise((resolve) => {
    const finish = (value: any) => {
      clearTimeout(timer);
      try {
        player.removeListener?.(event, onEvent);
      } catch {}
      resolve(value);
    };
    const onEvent = (value: any) => {
      if (value) finish(value);
    };
    const timer = setTimeout(() => finish(null), ms);
    player.addListener?.(event, onEvent);
  });
}

export const USER_RECOVERY_ERROR_MESSAGE = "Couldn't connect to Spotify. Try again.";
export const POST_READY_RETRY_DELAYS = [400, 800, 1600];

/** Makes this browser Spotify's device. After an hour of sleep the login needs a refresh first. */
async function sendTransfer(deviceId: string): Promise<Response> {
  const send = () =>
    fetch('/api/spotify/proxy/me/player', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_ids: [deviceId], play: false }),
    });
  const response = await send();
  if (response.status !== 401) return response;
  const { getFreshToken } = await import('./spotifyClient');
  return (await getFreshToken()) ? send() : response;
}

export async function transferPlaybackWithRetry(
  deviceId: string,
  delays: number[] = POST_READY_RETRY_DELAYS
): Promise<Response> {
  const maxAttempts = delays.length + 1; // 4 attempts total

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    console.log(
      `[${new Date().toISOString()}] [Spotify Device Recovery] Transferring playback to device: ${deviceId} (attempt ${attempt + 1}/${maxAttempts})`
    );

    const transferRes = await sendTransfer(deviceId);

    if (transferRes.ok) {
      return transferRes;
    }

    if (transferRes.status === 404) {
      if (attempt < delays.length) {
        const delayMs = delays[attempt];
        console.warn(
          `[${new Date().toISOString()}] [Spotify Device Recovery] Transfer returned 404 for device ${deviceId} (attempt ${attempt + 1}/${maxAttempts}). Retrying in ${delayMs}ms...`
        );
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
    }

    // Non-404 failure or exhausted all 404 attempts
    const transferErr = await transferRes.text().catch(() => '');
    console.error(
      `[${new Date().toISOString()}] [Spotify Device Recovery] Transfer playback failed for device ${deviceId} (status ${transferRes.status}): ${transferErr}`
    );
    throw new Error(USER_RECOVERY_ERROR_MESSAGE);
  }

  throw new Error(USER_RECOVERY_ERROR_MESSAGE);
}

/**
 * Makes this browser Spotify's device before the first press, so that Play has nothing to wait for. Call it only
 * when nothing plays anywhere: it must never take a song from another device. It shows no bar and no error.
 * True when the player is ready.
 */
export async function makeReadyQuietly(): Promise<boolean> {
  if (!needsRecoveryFlag || !registeredDeviceIdRef?.current || isNotReadyFired() || activeRecoveryPromise) return false;
  if (Date.now() - lastQuietAt < QUIET_EVERY_MS) return false;
  lastQuietAt = Date.now();
  try {
    await recoverPlaybackDevice('nothing plays anywhere', { isQuiet: true });
    return true;
  } catch {
    return false; // The next press tries it again, and says it when that fails too.
  }
}

export async function recoverPlaybackDevice(
  reason: string = 'unspecified',
  { isQuiet = false }: { isQuiet?: boolean } = {}
): Promise<string> {
  console.log(
    `[${new Date().toISOString()}] [Spotify Device Recovery] recoverPlaybackDevice called. Reason: ${reason}`
  );

  // Only one recovery runs at a time; concurrent callers wait for it.
  while (activeRecoveryPromise) {
    console.log(`[${new Date().toISOString()}] [Spotify Device Recovery] Reusing ongoing recovery promise.`);
    if (!isActiveRecoveryQuiet) return await activeRecoveryPromise;
    const bar = setTimeout(() => notifyReconnecting(true), BAR_AFTER_MS);
    try {
      return await activeRecoveryPromise;
    } catch {
      // The quiet one failed without a word. This press tries it itself.
    } finally {
      clearTimeout(bar);
      notifyReconnecting(false);
    }
  }

  isActiveRecoveryQuiet = isQuiet;
  activeRecoveryPromise = (async () => {
    const bar = isQuiet ? undefined : setTimeout(() => notifyReconnecting(true), BAR_AFTER_MS);
    if (!isQuiet) notifyRecoveryError(null);
    try {
      const player = registeredPlayer;
      if (!player) {
        throw new Error("Spotify player is not initialized.");
      }

      let existingDeviceId = registeredDeviceIdRef?.current;
      let notReady = isNotReadyFired();

      // 0. The page connects by itself when it opens and when it comes back. A press in that moment waits for the
      // end of it: a new start would throw the work of the first one away.
      const connectLeftMs = connectStartedAt + CONNECT_MS - Date.now();
      if ((!existingDeviceId || notReady) && connectLeftMs > 0) {
        const ready = await waitForPlayer(player, 'ready', connectLeftMs);
        if (ready?.device_id) {
          existingDeviceId = ready.device_id as string;
          notReady = false;
          notifyDeviceId(existingDeviceId);
          // The play request names this device, and that is enough. Only a song on another device needs a transfer.
          if (!needsRecoveryFlag) return existingDeviceId;
        }
      }

      let needsFullReconnect = false;

      // 1. If deviceIdRef has an ID and not_ready has not fired, skip connect.
      // Transfer playback to that ID directly. If the transfer succeeds, recovery is done.
      if (existingDeviceId && !notReady) {
        console.log(`[${new Date().toISOString()}] [Spotify Device Recovery] Device ID present (${existingDeviceId}) and not_ready not fired. Skipping connect, transferring directly.`);
        const transferRes = await sendTransfer(existingDeviceId);

        if (transferRes.ok) {
          notifyDeviceId(existingDeviceId);
          await waitForPlayer(player, 'player_state_changed', SETTLE_MS);
          clearNeedsRecovery();
          return existingDeviceId;
        }

        if (transferRes.status === 404) {
          console.log(`[${new Date().toISOString()}] [Spotify Device Recovery] Direct transfer returned 404. Proceeding to full reconnect.`);
          needsFullReconnect = true;
        } else {
          // Requirement 3: A failed transfer is a failed recovery. Do not log a warning and continue as the current code does.
          const transferErr = await transferRes.text().catch(() => '');
          console.error(
            `[${new Date().toISOString()}] [Spotify Device Recovery] Direct transfer failed for device ${existingDeviceId} (status ${transferRes.status}): ${transferErr}`
          );
          throw new Error(USER_RECOVERY_ERROR_MESSAGE);
        }
      } else {
        needsFullReconnect = true;
      }

      // 2. If there is no device ID, or not_ready fired, or the transfer in step 1
      // returns 404, do a full reconnect: attach the ready listener first, then
      // player.disconnect(), then player.connect(), and wait up to 10 seconds for
      // ready. Use the new device ID and transfer to it.
      if (needsFullReconnect) {
        console.log(`[${new Date().toISOString()}] [Spotify Device Recovery] Doing full reconnect (attach listener -> disconnect -> connect -> 10s wait)...`);

        const newDeviceId = await new Promise<string>((resolve, reject) => {
          let timer: any = null;

          const onReady = ({ device_id }: { device_id: string }) => {
            if (timer) clearTimeout(timer);
            try {
              player.removeListener('ready', onReady);
            } catch {}
            console.log(`[${new Date().toISOString()}] [Spotify SDK Event: ready] Received during recovery: device_id=${device_id}`);
            resolve(device_id);
          };

          timer = setTimeout(() => {
            try {
              player.removeListener('ready', onReady);
            } catch {}
            reject(new Error("Playback recovery timed out waiting for device ready (10s)."));
          }, 10000);

          // 1) Attach ready listener first
          player.addListener('ready', onReady);

          // 2) player.disconnect()
          try {
            if (typeof player.disconnect === 'function') {
              player.disconnect();
            }
          } catch (discErr) {
            console.warn(`[${new Date().toISOString()}] [Spotify Device Recovery] player.disconnect() error:`, discErr);
          }

          // 3) player.connect()
          try {
            const connectRes = player.connect();
            if (connectRes && typeof connectRes.catch === 'function') {
              connectRes.catch((err: any) => {
                if (timer) clearTimeout(timer);
                try {
                  player.removeListener('ready', onReady);
                } catch {}
                reject(err);
              });
            }
          } catch (connErr) {
            if (timer) clearTimeout(timer);
            try {
              player.removeListener('ready', onReady);
            } catch {}
            reject(connErr);
          }
        });

        // Use the new device ID and transfer to it
        notifyDeviceId(newDeviceId);
        setNotReadyFired(false);

        await transferPlaybackWithRetry(newDeviceId);

        await waitForPlayer(player, 'player_state_changed', SETTLE_MS);

        clearNeedsRecovery();
        return newDeviceId;
      }

      throw new Error("Playback recovery ended unexpectedly.");
    } catch (err: any) {
      console.error(`[${new Date().toISOString()}] [Spotify Device Recovery Failed]`, err);
      if (!isQuiet) notifyRecoveryError(USER_RECOVERY_ERROR_MESSAGE);
      throw err;
    } finally {
      clearTimeout(bar);
      if (!isQuiet) notifyReconnecting(false);
      activeRecoveryPromise = null;
    }
  })();

  return await activeRecoveryPromise;
}
