import * as Haptics from 'expo-haptics';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Emergency } from '../../components/ai/Emergency';
import { Actions, Result, Timeline } from '../../components/ai/Result';
import { SmartFinder } from '../../components/ai/SmartFinder';
import { Atmosphere } from '../../components/ui/Atmosphere';
import { OfflineBanner } from '../../components/ui/Header';
import { Reveal, TypingDots } from '../../components/ui/motion';
import { Action, Card, FloatingDockInset, Icon, Label, Panel, Pill, RoundButton, Segments, Sparkle, ui } from '../../components/ui/primitives';
import { SpeechButton, speechAvailable } from '../../components/voice/SpeechButton';
import { VoiceRecorder } from '../../components/voice/VoiceRecorder';
import { aiChat, aiVoice, currentPlan, mockMode, savePlan } from '../../services/api';
import { ApiError } from '../../services/http';
import { formatRon } from '../../services/offline/foodFilter';
import { readCache, writeCache } from '../../services/storage';
import { refreshLive } from '../../services/sync';
import { useFestival } from '../../stores/festival';
import { useSession } from '../../stores/session';
import { color, radius, type } from '../../theme/tokens';
import type { AiResponse, ChatInput, SavedPlan } from '../../types/ai';
import type { Mode } from '../../types/api';
import { sentence } from '../../services/text';
import { isBusQuestion, localBusAnswer } from '../../services/offline/busAnswer';
import { festivalClockNow as festivalNow } from '../../stores/live';

const modes = [
  { value: 'copilot', label: 'Copilot' }, { value: 'planner', label: 'Planner' },
  { value: 'emergency', label: 'Emergency' },
] as const;
const COPILOT_PROMPTS: Record<string, string> = {
  copilot_budget_solo: 'I have 10 euros, what can I eat?',
  copilot_group_vegan: 'We are 4, one of us is vegan, and we have 25 minutes left. What can we do?',
  copilot_last_shuttle: 'When is the last shuttle to Constanța?',
};
type Exchange = { id: number; input: ChatInput; voice: boolean; data?: AiResponse; error?: string };

function Constraints({ data }: { data: AiResponse }) {
  const c = data.constraints;
  if (!c) return null;
  const tags = [c.group_size > 1 ? c.group_size + ' people' : '', c.budget_bani != null ? formatRon(c.budget_bani) : '',
    c.deadline_minutes != null ? c.deadline_minutes + ' min' : '', ...c.dietary_all,
    ...c.special_diners.map(d => d.count + ' × ' + d.dietary.join(' + ')), ...c.avoid_allergens.map(a => 'No ' + a)].filter(Boolean);
  return tags.length ? <View style={ui.wrap}>{tags.map((tag, i) => <Pill key={i}>{sentence(tag)}</Pill>)}</View> : null;
}

export default function AiScreen() {
  const persona = useSession(s => s.personaId);
  return <Conversation key={persona} />;
}

function Conversation() {
  const focused = useIsFocused();
  const { top } = useSafeAreaInsets();
  const dock = useContext(FloatingDockInset);
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const { zoneId, settings, personaId, offlineForced, networkDown, showToast } = useSession();
  const pack = useFestival(s => s.pack);
  const persona = pack.personas.find(p => p.id === personaId) ?? pack.personas[0];
  const offline = offlineForced || networkDown;
  const [mode, setMode] = useState<Mode>('copilot');
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<Exchange[]>([]);
  const [pending, setPending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [saved, setSaved] = useState<SavedPlan | null>(null);
  const [showPlan, setShowPlan] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const busy = useRef(false);
  const number = useRef(0);
  const lastSent = useRef(0);
  const saveVersion = useRef(0);
  const visible = history.filter(e => e.input.mode === mode);
  const disabled = pending || recording;
  const mock = mockMode('aiChat');
  const key = `plan:${personaId}` as const;

  useEffect(() => {
    if (params.mode && modes.some(m => m.value === params.mode)) setMode(params.mode);
  }, [params.mode]);

  useEffect(() => {
    const up = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const down = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { up.remove(); down.remove(); };
  }, []);

  useEffect(() => {
    let active = true;
    const version = saveVersion.current;
    void (async () => {
      const cached = await readCache(key);
      if (active && version === saveVersion.current) setSaved(cached);
      if (offline || mode !== 'planner' || !focused || mockMode('plans')) return;
      try {
        const plan = await currentPlan({ personaId });
        if (active && version === saveVersion.current) {
          setSaved(plan);
          void writeCache(key, plan);
        }
      } catch { /* Keep the last saved plan available. */ }
    })();
    return () => { active = false; };
  }, [key, personaId, offline, mode, focused]);

  async function save(plan: SavedPlan) {
    try {
      saveVersion.current++;
      const stored = await savePlan({ personaId, offline }, plan);
      await writeCache(key, stored);
      setSaved(stored);
      showToast('Saved to My Plan');
    } catch { showToast('Could not save your plan. Please try again.'); }
  }

  function switchMode(next: Mode) {
    Keyboard.dismiss();
    setMode(next);
    setQuestion('');
    setShowPlan(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  async function send(text: string, chip: string | null = null, uri?: string) {
    if (busy.current || offline || (!text.trim() && !uri) || (!uri && recording)) return;
    if (useSession.getState().personaId !== personaId) return;
    busy.current = true;
    setPending(true);
    Keyboard.dismiss();
    setQuestion('');
    const id = ++number.current;
    const input: ChatInput = { message: text.trim(), mode, zone_id: zoneId, demo_prompt_id: chip,
      language_hint: persona.language, wallet_access: settings.wallet_access,
      profile: { dietary: settings.dietary, favorite_artist_ids: settings.favorite_artist_ids } };
    lastSent.current = id;
    setHistory(prev => [...prev.slice(-29), { id, input, voice: !!uri }]);
    const update = (patch: Partial<Exchange>) => setHistory(prev => prev.map(e => e.id === id ? { ...e, ...patch } : e));
    try {
      const context = { personaId, offline };
      // Bus questions: the official bus program is on the phone too, so mock mode (and a failed request) still
      // gets real lines, next departures and a route to the bus station.
      const local = () => localBusAnswer(input.message, pack, zoneId, festivalNow());
      const bus = !uri && mode === 'copilot' && isBusQuestion(input.message);
      const served = bus && mock ? local()
        : uri ? await aiVoice(context, input, uri)
          : await aiChat(context, input).catch((error) => { if (bus) return local(); throw error; });
      // An older server answers bus questions with demo shuttles; the official program wins.
      const data = bus && !served.results.some((card) => card.type === 'bus_line') ? local() : served;
      update({ data });
      if (data.meta.recommendation_recorded) void refreshLive();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Could not reach StageFlow. Check your connection.';
      update({ error: message });
      if (uri) showToast('Voice unavailable — type or tap a prompt.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  // Copilot suggestions are written for festival-goers in English; ids stay so mock mode keeps its demo answers.
  const prompts = pack.demo_prompts.filter(p => p.mode === mode).map(p => ({ ...p, text: COPILOT_PROMPTS[p.id] ?? p.text }));
  // On-device speech-to-text when the phone (or browser) has it; otherwise the Gemini voice recorder (native only).
  const onDevice = speechAvailable();
  const mic = focused && !offline && !mock && mode !== 'emergency' && (onDevice || (pack.constants.voice_enabled && Platform.OS !== 'web'));
  const empty = !visible.length;
  const canChat = !offline && !(mock && mode !== 'copilot');
  return <View style={styles.screen}><Atmosphere>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <View style={[styles.header, { paddingTop: top + 14 }]}>
        <View style={ui.between}>
          <View style={{ flex: 1, gap: 5 }}>
            <Label accessibilityRole="header" variant="displayXl" style={{ fontSize: 38, lineHeight: 44 }}>Ask StageFlow</Label>
            <Pressable accessibilityRole="button" onPress={() => useSession.setState({ zonePicker: true })} style={ui.row}>
              <Icon name="map-pin" size={14} tint={color.accent} />
              <Label variant="caption" numberOfLines={1} style={{ flexShrink: 1 }} tint={color.textMuted}>{pack.zones.find(z => z.id === zoneId)?.name}</Label>
              <Icon name="chevron-down" size={14} tint={color.textMuted} />
            </Pressable>
          </View>
          {!empty && !disabled && <RoundButton icon="plus" label="New conversation" onPress={() => {
            setHistory(prev => prev.filter(e => e.input.mode !== mode)); setQuestion(''); setShowPlan(false);
          }} />}
        </View>
        <Segments options={modes} value={mode} onChange={switchMode} />
        <OfflineBanner />
      </View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={styles.messages} showsVerticalScrollIndicator={false}>
        {mode === 'emergency' && <Emergency />}
        {mode === 'planner' && saved && <>
          {!offline && <Action secondary icon="calendar" title={showPlan ? 'Hide saved plan' : 'My saved plan'} onPress={() => setShowPlan(!showPlan)} />}
          {(offline || showPlan) && <Card><Timeline plan={saved} /></Card>}
        </>}
        {offline && mode === 'planner' && !saved && <Label>Connect to build your first plan.</Label>}
        {offline && mode === 'copilot' && <SmartFinder key={zoneId} />}
        {!offline && mock && <Label tint={color.amber} variant="caption">Preview mode · Sample responses only</Label>}
        {canChat && empty && mode !== 'emergency' && <Panel style={{ gap: 12, padding: 20 }}>
          <View style={ui.row}><Sparkle size={22} /><Label variant="micro" tint={color.accent}>{mode === 'planner' ? 'Your itinerary' : 'Festival copilot'}</Label></View>
          <Label variant="displayLg">{mode === 'planner' ? 'Plan the rest of your night' : 'What are you looking for?'}</Label>
          <Label tint={color.textMuted}>{mode === 'planner'
            ? 'Fit a meal between your favorite sets and check the last shuttle.'
            : 'Ask about food, queues, sets, buses or directions in Romanian or English.'}</Label>
        </Panel>}
        {!offline && visible.map(({ id, input, voice, data, error }) => <View key={id} style={{ gap: 12 }}
          onLayout={event => {
            if (id === lastSent.current) {
              const y = event.nativeEvent.layout.y;
              requestAnimationFrame(() => scroll.current?.scrollTo({ y: Math.max(0, y - 10), animated: true }));
            }
          }}>
          <Reveal><View style={styles.bubble}><Label tint={color.onAccent} style={{ fontFamily: 'Inter_600' }}>{voice ? data?.transcript ?? (error || data ? 'Voice question' : 'Listening…') : input.message}</Label></View></Reveal>
          {error ? <Card>
            <Label tint={color.amber}>{error}</Label>
            {voice ? <Label>Hold the mic to try again, or type your question.</Label> :
              <Action secondary disabled={disabled} title="Retry" onPress={() => void send(input.message, input.demo_prompt_id)} />}
          </Card> : data ? <>
            <Reveal><View style={styles.answer}>
              <View style={ui.row}><Sparkle size={16} /><Label variant="micro" tint={color.accent}>StageFlow</Label></View>
              <Label accessibilityLiveRegion="polite">{data.reply}</Label>
            </View></Reveal>
            <Constraints data={data} />
            {(data.results.length ? data.results : data.near_misses ?? []).map((card, index) =>
              <Reveal key={index} index={index + 1}><Result data={card} onMode={switchMode} onSave={save} /></Reveal>)}
            <Actions actions={data.actions} onMode={switchMode} />
          </> : <View style={[styles.answer, ui.row]}><TypingDots /><Label tint={color.textMuted} variant="caption">Checking the festival…</Label></View>}
        </View>)}
        {canChat && <View style={{ gap: 9 }}>
          <Label variant="micro" tint={color.textMuted}>{empty ? 'Try asking' : 'Ask something else'}</Label>
          {prompts.map((prompt, index) => <Reveal key={prompt.id} index={index}><Pressable accessibilityRole="button" disabled={disabled}
            onPress={() => void send(prompt.text, mock ? prompt.id : null)}
            style={({ pressed }) => [styles.suggestion, { opacity: disabled ? 0.45 : 1 }, pressed && styles.pressed]}>
            <Label style={styles.promptNo}>{String(index + 1).padStart(2, '0')}</Label>
            <Icon name={mode === 'planner' ? 'calendar' : mode === 'emergency' ? 'plus-square' : (['coffee', 'users', 'truck'] as const)[index] ?? 'message-circle'} tint={color.accent} size={17} />
            <Label variant="caption" style={{ flex: 1 }}>{prompt.text}</Label>
            <Icon name="arrow-up-right" tint={color.textMuted} size={17} />
          </Pressable></Reveal>)}
        </View>}
      </ScrollView>
      <View style={{ paddingBottom: keyboard ? 8 : dock + 12, paddingHorizontal: 18 }}>
        {canChat && <View style={styles.composer}>
          <TextInput value={question} onChangeText={setQuestion} maxLength={500} editable={!disabled}
            onSubmitEditing={() => void send(question)} returnKeyType="send" accessibilityLabel="Ask StageFlow"
            placeholder={recording ? (onDevice ? 'Listening… tap ■ to send' : 'Release to send…') : mic ? (onDevice ? 'Type or tap the mic…' : 'Type or hold the mic…') : 'Ask a question…'}
            placeholderTextColor={color.textMuted} style={styles.input} />
          {(question.trim() && !recording) || !mic ? <Pressable accessibilityRole="button" accessibilityLabel="Send"
            disabled={disabled || !question.trim()} style={[styles.send, (!question.trim() || disabled) && { opacity: 0.5 }]}
            onPress={() => void send(question)}><Icon name="arrow-up" tint={color.onAccent} size={23} /></Pressable>
            : onDevice ? <SpeechButton key={mode} language={persona?.language === 'ro' ? 'ro' : 'en'} disabled={pending}
              onActive={setRecording} onPartial={setQuestion} onFinal={text => { setQuestion(''); void send(text); }} />
            : <VoiceRecorder key={mode} disabled={pending} onActive={setRecording} onClip={uri => send('', null, uri)} />}
        </View>}
      </View>
    </KeyboardAvoidingView>
  </Atmosphere></View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  header: { gap: 14, paddingHorizontal: 18, paddingBottom: 8 },
  messages: { gap: 18, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 18 },
  bubble: { alignSelf: 'flex-end', maxWidth: '87%', backgroundColor: color.accent, paddingVertical: 11, paddingHorizontal: 14,
    borderRadius: radius.md, borderBottomRightRadius: 0 },
  answer: { gap: 8, padding: 14, borderRadius: radius.md, borderTopLeftRadius: 0, backgroundColor: color.surface,
    borderWidth: 1, borderColor: color.hairline, borderLeftWidth: 3, borderLeftColor: color.accent },
  suggestion: { ...ui.row, gap: 12, padding: 14, minHeight: 54, borderRadius: radius.md, borderWidth: 1,
    borderColor: color.hairline, backgroundColor: color.surface },
  promptNo: { fontFamily: 'Anton_400', fontSize: 16, color: color.textMuted, width: 22 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.85 },
  composer: { ...ui.row, gap: 10, paddingTop: 8 },
  input: { ...type.body, flex: 1, minHeight: 56, color: color.text, borderRadius: radius.md, borderWidth: 1,
    borderColor: color.hairline, backgroundColor: color.surface, paddingVertical: 8, paddingHorizontal: 18 },
  send: { width: 56, height: 56, borderRadius: radius.md, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
});
