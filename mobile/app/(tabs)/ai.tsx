import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { OfflineBanner } from '../../components/ui/Header';
import { Action, Card, Chip, Icon, Label, Pill, Screen, Sparkle, TitleBar, ui } from '../../components/ui/primitives';
import demoChat from '../../mocks/ai_chat_demo.json';
import { activeOffers, buildDepartures, nearestAid, selectLiveTab } from '../../selectors/live';
import { openMap, openMenu } from '../../services/navigation';
import { DEFAULT_FOOD_FILTERS, filterDirectory, formatRon } from '../../services/offline/foodFilter';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { color, queueColor, radius, type } from '../../theme/tokens';
import type { Mode } from '../../types/api';

const modeIds: Mode[] = ['copilot', 'planner', 'emergency'];
const lei = (bani: number) => `${(bani / 100).toFixed(2).replace('.', ',').replace(',00', '')} lei`;

function Reply({ children }: { children: string }) {
  return <Card style={styles.reply}>
    <View style={{ marginTop: 3 }}><Sparkle size={20} /></View>
    <Label style={{ flex: 1 }}>{children}</Label>
  </Card>;
}

export default function AiScreen() {
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const [mode, setMode] = useState<Mode>('copilot');
  const [question, setQuestion] = useState('');
  const [promptId, setPromptId] = useState<string | null>('copilot_group_vegan');
  const [message, setMessage] = useState<string | null>(null);
  const pack = useFestival((state) => state.pack);
  const live = useLive((state) => state.data);
  const { zoneId, settings, newsSeenAt, offlineForced, networkDown, showToast } = useSession();
  const { festivalNow, realNow } = useClock();
  const offline = offlineForced || networkDown;

  useEffect(() => {
    if (params.mode && modeIds.includes(params.mode)) {
      setMode(params.mode);
      setPromptId(null);
    }
  }, [params.mode]);

  const prompt = pack.demo_prompts.find((item) => item.id === promptId) ?? null;
  // Suggestions: the chosen mode's prompts first, then the rest, so every demo prompt stays one tap away.
  const suggestions = [...pack.demo_prompts].sort((a, b) => Number(b.mode === mode) - Number(a.mode === mode))
    .filter((item) => item.id !== promptId);
  const nearbyAid = nearestAid(pack, zoneId);
  const budgetRows = promptId === 'copilot_budget_solo'
    ? filterDirectory(pack, live, zoneId, realNow, { ...DEFAULT_FOOD_FILTERS, budget: 1200, dietary: settings.dietary }).slice(0, 2) : [];
  const constanta = promptId === 'copilot_last_shuttle'
    ? buildDepartures(pack, zoneId, festivalNow).find((route) => route.id === 's1_constanta') : null;
  const last = constanta?.departures.at(-1);
  const activeDemoOffer = activeOffers(live, realNow).some((offer) => offer.vendor_id === 'veggie_lab_east' && offer.discount_percent === 20);
  const favorite = prompt?.mode === 'planner' ? selectLiveTab({
    pack, live, zoneId, favorites: settings.favorite_artist_ids, festivalNow, realNow, newsSeenAt,
  }).hero : null;
  const pick = demoChat.results[0];

  function choose(id: string) {
    const next = pack.demo_prompts.find((item) => item.id === id);
    if (next) setMode(next.mode);
    setPromptId(id);
    setMessage(null);
    setQuestion('');
  }

  function send() {
    const text = question.trim();
    if (!text) {
      showToast('Voice unavailable — type or tap a prompt.');
      return;
    }
    const match = pack.demo_prompts.find((item) => item.text.toLowerCase() === text.toLowerCase());
    if (match) choose(match.id);
    else setMessage('For this demo, tap one of the suggested questions.');
  }

  const composer = !offline && <View style={styles.composer}>
    <View style={styles.inputWrap}>
      <TextInput value={question} onChangeText={setQuestion} onSubmitEditing={send} returnKeyType="send"
        placeholder="Întreabă orice…" placeholderTextColor={color.textMuted} accessibilityLabel="Ask StageFlow" style={styles.input} />
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={question.trim() ? 'Send' : 'Hold to talk'} onPress={send}
      style={({ pressed }) => [styles.mic, pressed && { transform: [{ scale: 0.95 }] }]}>
      <Icon name={question.trim() ? 'arrow-up' : 'mic'} tint={color.onAccent} size={22} />
    </Pressable>
  </View>;

  return <Screen safeTop keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16 }} footer={composer || undefined}>
    <View style={{ marginBottom: 8 }}><TitleBar title="Ask StageFlow" note="În română sau engleză." /></View>
    <OfflineBanner />
    {offline && <Card tint={color.plum}>
      <Label variant="displayMd">Find food offline</Label>
      <Label variant="caption" tint={color.textMuted}>Filter nearby stands by budget, dietary preferences and saved wait times.</Label>
      <Action title="Open Food Court" icon="coffee" onPress={() => router.push('/food')} />
    </Card>}

    {prompt && <View style={styles.bubble}><Label tint={color.onAccent} style={styles.bubbleText}>{prompt.text}</Label></View>}

    {promptId === 'copilot_group_vegan' && (activeDemoOffer && !offline ? <>
      <Reply>{demoChat.reply}</Reply>
      <Card style={styles.result}>
        <View style={ui.between}>
          <Label style={styles.resultName}>{pick.vendor_name}</Label>
          <Label variant="numberMd">{lei(pick.total_bani)}</Label>
        </View>
        <View style={ui.wrap}>
          <Pill tint={queueColor[pick.queue_level as keyof typeof queueColor] ?? color.textMuted}>{pick.queue_minutes_projected}m</Pill>
          <Pill tint={color.cyan}>{pick.walking_minutes} min walk</Pill>
          {pick.offer && <Pill tint={color.amber}>−{pick.offer.discount_percent}%</Pill>}
        </View>
        <Label tint="#E9CCDD" style={{ fontSize: 15, lineHeight: 23 }}>
          {pick.picks.map((item) => `${item.quantity} × ${item.name}`).join('\n')}
        </Label>
        <Action title="View on map" onPress={() => openMap({ id: pick.vendor_id, kind: 'vendor' })} />
      </Card>
    </> : <>
      <Reply>Momentan nu e nicio ofertă activă. Uită-te la standurile cu opțiuni vegane și cozile de acum.</Reply>
      <Action title="Open Food Court" onPress={() => router.push('/food')} />
    </>)}

    {promptId === 'copilot_budget_solo' && <Reply>{budgetRows.length
      ? 'Cu 12 lei ai variantele astea aproape de tine:'
      : 'Niciun stand din apropiere nu se încadrează în 12 lei și preferințele tale.'}</Reply>}
    {budgetRows.map(({ vendor, cheapest, total }) => <Card key={vendor.id} style={styles.result}>
      <View style={ui.between}>
        <Label style={styles.resultName}>{vendor.name}</Label>
        <Label variant="numberMd">{formatRon(cheapest.priceFinal)}</Label>
      </View>
      <Label tint="#E9CCDD">{cheapest.name}</Label>
      <Pill tint={color.cyan}>{total} min total</Pill>
      <View style={ui.row}>
        <Action title="View on map" onPress={() => openMap({ id: vendor.id, kind: 'vendor' })} style={{ flex: 1 }} />
        <Action title="Open menu" secondary onPress={() => openMenu(vendor.id)} style={{ flex: 1 }} />
      </View>
    </Card>)}

    {constanta && <>
      <Reply>{last ? `The last ${constanta.name} leaves at ${last.time}. The pickup is ${constanta.walkingMinutes} min away on foot.`
        : 'There is no later departure in the demo timetable.'}</Reply>
      <Action title="View departures" secondary onPress={() => router.push({ pathname: '/transport', params: { routeId: constanta.id } })} />
    </>}

    {prompt?.mode === 'planner' && favorite?.kind === 'performance' && <>
      <Reply>{`Plan your night around ${favorite.artistName} at ${favorite.stageName}, ${favorite.live ? `live until ${favorite.endsAt}` : `starting in ${favorite.minutes} min`}.`}</Reply>
      <Action title="View stage" onPress={() => openMap({ id: favorite.stageId, kind: 'zone' })} />
    </>}

    {prompt?.mode === 'emergency' && <>
      <Reply>{nearbyAid ? `The nearest first aid point is ${nearbyAid.name}, ${nearbyAid.walkingMinutes} min on foot. In danger, call 112.`
        : 'In danger, call 112.'}</Reply>
      <Action title="Open emergency guidance" icon="plus-square" onPress={() => router.push('/emergency')} />
    </>}

    {message && <Label variant="caption" tint={color.amber}>{message}</Label>}

    <Label variant="micro" tint={color.textMuted} style={{ marginTop: 8 }}>{prompt ? 'Ask something else' : 'Try asking'}</Label>
    <View style={ui.wrap}>
      {(prompt ? suggestions.slice(0, 3) : suggestions).map((item) => <Chip key={item.id} title={item.text} selected={false} onPress={() => choose(item.id)} />)}
    </View>
  </Screen>;
}

const styles = StyleSheet.create({
  bubble: { alignSelf: 'flex-end', maxWidth: '82%', backgroundColor: color.accent, paddingVertical: 14, paddingHorizontal: 18,
    borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomLeftRadius: 22, borderBottomRightRadius: 6 },
  bubbleText: { fontFamily: 'Inter_500', fontSize: 16, lineHeight: 23 },
  reply: { flexDirection: 'row', gap: 12, paddingVertical: 18, paddingHorizontal: 20 },
  result: { padding: 22, gap: 14, borderColor: color.accent2 + '55' },
  resultName: { fontFamily: 'Inter_700', fontSize: 20, lineHeight: 26, flex: 1 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inputWrap: { flex: 1, height: 56, borderRadius: radius.pill, borderWidth: 1, borderColor: color.hairline,
    backgroundColor: '#1E0E1BE6', justifyContent: 'center', paddingHorizontal: 20 },
  input: { ...type.body, color: color.text, paddingVertical: 0 },
  mic: { width: 56, height: 56, borderRadius: 28, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center',
    shadowColor: color.accent, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
});
