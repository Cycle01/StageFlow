import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Card, Chip, Icon, Label, PageIntro, Screen, ui } from '../components/ui/primitives';
import { writeCache } from '../services/storage';
import { useFestival } from '../stores/festival';
import { useSession } from '../stores/session';
import { aurora, color } from '../theme/tokens';
import type { SessionSettings } from '../types/api';
import { sentence } from '../services/text';

const diet = ['vegan', 'vegetarian', 'halal', 'gluten_free'];
const toggle = (values: string[], value: string) => values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

export default function SettingsScreen() {
  const pack = useFestival((state) => state.pack);
  const { personaId, settings, choosePersona, offlineForced, toggleOffline } = useSession();
  function update(patch: Partial<SessionSettings>) {
    const updated = { ...useSession.getState().settings, ...patch };
    useSession.setState({ settings: updated });
    void writeCache('settings', updated);
  }
  return <Screen>
    <PageIntro title="Settings" icon="settings" />
    <Label variant="displayLg">Festival profile</Label>
    {pack.personas.map((persona, index) => {
      const selected = persona.id === personaId;
      const tint = aurora[index % aurora.length];
      return <Pressable key={persona.id} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => choosePersona(persona)}>
        <Card tint={selected ? tint : undefined} style={[ui.between, selected && { borderColor: tint + '8C' }]}>
          <View style={[styles.avatar, { backgroundColor: tint + '40' }]}>
            <Label variant="caption">{persona.display_name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</Label>
          </View>
          <View style={{ flex: 1 }}>
            <Label variant="body">{persona.display_name}</Label>
            <Label variant="caption" tint={color.textMuted}>{persona.tagline}</Label>
          </View>
          {selected && <Icon name="check-circle" tint={color.accent} />}
        </Card>
      </Pressable>;
    })}
    <Label variant="displayLg">Favourite artists</Label>
    <View style={ui.wrap}>{pack.artists.map((artist) => <Chip key={artist.id} title={artist.name}
      selected={settings.favorite_artist_ids.includes(artist.id)}
      onPress={() => update({ favorite_artist_ids: toggle(settings.favorite_artist_ids, artist.id) })} />)}</View>
    <Label variant="displayLg">Dietary preferences</Label>
    <View style={ui.wrap}>{diet.map((tag) => <Chip key={tag} title={sentence(tag)} selected={settings.dietary.includes(tag)}
      onPress={() => update({ dietary: toggle(settings.dietary, tag) })} />)}</View>
    <Card style={ui.between}>
      <View style={{ flex: 1 }}>
        <Label>Offline Festival Mode</Label>
        <Label variant="caption" tint={color.textMuted}>Use the saved festival pack and skip live updates.</Label>
      </View>
      <Switch accessibilityLabel="Offline Festival Mode" value={offlineForced} thumbColor={color.text}
        onValueChange={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); toggleOffline(); }}
        trackColor={{ true: color.accent, false: color.hairline }} />
    </Card>
    <Card style={ui.between}>
      <View style={{ flex: 1 }}>
        <Label>Wallet access for AI</Label>
        <Label variant="caption" tint={color.textMuted}>Use your remaining balance for budget suggestions.</Label>
      </View>
      <Switch accessibilityLabel="Wallet access for AI" value={settings.wallet_access} thumbColor={color.text}
        onValueChange={(wallet_access) => update({ wallet_access })} trackColor={{ true: color.accent2, false: color.hairline }} />
    </Card>
  </Screen>;
}

const styles = StyleSheet.create({
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
});
