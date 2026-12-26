import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Confetti, Flame, HeartBuddy, Pop, Ring, Sparkline } from '@/components/fun';
import { Body, Bouncy, Card, Chip, ErrorBox, H2, Loading, Screen, shade, Title } from '@/components/ui';
import { Fonts, usePalette } from '@/constants/theme';
import { api, type Home } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { useLoad } from '@/lib/use-load';
import { t } from '@/lib/i18n';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return t.home.morning;
  if (h < 18) return t.home.afternoon;
  return t.home.evening;
}

function heartLine(home: Home) {
  if (home.streak >= 7) return t.home.streakLong(home.streak);
  if (home.streak >= 1) return t.home.streak(home.streak);
  if (home.rings.meals === 0) return t.home.firstMeal;
  return t.home.goodDay;
}

export default function Today() {
  const p = usePalette();
  const { data, error, refreshing, refresh, reload } = useLoad(api.home);
  const me = useLoad(api.me);
  const budget = me.data?.budget;
  const [party, setParty] = useState(0);
  const seenBadges = useRef<number | null>(null);
  const checkinKey = data?.checkins.join(',');

  // Celebrate newly earned badges since the last load.
  useEffect(() => {
    if (!data) return;
    const earned = data.badges.filter((b) => b.earned).length;
    if (seenBadges.current !== null && earned > seenBadges.current) setParty((n) => n + 1);
    seenBadges.current = earned;
  }, [data]);

  // Keep phone reminders aligned with the check-in times saved on the server.
  useEffect(() => {
    if (checkinKey !== undefined) void syncReminders(checkinKey ? checkinKey.split(',') : []);
  }, [checkinKey]);

  if (!data) return <Screen>{error ? <ErrorBox message={error} onRetry={() => void reload()} /> : <Loading />}</Screen>;

  const ldl = data.labs.filter((l) => l.ldl !== null).reverse();
  const lastLdl = ldl.at(-1);
  const mood = data.streak >= 7 ? 'proud' : data.rings.meals === 0 && new Date().getHours() < 10 ? 'sleepy' : 'happy';
  const fiber = shade(p, 'mint');
  const fat = shade(p, 'sun');
  const sterols = shade(p, 'lilac');

  return (
    <View style={{ flex: 1 }}>
      <Screen
        refreshing={refreshing}
        onRefresh={() => {
          void me.reload();
          void refresh();
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Body muted>{greeting()} 👋</Body>
            <Title>{t.home.title}</Title>
          </View>
          <Bouncy onPress={() => router.push('/settings')} style={{ padding: 8 }}>
            <Ionicons name="settings-outline" size={24} color={p.inkSoft} />
          </Bouncy>
        </View>

        <Card tint={p.coralSoft} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <HeartBuddy size={86} mood={mood} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Flame alive={data.streak > 0} />
              <Text style={{ fontFamily: Fonts.heavy, fontSize: 26, color: p.ink }}>{data.streak}</Text>
              <Body muted style={{ marginLeft: 4 }}>
                {t.home.record(data.best_streak)}
              </Body>
            </View>
            <Body>{heartLine(data)}</Body>
          </View>
        </Card>

        {/* Owner only: the server sends `budget` to nobody else. */}
        {budget && budget.level !== 'none' && (
          <Card tint={budget.level === 'paused' ? p.coralSoft : p.sunSoft} delay={30} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 26 }}>{budget.level === 'paused' ? '⛔' : '💸'}</Text>
            <Body style={{ flex: 1, fontFamily: Fonts.bold }}>
              {(budget.level === 'paused' ? t.home.budgetPaused : t.home.budgetWarning)(budget.month_total.toFixed(2), budget.limit)}
            </Body>
          </Card>
        )}

        {data.pending_proposals > 0 && (
          <Bouncy onPress={() => router.push('/plan')}>
            <Card tint={p.lilacSoft} delay={60} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ fontSize: 26 }}>📬</Text>
              <Body style={{ flex: 1, fontFamily: Fonts.bold }}>
                {t.home.proposals(data.pending_proposals)}
              </Body>
              <Ionicons name="chevron-forward" size={20} color={p.lilac} />
            </Card>
          </Bouncy>
        )}

        <Card delay={90}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <H2>{t.home.rings}</H2>
            <Chip label={t.home.meals(data.rings.meals)} color={p.inkSoft} soft={p.cardSoft} />
          </View>
          <View style={{ flexDirection: 'row', marginTop: 4 }}>
            <Ring {...data.rings.fiber_g} color={fiber.color} soft={fiber.soft} label={t.home.fiber} />
            <Ring {...data.rings.sat_fat_g} color={fat.color} soft={fat.soft} label={t.home.satFat} />
            <Ring {...data.rings.sterols_g} color={sterols.color} soft={sterols.soft} label={t.home.sterols} />
          </View>
          <Body muted style={{ fontSize: 12, lineHeight: 17 }}>
            {t.home.ringsNote}
          </Body>
        </Card>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          {[
            { emoji: '📸', label: t.home.photo, tint: p.skySoft, go: () => router.push({ pathname: '/coach', params: { camera: '1' } }) },
            { emoji: '🧠', label: t.home.quiz, tint: p.sunSoft, go: () => router.push({ pathname: '/scopri', params: { tab: 'quiz' } }) },
            { emoji: '🛒', label: t.home.shopping, tint: p.mintSoft, go: () => router.push('/spesa') },
          ].map((a, i) => (
            <Bouncy key={a.label} onPress={a.go} grow>
              <Card tint={a.tint} delay={120 + i * 40} style={{ alignItems: 'center', paddingVertical: 16, paddingHorizontal: 8, gap: 4 }}>
                <Text style={{ fontSize: 28 }}>{a.emoji}</Text>
                <Text style={{ fontFamily: Fonts.heavy, fontSize: 13, color: p.ink, textAlign: 'center' }}>{a.label}</Text>
              </Card>
            </Bouncy>
          ))}
        </View>

        <Card delay={180}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <H2>{t.home.ldl}</H2>
            {lastLdl && <Body muted>{lastLdl.taken_on}</Body>}
          </View>
          {lastLdl ? (
            <>
              <Text style={{ fontFamily: Fonts.title, fontSize: 40, color: p.ink }}>
                {lastLdl.ldl} <Text style={{ fontFamily: Fonts.body, fontSize: 16, color: p.inkSoft }}>{lastLdl.unit}</Text>
              </Text>
              <Sparkline values={ldl.map((l) => l.ldl!)} color={p.coral} />
            </>
          ) : (
            <Body muted>{t.home.noLabs}</Body>
          )}
        </Card>

        <Bouncy onPress={() => router.push('/plan')}>
          <Card delay={220} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 28 }}>🗺️</Text>
            <View style={{ flex: 1 }}>
              <H2>{data.plan ? data.plan.title : t.home.noPlan}</H2>
              <Body muted numberOfLines={2}>
                {data.plan ? t.home.openPlan : t.home.askPlan}
              </Body>
            </View>
            <Ionicons name="chevron-forward" size={20} color={p.inkSoft} />
          </Card>
        </Bouncy>

        <Card delay={260}>
          <H2>{t.home.badges}</H2>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
            {data.badges.map((b, i) => (
              <Pop key={b.id} delay={300 + i * 70}>
                <View style={{ width: 104, alignItems: 'center', gap: 4, padding: 10, borderRadius: 20, backgroundColor: b.earned ? p.sunSoft : p.cardSoft, opacity: b.earned ? 1 : 0.55 }}>
                  <Text style={{ fontSize: 32 }}>{b.earned ? b.emoji : '🔒'}</Text>
                  <Text style={{ fontFamily: Fonts.heavy, fontSize: 12, color: p.ink, textAlign: 'center' }}>{b.title}</Text>
                  <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: p.inkSoft, textAlign: 'center' }}>{b.description}</Text>
                </View>
              </Pop>
            ))}
          </ScrollView>
        </Card>

        <Card delay={300} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 26 }}>⏰</Text>
          <Body style={{ flex: 1 }}>{data.checkins.length ? t.home.checkins(data.checkins) : t.home.noCheckins}</Body>
        </Card>
      </Screen>
      <Confetti run={party} />
    </View>
  );
}
