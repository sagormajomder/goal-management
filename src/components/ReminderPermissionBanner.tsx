import React, { useMemo } from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppTheme } from './Theme';
import { useTheme } from '../context/ThemeContext';
import { getContrastTextColor } from '../utils/categoryAppearance';

interface ReminderPermissionBannerProps {
  missingNotification: boolean;
  missingExactAlarm: boolean;
  canAskNotificationAgain?: boolean;
  requestingNotification?: boolean;
  onAllowNotification: () => void;
  onAllowExactAlarm: () => void;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Reusable warning banner shown at the top of reminder-dependent features
 * when notification or exact-alarm permissions are not yet granted.
 */
export const ReminderPermissionBanner: React.FC<
  ReminderPermissionBannerProps
> = ({
  missingNotification,
  missingExactAlarm,
  canAskNotificationAgain = true,
  requestingNotification = false,
  onAllowNotification,
  onAllowExactAlarm,
  compact = false,
  style,
}) => {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);

  if (Platform.OS === 'web' || (!missingNotification && !missingExactAlarm)) {
    return null;
  }

  const buttonTextColor = getContrastTextColor(theme.colors.warning);

  return (
    <View style={[styles.container, style]}>
      {missingNotification && (
        <View
          style={[
            styles.row,
            missingExactAlarm && styles.rowDivider,
          ]}
        >
          <View style={styles.left}>
            <View style={styles.iconWrap}>
              <Ionicons
                name="notifications-off-outline"
                size={compact ? 16 : 18}
                color={theme.colors.warning}
              />
            </View>
            <View style={styles.textWrap}>
              <Text style={styles.title}>Notifications Disabled</Text>
              <Text style={styles.subtitle}>
                Allow notifications so scheduled reminders can alert you.
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onAllowNotification}
            disabled={requestingNotification}
            style={({ pressed }) => [
              styles.actionBtn,
              requestingNotification && styles.actionBtnDisabled,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.actionBtnText, { color: buttonTextColor }]} numberOfLines={1}>
              {canAskNotificationAgain ? 'Allow' : 'Settings'}
            </Text>
          </Pressable>
        </View>
      )}

      {missingExactAlarm && (
        <View style={styles.row}>
          <View style={styles.left}>
            <View style={styles.iconWrap}>
              <Ionicons
                name="alarm-outline"
                size={compact ? 16 : 18}
                color={theme.colors.warning}
              />
            </View>
            <View style={styles.textWrap}>
              <Text style={styles.title}>Exact Reminder Timing Off</Text>
              <Text style={styles.subtitle}>
                Allow Alarms & reminders so Android delivers on time.
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onAllowExactAlarm}
            style={({ pressed }) => [
              styles.actionBtn,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.actionBtnText, { color: buttonTextColor }]} numberOfLines={1}>
              Allow
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};

const createStyles = (theme: AppTheme, compact: boolean) =>
  StyleSheet.create({
    container: {
      width: '100%',
      backgroundColor: `${theme.colors.warning}15`,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: `${theme.colors.warning}4D`,
      paddingHorizontal: compact ? 10 : 12,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: compact ? 10 : 12,
      gap: 10,
    },
    rowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: `${theme.colors.warning}30`,
    },
    left: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iconWrap: {
      width: compact ? 30 : 34,
      height: compact ? 30 : 34,
      flexShrink: 0,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.warning}20`,
      borderWidth: 1,
      borderColor: `${theme.colors.warning}45`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textWrap: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      fontSize: compact ? 12 : theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    subtitle: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      lineHeight: 15,
      marginTop: 2,
    },
    actionBtn: {
      flexShrink: 0,
      paddingHorizontal: compact ? 11 : 12,
      paddingVertical: compact ? 7 : 8,
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.warning,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionBtnDisabled: {
      opacity: 0.65,
    },
    actionBtnText: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.bold,
    },
  });
