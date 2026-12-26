import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { HeartBuddy, Pop } from '@/components/fun';
import { Body, Button, Card, Screen, Title } from '@/components/ui';
import { Fonts, radius, usePalette } from '@/constants/theme';
import { authConfigured, completeFromLink, isAuthRedirect, sendEmailLink, signInWith } from '@/lib/supabase';
import { t } from '@/lib/i18n';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// After a successful sign-in the root layout sees the new session and opens the app.
export default function Login() {
  const p = usePalette();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState<'google' | 'apple' | 'send' | 'link' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = { backgroundColor: p.cardSoft, borderRadius: radius.m, padding: 14, fontFamily: Fonts.body, fontSize: 16, color: p.ink };

  async function run(kind: NonNullable<typeof busy>, job: () => Promise<unknown>) {
    setBusy(kind);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  // The email link opens the app with the session (or an error) in the address, cold start or not.
  useEffect(() => {
    if (Platform.OS === 'web') return; // the web client reads the address itself
    const handle = (url: string | null) => {
      if (url && isAuthRedirect(url)) void run('link', () => completeFromLink(url));
    };
    void Linking.getInitialURL().then(handle);
    const sub = Linking.addEventListener('url', (event) => handle(event.url));
    return () => sub.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (address = email.trim().toLowerCase()) => {
    if (!EMAIL.test(address)) return setError(t.login.badEmail);
    void run('send', async () => {
      await sendEmailLink(address);
      setSentTo(address);
    });
  };

  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: 30, gap: 8 }}>
        <Pop>
          <HeartBuddy size={130} />
        </Pop>
        <Title style={{ textAlign: 'center' }}>LipidPal</Title>
        <Body muted style={{ textAlign: 'center' }}>
          {t.login.tagline}
        </Body>
      </View>

      {!authConfigured ? (
        <Card>
          <Body>{t.login.notConfigured}</Body>
        </Card>
      ) : (
        <Card>
          <Button
            label={t.login.google}
            color={p.ink}
            busy={busy === 'google'}
            icon={<Ionicons name="logo-google" size={18} color={p.bg} />}
            onPress={() => void run('google', () => signInWith('google'))}
          />
          <Button
            label={t.login.apple}
            color={p.ink}
            busy={busy === 'apple'}
            icon={<Ionicons name="logo-apple" size={20} color={p.bg} />}
            onPress={() => void run('apple', () => signInWith('apple'))}
          />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: p.cardSoft }} />
            <Text style={{ fontFamily: Fonts.bold, color: p.inkSoft }}>{t.login.orEmail}</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: p.cardSoft }} />
          </View>

          {busy === 'link' ? (
            <Body style={{ textAlign: 'center' }}>{t.login.signingIn}</Body>
          ) : sentTo === null ? (
            <>
              <TextInput
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={() => send()}
                placeholder={t.login.emailPlaceholder}
                placeholderTextColor={p.inkSoft}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                returnKeyType="send"
                style={input}
              />
              <Button label={t.login.sendLink} busy={busy === 'send'} onPress={() => send()} />
              <Body muted style={{ fontSize: 13 }}>
                {t.login.linkHint}
              </Body>
            </>
          ) : (
            <>
              <Text style={{ fontSize: 40, textAlign: 'center' }}>📬</Text>
              <Body>
                {t.login.sentTo} <Text style={{ fontFamily: Fonts.bold }}>{sentTo}</Text>. {t.login.openLink}
              </Body>
              <Button label={t.login.resend} variant="soft" busy={busy === 'send'} onPress={() => send(sentTo)} />
              <Button label={t.login.otherEmail} variant="soft" onPress={() => (setSentTo(null), setError(null))} />
            </>
          )}

          {error && <Body style={{ color: p.coral }}>{error}</Body>}
        </Card>
      )}

      <Body muted style={{ textAlign: 'center', fontSize: 12 }}>
        {t.login.disclaimer}
      </Body>
    </Screen>
  );
}
