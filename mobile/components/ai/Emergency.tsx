import { router } from 'expo-router';
import { Alert, Linking, Platform } from 'react-native';
import { openEmergencyMap, openMap } from '../../services/navigation';
import { getRouteLocal } from '../../services/offline/dijkstra';
import { useFestival } from '../../stores/festival';
import { useSession } from '../../stores/session';
import { color } from '../../theme/tokens';
import { Action, Card, Label } from '../ui/primitives';

export function confirmCall() {
  const dial = () => void Linking.openURL('tel:112').catch(() => useSession.getState().showToast('Dial 112 from a phone.'));
  if (Platform.OS === 'web') {
    if (window.confirm('Call 112?')) dial();
  } else {
    Alert.alert('Call 112?', 'This opens your phone dialer.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Call 112', onPress: dial },
    ]);
  }
}

export function Emergency({ full = false }: { full?: boolean }) {
  const pack = useFestival(s => s.pack);
  const { zoneId, personaId } = useSession();
  const ro = pack.personas.find(p => p.id === personaId)?.language === 'ro';
  const nearest = (category: string) => pack.pois.filter(p => p.category === category)
    .map(p => ({ ...p, walk: getRouteLocal(pack.zone_edges, zoneId, p.zone_id)?.walking_minutes }))
    .filter(p => p.walk != null).sort((a, b) => a.walk! - b.walk!)[0];
  const aid = nearest('first_aid');
  const security = nearest('security');
  return <>
    <Card tint={color.crimson}>
      <Label variant="micro" tint={color.crimson}>Emergency · {pack.zones.find(z => z.id === zoneId)?.name}</Label>
      <Label variant="displayMd">For a life-threatening emergency, call 112.</Label>
      {aid && <Label>First aid · {aid.name} · {aid.walk} min walk</Label>}
      {security && <Label variant="caption" tint={color.textMuted}>Security · {security.name} · {security.walk} min walk</Label>}
      <Action title="Call 112" icon="phone" onPress={confirmCall} />
      <Action title="Exits & help on the map" icon="map" secondary onPress={openEmergencyMap} />
      {aid && <Action title="Show path to first aid" icon="navigation" secondary onPress={() => openMap({ kind: 'poi', id: aid.id })} />}
    </Card>
    {full ? <>
      <Label variant="caption" tint={color.textMuted}>General guidance, not medical advice. StageFlow does not contact emergency services for you.</Label>
      {pack.safety_guidance.map(item => <Card key={item.id}>
        <Label variant="displayMd">{ro ? item.title_ro : item.title_en}</Label>
        <Label>{ro ? item.body_ro : item.body_en}</Label>
        <Label variant="caption" tint={color.textMuted}>{item.source.replaceAll('_', ' ')}</Label>
      </Card>)}
    </> : <Action title="All emergency guidance" icon="plus-square" secondary onPress={() => router.push('/emergency')} />}
  </>;
}
