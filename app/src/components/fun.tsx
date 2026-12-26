import { useEffect, useMemo } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { Fonts, usePalette } from '@/constants/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Our mascot: a round little heart that beats, blinks and smiles more as the streak grows. */
export function HeartBuddy({ size = 96, mood = 'happy' }: { size?: number; mood?: 'happy' | 'sleepy' | 'proud' }) {
  const p = usePalette();
  const beat = useSharedValue(1);
  const blink = useSharedValue(1);
  useEffect(() => {
    beat.value = withRepeat(withSequence(withTiming(1.08, { duration: 160 }), withTiming(0.98, { duration: 140 }), withTiming(1.05, { duration: 140 }), withTiming(1, { duration: 520 })), -1);
    blink.value = withRepeat(withSequence(withDelay(2600, withTiming(0.1, { duration: 90 })), withTiming(1, { duration: 120 })), -1);
  }, [beat, blink]);
  const body = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));
  const eyes = useAnimatedStyle(() => ({ transform: [{ scaleY: mood === 'sleepy' ? 0.25 : blink.value }] }));
  const smile = mood === 'proud' ? 'M38 62 Q50 76 62 62' : mood === 'sleepy' ? 'M42 64 Q50 68 58 64' : 'M40 62 Q50 72 60 62';
  return (
    <Animated.View style={[{ width: size, height: size }, body]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Path d="M50 88 C20 68 8 50 8 33 C8 19 19 10 31 10 C40 10 46 15 50 22 C54 15 60 10 69 10 C81 10 92 19 92 33 C92 50 80 68 50 88 Z" fill={p.coral} />
        <Ellipse cx="30" cy="27" rx="9" ry="5" fill="#FFFFFF" opacity={0.35} transform="rotate(-25 30 27)" />
        <Ellipse cx="28" cy="58" rx="6" ry="3.5" fill="#FFB3B0" opacity={0.8} />
        <Ellipse cx="72" cy="58" rx="6" ry="3.5" fill="#FFB3B0" opacity={0.8} />
        <Path d={smile} stroke="#2D2A32" strokeWidth={3.2} strokeLinecap="round" fill="none" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { flexDirection: 'row', justifyContent: 'center', gap: size * 0.2, paddingTop: size * 0.4 }, eyes]} pointerEvents="none">
        <View style={{ width: size * 0.07, height: size * 0.09, borderRadius: size, backgroundColor: '#2D2A32' }} />
        <View style={{ width: size * 0.07, height: size * 0.09, borderRadius: size, backgroundColor: '#2D2A32' }} />
      </Animated.View>
    </Animated.View>
  );
}

/** A progress ring that fills with a spring. For "stay below" goals it turns warm when the limit is crossed. */
export function Ring({ value, reference, goal, color, soft, label, unit = 'g', size = 96 }: { value: number; reference: number; goal: 'reach' | 'stay_below'; color: string; soft: string; label: string; unit?: string; size?: number }) {
  const p = usePalette();
  const stroke = 11;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const ratio = Math.min(value / reference, 1);
  const over = goal === 'stay_below' && value > reference;
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withDelay(250, withTiming(ratio, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [progress, ratio]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.value) }));
  const tone = over ? p.coral : color;
  return (
    <View style={{ alignItems: 'center', gap: 6, flex: 1 }}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={soft} strokeWidth={stroke} fill="none" />
          <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={tone} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${circumference} ${circumference}`} animatedProps={animatedProps} />
        </Svg>
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={{ fontFamily: Fonts.heavy, fontSize: 18, color: p.ink }}>{value}</Text>
          <Text style={{ fontFamily: Fonts.body, fontSize: 11, color: p.inkSoft }}>
            {goal === 'stay_below' ? '≤' : '/'} {reference} {unit}
          </Text>
        </View>
      </View>
      <Text style={{ fontFamily: Fonts.bold, fontSize: 13, color: p.ink }}>{label}</Text>
    </View>
  );
}

const CONFETTI_COLORS = ['#FF6B6B', '#2FAE97', '#F4A72C', '#8C7BF2', '#4AA3E8', '#FF9EC7'];

/** Deterministic pseudo-random in [0, 1), so each burst looks different without impure renders. */
const noise = (a: number, b: number) => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Piece({ index, run }: { index: number; run: number }) {
  const { width, height } = Dimensions.get('window');
  const seed = useMemo(() => {
    const r = (k: number) => noise(index + run * 97, k);
    return { x: r(1) * width, drift: (r(2) - 0.5) * 160, delay: r(3) * 300, spin: 360 + r(4) * 540, size: 7 + r(5) * 7 };
  }, [width, run, index]);
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = 0;
    t.value = withDelay(seed.delay, withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }));
  }, [run, seed, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 || t.value === 1 ? 0 : 1 - t.value * 0.4,
    transform: [{ translateX: seed.x + seed.drift * t.value }, { translateY: -40 + t.value * (height * 0.8) }, { rotate: `${seed.spin * t.value}deg` }],
  }));
  return <Animated.View style={[{ position: 'absolute', top: 0, left: 0, width: seed.size, height: seed.size * 0.6, borderRadius: 2, backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length] }, style]} />;
}

/** Fires a burst whenever `run` changes to a positive number. */
export function Confetti({ run }: { run: number }) {
  if (!run) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {Array.from({ length: 36 }, (_, i) => (
        <Piece key={i} index={i} run={run} />
      ))}
    </View>
  );
}

/** A small flame that wiggles when the streak is alive. */
export function Flame({ alive }: { alive: boolean }) {
  const wiggle = useSharedValue(0);
  useEffect(() => {
    if (alive) wiggle.value = withRepeat(withSequence(withTiming(1, { duration: 400 }), withTiming(-1, { duration: 400 })), -1, true);
  }, [alive, wiggle]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${wiggle.value * 8}deg` }, { scale: 1 + Math.abs(wiggle.value) * 0.06 }] }));
  return <Animated.Text style={[{ fontSize: 26, opacity: alive ? 1 : 0.35 }, style]}>🔥</Animated.Text>;
}

/** Pops in with a spring; used for badges and quiz feedback. */
export function Pop({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const s = useSharedValue(0.4);
  useEffect(() => {
    s.value = withDelay(delay, withSpring(1, { damping: 9, stiffness: 160 }));
  }, [delay, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: Math.min(1, s.value * 1.4) }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** LDL over time as a soft line with dots. */
export function Sparkline({ values, color, width = 280, height = 70 }: { values: number[]; color: string; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (width - 16) + 8, height - 8 - ((v - min) / span) * (height - 16)] as const);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={color} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 5 : 3.5} fill={color} />
      ))}
    </Svg>
  );
}
