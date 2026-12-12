// Queue report for the real NIBIRU stands. The live backend only tracks the demo pack's stands, so these
// reports are kept on the phone (and shown to everyone using this phone) until the backend accepts them.
import * as Haptics from 'expo-haptics';
import { View } from 'react-native';
import { localTime } from '../../services/clock';
import { crowdEstimate, lastReportAt, useCrowdQueue, type QueueBucket } from '../../services/foodDirectory';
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
  const estimate = crowdEstimate(reports);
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
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        showToast('Thanks, queue updated');
        onClose();
      }} />)}</View>
  </Sheet>;
}
