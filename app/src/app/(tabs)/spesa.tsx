import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import { Confetti } from '@/components/fun';
import { Body, Bouncy, Button, Card, Empty, ErrorBox, H2, Loading, Screen, Title } from '@/components/ui';
import { Fonts, radius, usePalette } from '@/constants/theme';
import { api, type ShoppingItem } from '@/lib/api';
import { useLoad } from '@/lib/use-load';
import { t } from '@/lib/i18n';

// The server sends language-neutral aisle keys; the app shows them in the phone's language.
const AISLE_EMOJI: Record<string, string> = {
  produce: '🥦',
  grains: '🌾',
  legumes: '🫘',
  fish: '🐟',
  meat_eggs: '🥚',
  dairy: '🥛',
  nuts_seeds: '🥜',
  condiments: '🫒',
  frozen: '🧊',
  other: '🧺',
};
const AISLE_ORDER = Object.keys(AISLE_EMOJI);

function Item({ item, onToggle }: { item: ShoppingItem; onToggle: () => void }) {
  const p = usePalette();
  const checked = item.checked === 1;
  const box = useAnimatedStyle(() => ({ transform: [{ scale: withSpring(checked ? 1.1 : 1, { damping: 6 }) }], backgroundColor: withTiming(checked ? p.mint : 'transparent') }));
  return (
    <Bouncy onPress={onToggle} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
      <Animated.View style={[{ width: 26, height: 26, borderRadius: 9, borderWidth: 2, borderColor: p.mint, alignItems: 'center', justifyContent: 'center' }, box]}>
        {checked && <Text style={{ color: p.onAccent, fontFamily: Fonts.heavy }}>✓</Text>}
      </Animated.View>
      <Text style={{ flex: 1, fontFamily: Fonts.bold, fontSize: 15, color: checked ? p.inkSoft : p.ink, textDecorationLine: checked ? 'line-through' : 'none' }}>{item.item}</Text>
      {item.quantity && <Text style={{ fontFamily: Fonts.body, fontSize: 13, color: p.inkSoft }}>{item.quantity}</Text>}
    </Bouncy>
  );
}

export default function Shopping() {
  const p = usePalette();
  const { data, setData, error, refreshing, refresh, reload } = useLoad(api.shopping);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [party, setParty] = useState(0);

  const items = data?.items ?? [];
  const done = items.filter((i) => i.checked).length;
  const aisles = [...new Set(items.map((i) => i.aisle))].sort((a, b) => (AISLE_ORDER.indexOf(a) + 1 || 99) - (AISLE_ORDER.indexOf(b) + 1 || 99));

  async function generate() {
    setBusy(true);
    setNote(null);
    try {
      const r = await api.generateShopping();
      setData({ items: r.items });
      setNote(r.reply);
    } catch (e) {
      setNote(`😕 ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(item: ShoppingItem) {
    const checked = !item.checked;
    const next = items.map((i) => (i.id === item.id ? { ...i, checked: checked ? 1 : 0 } : i));
    setData({ items: next });
    if (checked && next.every((i) => i.checked)) {
      setParty((n) => n + 1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    try {
      await api.checkItem(item.id, checked);
    } catch {
      void reload();
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <Title>{t.shopping.title}</Title>
        <Body muted style={{ marginTop: -8 }}>
          {t.shopping.subtitle}
        </Body>
        {error && !data ? (
          <ErrorBox message={error} onRetry={() => void reload()} />
        ) : !data ? (
          <Loading />
        ) : (
          <>
            {items.length > 0 && (
              <Card tint={p.mintSoft}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <H2>{done === items.length ? t.shopping.complete : t.shopping.inBasket}</H2>
                  <Text style={{ fontFamily: Fonts.heavy, color: p.mint }}>
                    {done}/{items.length}
                  </Text>
                </View>
                <View style={{ height: 12, borderRadius: radius.pill, backgroundColor: p.card, overflow: 'hidden' }}>
                  <Animated.View style={{ height: '100%', width: `${(done / items.length) * 100}%`, backgroundColor: p.mint, borderRadius: radius.pill }} />
                </View>
              </Card>
            )}
            <Button label={items.length ? t.shopping.regenerate : t.shopping.create} onPress={() => void generate()} busy={busy} color={p.mint} variant={items.length ? 'soft' : 'solid'} />
            {busy && <Body muted style={{ textAlign: 'center' }}>{t.shopping.working}</Body>}
            {note && (
              <Card>
                <Body>{note}</Body>
              </Card>
            )}
            {items.length === 0 && !busy && <Empty emoji="🛒" title={t.shopping.emptyTitle} text={t.shopping.emptyText} />}
            {aisles.map((aisle, i) => (
              <Card key={aisle} delay={i * 50}>
                <H2>
                  {AISLE_EMOJI[aisle] ?? '🧺'} {t.shopping.aisle[aisle] ?? aisle}
                </H2>
                {items
                  .filter((it) => it.aisle === aisle)
                  .map((it) => (
                    <Item key={it.id} item={it} onToggle={() => void toggle(it)} />
                  ))}
              </Card>
            ))}
          </>
        )}
      </Screen>
      <Confetti run={party} />
    </View>
  );
}
