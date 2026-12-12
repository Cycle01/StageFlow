// Bracelet top-up by bank card / Apple Pay / Google Pay: a front-end concept to present the idea.
// No payment is made. Paying would need the festival's cashless provider to accept top-ups from the app;
// the flow here shows how it would feel and records the amount in the user's own bracelet ledger.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { formatRon } from '../../services/offline/foodFilter';
import { useMapUi } from '../../stores/mapUi';
import { useSession } from '../../stores/session';
import { recordTopUp } from '../../stores/wallet';
import { color, radius, type } from '../../theme/tokens';
import { Action, Chip, Icon, Label, Sheet, ui, type IconName } from '../ui/primitives';

const PRESETS = [5000, 10000, 20000, 30000];
/** Beach, Please! adds a 3% fee to online top-ups; shown so the total is honest. */
const FEE_RATE = 0.03;
export const OFFICIAL_TOP_UP_URL = 'https://account.beach-please.ro/';

type Method = 'wallet' | 'card' | 'bank';
const METHODS: { value: Method; title: string; detail: string; icon: IconName }[] = [
  { value: 'wallet', title: Platform.OS === 'ios' ? 'Apple Pay' : 'Google Pay', detail: 'Confirm with your fingerprint or face', icon: 'smartphone' },
  { value: 'card', title: 'Bank card', detail: 'Visa •••• 4821 · saved', icon: 'credit-card' },
  { value: 'bank', title: 'Banking app', detail: 'Approve in BT Pay, ING, BCR or Revolut', icon: 'briefcase' },
];

type Step = 'amount' | 'paying' | 'done';

export function TopUpSheet({ onClose }: { onClose: () => void }) {
  const [amount, setAmount] = useState('100');
  const [method, setMethod] = useState<Method>('wallet');
  const [step, setStep] = useState<Step>('amount');
  const { showToast } = useSession();
  const valid = /^\d{1,6}([.,]\d{1,2})?$/.test(amount.trim());
  const bani = valid ? Math.round(Number(amount.replace(',', '.')) * 100) : 0;
  const fee = Math.round(bani * FEE_RATE);
  const chosen = METHODS.find((item) => item.value === method)!;

  // Simulated authorisation: a short wait, then the money "lands" on the bracelet.
  useEffect(() => {
    if (step !== 'paying') return;
    const timer = setTimeout(() => {
      void recordTopUp(bani, 'card').then(() => setStep('done'));
    }, 1800);
    return () => clearTimeout(timer);
  }, [step, bani]);

  const findPoint = () => {
    onClose();
    useMapUi.getState().set({ filter: 'Services', showOfficial: true });
    router.navigate('/map');
  };

  if (step === 'paying') return <Sheet title="Top up bracelet" onClose={() => {}}>
    <View style={styles.center}>
      <ActivityIndicator color={color.accent} size="large" />
      <Label variant="displayMd">Waiting for {chosen.title}…</Label>
      <Label variant="caption" tint={color.textMuted} style={styles.centerText}>
        {method === 'bank' ? 'Approve the payment in your banking app.' : method === 'wallet' ? 'Confirm on your phone.' : 'Checking with your bank (3-D Secure).'}
      </Label>
    </View>
  </Sheet>;

  if (step === 'done') return <Sheet title="Top up bracelet" onClose={onClose}>
    <View style={styles.center}>
      <Animated.View entering={ZoomIn.springify()} style={styles.tick}><Icon name="check" size={34} tint={color.onAccent} /></Animated.View>
      <Animated.View entering={FadeIn.delay(200)} style={styles.centerBlock}>
        <Label variant="displayLg">+{formatRon(bani)}</Label>
        <Label variant="caption" tint={color.textMuted} style={styles.centerText}>
          Loaded on your bracelet. Tap to pay at any bar or food stand, or go offline: your balance stays on the phone.
        </Label>
      </Animated.View>
    </View>
    <Action title="Done" icon="check" onPress={() => { showToast(`${formatRon(bani)} added to your bracelet`); onClose(); }} />
  </Sheet>;

  return <Sheet title="Top up bracelet" onClose={onClose}>
    <View style={styles.concept}><Icon name="info" size={14} tint={color.amber} />
      <Label variant="caption" tint={color.amber} style={{ flex: 1 }}>Concept preview: no real payment is made.</Label>
    </View>

    <Label variant="micro" tint={color.textMuted}>Amount</Label>
    <View style={ui.wrap}>{PRESETS.map((value) => <Chip key={value} title={formatRon(value)} selected={bani === value}
      onPress={() => setAmount(String(value / 100))} />)}</View>
    <TextInput value={amount} onChangeText={setAmount} placeholder="Other amount (RON)" accessibilityLabel="Top-up amount in RON"
      placeholderTextColor={color.textMuted} inputMode="decimal" style={styles.input} />
    {!!amount && !bani && <Label variant="caption" tint={color.amber}>Enter an amount above zero.</Label>}

    <Label variant="micro" tint={color.textMuted}>Pay with</Label>
    <View style={styles.methods}>
      {METHODS.map((item) => {
        const on = item.value === method;
        return <Pressable key={item.value} onPress={() => setMethod(item.value)} accessibilityRole="radio" accessibilityState={{ selected: on }}
          style={[styles.method, on && styles.methodOn]}>
          <View style={[styles.methodIcon, on && { backgroundColor: color.accent }]}>
            <Icon name={item.icon} size={18} tint={on ? color.onAccent : color.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Label variant="bodyLg">{item.title}</Label>
            <Label variant="caption" tint={color.textMuted}>{item.detail}</Label>
          </View>
          <View style={[styles.radio, on && styles.radioOn]} />
        </Pressable>;
      })}
    </View>

    {!!bani && <View style={styles.summary}>
      <View style={styles.summaryRow}><Label variant="caption" tint={color.textMuted}>Bracelet credit</Label><Label variant="caption">{formatRon(bani)}</Label></View>
      <View style={styles.summaryRow}><Label variant="caption" tint={color.textMuted}>Top-up fee (3%)</Label><Label variant="caption">{formatRon(fee)}</Label></View>
      <View style={[styles.summaryRow, styles.summaryTotal]}><Label variant="bodyLg">Total charged</Label><Label variant="bodyLg">{formatRon(bani + fee)}</Label></View>
    </View>}

    <Action title={bani ? `Pay ${formatRon(bani + fee)} with ${chosen.title}` : 'Pay'} icon="lock" disabled={!bani}
      onPress={() => setStep('paying')} />
    <Action title="Pay cash at a top-up point" icon="map-pin" secondary onPress={findPoint} />
  </Sheet>;
}

const styles = StyleSheet.create({
  input: { ...type.body, color: color.text, minHeight: 54, borderRadius: radius.pill, paddingHorizontal: 20,
    backgroundColor: color.glass, borderWidth: 1, borderColor: color.hairline },
  concept: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: radius.sm, backgroundColor: '#FFC2661A',
    borderWidth: 1, borderColor: '#FFC26640' },
  methods: { gap: 8 },
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, borderWidth: 1,
    borderColor: color.hairline, backgroundColor: color.glass },
  methodOn: { borderColor: color.accent, backgroundColor: '#FF9ACB14' },
  methodIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF14' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: color.textMuted },
  radioOn: { borderColor: color.accent, borderWidth: 6 },
  summary: { gap: 6, padding: 14, borderRadius: radius.md, backgroundColor: '#FFFFFF0A', borderWidth: 1, borderColor: color.hairline },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryTotal: { borderTopWidth: 1, borderColor: color.hairline, paddingTop: 8, marginTop: 2 },
  center: { alignItems: 'center', gap: 14, paddingVertical: 28 },
  centerBlock: { alignItems: 'center', gap: 6 },
  centerText: { textAlign: 'center', maxWidth: 300 },
  tick: { width: 72, height: 72, borderRadius: 36, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
});
