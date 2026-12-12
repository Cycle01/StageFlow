import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { View } from 'react-native';
import { reportQueue } from '../../services/api';
import { minutesUntil } from '../../services/clock';
import { ApiError } from '../../services/http';
import { refreshLive } from '../../services/sync';
import { useClock, useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { color } from '../../theme/tokens';
import type { QueueBucket } from '../../types/api';
import { Action, Label, Sheet, ui } from '../ui/primitives';

const buckets: QueueBucket[] = ['0-5', '5-10', '10-20', '20+'];

export function ReportQueueSheet({ vendorId, vendorName, onClose }: {
  vendorId: string; vendorName: string; onClose: () => void;
}) {
  const { personaId, offlineForced, networkDown, cooldowns, setCooldown, showToast } = useSession();
  const { realNow } = useClock();
  const timestamp = cooldowns[`${personaId}:${vendorId}`];
  const remaining = timestamp ? minutesUntil(timestamp, realNow) : 0;
  const offline = offlineForced || networkDown;
  const [sending, setSending] = useState(false);

  async function submit(bucket: QueueBucket) {
    if (sending || remaining > 0) return;
    if (offline) {
      showToast("You're offline — this needs a connection.");
      return;
    }
    setSending(true);
    try {
      const report = await reportQueue({ personaId, offline }, vendorId, bucket);
      setCooldown(personaId, vendorId, report.next_allowed_at);
      if (useLive.getState().refreshing) await refreshLive();
      void refreshLive();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast('Thanks — queue updated');
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'rate_limited') {
        const retry = error.details?.retry_after_seconds;
        if (typeof retry === 'number') setCooldown(personaId, vendorId, new Date(Date.now() + retry * 1000).toISOString());
      }
      showToast(error instanceof Error ? error.message : 'Queue report failed. Try again.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSending(false);
    }
  }

  return <Sheet title="Report queue" onClose={onClose}>
    <Label variant="caption" tint={color.textMuted}>{vendorName}</Label>
    <Label>How long is the line right now?</Label>
    {offline && <Label variant="caption" tint={color.amber}>You're offline — this needs a connection.</Label>}
    {remaining > 0 && <Label variant="caption" tint={color.amber}>You can report again in {remaining} min.</Label>}
    <View style={ui.wrap}>{buckets.map((bucket) => <Action key={bucket} title={`${bucket} min`} secondary
      disabled={offline || sending || remaining > 0} onPress={() => { void submit(bucket); }} style={{ flexGrow: 1 }} />)}</View>
  </Sheet>;
}
