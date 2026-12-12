// Queue reports for the NIBIRU stands, shared through the backend:
// the phone sends its reports (queued while offline) and pulls everyone's estimates,
// which the organizer panel shows on its "Queue reports" tab.
import { useCrowdQueue, type RemoteEstimate } from './foodDirectory';
import { mockMode } from './api';
import { request } from './http';
import { writeCache } from './storage';
import { useSession } from '../stores/session';

const PULL_EVERY_MS = 15_000;
let flushing: Promise<void> | null = null;
let lastPull = 0;

function online() {
  const { offlineForced, networkDown, hydrated } = useSession.getState();
  return hydrated && !offlineForced && !networkDown && !mockMode('queuesReport');
}

/** Send reports made on this phone, oldest first; keep what fails for the next try. */
export function flushQueueReports(): Promise<void> {
  if (!online()) return Promise.resolve();
  if (flushing) return flushing;
  flushing = (async () => {
    const { personaId } = useSession.getState();
    while (useCrowdQueue.getState().pending.length) {
      const [next, ...rest] = useCrowdQueue.getState().pending;
      try {
        await request('/queues/brand-report', personaId, {
          method: 'POST',
          body: JSON.stringify({ brand_id: next.brandId, bucket: next.bucket, stand_id: next.standId ?? null, note: next.note ?? null }),
        }, 5000);
      } catch (error) {
        // A cooldown answer means the server already has a report from us: drop it. Network errors stop the loop.
        if (!(error instanceof Error && 'code' in error && (error as { code: string }).code === 'report_cooldown')) break;
      }
      useCrowdQueue.setState({ pending: rest });
      void writeCache('crowd_queue_pending', rest);
    }
    lastPull = 0;
  })().finally(() => { flushing = null; });
  return flushing;
}

/** Pull the shared estimates (throttled); called from the live poll. */
export async function pullQueueEstimates(force = false) {
  if (!online() || (!force && Date.now() - lastPull < PULL_EVERY_MS)) return;
  lastPull = Date.now();
  await flushQueueReports();
  try {
    const { personaId } = useSession.getState();
    const body = await request<{ brands: (RemoteEstimate & { brand_id: string })[] }>('/queues/brands', personaId, {}, 5000);
    const remote = Object.fromEntries(body.brands.map(({ brand_id, ...estimate }) => [brand_id, estimate]));
    useCrowdQueue.setState({ remote, remoteAt: new Date().toISOString() });
  } catch { /* keep the last estimates */ }
}
