import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Body, Button, Card, confirm, H2, Screen, Title } from '@/components/ui';
import { usePalette } from '@/constants/theme';
import { api, type Me } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { signOut } from '@/lib/supabase';
import { t } from '@/lib/i18n';

export default function Settings() {
  const p = usePalette();
  const [me, setMe] = useState<Me | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.me().then(setMe, () => setMe(null));
  }, []);

  async function leave() {
    await signOut();
    router.replace('/login');
  }

  async function deleteAccount() {
    const ok = await confirm(t.settings.confirmTitle, t.settings.confirmText, t.settings.confirmYes);
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount();
      await leave();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>{t.settings.title}</Title>
      <Card>
        <H2>{t.settings.reminders}</H2>
        <Body muted>{t.settings.remindersText}</Body>
        <Button
          label={t.settings.sync}
          variant="soft"
          color={p.sky}
          onPress={async () => {
            try {
              const h = await api.home();
              const ok = await syncReminders(h.checkins);
              setInfo(ok ? (h.checkins.length ? t.settings.remindersAt(h.checkins) : t.settings.noTimes) : t.settings.denied);
            } catch (e) {
              setInfo((e as Error).message);
            }
          }}
        />
        {info && <Body>{info}</Body>}
      </Card>

      <Card>
        <H2>{t.settings.account}</H2>
        {me && <Body>{me.email ?? t.settings.personal}</Body>}
        {me && <Body muted>{t.settings.usage(me.cost.month.toFixed(2), me.cost.limit)}</Body>}
        <Button label={t.settings.signOut} variant="soft" onPress={() => void leave()} />
      </Card>

      <Card>
        <H2>{t.settings.deleteTitle}</H2>
        <Body muted>{t.settings.deleteText}</Body>
        <Button label={t.settings.deleteButton} variant="soft" color={p.coral} busy={busy} onPress={() => void deleteAccount()} />
        {error && <Body style={{ color: p.coral }}>{error}</Body>}
      </Card>
    </Screen>
  );
}
