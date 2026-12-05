import { useEffect, useRef, useState } from 'react';
import { Platform, StatusBar } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { WelcomeOnboarding } from '../components/WelcomeOnboarding';
import { GoalProvider, useGoals } from '../context/GoalContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import {
  getWelcomeCompletedAsync,
  setWelcomeCompletedAsync,
} from '../utils/onboardingStorage';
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
  const [welcomeState, setWelcomeState] = useState<
    'loading' | 'pending' | 'completed'
  >('loading');

  useEffect(() => {
    let mounted = true;
    getWelcomeCompletedAsync().then((done) => {
      if (mounted) {
        setWelcomeState(done ? 'completed' : 'pending');
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const isAppReady = !loading && welcomeState !== 'loading';

  useEffect(() => {
    if (isAppReady) {
      SplashScreen.hideAsync().catch(() => {
        /* Ignore */
      });
    }
  }, [isAppReady]);

  // Navigate to goal details when user taps a reminder notification (foreground/background)
  useEffect(() => {
    if (Platform.OS === 'web' || welcomeState !== 'completed') return;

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
  }, [router, welcomeState]);

  // Handle cold-start notification tap once goals finish loading
  useEffect(() => {
    if (
      Platform.OS === 'web' ||
      !isAppReady ||
      welcomeState !== 'completed' ||
      !lastResponse
    ) {
      return;
    }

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
  }, [isAppReady, lastResponse, router, welcomeState]);

  if (!isAppReady) {
    return null;
  }

  if (welcomeState === 'pending') {
    return (
      <>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <WelcomeOnboarding
          mode="onboarding"
          onFinish={async () => {
            await setWelcomeCompletedAsync(true);
            setWelcomeState('completed');
          }}
        />
      </>
    );
  }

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
