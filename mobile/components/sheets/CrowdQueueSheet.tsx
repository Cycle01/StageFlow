// Quick queue report for one NIBIRU stand (from the map or a menu). Sent to the backend, so every phone
// and the organizer panel see it; queued on the phone when offline.
import * as Haptics from 'expo-haptics';
import { View } from 'react-native';
import { localTime } from '../../services/clock';
import { lastReportAt, useBrandQueue, useCrowdQueue, type QueueBucket } from '../../services/foodDirectory';
import { flushQueueReports } from '../../services/queueSync';
import { useSession } from '../../stores/session';
import { color } from '../../theme/tokens';
import { Action, Label, Sheet, ui } from '../ui/primitives';

const buckets: QueueBucket[] = ['0-5', '5-10', '10-20', '20+'];
const COOLDOWN_MS = 5 * 60_000;

export function CrowdQueueSheet({ brandId, name, onClose }: { brandId: string; name: string; onClose: () => void }) {
  const reports = useCrowdQueue((state) => state.reports[brandId]);
  const report = useCrowdQueue((state) => state.report);
  const showToast = useSession((state) => state.showToast);
  const last = lastReportAt(reports);
  const wait = last ? Math.ceil((COOLDOWN_MS - (Date.now() - Date.parse(last))) / 60_000) : 0;
  const estimate = useBrandQueue(brandId);
  return <Sheet title="How busy is it?" onClose={onClose}>
    <Label variant="caption" tint={color.textMuted}>{name}</Label>
    <Label>How long is the line right now?</Label>
    {estimate && <Label variant="caption" tint={color.textMuted}>
      Now about {estimate.minutes} min · {estimate.count} report{estimate.count > 1 ? 's' : ''}, last at {localTime(estimate.last)}
    </Label>}
    {wait > 0 && <Label variant="caption" tint={color.amber}>Thanks! You can report this stand again in {wait} min.</Label>}
    <View style={ui.wrap}>{buckets.map((bucket) => <Action key={bucket} title={`${bucket} min`} secondary disabled={wait > 0}
      style={{ flexGrow: 1 }} onPress={() => {
        report(brandId, bucket);
        void flushQueueReports();
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        showToast('Thanks, queue updated');
        onClose();
      }} />)}</View>
  </Sheet>;
}
