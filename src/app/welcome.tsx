import React from 'react';
import { useRouter } from 'expo-router';
import { WelcomeOnboarding } from '../components/WelcomeOnboarding';
import { setWelcomeCompletedAsync } from '../utils/onboardingStorage';

export default function WelcomeGuideScreen() {
  const router = useRouter();

  const handleFinish = async () => {
    await setWelcomeCompletedAsync(true);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/' as any);
    }
  };

  return <WelcomeOnboarding mode="guide" onFinish={handleFinish} />;
}
