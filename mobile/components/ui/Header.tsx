import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localTime } from '../../services/clock';
import { useFestival } from '../../stores/festival';
import { useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { color, radius } from '../../theme/tokens';
import { Action, Glass, Icon, Label, Sheet, ui } from './primitives';

/** Zone picker shared by every tab; opened from the Map title or anywhere that sets `zonePicker`. */
export function ZonePickerSheet() {
  const pack = useFestival((state) => state.pack);
  const zoneId = useSession((state) => state.zoneId);
  const picker = useSession((state) => state.zonePicker);
  const chooseZone = useSession((state) => state.chooseZone);
  if (!picker) return null;
  return <Sheet title="Set your location" onClose={() => useSession.setState({ zonePicker: false })}>
    {pack.zones.slice().sort((a, b) => a.sort_order - b.sort_order).map((item) => <Pressable
      key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === zoneId }}
      onPress={() => { chooseZone(item.id); void Haptics.selectionAsync(); }} style={[ui.between, styles.zoneRow]}>
      <Label variant="body" style={{ flex: 1 }}>{item.name}</Label>
      {item.id === zoneId && <Icon name="check" tint={color.accent} />}
    </Pressable>)}
  </Sheet>;
}

export function OfflineBanner() {
  const forced = useSession((state) => state.offlineForced);
  const down = useSession((state) => state.networkDown);
  const saved = useLive((state) => state.savedAt);
  if (!forced && !down) return null;
  const time = saved ? localTime(saved) : null;
  return <Glass style={[ui.between, styles.banner]} intensity={26}>
    <Icon name="wifi-off" size={18} tint={color.amber} />
    <Label variant="caption" tint={color.amber} style={{ flex: 1 }}>
      {forced ? 'Offline Festival Mode' : 'No connection'} · {time ? `data from ${time}` : 'bundled festival data'}
    </Label>
    {forced && <Pressable accessibilityRole="button" style={styles.goLive} onPress={useSession.getState().toggleOffline}>
      <Label variant="caption" tint={color.amber}>Go live</Label>
    </Pressable>}
  </Glass>;
}

export function StackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const { top } = useSafeAreaInsets();
  return <View style={[styles.stackHeader, { paddingTop: top + 5 }]}>
    <Action secondary icon="arrow-left" title="Back" label={`Back from ${title}`} onPress={onBack} />
  </View>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    paddingLeft: 24, paddingRight: 16, minHeight: 64 },
  // Transparent: the screen's own gradient shows through, so there is no dark band behind Back.
  stackHeader: { minHeight: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, backgroundColor: 'transparent' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, flexShrink: 0 },
  mark: { width: 40, height: 40, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  logotype: { fontFamily: 'Inter_700', fontSize: 15, letterSpacing: 1.5 },
  utilities: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0 },
  zoneHit: { minHeight: 48, justifyContent: 'center', flexShrink: 1, minWidth: 0 },
  zone: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill },
  zoneRow: { minHeight: 56, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: color.hairline },
  banner: { marginHorizontal: 0, paddingVertical: 4, paddingHorizontal: 16, minHeight: 48, borderRadius: radius.md },
  goLive: { minHeight: 48, paddingHorizontal: 8, justifyContent: 'center' },
});
