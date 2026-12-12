import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Action, Card, Chip, Label, PageIntro, Pill, Screen, ui } from '../../components/ui/primitives';
import { openMap, openMenu } from '../../services/navigation';
import { DEFAULT_FOOD_FILTERS, filterDirectory, formatRon, type FoodSort } from '../../services/offline/foodFilter';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { color, queueColor } from '../../theme/tokens';

const dietary = ['vegan', 'vegetarian', 'halal', 'gluten_free'];
const sorts: FoodSort[] = ['Fastest Total Time', 'Lowest Price', 'Shortest Queue'];

export default function FoodDirectory() {
  const [filters, setFilters] = useState(DEFAULT_FOOD_FILTERS);
  const pack = useFestival((state) => state.pack);
  const live = useLive((state) => state.data);
  const zoneId = useSession((state) => state.zoneId);
  const { realNow } = useClock();
  const rows = filterDirectory(pack, live, zoneId, realNow, filters);

  return <Screen>
    <PageIntro title="Food Court" note="Prices, menus and wait times" icon="coffee" />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {[1200, 2500, 5000].map((budget) => <Chip key={budget} title={`≤ ${formatRon(budget)}`} selected={filters.budget === budget}
        onPress={() => setFilters({ ...filters, budget: filters.budget === budget ? null : budget })} />)}
      <Chip title="Offers only" selected={filters.offersOnly} onPress={() => setFilters({ ...filters, offersOnly: !filters.offersOnly })} />
      <Chip title="Short queue" selected={filters.shortQueue} onPress={() => setFilters({ ...filters, shortQueue: !filters.shortQueue })} />
    </ScrollView>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {dietary.map((tag) => <Chip key={tag} title={tag.replace('_', ' ')} selected={filters.dietary.includes(tag)} onPress={() => setFilters({
        ...filters, dietary: filters.dietary.includes(tag) ? filters.dietary.filter((item) => item !== tag) : [...filters.dietary, tag],
      })} />)}
    </ScrollView>
    <Label variant="micro" tint={color.textMuted}>Sort stands</Label>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {sorts.map((sort) => <Chip key={sort} title={sort} selected={filters.sort === sort} onPress={() => setFilters({ ...filters, sort })} />)}
    </ScrollView>
    {rows.length === 0 && <Card>
      <Label>No stand matches these filters</Label><Action title="Clear filters" secondary onPress={() => setFilters(DEFAULT_FOOD_FILTERS)} />
    </Card>}
    {rows.map(({ vendor, offer, queue, minutes, walking, total, cheapest }) => <Card key={vendor.id} tint={offer ? color.amber : undefined}>
      <View style={ui.between}>
        <Label variant="displayLg" style={{ flex: 1 }}>{vendor.name}</Label>
        <View style={{ alignItems: 'flex-end' }}>
          <Label variant="numberMd" tint={color.accent}>{formatRon(cheapest.priceFinal)}</Label>
          {cheapest.priceFinal !== cheapest.price_bani && <Label variant="caption" tint={color.textMuted}
            style={{ textDecorationLine: 'line-through' }}>{formatRon(cheapest.price_bani)}</Label>}
        </View>
      </View>
      <View style={ui.wrap}>
        <Pill tint={queueColor[queue?.level ?? 'unknown']}>{queue?.queue_minutes_projected == null ? 'Queue unreported' : `${minutes} min queue`}</Pill>
        <Pill tint={color.cyan}>{walking} min walk</Pill><Pill>{total} min total</Pill>
        {offer && <Pill tint={color.amber} icon="zap">−{offer.discount_percent}%</Pill>}
      </View>
      <View style={ui.row}>
        <Action title="View on map" icon="map-pin" onPress={() => openMap({ id: vendor.id, kind: 'vendor' })} style={{ flex: 1 }} />
        <Action title="Open menu" secondary onPress={() => openMenu(vendor.id)} style={{ flex: 1 }} />
      </View>
    </Card>)}
  </Screen>;
}
