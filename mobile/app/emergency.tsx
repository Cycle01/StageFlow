import { Linking, View } from 'react-native';
import { Action, Card, Label, PageIntro, Pill, Screen, ui } from '../components/ui/primitives';
import { nearestAid } from '../selectors/live';
import { openMap } from '../services/navigation';
import { useFestival } from '../stores/festival';
import { useSession } from '../stores/session';
import { color } from '../theme/tokens';

export default function EmergencyScreen() {
  const pack = useFestival((state) => state.pack);
  const { zoneId, showToast } = useSession();
  const firstAid = nearestAid(pack, zoneId);
  const currentZone = pack.zones.find((item) => item.id === zoneId);
  const emergencyNumber = pack.constants.emergency_number;
  return <Screen>
    <PageIntro title="Emergency" icon="plus-square" />
    <Card tint={color.crimson} style={{ borderColor: color.crimson + '73' }}>
      <Label variant="displayLg">Life-threatening emergency</Label>
      <Label tint={color.textMuted}>Call emergency services and tell them your location.</Label>
      {currentZone && <Pill tint={color.cyan} icon="map-pin">{currentZone.name}</Pill>}
      <Action title={`Call ${emergencyNumber}`} icon="phone" secondary
        style={{ borderColor: color.crimson }} onPress={() => {
          void Linking.openURL(`tel:${emergencyNumber}`).catch(() => showToast(`Dial ${emergencyNumber} from a phone.`));
        }} />
    </Card>
    {firstAid && <Card tint={color.plum}>
      <Label variant="micro" tint={color.crimson}>Nearest first aid · Demo venue</Label>
      <Label variant="displayLg">{firstAid.name}</Label>
      <View style={ui.row}><Pill tint={color.cyan} icon="navigation">{firstAid.walkingMinutes} min walk</Pill></View>
      <Action title="Route to first aid" icon="map-pin" onPress={() => openMap({ id: firstAid.id, kind: 'poi' })} />
    </Card>}
  </Screen>;
}
