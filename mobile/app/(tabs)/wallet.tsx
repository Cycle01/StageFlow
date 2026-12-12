import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { AddExpenseSheet } from '../../components/sheets/AddExpenseSheet';
import { OfflineBanner } from '../../components/ui/Header';
import { Bars, Meter, Reveal, useCountUp } from '../../components/ui/motion';
import { Action, Card, Icon, Label, Pill, RoundButton, Screen, Segments, TitleBar, type IconName, ui } from '../../components/ui/primitives';
import { currentPlan } from '../../services/api';
import { localTime, minutesUntil } from '../../services/clock';
import { openMap, openMenu } from '../../services/navigation';
import { formatRon } from '../../services/offline/foodFilter';
import { useFestival } from '../../stores/festival';
import { useClock, useLive } from '../../stores/live';
import { useSession } from '../../stores/session';
import { braceletBalance, refreshWallet, useWallet } from '../../stores/wallet';
import { TopUpSheet } from '../../components/sheets/TopUpSheet';
import { bestValue } from '../../services/offline/bestValue';
import { useCrowdQueue } from '../../services/foodDirectory';
import { openMap as openMapTarget } from '../../services/navigation';
import { color, radius } from '../../theme/tokens';
import type { SavedPlan } from '../../types/ai';

const walletTabs = [{ value: 'Budget', label: 'Budget' }, { value: 'My Plan', label: 'My Plan' }] as const;
// WALLET_TAB.md §3: four categories, fixed order, zeros shown.
const CATEGORIES = [
  { key: 'food', label: 'Food', icon: 'shopping-bag', tint: color.accent },
  { key: 'drinks', label: 'Drinks', icon: 'coffee', tint: color.cyan },
  { key: 'transport', label: 'Transport', icon: 'truck', tint: color.mint },
  { key: 'other', label: 'Other', icon: 'tag', tint: color.amber },
] as const satisfies readonly { key: string; label: string; icon: IconName; tint: string }[];
function BraceletCard({ balance, onTopUp }: { balance: ReturnType<typeof braceletBalance>; onTopUp: () => void }) {
  if (!balance) return <Card style={{ gap: 10 }}>
    <View style={ui.between}>
      <Label variant="micro" tint={color.accent2}>Bracelet</Label>
      <Icon name="watch" size={16} tint={color.textMuted} />
    </View>
    <Label tint={color.textMuted}>Load money on your festival bracelet with a card, Apple Pay or Google Pay, and see what's left on it, even offline.</Label>
    <Action title="Top up bracelet" icon="plus-circle" onPress={onTopUp} />
  </Card>;
  const low = balance.balance < 3000;
  return <Card tint={low ? color.amber : color.cyan} style={{ gap: 8 }}>
    <View style={ui.between}>
      <Label variant="micro" tint={low ? color.amber : color.cyan}>On your bracelet</Label>
      <Pill tint={color.textMuted}>Your estimate</Pill>
    </View>
    <Label style={styles.amountSm}>{formatRon(balance.balance)}</Label>
    <Label variant="caption" tint={color.textMuted}>{formatRon(balance.loaded)} loaded · {formatRon(balance.spent)} spent since the first top-up</Label>
    <Action title="Top up" icon="plus-circle" secondary onPress={onTopUp} />
  </Card>;
}

function BestValueCard({ balance }: { balance: number }) {
  const pack = useFestival((state) => state.pack);
  const zoneId = useSession((state) => state.zoneId);
  const reports = useCrowdQueue((state) => state.reports);
  const remote = useCrowdQueue((state) => state.remote);
  const value = bestValue(balance, pack, zoneId, reports, remote);
  if (!value.meals.length && !value.drinks.length) return null;
  return <Card style={{ gap: 12 }}>
    <View style={ui.between}>
      <Label variant="micro" tint={color.accent2}>Best value for {formatRon(balance)}</Label>
      <Pill tint={color.mint} icon="wifi-off">Works offline</Pill>
    </View>
    {value.combo && <Label variant="caption" tint={color.textMuted}>
      Meal + drink: {value.combo.meal.item} ({value.combo.meal.brandName}) + {value.combo.drink.item} = {formatRon(value.combo.totalBani)}
      {value.cheapestMealsLeft > 1 ? ` · enough for about ${value.cheapestMealsLeft} cheap meals` : ''}
    </Label>}
    {value.meals.map((pick) => <Pressable key={`${pick.brandId}-${pick.item}`} accessibilityRole="button" onPress={() => openMenu(pick.brandId)}
      style={({ pressed }) => [styles.valueRow, pressed && { opacity: 0.75 }]}>
      <View style={{ flex: 1 }}>
        <Label style={styles.expenseLabel} numberOfLines={1}>{pick.item}</Label>
        <Label variant="caption" tint={color.textMuted} numberOfLines={1}>
          {pick.brandName}{pick.walkMinutes != null ? ` · ${pick.walkMinutes} min walk` : ''}{pick.queueMinutes != null ? ` · ${pick.queueMinutes} min queue` : ''}
        </Label>
      </View>
      <Label variant="numberMd" style={{ fontSize: 15 }} tint={color.accent}>{formatRon(pick.priceBani)}</Label>
      {pick.standId && <Pressable hitSlop={10} accessibilityLabel={`Route to ${pick.brandName}`} onPress={() => openMapTarget({ kind: 'official', id: pick.standId! })}>
        <Icon name="navigation" size={16} tint={color.cyan} />
      </Pressable>}
    </Pressable>)}
    <Label variant="caption" tint={color.textMuted} style={{ fontSize: 12 }}>
      Ranked by price plus walking and queue time, from the menu table saved on this phone (press prices, not verified).
    </Label>
  </Card>;
}

const planIcon: Record<string, IconName> = { meal: 'coffee', performance: 'music', walk: 'navigation', note: 'edit-3' };

function BudgetHero({ remaining, initial, spent }: { remaining: number; initial: number; spent: number }) {
  const shown = useCountUp(remaining, 900);
  const over = remaining < 0;
  return <Card tint={over ? color.crimson : color.accent} style={styles.hero}>
    <View style={ui.between}>
      <Label variant="micro" tint={over ? color.crimson : color.accent2}>{over ? 'Over budget' : 'Left tonight'}</Label>
      <Label variant="micro" tint={color.textMuted}>{Math.round(initial ? spent / initial * 100 : 0)}% spent</Label>
    </View>
    <Label style={[styles.amount, over && { color: color.crimson }]} accessibilityLabel={formatRon(remaining)}>{formatRon(Math.round(shown))}</Label>
    <Label tint={color.textMuted} variant="caption">of {formatRon(initial)} starting budget</Label>
    <Meter fraction={initial ? spent / initial : 0} tint={over ? color.crimson : color.accent} height={10} />
  </Card>;
}

function MyPlan({ plan, loading, offline }: { plan: SavedPlan | null; loading: boolean; offline: boolean }) {
  if (loading) return <Label tint={color.textMuted}>Loading your plan…</Label>;
  if (!plan) return <Card tint={color.accent} style={{ gap: 14, paddingTop: 22 }}>
    <Label variant="displayLg">No plan yet</Label>
    <Label tint={color.textMuted}>{offline ? 'Your saved plan loads when you are back online.' : 'Ask the AI Planner for a night plan, then tap "Save to My Plan".'}</Label>
    <Action title="Plan my night" icon="calendar" onPress={() => router.navigate({ pathname: '/ai', params: { mode: 'planner' } })} />
  </Card>;
  return <View style={{ gap: 12 }}>
    <Label variant="displayLg">{plan.title}</Label>
    <View style={styles.timeline}>
      {plan.items.map((item, index) => <Reveal key={`${item.starts_at}-${index}`} index={index}>
        <View style={styles.planRow}>
          <View style={styles.planTime}>
            <Label style={styles.planClock}>{localTime(item.starts_at)}</Label>
            <Label variant="micro" tint={color.textMuted} style={{ fontSize: 10 }}>{localTime(item.ends_at)}</Label>
          </View>
          <View style={styles.planRail}><View style={[styles.planDot, item.kind === 'performance' && { backgroundColor: color.accent }]} /></View>
          <Pressable disabled={!item.zone_id} accessibilityRole="button" onPress={() => item.zone_id && openMap({ kind: 'zone', id: item.zone_id })}
            style={({ pressed }) => [styles.planCard, pressed && { opacity: 0.8 }]}>
            <View style={ui.row}><Icon name={planIcon[item.kind] ?? 'circle'} size={15} tint={color.accent2} />
              <Label style={styles.planTitle} numberOfLines={2}>{item.title}</Label></View>
            {item.note && <Label variant="caption" tint={color.textMuted}>{item.note}</Label>}
          </Pressable>
        </View>
      </Reveal>)}
    </View>
  </View>;
}

export default function WalletScreen() {
  const { personaId, offlineForced, networkDown, showToast } = useSession();
  const pack = useFestival((state) => state.pack);
  const wallet = useWallet((state) => state.wallets[personaId]);
  const offerKey = useLive((state) => state.data.offers.map((offer) => `${offer.id}:${offer.ends_at}`).join(','));
  const { realNow } = useClock();
  const [tab, setTab] = useState<'Budget' | 'My Plan'>('Budget');
  const [sheet, setSheet] = useState(false);
  const [topUp, setTopUp] = useState(false);
  const topUps = useWallet((state) => state.topUps[personaId]);
  const queued = useWallet((state) => state.outbox[personaId]?.length ?? 0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<SavedPlan | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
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
  const loadPlan = useCallback(async () => {
    setPlanLoading(true);
    try { setPlan(await currentPlan({ personaId, offline })); } catch { setPlan(null); } finally { setPlanLoading(false); }
  }, [personaId, offline]);

  useFocusEffect(useCallback(() => {
    if (tab === 'Budget') void refresh(); else void loadPlan();
  }, [personaId, offerKey, offline, tab, refresh, loadPlan]));

  const addExpense = () => setSheet(true);
  const bracelet = braceletBalance(wallet, topUps);
  const vouchers = wallet?.vouchers.filter((item) => Date.parse(item.ends_at) > realNow) ?? [];
  const byCategory = CATEGORIES.map((item) => ({ ...item, bani: wallet?.by_category[item.key] ?? 0 }));
  const topCategory = Math.max(1, ...byCategory.map((item) => item.bani));
  // Spend per festival-local hour, oldest to newest (the chart under the categories).
  const hours = new Map<string, number>();
  [...(wallet?.expenses ?? [])].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .forEach((expense) => { const h = localTime(expense.created_at).slice(0, 2); hours.set(h, (hours.get(h) ?? 0) + expense.amount_bani); });
  const vendorName = (id: string | null) => (id ? pack.vendors.find((vendor) => vendor.id === id)?.name ?? null : null);

  return <Screen safeTop contentContainerStyle={{ gap: 20 }}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={tab === 'Budget' ? refresh : loadPlan} tintColor={color.accent} />}>
    <TitleBar title="Wallet" action={<RoundButton icon="plus" label="Add expense" onPress={addExpense} />} />
    <OfflineBanner />
    <Segments options={walletTabs} value={tab} onChange={setTab} />
    {tab === 'My Plan' ? <MyPlan plan={plan} loading={planLoading} offline={offline} /> : <>
      {error && <Label variant="caption" tint={color.amber}>{error}</Label>}
      {wallet ? <>
        <Reveal><BudgetHero remaining={wallet.remaining_bani} initial={wallet.initial_budget_bani} spent={wallet.spent_bani} /></Reveal>
        <Reveal index={1}><BraceletCard balance={bracelet} onTopUp={() => setTopUp(true)} /></Reveal>
        {queued > 0 && <Label variant="caption" tint={color.amber}>{queued} expense{queued > 1 ? 's' : ''} saved offline · sent when you're back online</Label>}
        <Reveal index={2}><BestValueCard balance={Math.max(0, bracelet?.balance ?? wallet.remaining_bani)} /></Reveal>
        <Reveal index={3}><Card style={{ gap: 14 }}>
          <Label variant="micro" tint={color.accent2}>By category</Label>
          {byCategory.map((item, index) => <View key={item.key} style={styles.catRow}>
            <View style={[styles.catIcon, { backgroundColor: item.tint + '22' }]}><Icon name={item.icon} size={15} tint={item.tint} /></View>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={ui.between}>
                <Label variant="caption">{item.label}</Label>
                <Label variant="numberMd" style={{ fontSize: 15 }} tint={item.bani ? color.text : color.textMuted}>{formatRon(item.bani)}</Label>
              </View>
              <Meter fraction={item.bani / topCategory} tint={item.tint} height={6} delay={index * 80} />
            </View>
          </View>)}
        </Card></Reveal>
        <Reveal index={2}><Card style={{ gap: 10 }}>
          <View style={ui.between}>
            <Label variant="micro" tint={color.accent2}>Spend by hour</Label>
            <Label variant="micro" tint={color.textMuted}>{formatRon(wallet.spent_bani)} total</Label>
          </View>
          {hours.size ? <Bars values={[...hours.values()]} labels={[...hours.keys()].map((h) => `${h}:00`)} height={90} format={formatRon} />
            : <Label variant="caption" tint={color.textMuted}>No spending yet tonight.</Label>}
        </Card></Reveal>
        <Action title="Add expense" icon="plus" onPress={addExpense} />
        {vouchers.length > 0 && <View style={{ gap: 12 }}>
          <Label variant="displayLg">Vouchers</Label>
          {vouchers.map((item) => <Pressable key={item.offer_id} accessibilityRole="button" onPress={() => openMenu(item.vendor_id)}>
            <Card tint={color.amber} style={{ paddingTop: 20 }}><Label variant="displayMd">{item.title}</Label>
              <View style={ui.row}><Pill tint={color.amber}>Simulated</Pill>
                <Label variant="caption" tint={color.textMuted}>Ends in {minutesUntil(item.ends_at, realNow)} min</Label></View></Card>
          </Pressable>)}
        </View>}
        <View style={{ gap: 12 }}>
          <Label variant="displayLg">Recent</Label>
          {wallet.expenses.length === 0 ? <Label tint={color.textMuted}>No expenses yet.</Label>
            : <Card style={styles.list}>
              {wallet.expenses.map((expense, index) => {
                const category = CATEGORIES.find((item) => item.key === expense.category) ?? CATEGORIES[3];
                const vendor = vendorName(expense.vendor_id);
                return <Reveal key={expense.id} index={index} style={[styles.expense, index > 0 && styles.divider]}>
                  <View style={[styles.catIcon, { backgroundColor: category.tint + '22' }]}><Icon name={category.icon} size={15} tint={category.tint} /></View>
                  <View style={{ flex: 1 }}>
                    <Label style={styles.expenseLabel} numberOfLines={1}>{expense.label}</Label>
                    <Label variant="caption" tint={color.textMuted} style={{ fontSize: 12.5 }} numberOfLines={1}>
                      {category.label}{vendor ? ` · ${vendor}` : ''} · {localTime(expense.created_at)}
                    </Label>
                  </View>
                  <Label variant="numberMd" style={{ fontSize: 15 }}>−{formatRon(expense.amount_bani)}</Label>
                </Reveal>;
              })}
            </Card>}
        </View>
      </> : error ? <>
        {/* The bracelet and offline best-value work without the server. */}
        <Reveal><BraceletCard balance={bracelet} onTopUp={() => setTopUp(true)} /></Reveal>
        {bracelet && <Reveal index={1}><BestValueCard balance={Math.max(0, bracelet.balance)} /></Reveal>}
      </> : <Label tint={color.textMuted}>Loading budget…</Label>}
    </>}
    {sheet && <AddExpenseSheet onClose={() => setSheet(false)} />}
    {topUp && <TopUpSheet onClose={() => setTopUp(false)} />}
  </Screen>;
}

const styles = StyleSheet.create({
  hero: { gap: 8, padding: 22, paddingTop: 24 },
  amountSm: { fontFamily: 'Anton_400', fontSize: 40, lineHeight: 46, color: color.text, fontVariant: ['tabular-nums'] },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  amount: { fontFamily: 'Anton_400', fontSize: 60, lineHeight: 68, color: color.text, fontVariant: ['tabular-nums'] },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  catIcon: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 0, gap: 0 },
  expense: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  divider: { borderTopWidth: 1, borderColor: color.hairline },
  expenseLabel: { fontFamily: 'Inter_600', fontSize: 15, lineHeight: 21, color: color.text },
  timeline: { gap: 2 },
  planRow: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  planTime: { width: 50, paddingTop: 12, alignItems: 'flex-end' },
  planClock: { fontFamily: 'Anton_400', fontSize: 18, color: color.text, fontVariant: ['tabular-nums'] },
  planRail: { width: 12, alignItems: 'center', borderLeftWidth: 2, borderColor: color.hairline, marginLeft: 5 },
  planDot: { width: 10, height: 10, borderRadius: 2, backgroundColor: color.accent2, marginTop: 16, marginLeft: -7 },
  planCard: { flex: 1, backgroundColor: color.surface, borderRadius: radius.md, borderWidth: 1, borderColor: color.hairline, padding: 12, gap: 4, marginVertical: 4 },
  planTitle: { fontFamily: 'Inter_700', fontSize: 14, lineHeight: 19, color: color.text, flex: 1 },
});
