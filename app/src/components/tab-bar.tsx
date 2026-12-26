import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts, usePalette } from '@/constants/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const ICONS: Record<string, [IconName, IconName]> = {
  index: ['heart-outline', 'heart'],
  coach: ['chatbubble-ellipses-outline', 'chatbubble-ellipses'],
  diario: ['book-outline', 'book'],
  scopri: ['sparkles-outline', 'sparkles'],
  spesa: ['basket-outline', 'basket'],
};

function TabItem({ label, name, focused, onPress }: { label: string; name: string; focused: boolean; onPress: () => void }) {
  const p = usePalette();
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = focused ? withSequence(withSpring(-6, { damping: 6 }), withSpring(-2, { damping: 10 })) : withSpring(0);
  }, [focused, lift]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  const [outline, filled] = ICONS[name] ?? ['ellipse-outline', 'ellipse'];
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      style={styles.item}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}>
      <Animated.View style={[styles.iconWrap, focused && { backgroundColor: p.coralSoft }, style]}>
        <Ionicons name={focused ? filled : outline} size={22} color={focused ? p.coral : p.inkSoft} />
      </Animated.View>
      <Text style={{ fontFamily: focused ? Fonts.heavy : Fonts.bold, fontSize: 11, color: focused ? p.coral : p.inkSoft }}>{label}</Text>
    </Pressable>
  );
}

/** A floating, rounded tab bar with a bouncing active icon. */
export function TabBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  // While typing, the keyboard takes the bottom of the screen: the bar steps aside.
  const typing = useKeyboardState((k) => k.isVisible);
  if (typing) return null;
  return (
    <View style={[styles.bar, { backgroundColor: p.card, borderColor: p.line, shadowColor: p.shadow, bottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = (descriptors[route.key]?.options.title ?? route.name) as string;
        return (
          <TabItem
            key={route.key}
            label={label}
            name={route.name}
            focused={focused}
            onPress={() => {
              if (!focused) navigateToTab(route.key);
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', borderRadius: 30, paddingVertical: 8, paddingHorizontal: 6, borderWidth: StyleSheet.hairlineWidth, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 1, shadowRadius: 20, elevation: 10 },
  item: { flex: 1, alignItems: 'center', gap: 2 },
  iconWrap: { width: 44, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
