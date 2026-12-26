import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, ScrollView, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller';
import Animated, { FadeInUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeartBuddy } from '@/components/fun';
import { Body, Bouncy, confirm, ErrorBox, Title } from '@/components/ui';
import { Fonts, radius, usePalette } from '@/constants/theme';
import { api, type ChatMessage } from '@/lib/api';
import { useLoad } from '@/lib/use-load';
import { t } from '@/lib/i18n';

type Bubble = ChatMessage & { key: string; image?: string };

const SUGGESTIONS = t.coach.suggestions;

function Dot({ delay }: { delay: number }) {
  const p = usePalette();
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(delay, withRepeat(withSequence(withTiming(-5, { duration: 250 }), withTiming(0, { duration: 250 })), -1));
  }, [delay, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.coral }, style]} />;
}

export default function Coach() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ camera?: string }>();
  const { data, error, reload } = useLoad(api.messages);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Bubble>>(null);
  // With the keyboard open the tab bar is hidden, so the input sits right on the keyboard.
  const typing = useKeyboardState((k) => k.isVisible);

  async function restart() {
    if (busy || !(await confirm(t.coach.restartTitle, t.coach.restartText, t.coach.restartYes))) return;
    try {
      await api.clearMessages();
      setBubbles([]);
      void reload();
    } catch (e) {
      setBubbles((b) => [{ role: 'assistant', text: `😕 ${(e as Error).message}`, key: `e${Date.now()}` }, ...b]);
    }
  }

  useEffect(() => {
    if (data && !busy) setBubbles(data.messages.map((m, i) => ({ ...m, key: `h${i}` })).reverse());
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(message: string, image?: { base64: string; mediaType: string; uri: string }) {
    if (busy || (!message.trim() && !image)) return;
    setBusy(true);
    setText('');
    setBubbles((b) => [{ role: 'user', text: message.trim() || '📸', image: image?.uri, key: `u${Date.now()}` }, ...b]);
    try {
      const { reply } = await api.chat(message.trim(), image && { base64: image.base64, mediaType: image.mediaType });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setBubbles((b) => [{ role: 'assistant', text: reply, key: `a${Date.now()}` }, ...b]);
    } catch (e) {
      setBubbles((b) => [{ role: 'assistant', text: `😕 ${(e as Error).message}`, key: `e${Date.now()}` }, ...b]);
    } finally {
      setBusy(false);
    }
  }

  async function pick(source: 'camera' | 'library') {
    const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], base64: true, quality: 0.5 };
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset?.base64) await send(text, { base64: asset.base64, mediaType: asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg', uri: asset.uri });
  }

  // Opened from the meal-photo shortcut on the home screen.
  useEffect(() => {
    if (params.camera === '1') {
      router.setParams({ camera: undefined });
      void pick('camera');
    }
  }, [params.camera]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <HeartBuddy size={44} />
        <View style={{ flex: 1 }}>
          <Title style={{ fontSize: 26 }}>{t.coach.title}</Title>
          <Body muted style={{ fontSize: 13 }}>
            {t.coach.subtitle}
          </Body>
        </View>
        {bubbles.length > 0 && (
          <Bouncy onPress={() => void restart()} disabled={busy} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: p.cardSoft }}>
            <Ionicons name="refresh" size={16} color={p.inkSoft} />
            <Text style={{ fontFamily: Fonts.bold, fontSize: 13, color: p.inkSoft }}>{t.coach.restart}</Text>
          </Bouncy>
        )}
      </View>
      {error && !data && (
        <View style={{ padding: 18 }}>
          <ErrorBox message={error} onRetry={() => void reload()} />
        </View>
      )}
      {data && bubbles.length === 0 ? (
        // Kept outside the list: an inverted list flips its empty view, and each platform flips it differently.
        // Scrolls so that on a small screen with the keyboard open the prompts never ride over the title.
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', padding: 18, gap: 10 }} keyboardShouldPersistTaps="handled">
          <Body muted>{t.coach.tryWriting}</Body>
          {SUGGESTIONS.map((s) => (
            <Bouncy key={s} onPress={() => void send(s)} style={{ backgroundColor: p.card, borderRadius: radius.l, padding: 14 }}>
              <Body>{s}</Body>
            </Bouncy>
          ))}
        </ScrollView>
      ) : (
        <FlatList
          ref={list}
          inverted
          data={bubbles}
          keyExtractor={(b) => b.key}
          contentContainerStyle={{ padding: 18, gap: 10 }}
          ListHeaderComponent={
            busy ? (
              <View style={{ flexDirection: 'row', gap: 6, padding: 14, alignSelf: 'flex-start', backgroundColor: p.card, borderRadius: radius.l }}>
                <Dot delay={0} />
                <Dot delay={120} />
                <Dot delay={240} />
              </View>
            ) : undefined
          }
          renderItem={({ item }) => {
            const mine = item.role === 'user';
            return (
              <Animated.View
                entering={FadeInUp.springify().damping(15)}
                style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%', backgroundColor: mine ? p.coral : p.card, borderRadius: radius.l, borderBottomRightRadius: mine ? 6 : radius.l, borderBottomLeftRadius: mine ? radius.l : 6, padding: 14, gap: 8 }}>
                {item.image && <Image source={{ uri: item.image }} style={{ width: 200, height: 150, borderRadius: radius.m }} contentFit="cover" />}
                <Text selectable style={{ fontFamily: Fonts.body, fontSize: 15, lineHeight: 22, color: mine ? p.onAccent : p.ink }}>
                  {item.text}
                </Text>
              </Animated.View>
            );
          }}
        />
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: typing ? 8 : Math.max(insets.bottom, 10) + 84 }}>
        <Bouncy onPress={() => void pick('camera')} disabled={busy} style={{ padding: 10, borderRadius: 22, backgroundColor: p.skySoft }}>
          <Ionicons name="camera" size={22} color={p.sky} />
        </Bouncy>
        <Bouncy onPress={() => void pick('library')} disabled={busy} style={{ padding: 10, borderRadius: 22, backgroundColor: p.lilacSoft }}>
          <Ionicons name="images" size={22} color={p.lilac} />
        </Bouncy>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t.coach.placeholder}
          placeholderTextColor={p.inkSoft}
          multiline
          style={{ flex: 1, maxHeight: 120, backgroundColor: p.card, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontFamily: Fonts.body, fontSize: 15, color: p.ink, borderWidth: 1, borderColor: p.line }}
        />
        <Bouncy onPress={() => void send(text)} disabled={busy || !text.trim()} style={{ padding: 11, borderRadius: 22, backgroundColor: p.coral }}>
          <Ionicons name="arrow-up" size={22} color={p.onAccent} />
        </Bouncy>
      </View>
    </KeyboardAvoidingView>
  );
}
