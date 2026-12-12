import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ReportQueueSheet } from '../../components/sheets/ReportQueueSheet';
import { Action, Card, Label, PageIntro, Pill, Screen, ui } from '../../components/ui/primitives';
import { activeOffers } from '../../selectors/live';
import { selectRoute } from '../../selectors/map';
import { openMap } from '../../services/navigation';
import { formatRon, vendorMenu } from '../../services/offline/foodFilter';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { color, queueColor } from '../../theme/tokens';

export default function VendorMenu() {
  const { vendorId } = useLocalSearchParams<{ vendorId: string }>();
  const pack = useFestival((state) => state.pack);
  const live = useLive((state) => state.data);
  const zoneId = useSession((state) => state.zoneId);
  const { realNow } = useClock();
  const [report, setReport] = useState(false);
  const vendor = pack.vendors.find((item) => item.id === vendorId);
  if (!vendor) return <Screen><Label variant="displayLg">Stand not found</Label></Screen>;

  const queue = live.vendors.find((item) => item.vendor_id === vendor.id);
  const offer = activeOffers(live, realNow).find((item) => item.vendor_id === vendor.id);
  const target = { id: vendor.id, kind: 'vendor' } as const;
  const route = selectRoute(pack, zoneId, target);
  const menu = vendorMenu(pack.menu_items, vendor.id, offer?.discount_percent ?? 0);

  return <Screen>
    <PageIntro title={vendor.name} note={pack.zones.find((zone) => zone.id === vendor.zone_id)?.name} icon="coffee" />
    <Card tint={color.accent2}>
      <Label tint={color.textMuted}>{vendor.description}</Label>
      <View style={ui.wrap}>
        <Pill tint={queueColor[queue?.level ?? 'unknown']} icon="clock">
          {queue?.estimated_minutes == null ? 'Unknown queue' : `${queue.estimated_minutes} min queue`}
        </Pill>
        {route && <Pill tint={color.cyan}>{route.walking_minutes} min walk</Pill>}
        {offer && <Pill tint={color.amber} icon="zap">−{offer.discount_percent}%</Pill>}
      </View>
      <View style={ui.row}>
        <Action title="View on map" onPress={() => openMap(target)} style={{ flex: 1 }} />
        <Action title="Report queue" secondary disabled={!vendor.is_open} onPress={() => setReport(true)} style={{ flex: 1 }} />
      </View>
    </Card>
    {menu.length === 0 && <Label tint={color.textMuted}>No menu items available.</Label>}
    {menu.map((item, index) => <View key={item.id} style={{ gap: 8 }}>
      {menu[index - 1]?.category !== item.category && <Label variant="displayMd">{item.category}</Label>}
      <Card>
        <View style={ui.between}>
          <Label style={{ flex: 1 }}>{item.name}</Label>
          <View style={{ alignItems: 'flex-end' }}>
            <Label variant="numberMd" tint={color.accent}>{formatRon(item.priceFinal)}</Label>
            {item.priceFinal !== item.price_bani && <Label variant="caption" tint={color.textMuted}
              style={{ textDecorationLine: 'line-through' }}>{formatRon(item.price_bani)}</Label>}
          </View>
        </View>
        {!!item.dietary_tags.length && <View style={ui.wrap}>{item.dietary_tags.map((tag) =>
          <Pill key={tag} tint={color.mint}>{tag.replace('_', ' ')}</Pill>)}</View>}
        {item.allergens === null
          ? <Pill tint={color.amber}>Allergens unverified — confirm at stand.</Pill>
          : <Label variant="caption" tint={color.textMuted}>
            {item.allergens.length ? `Allergens: ${item.allergens.join(', ')}` : 'No declared allergens'}
          </Label>}
      </Card>
    </View>)}
    {report && <ReportQueueSheet vendorId={vendor.id} vendorName={vendor.name} onClose={() => setReport(false)} />}
  </Screen>;
}
