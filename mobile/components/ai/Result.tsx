import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { localTime } from '../../services/clock';
import { openEmergencyMap, openMap, openMenu } from '../../services/navigation';
import { formatRon } from '../../services/offline/foodFilter';
import { useFestival } from '../../stores/festival';
import { color, queueColor } from '../../theme/tokens';
import type { Mode } from '../../types/api';
import type { FoodCard, ResultCard, SafeAction, SavedPlan } from '../../types/ai';
import { brandById } from '../../services/foodDirectory';
import { ReportQueueSheet } from '../sheets/ReportQueueSheet';
import { BrandBadge } from '../ui/BrandBadge';
import { Action, Card, Icon, Label, Pill, ui } from '../ui/primitives';
import { confirmCall } from './Emergency';
import { sentence } from '../../services/text';
import { Photo } from '../ui/Photo';

interface Controls {
  onMode?: (mode: Mode) => void;
  onSave?: (plan: SavedPlan) => Promise<void>;
}

export function Timeline({ plan }: { plan: SavedPlan }) {
  return <>
    <Label variant="displayLg">{plan.title}</Label>
    {plan.items.map((item, index) => <View key={index} style={[ui.row, { alignItems: 'flex-start', gap: 12 }]}>
      <Label variant="caption" tint={color.accent}>{localTime(item.starts_at)}</Label>
      <View style={{ flex: 1, gap: 3 }}>
        <Label variant="caption">{item.title}</Label>
        {item.note && <Label variant="caption" tint={color.textMuted}>{item.note}</Label>}
      </View>
    </View>)}
  </>;
}

function Food({ data }: { data: FoodCard }) {
  return <>
    <View style={ui.between}>
      <Label variant="displayLg" style={{ flex: 1 }}>{data.vendor_name}</Label>
      <View style={{ alignItems: 'flex-end' }}>
        {data.offer && <Label variant="caption" tint={color.textMuted} style={{ textDecorationLine: 'line-through' }}>{formatRon(data.subtotal_bani)}</Label>}
        <Label variant="numberMd" tint={color.accent}>{formatRon(data.total_bani)}</Label>
      </View>
    </View>
    <Label variant="caption" tint={color.textMuted}>{data.zone_name} · {data.time_to_food_minutes} min to food</Label>
    <View style={ui.wrap}>
      <Pill tint={queueColor[data.queue_level]} icon="clock">{data.queue_minutes_projected}m queue</Pill>
      <Pill tint={color.cyan} icon="navigation">{data.walking_minutes}m walk</Pill>
      {data.offer && <Pill tint={color.amber}>−{data.offer.discount_percent}%</Pill>}
    </View>
    {data.picks.map(p => <Label key={p.menu_item_id}>{p.quantity} × {p.name}</Label>)}
    {data.deadline && <Label variant="caption">{data.deadline.eat_mode === 'sit' ? 'Eat there' : 'Eat on the way'} · {data.deadline.total_minutes} min total · {data.deadline.slack_minutes} min spare</Label>}
    {data.budget_left_bani != null && data.budget_left_bani >= 0 && <Label variant="caption" tint={color.mint}>{formatRon(data.budget_left_bani)} left</Label>}
    {(data.allergens_unverified || data.picks.some(p => p.allergens === null)) &&
      <Label variant="caption" tint={color.amber}>Allergens unverified — confirm at stand.</Label>}
    {data.warnings.includes('queue_unknown') && <Label variant="caption" tint={color.amber}>Queue time is an estimate.</Label>}
    {data.near_miss && <Label tint={color.amber}>{data.near_miss.relaxed === 'budget'
      ? formatRon(data.near_miss.over_by_bani) + ' over budget' : data.near_miss.late_by_minutes + ' min late'}</Label>}
  </>;
}

function Details({ data }: { data: ResultCard }) {
  const zones = useFestival(s => s.pack.zones);
  switch (data.type) {
    case 'food_option': return <Food data={data} />;
    case 'plan': return <>
      <Timeline plan={data} />
      {data.skipped.map(s => <Label key={s.artist_name} variant="caption" tint={color.textMuted}>Skipped {s.artist_name} · {s.reason.replaceAll('_', ' ')}</Label>)}
      {data.warnings.includes('ends_after_last_shuttle') && <Label tint={color.amber} variant="caption">Your last show ends after the final shuttle.</Label>}
      <Pill tint={color.mint}>Estimated spend · {formatRon(data.estimated_spend_bani)}</Pill>
    </>;
    case 'route': return <>
      <Label variant="displayLg">{data.to_name}</Label>
      <Label>{data.path_zone_ids.map(id => zones.find(z => z.id === id)?.name ?? id).join(' → ')}</Label>
    </>;
    case 'poi': return <Label variant="displayLg">{data.name}</Label>;
    case 'queue_status': case 'offer': return <>
      <Label variant="displayLg">{data.vendor_name}</Label>
      {data.type === 'offer' ? <Label tint={color.amber}>−{data.discount_percent}% · ends in {data.ends_in_minutes} min</Label>
        : <Label variant="caption">{data.source.replaceAll('_', ' ')}</Label>}
      <Label>{data.queue_minutes_projected == null ? 'No wait estimate' : data.queue_minutes_projected + ' min projected wait'}</Label>
    </>;
    case 'performance': return <>
      <Label variant="displayLg">{data.artist_name}</Label>
      <Label>{data.stage_name} · {localTime(data.starts_at)}–{localTime(data.ends_at)}</Label>
      <Pill tint={color.accent}>{data.status}</Pill>
    </>;
    case 'now_playing': return <>{data.stages.map(stage => <View key={stage.stage_name} style={{ gap: 3 }}>
      <Label variant="micro" tint={color.accent}>{stage.stage_name}</Label>
      <Label variant="displayMd">{stage.current?.artist_name ?? 'No set right now'}</Label>
      {stage.next && <Label variant="caption" tint={color.textMuted}>Next · {stage.next.artist_name} at {localTime(stage.next.starts_at)}</Label>}
    </View>)}</>;
    case 'transport_departures': return <>
      <Label variant="displayMd">{data.route_name}</Label>
      <Label variant="caption">{data.fare_bani == null ? 'On demand' : formatRon(data.fare_bani) + ' · static timetable'}</Label>
      {data.departures.map(dep => <Label key={dep.departure_id} tint={dep.catchable ? color.mint : color.amber}>
        {localTime(dep.departs_at)}{dep.is_last_of_night ? ' · Last departure' : ''}{!dep.catchable ? ' · Too far to walk in time' : ''}
      </Label>)}
      {!data.departures.length && data.kind !== 'rideshare' && <Label>No more departures tonight.</Label>}
    </>;
    case 'wallet_summary': return <>
      <Label variant="micro" tint={color.textMuted}>Remaining balance</Label>
      <Label variant="displayLg">{formatRon(data.remaining_bani)}</Label>
      <Label>{formatRon(data.spent_bani)} spent of {formatRon(data.initial_budget_bani)}</Label>
    </>;
    case 'safety': case 'notice': return <>
      <Label variant="displayMd">{data.title}</Label><Label>{data.body}</Label>
      {data.type === 'safety' && <Label variant="caption" tint={color.textMuted}>{data.disclaimer}</Label>}
    </>;
    case 'food_brand': {
      const brand = brandById(data.brand_id);
      return <>
        <View style={[ui.row, { gap: 12 }]}>
          {brand && <BrandBadge brand={brand} size={46} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Label variant="displayLg" numberOfLines={1}>{data.name}</Label>
            <Label variant="caption" tint={color.textMuted}>{sentence(data.category_label)}{data.stands > 1 ? ` · ${data.stands} stands` : ''}</Label>
          </View>
          {data.price_min_bani != null && <Label variant="numberMd" tint={color.accent}>{formatRon(data.price_min_bani)}+</Label>}
        </View>
        {data.menu.slice(0, 4).map((item) => <View key={item.name} style={ui.between}>
          <Label variant="caption" style={{ flex: 1 }} numberOfLines={1}>{item.name}</Label>
          <Label variant="caption" tint={color.accent}>{item.approx ? '~' : ''}{formatRon(item.price_bani)}</Label>
        </View>)}
        {!data.menu.length && <Label variant="caption" tint={color.textMuted}>Menu not published yet.</Label>}
        {brand?.positions[0] && <Action title="Show on map" icon="map-pin" secondary onPress={() => openMap({ kind: 'official', id: brand.positions[0].id })} />}
      </>;
    }
    case 'news': return <>
      <Label variant="micro" tint={color.textMuted}>Latest from the festival</Label>
      {data.items.slice(0, 4).map((item) => <Pressable key={item.id} disabled={!item.url} accessibilityRole={item.url ? 'link' : undefined}
        onPress={() => { if (item.url) void Linking.openURL(item.url).catch(() => {}); }} style={[ui.row, { gap: 10, alignItems: 'flex-start' }]}>
        {item.image_url && <Photo source={item.image_url} height={64} radius={6} style={{ width: 52 }} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Label variant="caption" tint={item.source === 'organizer' ? color.cyan : color.accent}>
            {item.source === 'organizer' ? 'Organizer' : item.source === 'website' ? 'Official site' : item.source}
          </Label>
          <Label numberOfLines={2} style={{ fontFamily: 'Inter_600' }}>{item.title}</Label>
        </View>
      </Pressable>)}
    </>;
  }
}

export function Actions({ actions, plan, onMode, onSave }: Controls & { actions: SafeAction[]; plan?: SavedPlan }) {
  const [report, setReport] = useState<string>();
  const [saving, setSaving] = useState(false);
  const vendor = useFestival(s => s.pack.vendors.find(v => v.id === report));

  function handler(action: SafeAction) {
    switch (action.type) {
      case 'view_on_map': {
        const { vendor_id, poi_id, zone_id } = action;
        if (vendor_id) return () => openMap({ kind: 'vendor', id: vendor_id });
        if (poi_id) return () => openMap({ kind: 'poi', id: poi_id });
        if (zone_id) return () => openMap({ kind: 'zone', id: zone_id });
        return;
      }
      case 'show_path': return () => openMap({ kind: 'zone', id: action.to_zone_id });
      case 'open_menu': return () => openMenu(action.vendor_id);
      case 'report_queue': return () => setReport(action.vendor_id);
      case 'open_wallet': return () => router.navigate('/wallet');
      case 'open_transport': return () => router.push({ pathname: '/transport', params: { routeId: action.route_id } });
      // Emergency answers open the map in emergency mode: exit routes, medics, police, fire crews, stewards.
      case 'open_emergency': return openEmergencyMap;
      case 'open_news': return () => router.push('/news');
      case 'call_112': return confirmCall;
      case 'set_mode': return () => onMode?.(action.mode);
      case 'save_plan': if (plan && onSave) return async () => {
        setSaving(true);
        try { await onSave(plan); } finally { setSaving(false); }
      };
    }
  }

  if (!actions.length) return null;
  return <View style={ui.wrap}>
    {actions.slice(0, 2).map((action, index) => {
      const press = handler(action);
      return press && <Action key={action.type} title={saving ? 'Saving…' : action.label}
        onPress={press} disabled={saving} secondary={index > 0} style={{ flexGrow: 1, paddingHorizontal: 12 }} />;
    })}
    {vendor && <ReportQueueSheet vendorId={vendor.id} vendorName={vendor.name} onClose={() => setReport(undefined)} />}
  </View>;
}

export function Result({ data, ...controls }: Controls & { data: ResultCard }) {
  const tint = data.type === 'safety' ? color.crimson : data.type === 'food_brand' ? data.palette[0] : color.plum;
  return <Card tint={tint} style={{ padding: 16 }}>
    <Details data={data} />
    {'walking_minutes' in data && data.type !== 'food_option' &&
      <View style={ui.row}><Icon name="navigation" size={16} tint={color.cyan} /><Label variant="caption" tint={color.cyan}>{data.walking_minutes} min walk</Label></View>}
    <Actions actions={data.actions} plan={data.type === 'plan' ? data : undefined} {...controls} />
    {data.type === 'safety' && !data.actions.some((a) => a.type === 'open_emergency') &&
      <Action title="Exits & help on the map" icon="map" secondary onPress={openEmergencyMap} />}
  </Card>;
}
