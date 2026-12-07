import { useEffect, useRef, useState } from 'react';
import { Platform, StatusBar } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { CloudSyncConflictModal } from '../components/CloudSyncConflictModal';
import { WelcomeOnboarding } from '../components/WelcomeOnboarding';
import { CloudSyncProvider, useCloudSync } from '../context/CloudSyncContext';
import { GoalProvider, useGoals } from '../context/GoalContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { WELCOME_SLIDES } from '../data/welcomeSlides';
import {
  AppAccessMode,
  getAppAccessModeAsync,
  getWelcomeCompletedAsync,
  setAppAccessModeAsync,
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
  const {
    user: cloudUser,
    sessionChecked,
    pendingConflict,
    busy: cloudSyncBusy,
    resolvePendingConflict,
    dismissPendingConflict,
  } = useCloudSync();
  const router = useRouter();
  const lastHandledIdRef = useRef<string | null>(null);
  const lastResponse = Notifications.useLastNotificationResponse();
  const [storedOnboarding, setStoredOnboarding] = useState<{
    loaded: boolean;
    welcomeDone: boolean;
    accessMode: AppAccessMode | null;
  }>({
    loaded: false,
    welcomeDone: false,
    accessMode: null,
  });
  const [completedInSession, setCompletedInSession] = useState(false);

  useEffect(() => {
    let mounted = true;
    Promise.all([getWelcomeCompletedAsync(), getAppAccessModeAsync()]).then(
      ([welcomeDone, accessMode]) => {
        if (mounted) {
          setStoredOnboarding({ loaded: true, welcomeDone, accessMode });
        }
      },
    );
    return () => {
      mounted = false;
    };
  }, []);

  const isAppReady = !loading && storedOnboarding.loaded && sessionChecked;

  const needsAccessChoiceOnly =
    storedOnboarding.welcomeDone &&
    storedOnboarding.accessMode === null &&
    !cloudUser;

  const welcomeState: 'loading' | 'pending' | 'completed' = !isAppReady
    ? 'loading'
    : completedInSession ||
        (storedOnboarding.welcomeDone &&
          (storedOnboarding.accessMode !== null || Boolean(cloudUser)))
      ? 'completed'
      : 'pending';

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
          initialSlideIndex={
            needsAccessChoiceOnly ? WELCOME_SLIDES.length - 1 : 0
          }
          onFinish={async (chosenMode) => {
            const resolvedMode: AppAccessMode =
              chosenMode ?? (cloudUser ? 'google' : 'guest');
            await Promise.all([
              setAppAccessModeAsync(resolvedMode),
              setWelcomeCompletedAsync(true),
            ]);
            setStoredOnboarding({
              loaded: true,
              welcomeDone: true,
              accessMode: resolvedMode,
            });
            setCompletedInSession(true);
          }}
        />
        <CloudSyncConflictModal
          conflict={pendingConflict}
          busy={cloudSyncBusy}
          onResolve={resolvePendingConflict}
          onCancel={dismissPendingConflict}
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
      <CloudSyncConflictModal
        conflict={pendingConflict}
        busy={cloudSyncBusy}
        onResolve={resolvePendingConflict}
        onCancel={dismissPendingConflict}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <GoalProvider>
        <NotificationProvider>
          <CloudSyncProvider>
            <RootLayoutContent />
          </CloudSyncProvider>
        </NotificationProvider>
      </GoalProvider>
    </ThemeProvider>
  );
}
