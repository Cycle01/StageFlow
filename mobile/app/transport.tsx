import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Action, Card, Label, PageIntro, Pill, Screen, ui } from '../components/ui/primitives';
import { buildDepartures } from '../selectors/live';
import { openMap } from '../services/navigation';
import { formatRon } from '../services/offline/foodFilter';
import { useFestival } from '../stores/festival';
import { useClock } from '../stores/live';
import { useSession } from '../stores/session';
import { color } from '../theme/tokens';

export default function TransportScreen() {
  const { routeId } = useLocalSearchParams<{ routeId?: string }>();
  const pack = useFestival((state) => state.pack);
  const zoneId = useSession((state) => state.zoneId);
  const { festivalNow } = useClock();
  const routes = buildDepartures(pack, zoneId, festivalNow);
  const displayed = routeId ? routes.filter((route) => route.id === routeId) : routes;
  return <Screen>
    <PageIntro title="Departures" note="Festival timetable · Europe/Bucharest" icon="navigation" />
    {displayed.map((route) => <Card key={route.id}>
      <Label variant="displayLg">{route.name}</Label>
      <View style={ui.wrap}>
        {route.walkingMinutes != null && <Pill tint={color.cyan}>{route.walkingMinutes} min to pickup</Pill>}
        <Pill>{route.fare_bani !== null ? formatRon(route.fare_bani) : 'No fixed fare'}</Pill>
      </View>
      {route.kind === 'rideshare' && <Label variant="caption" tint={color.textMuted}>Pick up at Gate B. Order in your own rideshare app.</Label>}
      {!route.departures.length && route.kind !== 'rideshare' && <Label tint={color.textMuted}>No more scheduled departures.</Label>}
      {route.departures.slice(0, 3).map((departure) => <View key={departure.id} style={ui.between}>
        <Label variant="numberMd">{departure.time}</Label>
        <Label variant="caption" tint={departure.catchable ? color.mint : color.textMuted}>
          {departure.is_last_of_night ? 'Last trip · ' : ''}{departure.catchable ? 'Time to catch it' : 'Pickup too far away'}
        </Label>
      </View>)}
      <Action title="View pickup on map" icon="map-pin" secondary onPress={() => openMap({ id: route.pickup_poi_id, kind: 'poi' })} />
    </Card>)}
  </Screen>;
}
