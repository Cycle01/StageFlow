import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CrowdQueueSheet } from '../../components/sheets/CrowdQueueSheet';
import { ReportQueueSheet } from '../../components/sheets/ReportQueueSheet';
import { BrandBadge } from '../../components/ui/BrandBadge';
import { Reveal } from '../../components/ui/motion';
import { Action, Card, Label, PageIntro, Pill, Screen, ui } from '../../components/ui/primitives';
import { localTime } from '../../services/clock';
import {
  brandForPlace, crowdEstimate, FOOD_CATEGORIES, FOOD_SOURCES_NOTE, FOOD_WEB_NOTE, MENU_LABEL, MENU_ORDER, nearestStand, useCrowdQueue, type FoodBrand,
} from '../../services/foodDirectory';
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
  if (!vendor) {
    const brand = brandForPlace(vendorId);
    return brand ? <BrandMenu brand={brand} /> : <Screen><Label variant="displayLg">Stand not found</Label></Screen>;
  }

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

/** Menu page for a real NIBIRU brand: vibe-coloured header, nearest stand, crowd queue and the menu. */
function BrandMenu({ brand }: { brand: FoodBrand }) {
  const pack = useFestival((state) => state.pack);
  const zoneId = useSession((state) => state.zoneId);
  const reports = useCrowdQueue((state) => state.reports[brand.id]);
  const [report, setReport] = useState(false);
  const stand = nearestStand(brand, pack, zoneId);
  const queue = crowdEstimate(reports);
  const [bg, ink] = brand.palette;
  const groups = MENU_ORDER.map((key) => ({ key, items: brand.menu.filter((item) => item.category === key) })).filter((group) => group.items.length);

  return <Screen>
    <View style={[styles.hero, { borderColor: bg + '66' }]}>
      <LinearGradient colors={[bg + 'CC', ink, '#110A10']} locations={[0, 0.6, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <Label style={styles.watermark} numberOfLines={1}>{brand.badge}</Label>
      <BrandBadge brand={brand} size={72} />
      <Label variant="displayXl" accessibilityRole="header">{brand.name}</Label>
      <Label variant="caption" tint="#FFF4FAD0">{FOOD_CATEGORIES[brand.category].emoji} {FOOD_CATEGORIES[brand.category].label}
        {brand.price_min != null ? ` · ${formatRon(brand.price_min)} – ${formatRon(brand.price_max ?? brand.price_min)}` : ''}</Label>
    </View>
    <Card>
      <View style={ui.wrap}>
        <Pill tint={queue ? queueColor[queue.level] : color.textMuted} icon="users">
          {queue ? `${queue.minutes} min queue · ${queue.count} report${queue.count > 1 ? 's' : ''}` : 'No queue reports yet'}
        </Pill>
        {stand && <Pill tint={color.cyan} icon="navigation">{stand.minutes} min walk · {stand.metres} m</Pill>}
        {brand.positions.length > 1 && <Pill>{brand.positions.length} stands at NIBIRU</Pill>}
      </View>
      {queue && <Label variant="caption" tint={color.textMuted}>Last report at {localTime(queue.last)}. Reports from festival-goers.</Label>}
      <View style={ui.row}>
        {stand && <Action title="Route there" icon="navigation" style={{ flex: 1 }} onPress={() => openMap({ kind: 'official', id: stand.id })} />}
        <Action title="Report queue" icon="users" secondary style={{ flex: 1 }} onPress={() => setReport(true)} />
      </View>
    </Card>
    {groups.length === 0 && <Card>
      <Label variant="displayMd">Menu not published yet</Label>
      <Label tint={color.textMuted}>This stand has not shared its menu and no prices have been reported for it. Ask at the stand, then report the queue to help others.</Label>
    </Card>}
    {groups.map((group, g) => <Reveal key={group.key} index={g} style={{ gap: 8 }}>
      <Label variant="displayMd">{MENU_LABEL[group.key] ?? group.key}</Label>
      {group.items.map((item) => <Card key={item.id} style={styles.item}>
        <Label style={{ flex: 1 }}>{item.name}</Label>
        <Label variant="numberMd" tint={color.accent}>{item.approx ? '~' : ''}{formatRon(item.price_bani)}</Label>
      </Card>)}
    </Reveal>)}
    {groups.length > 0 && <Label variant="caption" tint={color.textMuted} style={{ fontSize: 12 }}>
      {brand.menu_source === 'web' ? FOOD_WEB_NOTE
        : `${brand.menu_confidence === 'medium' ? 'Prices reported by the press for NIBIRU 2026.' : 'Estimated prices, inside the ranges the press reported for NIBIRU 2026.'} ${FOOD_SOURCES_NOTE}`}
    </Label>}
    {report && <CrowdQueueSheet brandId={brand.id} name={brand.name} onClose={() => setReport(false)} />}
  </Screen>;
}

const styles = StyleSheet.create({
  hero: { borderRadius: 8, overflow: 'hidden', padding: 20, paddingTop: 24, gap: 8, borderWidth: 1 },
  watermark: { position: 'absolute', right: -6, top: -20, fontFamily: 'Anton_400', fontSize: 140, lineHeight: 160, color: '#FFFFFF14' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
});
