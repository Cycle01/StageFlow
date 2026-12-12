import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { AddExpenseSheet } from '../../components/sheets/AddExpenseSheet';
import { OfflineBanner } from '../../components/ui/Header';
import { Action, Card, Icon, Label, Panel, Pill, RoundButton, Screen, Segments, TitleBar, type IconName } from '../../components/ui/primitives';
import { localTime, minutesUntil } from '../../services/clock';
import { openMenu } from '../../services/navigation';
import { formatRon } from '../../services/offline/foodFilter';
import { useClock, useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { refreshWallet, useWallet } from '../../stores/wallet';
import { color, radius } from '../../theme/tokens';

const walletTabs = [{ value: 'Budget', label: 'Budget' }, { value: 'My Plan', label: 'My Plan' }] as const;
const categoryIcon: Record<string, IconName> = { food: 'shopping-bag', drinks: 'coffee', transport: 'truck', other: 'tag' };

export default function WalletScreen() {
  const { personaId, offlineForced, networkDown, showToast } = useSession();
  const wallet = useWallet((state) => state.wallets[personaId]);
  const offerKey = useLive((state) => state.data.offers.map((offer) => `${offer.id}:${offer.ends_at}`).join(','));
  const { realNow } = useClock();
  const [tab, setTab] = useState<'Budget' | 'My Plan'>('Budget');
  const [sheet, setSheet] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offline = offlineForced || networkDown;

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      await refreshWallet();
    } catch {
      setError('Could not refresh the wallet.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    if (tab === 'Budget') void refresh();
  }, [personaId, offerKey, offline, tab, refresh]));

  const addExpense = () => offline ? showToast("You're offline — this needs a connection.") : setSheet(true);
  const vouchers = wallet?.vouchers.filter((item) => Date.parse(item.ends_at) > realNow) ?? [];
  const spent = wallet?.initial_budget_bani ? Math.min(wallet.spent_bani / wallet.initial_budget_bani, 1) * 100 : 0;
  const overBudget = wallet && wallet.remaining_bani < 0;
  const categories = wallet ? Object.entries(wallet.by_category).filter(([, value]) => value > 0) : [];

  return <Screen safeTop contentContainerStyle={{ gap: 24 }}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.accent} />}>
    <TitleBar title="Wallet" action={<RoundButton icon="plus" label="Add expense" onPress={addExpense} />} />
    <OfflineBanner />
    <Segments options={walletTabs} value={tab} onChange={setTab} />
    {tab === 'My Plan' ? <Panel style={{ gap: 14 }}>
      <Label variant="displayLg">My Plan</Label>
      <Label tint={color.textMuted}>No night plan saved yet.</Label>
      <Action title="Open Planner" onPress={() => router.navigate({ pathname: '/ai', params: { mode: 'planner' } })} />
    </Panel> : <>
      {error && <Label variant="caption" tint={color.amber}>{error}</Label>}
      {wallet ? <>
        <Panel style={styles.budget}>
          <Label variant="micro" tint={color.textMuted}>{overBudget ? 'Over budget' : 'Remaining budget'}</Label>
          <Label variant="numberHero" tint={overBudget ? color.crimson : color.text}>{formatRon(wallet.remaining_bani)}</Label>
          <Label tint={color.textMuted} style={{ fontSize: 15 }}>of {formatRon(wallet.initial_budget_bani)} starting budget</Label>
          <View style={styles.progress}>
            <LinearGradient colors={overBudget ? [color.crimson, color.crimson] : [color.plum, color.accent]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: '100%', width: `${spent}%` }} />
          </View>
        </Panel>
        <Action title="Add expense" icon="plus" onPress={addExpense} disabled={offline} />
        <View style={{ gap: 14 }}>
          <Label variant="displayLg" style={styles.h2}>Spending</Label>
          {categories.length ? <View style={styles.grid}>
            {categories.map(([name, value]) => <Card key={name} style={styles.category}>
              <Label variant="micro" tint={color.textMuted}>{name}</Label>
              <Label style={styles.categoryValue}>{formatRon(value)}</Label>
            </Card>)}
          </View> : <Label tint={color.textMuted}>Nothing spent yet.</Label>}
        </View>
        {vouchers.length > 0 && <View style={{ gap: 14 }}>
          <Label variant="displayLg" style={styles.h2}>Vouchers</Label>
          {vouchers.map((item) => <Pressable key={item.offer_id} accessibilityRole="button" onPress={() => openMenu(item.vendor_id)}>
            <Card tint={color.amber}><Label variant="displayMd">{item.title}</Label><Pill tint={color.amber}>Simulated</Pill>
              <Label variant="caption" tint={color.textMuted}>Ends in {minutesUntil(item.ends_at, realNow)} min</Label></Card>
          </Pressable>)}
        </View>}
        <View style={{ gap: 14 }}>
          <Label variant="displayLg" style={styles.h2}>Recent</Label>
          {wallet.expenses.length === 0 && <Label tint={color.textMuted}>No expenses yet.</Label>}
          {wallet.expenses.map((expense) => <Card key={expense.id} style={styles.expense}>
            <View style={styles.expenseIcon}><Icon name={categoryIcon[expense.category] ?? 'tag'} tint={color.accent} size={19} /></View>
            <View style={{ flex: 1 }}>
              <Label style={styles.expenseLabel}>{expense.label}</Label>
              <Label variant="caption" tint={color.textMuted} style={{ fontSize: 13 }}>{localTime(expense.created_at)} · {expense.category}</Label>
            </View>
            <Label variant="numberMd" style={{ fontSize: 16 }}>{formatRon(expense.amount_bani)}</Label>
          </Card>)}
        </View>
      </> : !error && <Label tint={color.textMuted}>Loading budget…</Label>}
    </>}
    {sheet && <AddExpenseSheet onClose={() => setSheet(false)} />}
  </Screen>;
}

const styles = StyleSheet.create({
  h2: { fontSize: 20, lineHeight: 26 },
  budget: { gap: 8, padding: 26 },
  progress: { backgroundColor: color.hairline, height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  category: { flexBasis: '46%', flexGrow: 1, paddingVertical: 14, paddingHorizontal: 16, gap: 4, borderRadius: 20 },
  categoryValue: { fontFamily: 'Inter_700', fontSize: 20, lineHeight: 26, fontVariant: ['tabular-nums'] },
  expense: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 22 },
  expenseIcon: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: color.accent + '26', alignItems: 'center', justifyContent: 'center' },
  expenseLabel: { fontFamily: 'Inter_600', fontSize: 16, lineHeight: 22 },
});
