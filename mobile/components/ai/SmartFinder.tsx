import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { smartFinder, type Search } from '../../services/offline/smartFinder';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { color, radius, type } from '../../theme/tokens';
import { Action, Card, Chip, IconButton, Label, Sheet, ui } from '../ui/primitives';
import { Result } from './Result';
import { sentence } from '../../services/text';

export function SmartFinder() {
  const pack = useFestival(s => s.pack);
  const live = useLive(s => s.data);
  const { realNow } = useClock();
  const { zoneId, settings, personaId } = useSession();
  const [group, setGroup] = useState(pack.personas.find(p => p.id === personaId)?.default_group_size ?? 1);
  const [budget, setBudget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [destination, setDestination] = useState(zoneId);
  const [picker, setPicker] = useState(false);
  const [dietary, setDietary] = useState(settings.dietary);
  const [query, setQuery] = useState<Search>();
  const valid = (!budget || /^\d+([.,]\d{1,2})?$/.test(budget)) && (!deadline || /^\d+$/.test(deadline));
  const results = query && smartFinder(pack, live, realNow, query);
  return <>
    <Card>
      <Label variant="displayLg">Offline Smart Finder</Label>
      <Label variant="caption" tint={color.textMuted}>One meal per person, using saved queues. Dietary filters apply to everyone.</Label>
      <View style={ui.between}>
        <IconButton icon="minus" label="Fewer diners" onPress={() => setGroup(Math.max(1, group - 1))} />
        <Label>{group} {group === 1 ? 'person' : 'people'}</Label>
        <IconButton icon="plus" label="More diners" onPress={() => setGroup(Math.min(20, group + 1))} />
      </View>
      <TextInput style={styles.field} accessibilityLabel="Group budget in lei" placeholder="Group budget · lei" placeholderTextColor={color.textMuted}
        value={budget} maxLength={8} onChangeText={setBudget} keyboardType="decimal-pad" />
      <View style={ui.wrap}>{['vegan', 'vegetarian', 'gluten_free', 'halal'].map(tag =>
        <Chip key={tag} title={sentence(tag)} selected={dietary.includes(tag)}
          onPress={() => setDietary(dietary.includes(tag) ? dietary.filter(t => t !== tag) : [...dietary, tag])} />)}</View>
      <TextInput style={styles.field} accessibilityLabel="Deadline in minutes" placeholder="Time available · minutes" placeholderTextColor={color.textMuted}
        value={deadline} maxLength={4} onChangeText={setDeadline} keyboardType="number-pad" />
      {!!deadline && <Action secondary title={'Arrive at ' + pack.zones.find(z => z.id === destination)?.name} onPress={() => setPicker(true)} />}
      {picker && <Sheet title="Destination" onClose={() => setPicker(false)}>
        {pack.zones.map(z => <Chip key={z.id} title={z.name} selected={destination === z.id} onPress={() => { setDestination(z.id); setPicker(false); }} />)}
      </Sheet>}
      <Action title="Find food" disabled={!valid} onPress={() => setQuery({ group, dietary, destination, zone: zoneId,
        budget: budget ? Math.round(Number(budget.replace(',', '.')) * 100) : null, deadline: deadline ? Number(deadline) : null })} />
    </Card>
    {results?.map(data => <Result key={data.vendor_id} data={data} />)}
    {results?.length === 0 && <Label>No matching meals. Check the budget and time available.</Label>}
  </>;
}

const styles = StyleSheet.create({
  field: { ...type.body, color: color.text, padding: 14, borderRadius: radius.sm, borderWidth: 1, borderColor: color.hairline },
});
