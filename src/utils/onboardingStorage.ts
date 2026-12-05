import AsyncStorage from '@react-native-async-storage/async-storage';

export const WELCOME_COMPLETED_STORAGE_KEY = '@welcome_completed_v1';

/**
 * Checks whether the user has already completed or dismissed the first-launch welcome flow.
 */
export async function getWelcomeCompletedAsync(): Promise<boolean> {
  try {
    const value = await AsyncStorage.getItem(WELCOME_COMPLETED_STORAGE_KEY);
    return value === 'true';
  } catch (error) {
    console.warn('Failed to read welcome onboarding status:', error);
    return false;
  }
}

/**
 * Persists completion of the first-launch welcome flow.
 */
export async function setWelcomeCompletedAsync(
  completed: boolean = true,
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      WELCOME_COMPLETED_STORAGE_KEY,
      completed ? 'true' : 'false',
    );
  } catch (error) {
    console.warn('Failed to save welcome onboarding status:', error);
  }
}
