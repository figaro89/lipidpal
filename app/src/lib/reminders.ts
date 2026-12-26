import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { t } from './i18n';

// Meal check-ins as local notifications at the times saved on the server (set by the coach with set_checkins).
const CHANNEL = 'checkins';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

function question(time: string) {
  const hour = Number(time.slice(0, 2));
  if (hour < 11) return t.reminders.breakfast;
  if (hour < 16) return t.reminders.lunch;
  if (hour < 19) return t.reminders.snack;
  return t.reminders.dinner;
}

export async function syncReminders(times: string[]): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  const status = current.status === 'granted' ? current.status : (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return false;
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: t.reminders.channel, importance: Notifications.AndroidImportance.DEFAULT }); // eslint-disable-line import/namespace
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const time of times) {
    const [hour, minute] = time.split(':').map(Number);
    await Notifications.scheduleNotificationAsync({
      content: { title: 'LipidPal', body: question(time), data: { url: '/coach' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: hour!, minute: minute!, channelId: CHANNEL },
    });
  }
  return true;
}
