import { Tabs } from 'expo-router';
import { TabBar } from '@/components/tab-bar';
import { t } from '@/lib/i18n';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: 'shift' }}>
      <Tabs.Screen name="index" options={{ title: t.tabs.today }} />
      <Tabs.Screen name="coach" options={{ title: t.tabs.coach }} />
      <Tabs.Screen name="diario" options={{ title: t.tabs.diary }} />
      <Tabs.Screen name="scopri" options={{ title: t.tabs.discover }} />
      <Tabs.Screen name="spesa" options={{ title: t.tabs.shopping }} />
    </Tabs>
  );
}
