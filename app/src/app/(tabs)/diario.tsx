import { useState } from 'react';
import { Text, View } from 'react-native';
import { Sparkline } from '@/components/fun';
import { Body, Card, Chip, Empty, ErrorBox, H2, Loading, Screen, Segmented, Title } from '@/components/ui';
import { Fonts, usePalette } from '@/constants/theme';
import { api, type Meal } from '@/lib/api';
import { useLoad } from '@/lib/use-load';
import { localeTag, t } from '@/lib/i18n';

const MEAL = { breakfast: ['🥣', t.diary.meal.breakfast], lunch: ['🥗', t.diary.meal.lunch], dinner: ['🍲', t.diary.meal.dinner], snack: ['🍎', t.diary.meal.snack] } as const;

function dayLabel(day: string) {
  const d = new Date(`${day}T12:00:00`);
  const today = new Date();
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (diff === 0) return t.diary.today;
  if (diff === 1) return t.diary.yesterday;
  return d.toLocaleDateString(localeTag, { weekday: 'long', day: 'numeric', month: 'long' });
}

export default function Diary() {
  const p = usePalette();
  const [tab, setTab] = useState<'meals' | 'labs'>('meals');
  const meals = useLoad(() => api.meals(30));
  const home = useLoad(api.home);

  const byDay = new Map<string, Meal[]>();
  for (const m of [...(meals.data?.meals ?? [])].reverse()) byDay.set(m.eaten_at.slice(0, 10), [...(byDay.get(m.eaten_at.slice(0, 10)) ?? []), m]);
  const labs = home.data?.labs ?? [];
  const ldl = labs.filter((l) => l.ldl !== null).reverse();

  return (
    <Screen
      refreshing={meals.refreshing || home.refreshing}
      onRefresh={() => {
        void meals.refresh();
        void home.refresh();
      }}>
      <Title>{t.diary.title}</Title>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'meals', label: t.diary.meals },
          { value: 'labs', label: t.diary.labs },
        ]}
      />

      {tab === 'meals' &&
        (meals.error && !meals.data ? (
          <ErrorBox message={meals.error} onRetry={() => void meals.reload()} />
        ) : !meals.data ? (
          <Loading />
        ) : byDay.size === 0 ? (
          <Empty emoji="📒" title={t.diary.emptyTitle} text={t.diary.emptyText} />
        ) : (
          [...byDay.entries()].map(([day, list], i) => {
            const fiber = list.reduce((s, m) => s + (m.fiber_g ?? 0), 0);
            const sat = list.reduce((s, m) => s + (m.sat_fat_g ?? 0), 0);
            return (
              <Card key={day} delay={Math.min(i, 6) * 50}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <H2 style={{ textTransform: 'capitalize' }}>{dayLabel(day)}</H2>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Chip label={t.diary.fiber(Math.round(fiber))} color={p.mint} soft={p.mintSoft} />
                    <Chip label={t.diary.sat(Math.round(sat))} color={p.sun} soft={p.sunSoft} />
                  </View>
                </View>
                {list.map((m) => (
                  <View key={m.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                    <Text style={{ fontSize: 24 }}>{MEAL[m.meal][0]}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: Fonts.bold, fontSize: 14, color: p.inkSoft }}>
                        {MEAL[m.meal][1]} · {m.eaten_at.slice(11, 16)}
                      </Text>
                      <Body>{m.items.map((it) => `${it.food}${it.quantity ? ` (${it.quantity}${it.estimated ? `, ${t.diary.estimate}` : ''})` : ''}`).join(', ')}</Body>
                    </View>
                  </View>
                ))}
              </Card>
            );
          })
        ))}

      {tab === 'labs' &&
        (home.error && !home.data ? (
          <ErrorBox message={home.error} onRetry={() => void home.reload()} />
        ) : !home.data ? (
          <Loading />
        ) : labs.length === 0 ? (
          <Empty emoji="🩸" title={t.diary.noLabsTitle} text={t.diary.noLabsText} />
        ) : (
          <>
            {ldl.length >= 2 && (
              <Card>
                <H2>{t.diary.ldlTrend}</H2>
                <Sparkline values={ldl.map((l) => l.ldl!)} color={p.coral} width={300} height={90} />
              </Card>
            )}
            {labs.map((l, i) => (
              <Card key={`${l.taken_on}-${i}`} delay={i * 50}>
                <H2>{new Date(`${l.taken_on}T12:00:00`).toLocaleDateString(localeTag, { day: 'numeric', month: 'long', year: 'numeric' })}</H2>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {(
                    [
                      ['LDL', l.ldl, p.coral, p.coralSoft],
                      ['HDL', l.hdl, p.mint, p.mintSoft],
                      [t.diary.total, l.total, p.sky, p.skySoft],
                      [t.diary.triglycerides, l.triglycerides, p.sun, p.sunSoft],
                    ] as const
                  )
                    .filter(([, v]) => v !== null)
                    .map(([label, v, color, soft]) => (
                      <View key={label} style={{ backgroundColor: soft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, minWidth: 90 }}>
                        <Text style={{ fontFamily: Fonts.bold, fontSize: 12, color }}>{label}</Text>
                        <Text style={{ fontFamily: Fonts.heavy, fontSize: 20, color: p.ink }}>
                          {v} <Text style={{ fontFamily: Fonts.body, fontSize: 12, color: p.inkSoft }}>{l.unit}</Text>
                        </Text>
                      </View>
                    ))}
                </View>
                {l.note && <Body muted>{l.note}</Body>}
              </Card>
            ))}
          </>
        ))}
    </Screen>
  );
}
