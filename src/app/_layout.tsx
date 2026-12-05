import { useEffect, useRef } from 'react';
import { Platform, StatusBar } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { GoalProvider, useGoals } from '../context/GoalContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { configureNotificationHandler } from '../utils/reminderNotifications';

configureNotificationHandler();

// Keep the splash screen visible while we load goals from AsyncStorage
SplashScreen.preventAutoHideAsync().catch(() => {
  /* Prevent crash on hot reloading */
});

function RootLayoutContent() {
  const { loading } = useGoals();
  const { isDark, theme } = useTheme();
  const router = useRouter();
  const lastHandledIdRef = useRef<string | null>(null);
  const lastResponse = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!loading) {
      SplashScreen.hideAsync().catch(() => {
        /* Ignore */
      });
    }
  }, [loading]);

  // Navigate to goal details when user taps a reminder notification (foreground/background)
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const identifier = response.notification.request.identifier;
        const goalId = response.notification.request.content.data?.goalId;
        if (
          typeof goalId === 'string' &&
          goalId.length > 0 &&
          lastHandledIdRef.current !== identifier
        ) {
          lastHandledIdRef.current = identifier;
          router.push(`/goal/${goalId}` as any);
        }
      },
    );

    return () => subscription.remove();
  }, [router]);

  // Handle cold-start notification tap once goals finish loading
  useEffect(() => {
    if (Platform.OS === 'web' || loading || !lastResponse) return;

    const identifier = lastResponse.notification.request.identifier;
    const goalId = lastResponse.notification.request.content.data?.goalId;
    if (
      typeof goalId === 'string' &&
      goalId.length > 0 &&
      lastHandledIdRef.current !== identifier
    ) {
      lastHandledIdRef.current = identifier;
      router.push(`/goal/${goalId}` as any);
    }
  }, [lastResponse, loading, router]);

  return (
    <>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
      />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <GoalProvider>
        <NotificationProvider>
          <RootLayoutContent />
        </NotificationProvider>
      </GoalProvider>
    </ThemeProvider>
  );
}
