import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { View } from 'react-native';
import { Body, Bouncy, Button, Card, Empty, ErrorBox, H2, Loading, Screen, Title } from '@/components/ui';
import { Fonts, usePalette } from '@/constants/theme';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/use-load';
import { localeTag, t } from '@/lib/i18n';

export default function PlanScreen() {
  const p = usePalette();
  const home = useLoad(api.home);
  const proposals = useLoad(api.proposals);
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function decide(id: number, approve: boolean) {
    setBusy(id);
    try {
      setMessage((await api.decide(id, approve)).message);
      await Promise.all([home.reload(), proposals.reload()]);
    } catch (e) {
      setMessage(`😕 ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Title>{t.plan.title}</Title>
      {message && (
        <Card tint={p.mintSoft}>
          <Body>{message}</Body>
        </Card>
      )}
      {(proposals.data?.proposals ?? []).map((pr) => (
        <Card key={pr.id} tint={p.lilacSoft}>
          <H2>{t.plan.proposal(pr.id)}</H2>
          <Body style={{ fontFamily: Fonts.bold }}>{pr.summary}</Body>
          <Body muted>{pr.rationale}</Body>
          {pr.sources.map((s) => (
            <Bouncy key={s} onPress={() => void WebBrowser.openBrowserAsync(s)}>
              <Body style={{ color: p.sky }} numberOfLines={1}>
                🔗 {s}
              </Body>
            </Bouncy>
          ))}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button label={t.plan.approve} color={p.mint} busy={busy === pr.id} onPress={() => void decide(pr.id, true)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t.plan.reject} variant="soft" color={p.coral} onPress={() => void decide(pr.id, false)} />
            </View>
          </View>
        </Card>
      ))}
      {home.error && !home.data ? (
        <ErrorBox message={home.error} onRetry={() => void home.reload()} />
      ) : !home.data ? (
        <Loading />
      ) : home.data.plan ? (
        <Card>
          <H2>{home.data.plan.title}</H2>
          <Body muted style={{ fontSize: 12 }}>
            {t.plan.updated(new Date(`${home.data.plan.created_at.replace(' ', 'T')}Z`).toLocaleDateString(localeTag, { day: 'numeric', month: 'long', year: 'numeric' }))}
          </Body>
          <Body selectable>{home.data.plan.content}</Body>
        </Card>
      ) : (
        <Empty emoji="🗺️" title={t.plan.emptyTitle} text={t.plan.emptyText} />
      )}
    </Screen>
  );
}
