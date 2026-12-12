import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CrowdQueueSheet } from '../../components/sheets/CrowdQueueSheet';
import { BrandBadge } from '../../components/ui/BrandBadge';
import { Reveal } from '../../components/ui/motion';
import { Action, Card, Chip, HScroll, Label, PageIntro, Pill, Screen, Springy, ui } from '../../components/ui/primitives';
import {
  crowdEstimate, FOOD_BRANDS, FOOD_CATEGORIES, FOOD_SOURCES_NOTE, nearestStand, useCrowdQueue, type FoodCategory,
} from '../../services/foodDirectory';
import { openMap, openMenu } from '../../services/navigation';
import { formatRon } from '../../services/offline/foodFilter';
import { useFestival } from '../../stores/festival';
import { useMapUi } from '../../stores/mapUi';
import { useSession } from '../../stores/session';
import { color, queueColor } from '../../theme/tokens';

type Sort = 'nearest' | 'cheapest' | 'queue';
const PRICES = [{ label: 'Any price', max: null }, { label: '≤ 20 lei', max: 2000 }, { label: '≤ 35 lei', max: 3500 }, { label: '≤ 50 lei', max: 5000 }] as const;
const SORTS: { value: Sort; label: string }[] = [{ value: 'nearest', label: 'Nearest' }, { value: 'cheapest', label: 'Cheapest' }, { value: 'queue', label: 'Shortest queue' }];

export default function FoodDirectory() {
  const pack = useFestival((state) => state.pack);
  const zoneId = useSession((state) => state.zoneId);
  const reports = useCrowdQueue((state) => state.reports);
  const remote = useCrowdQueue((state) => state.remote);
  const [category, setCategory] = useState<FoodCategory | 'all' | 'food'>('food');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [sort, setSort] = useState<Sort>('nearest');
  const [menuOnly, setMenuOnly] = useState(false);
  const [reporting, setReporting] = useState<{ id: string; name: string } | null>(null);

  const counts = useMemo(() => {
    const out: Partial<Record<FoodCategory, number>> = {};
    for (const brand of FOOD_BRANDS) out[brand.category] = (out[brand.category] ?? 0) + 1;
    return out;
  }, []);
  const categories = (Object.keys(FOOD_CATEGORIES) as FoodCategory[]).filter((key) => counts[key]);

  const rows = FOOD_BRANDS
    .filter((brand) => category === 'all' || (category === 'food' ? brand.category !== 'drinks' : brand.category === category))
    .filter((brand) => !menuOnly || brand.menu.length > 0)
    .filter((brand) => maxPrice == null || (brand.price_min != null && brand.price_min <= maxPrice))
    .map((brand) => ({ brand, stand: nearestStand(brand, pack, zoneId), queue: crowdEstimate(reports[brand.id], Date.now(), remote[brand.id]) }))
    .sort((a, b) => {
      if (sort === 'cheapest') return (a.brand.price_min ?? 1e9) - (b.brand.price_min ?? 1e9);
      if (sort === 'queue') return (a.queue?.minutes ?? 99) - (b.queue?.minutes ?? 99) || (a.stand?.metres ?? 1e9) - (b.stand?.metres ?? 1e9);
      return (a.stand?.metres ?? 1e9) - (b.stand?.metres ?? 1e9);
    });

  const showOnMap = () => { useMapUi.getState().set({ filter: 'Food', showOfficial: true }); router.navigate('/map'); };

  return <Screen>
    <PageIntro title="Food Court" note={`${FOOD_BRANDS.length} NIBIRU stands · menus, prices and queues`} icon="map"
      iconLabel="Show all food on the map" onIconPress={showOnMap} />
    <HScroll style={styles.row} contentContainerStyle={styles.rowContent}>
      <Chip title={`Food & coffee · ${FOOD_BRANDS.length - (counts.drinks ?? 0)}`} selected={category === 'food'} onPress={() => setCategory('food')} />
      {categories.map((key) => <Chip key={key} title={`${FOOD_CATEGORIES[key].label} · ${counts[key]}`}
        selected={category === key} onPress={() => setCategory(category === key ? 'food' : key)} />)}
      <Chip title={`Everything · ${FOOD_BRANDS.length}`} selected={category === 'all'} onPress={() => setCategory('all')} />
    </HScroll>
    <HScroll style={styles.row} contentContainerStyle={styles.rowContent}>
      {PRICES.map((price) => <Chip key={price.label} title={price.label} selected={maxPrice === price.max} onPress={() => setMaxPrice(price.max)} />)}
      <Chip title="With menu" selected={menuOnly} onPress={() => setMenuOnly(!menuOnly)} />
    </HScroll>
    <HScroll style={styles.row} contentContainerStyle={styles.rowContent}>
      <Label variant="micro" tint={color.textMuted}>Sort</Label>
      {SORTS.map((item) => <Chip key={item.value} title={item.label} selected={sort === item.value} onPress={() => setSort(item.value)} />)}
    </HScroll>

    {rows.length === 0 && <Card>
      <Label>No stand matches these filters</Label>
      <Action title="Clear filters" secondary onPress={() => { setCategory('food'); setMaxPrice(null); setMenuOnly(false); }} />
    </Card>}

    {rows.map(({ brand, stand, queue }, index) => <Reveal key={brand.id} index={index}>
      <Card style={styles.card}>
          <Springy onPress={() => openMenu(brand.id)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${brand.name}, open menu`}
            style={[ui.row, { gap: 14 }]}>
            <BrandBadge brand={brand} />
            <View style={{ flex: 1, gap: 2 }}>
              <Label variant="displayLg" numberOfLines={1}>{brand.name}</Label>
              <Label variant="caption" tint={color.textMuted}>
                {FOOD_CATEGORIES[brand.category].label}{brand.price_min != null ? ` · from ${formatRon(brand.price_min)}` : ''}
              </Label>
            </View>
          </Springy>
          <View style={ui.wrap}>
            <Pill tint={queue ? queueColor[queue.level] : color.textMuted} icon="users">
              {queue ? `${queue.minutes} min queue` : 'No queue reports yet'}
            </Pill>
            {stand ? <Pill tint={color.cyan} icon="navigation">{stand.metres < 40 ? 'Right next to you' : `${stand.minutes} min · ${stand.metres} m`}</Pill>
              : <Pill tint={color.textMuted}>Not on the official map</Pill>}
            {brand.positions.length > 1 && <Pill>{brand.positions.length} stands</Pill>}
          </View>
          <View style={ui.row}>
            <Action title={brand.menu.length ? 'Menu' : 'Details'} icon="book-open" style={{ flex: 1 }} onPress={() => openMenu(brand.id)} />
            {stand && <Action title="Map" icon="map-pin" secondary style={{ flex: 1 }} onPress={() => openMap({ kind: 'official', id: stand.id })} />}
            <Action title="Queue" icon="users" secondary style={{ flex: 1 }} onPress={() => setReporting({ id: brand.id, name: brand.name })} />
          </View>
        </Card>
    </Reveal>)}
    <Label variant="caption" tint={color.textMuted} style={{ fontSize: 12 }}>{FOOD_SOURCES_NOTE} Stand list and positions: official NIBIRU 2026 map.</Label>
    {reporting && <CrowdQueueSheet brandId={reporting.id} name={reporting.name} onClose={() => setReporting(null)} />}
  </Screen>;
}

const styles = StyleSheet.create({
  row: { marginHorizontal: -24 },
  rowContent: { paddingHorizontal: 24 },
  card: { gap: 14 },
});
