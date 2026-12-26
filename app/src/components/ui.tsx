import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, RefreshControl, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts, radius, usePalette, type Palette } from '@/constants/theme';
import { t } from '@/lib/i18n';

/** A yes/no question that works on phones and in the web preview. */
export function confirm(title: string, message: string, yes: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n\n${message}`) ?? false);
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: t.settings.cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: yes, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export function Screen({ children, refreshing, onRefresh, scroll = true }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void; scroll?: boolean }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const style = { flex: 1, backgroundColor: p.bg };
  const content = { paddingTop: insets.top + 12, paddingHorizontal: 18, paddingBottom: 130, gap: 14 };
  if (!scroll) return <View style={[style, content]}>{children}</View>;
  return (
    // Scrolls the focused field above the keyboard, so you always see what you type.
    <KeyboardAwareScrollView
      bottomOffset={24}
      keyboardShouldPersistTaps="handled"
      style={style}
      contentContainerStyle={content}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={p.coral} colors={[p.coral]} /> : undefined}>
      {children}
    </KeyboardAwareScrollView>
  );
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const p = usePalette();
  return <Text style={[{ fontFamily: Fonts.title, fontSize: 30, color: p.ink, letterSpacing: -0.5 }, style]}>{children}</Text>;
}

export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const p = usePalette();
  return <Text style={[{ fontFamily: Fonts.heavy, fontSize: 17, color: p.ink }, style]}>{children}</Text>;
}

export function Body({ children, muted, style, numberOfLines, selectable }: { children: ReactNode; muted?: boolean; style?: StyleProp<TextStyle>; numberOfLines?: number; selectable?: boolean }) {
  const p = usePalette();
  return (
    <Text numberOfLines={numberOfLines} selectable={selectable} style={[{ fontFamily: Fonts.body, fontSize: 15, lineHeight: 22, color: muted ? p.inkSoft : p.ink }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style, tint, delay = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; tint?: string; delay?: number }) {
  const p = usePalette();
  return (
    <Animated.View
      entering={FadeInDown.delay(delay).springify().damping(16)}
      layout={LinearTransition.springify()}
      style={[styles.card, { backgroundColor: tint ?? p.card, shadowColor: p.shadow, borderColor: p.line }, style]}>
      {children}
    </Animated.View>
  );
}

/** A pressable that squashes like a soft toy and taps the haptics. */
export function Bouncy({ children, onPress, style, disabled, grow }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; disabled?: boolean; grow?: boolean }) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      style={grow ? { flex: 1 } : undefined}
      disabled={disabled}
      onPressIn={() => scale.set(withSpring(0.94, { damping: 12 }))}
      onPressOut={() => scale.set(withSpring(1, { damping: 8 }))}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress?.();
      }}>
      <Animated.View style={[animated, style, disabled && { opacity: 0.5 }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({ label, onPress, color, busy, icon, variant = 'solid' }: { label: string; onPress: () => void; color?: string; busy?: boolean; icon?: ReactNode; variant?: 'solid' | 'soft' }) {
  const p = usePalette();
  const bg = color ?? p.coral;
  return (
    <Bouncy onPress={onPress} disabled={busy} style={[styles.button, { backgroundColor: variant === 'solid' ? bg : p.cardSoft }]}>
      {busy ? <ActivityIndicator color={variant === 'solid' ? p.onAccent : bg} /> : icon}
      <Text style={{ fontFamily: Fonts.heavy, fontSize: 15, color: variant === 'solid' ? p.onAccent : bg }}>{label}</Text>
    </Bouncy>
  );
}

export function Chip({ label, color, soft }: { label: string; color: string; soft: string }) {
  return (
    <View style={{ backgroundColor: soft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill }}>
      <Text style={{ fontFamily: Fonts.bold, fontSize: 12, color }}>{label}</Text>
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const p = usePalette();
  return (
    <View style={[styles.segment, { backgroundColor: p.cardSoft }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} style={{ flex: 1 }} onPress={() => onChange(o.value)}>
            <Animated.View layout={LinearTransition.springify()} style={[styles.segmentItem, active && { backgroundColor: p.coralSoft, shadowColor: p.shadow }]}>
              <Text style={{ fontFamily: Fonts.heavy, fontSize: 14, color: active ? p.coral : p.inkSoft }}>{o.label}</Text>
            </Animated.View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Loading() {
  const p = usePalette();
  return (
    <View style={{ paddingVertical: 60, alignItems: 'center' }}>
      <ActivityIndicator color={p.coral} size="large" />
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const p = usePalette();
  return (
    <Card tint={p.coralSoft}>
      <Body style={{ color: p.coral, fontFamily: Fonts.bold }}>😕 {message}</Body>
      {onRetry && <Button label={t.retry} onPress={onRetry} variant="soft" />}
    </Card>
  );
}

export function Empty({ emoji, title, text }: { emoji: string; title: string; text: string }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
      <Text style={{ fontSize: 44 }}>{emoji}</Text>
      <H2 style={{ marginTop: 6 }}>{title}</H2>
      <Body muted style={{ textAlign: 'center' }}>
        {text}
      </Body>
    </Card>
  );
}

export const shade = (p: Palette, key: 'coral' | 'mint' | 'sun' | 'lilac' | 'sky') => ({ color: p[key], soft: p[`${key}Soft`] });

const styles = StyleSheet.create({
  card: { borderRadius: radius.l, padding: 18, gap: 10, borderWidth: StyleSheet.hairlineWidth, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 1, shadowRadius: 16, elevation: 3 },
  button: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, paddingVertical: 13, paddingHorizontal: 20 },
  segment: { flexDirection: 'row', borderRadius: radius.pill, padding: 4 },
  segmentItem: { alignItems: 'center', paddingVertical: 9, borderRadius: radius.pill, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 6 },
});
