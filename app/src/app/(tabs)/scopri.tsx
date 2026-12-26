import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeInRight, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Confetti, HeartBuddy, Pop } from '@/components/fun';
import { Body, Bouncy, Button, Card, Chip, ErrorBox, H2, Loading, Screen, Segmented, Title } from '@/components/ui';
import { Fonts, radius, usePalette } from '@/constants/theme';
import { api, type QuizQuestion, type QuizResult } from '@/lib/api';
import { useLoad } from '@/lib/use-load';
import { t } from '@/lib/i18n';

const open = (url: string) => void WebBrowser.openBrowserAsync(url);
const VERDICT = { changes_plan: [t.discover.verdict.changes_plan, '🔄'], supports_current: [t.discover.verdict.supports_current, '✅'], watch: [t.discover.verdict.watch, '👀'] } as const;

function typeLabel(types: string[]) {
  const kinds = types.map((x) => x.toLowerCase());
  if (kinds.some((x) => x.includes('meta-analysis'))) return t.discover.type.meta;
  if (kinds.some((x) => x.includes('systematic'))) return t.discover.type.systematic;
  if (kinds.some((x) => x.includes('guideline'))) return t.discover.type.guideline;
  if (kinds.some((x) => x.includes('randomized'))) return t.discover.type.rct;
  return t.discover.type.study;
}

function News() {
  const p = usePalette();
  const { data, error, reload } = useLoad(api.news);
  if (error && !data) return <ErrorBox message={error} onRetry={() => void reload()} />;
  if (!data) return <Loading />;
  return (
    <>
      {data.reviews.length > 0 && (
        <>
          <H2>{t.discover.forYou}</H2>
          {data.reviews.slice(0, 6).map((r, i) => (
            <Bouncy key={`${r.url}-${i}`} onPress={() => open(r.url)}>
              <Card delay={i * 50} tint={r.verdict === 'changes_plan' ? p.lilacSoft : undefined}>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Chip label={`${VERDICT[r.verdict][1]} ${VERDICT[r.verdict][0]}`} color={p.lilac} soft={p.lilacSoft} />
                  <Chip label={r.study_type} color={p.inkSoft} soft={p.cardSoft} />
                </View>
                <Text style={{ fontFamily: Fonts.bold, fontSize: 15, color: p.ink }}>{r.title}</Text>
                {r.note && <Body muted>{r.note}</Body>}
              </Card>
            </Bouncy>
          ))}
        </>
      )}
      <H2>{t.discover.research}</H2>
      <Body muted style={{ marginTop: -8, fontSize: 13 }}>
        {t.discover.researchNote}
      </Body>
      {data.studies.map((s, i) => (
        <Bouncy key={`${s.url}-${i}`} onPress={() => open(s.url)}>
          <Card delay={Math.min(i, 8) * 40}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Chip label={typeLabel(s.pub_types)} color={p.sky} soft={p.skySoft} />
              {s.published && <Chip label={s.published} color={p.inkSoft} soft={p.cardSoft} />}
            </View>
            <Text style={{ fontFamily: Fonts.bold, fontSize: 15, color: p.ink }}>{s.title}</Text>
            {s.journal && <Body muted style={{ fontSize: 13 }}>{s.journal}</Body>}
          </Card>
        </Bouncy>
      ))}
      <H2>{t.discover.sources}</H2>
      {data.sites.map((s) => (
        <Bouncy key={s.url} onPress={() => open(s.url)}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ fontSize: 22 }}>🏥</Text>
            <Body style={{ flex: 1, fontFamily: Fonts.bold }}>{s.name}</Body>
            <Ionicons name="open-outline" size={18} color={p.inkSoft} />
          </Card>
        </Bouncy>
      ))}
    </>
  );
}

function Quiz() {
  const p = usePalette();
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [party, setParty] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const start = () => {
    setError(null);
    setQuestions(null);
    setIndex(0);
    setScore(0);
    setResult(null);
    setChosen(null);
    api.quiz(5).then((r) => setQuestions(r.questions), (e: Error) => setError(e.message));
  };
  useEffect(() => {
    api.quiz(5).then((r) => setQuestions(r.questions), (e: Error) => setError(e.message));
  }, []);

  if (error) return <ErrorBox message={error} onRetry={start} />;
  if (!questions) return <Loading />;

  if (index >= questions.length)
    return (
      <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
        <Pop>
          <HeartBuddy size={110} mood={score >= 4 ? 'proud' : 'happy'} />
        </Pop>
        <Title style={{ textAlign: 'center' }}>
          {t.discover.score(score, questions.length)}
        </Title>
        <Body muted style={{ textAlign: 'center' }}>
          {score === questions.length ? t.discover.perfect : score >= 3 ? t.discover.good : t.discover.tryAgain}
        </Body>
        <Button label={t.discover.more} onPress={start} />
        <Confetti run={score >= 4 ? 1 : 0} />
      </Card>
    );

  const q = questions[index]!;
  async function choose(i: number) {
    if (chosen !== null) return;
    setChosen(i);
    try {
      const r = await api.answer(q.id, i);
      setResult(r);
      if (r.correct) {
        setScore((s) => s + 1);
        setParty((n) => n + 1);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        shake.set(withSequence(withTiming(-10, { duration: 60 }), withTiming(10, { duration: 60 }), withTiming(-6, { duration: 60 }), withTiming(0, { duration: 60 })));
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    } catch (e) {
      setChosen(null);
      setError((e as Error).message);
    }
  }

  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
        {questions.map((x, i) => (
          <View key={x.id} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < index ? p.mint : i === index ? p.sun : p.cardSoft }} />
        ))}
      </View>
      <Animated.View key={q.id} entering={FadeInRight.springify().damping(16)} style={shakeStyle}>
        <Card tint={p.sunSoft}>
          <Body muted style={{ fontFamily: Fonts.bold }}>
            {t.discover.question(index + 1, questions.length)}
          </Body>
          <Text style={{ fontFamily: Fonts.title, fontSize: 22, color: p.ink, lineHeight: 29 }}>{q.question}</Text>
        </Card>
        <View style={{ gap: 10, marginTop: 12 }}>
          {q.options.map((o, i) => {
            const isAnswer = result?.answer === i;
            const isWrong = chosen === i && result && !result.correct;
            const bg = isAnswer ? p.mintSoft : isWrong ? p.coralSoft : p.card;
            const border = isAnswer ? p.mint : isWrong ? p.coral : p.line;
            return (
              <Bouncy key={o} onPress={() => void choose(i)} disabled={chosen !== null}>
                <View style={{ backgroundColor: bg, borderColor: border, borderWidth: 2, borderRadius: radius.m, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={{ fontFamily: Fonts.heavy, color: p.inkSoft, width: 18 }}>{String.fromCharCode(65 + i)}</Text>
                  <Body style={{ flex: 1 }}>{o}</Body>
                  {isAnswer && <Text style={{ fontSize: 18 }}>✅</Text>}
                  {isWrong && <Text style={{ fontSize: 18 }}>❌</Text>}
                </View>
              </Bouncy>
            );
          })}
        </View>
        {result && (
          <Animated.View entering={FadeIn.duration(300)} style={{ marginTop: 12 }}>
            <Card tint={result.correct ? p.mintSoft : p.cardSoft}>
              <H2>{result.correct ? t.discover.right : t.discover.wrong}</H2>
              <Body>{result.explanation}</Body>
              <Body muted style={{ fontSize: 12 }} numberOfLines={2}>
                {t.discover.source} {result.source.name}
              </Body>
              {result.source.url && <Button label={t.discover.openSource} variant="soft" color={p.sky} onPress={() => open(result.source.url!)} />}
              <Button
                label={index + 1 < questions.length ? t.discover.next : t.discover.result}
                color={p.mint}
                onPress={() => {
                  setIndex((n) => n + 1);
                  setResult(null);
                  setChosen(null);
                }}
              />
            </Card>
          </Animated.View>
        )}
      </Animated.View>
      <Confetti run={party} />
    </View>
  );
}

export default function Discover() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab = params.tab === 'quiz' ? 'quiz' : 'news';
  const setTab = (value: 'news' | 'quiz') => router.setParams({ tab: value });
  return (
    <Screen>
      <Title>{t.discover.title}</Title>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'news', label: t.discover.news },
          { value: 'quiz', label: t.discover.quiz },
        ]}
      />
      {tab === 'news' ? <News /> : <Quiz />}
    </Screen>
  );
}
