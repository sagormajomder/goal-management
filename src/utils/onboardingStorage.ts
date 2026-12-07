import AsyncStorage from '@react-native-async-storage/async-storage';

export const WELCOME_COMPLETED_STORAGE_KEY = '@welcome_completed_v1';
export const APP_ACCESS_MODE_STORAGE_KEY = '@app_access_mode_v1';

export type AppAccessMode = 'guest' | 'google';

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

/**
 * Reads the user's chosen access mode ('google' or offline 'guest').
 */
export async function getAppAccessModeAsync(): Promise<AppAccessMode | null> {
  try {
    const value = await AsyncStorage.getItem(APP_ACCESS_MODE_STORAGE_KEY);
    if (value === 'google' || value === 'guest') {
      return value;
    }
    return null;
  } catch (error) {
    console.warn('Failed to read app access mode:', error);
    return null;
  }
}

/**
 * Persists the user's chosen access mode ('google' or offline 'guest').
 */
export async function setAppAccessModeAsync(
  mode: AppAccessMode,
): Promise<void> {
  try {
    await AsyncStorage.setItem(APP_ACCESS_MODE_STORAGE_KEY, mode);
  } catch (error) {
    console.warn('Failed to save app access mode:', error);
  }
}
