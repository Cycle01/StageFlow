import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useSession } from '../../stores/session';
import { submitExpense } from '../../stores/wallet';
import { sentence } from '../../services/text';
import { color, radius, type } from '../../theme/tokens';
import type { ExpenseCategory } from '../../types/api';
import { Action, Chip, Label, Sheet, ui } from '../ui/primitives';

const categories: ExpenseCategory[] = ['food', 'drinks', 'transport', 'other'];

export function AddExpenseSheet({ onClose }: { onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { offlineForced, networkDown, showToast } = useSession();
  const validAmount = /^\d{1,7}([.,]\d{1,2})?$/.test(amount.trim());
  const bani = validAmount ? Math.round(Number(amount.replace(',', '.')) * 100) : 0;
  const offline = offlineForced || networkDown;

  async function save() {
    if (!bani || !name.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await submitExpense({ amount_bani: bani, category, label: name.trim(), vendor_id: null });
      showToast(result === 'queued' ? 'Saved on your phone · sent when you are back online' : 'Expense added');
      onClose();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Unable to save this expense.');
    } finally {
      setSaving(false);
    }
  }

  return <Sheet title="Add expense" onClose={onClose}>
    <TextInput value={amount} onChangeText={setAmount} placeholder="Amount (RON)" accessibilityLabel="Amount in RON"
      placeholderTextColor={color.textMuted} inputMode="decimal" style={styles.input} />
    <TextInput value={name} onChangeText={setName} placeholder="Expense name" accessibilityLabel="Expense name"
      placeholderTextColor={color.textMuted} maxLength={60} style={styles.input} />
    <View style={ui.wrap}>{categories.map((item) => <Chip key={item} title={sentence(item)} selected={item === category}
      onPress={() => setCategory(item)} />)}</View>
    {!!amount && !bani && <Label variant="caption" tint={color.amber}>Enter an amount above zero, with up to two decimals.</Label>}
    {offline && <Label variant="caption" tint={color.amber}>You're offline: the expense is saved on this phone and sent later.</Label>}
    {!!error && <Label variant="caption" tint={color.crimson}>{error}</Label>}
    <Action title={saving ? 'Saving…' : 'Save expense'} disabled={!bani || !name.trim() || saving} onPress={() => { void save(); }} />
  </Sheet>;
}

const styles = StyleSheet.create({
  input: { ...type.body, color: color.text, minHeight: 54, borderRadius: radius.pill, paddingHorizontal: 20,
    backgroundColor: color.glass, borderWidth: 1, borderColor: color.hairline },
});
