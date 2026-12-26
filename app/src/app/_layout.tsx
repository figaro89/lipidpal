import { Fraunces_600SemiBold, Fraunces_600SemiBold_Italic } from '@expo-google-fonts/fraunces';
import { Nunito_500Medium, Nunito_700Bold, Nunito_800ExtraBold, useFonts } from '@expo-google-fonts/nunito';
import * as Notifications from 'expo-notifications';
import { router, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { usePalette } from '@/constants/theme';
import { useSession } from '@/lib/supabase';
import '@/lib/reminders';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const p = usePalette();
  const scheme = useColorScheme();
  const [fontsLoaded] = useFonts({ Fraunces_600SemiBold, Fraunces_600SemiBold_Italic, Nunito_500Medium, Nunito_700Bold, Nunito_800ExtraBold });
  const session = useSession();
  const segments = useSegments();
  const onLogin = segments[0] === 'login';
  const signedIn = Boolean(session);

  // Signed out: the sign-in screen. Signed in on the sign-in screen: into the app.
  useEffect(() => {
    if (!fontsLoaded || session === undefined) return;
    void SplashScreen.hideAsync();
    if (!signedIn && !onLogin) router.replace('/login');
    if (signedIn && onLogin) router.replace('/');
  }, [fontsLoaded, session, signedIn, onLogin]);

  // Tapping a check-in reminder opens the coach.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const url = response.notification.request.content.data?.url;
      if (typeof url === 'string') router.push(url as '/coach');
    });
    return () => sub.remove();
  }, []);

  if (!fontsLoaded || session === undefined) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: p.bg }}>
      <KeyboardProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg }, animation: 'fade_from_bottom' }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="login" options={{ gestureEnabled: false }} />
          <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
          <Stack.Screen name="plan" options={{ presentation: 'modal' }} />
        </Stack>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
