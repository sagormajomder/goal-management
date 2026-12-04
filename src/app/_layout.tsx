import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GoalProvider, useGoals } from '../context/GoalContext';
import { NotificationProvider } from '../context/NotificationContext';

// Keep the splash screen visible while we load goals from AsyncStorage
SplashScreen.preventAutoHideAsync().catch(() => {
  /* Prevent crash on hot reloading */
});

function RootLayoutContent() {
  const { loading } = useGoals();

  useEffect(() => {
    if (!loading) {
      SplashScreen.hideAsync().catch(() => {
        /* Ignore */
      });
    }
  }, [loading]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}

export default function RootLayout() {
  return (
    <GoalProvider>
      <NotificationProvider>
        <RootLayoutContent />
      </NotificationProvider>
    </GoalProvider>
  );
}
