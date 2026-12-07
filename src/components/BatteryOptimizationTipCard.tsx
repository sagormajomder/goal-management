import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import type { BatteryOptimizationStatus } from '../utils/reminderNotifications';
import { AppTheme } from './Theme';

const BATTERY_TIP_DISMISSED_KEY = '@battery_tip_dismissed_v1';

interface BatteryOptimizationTipCardProps {
  batteryStatus: BatteryOptimizationStatus | null;
  onOpenBatterySettings: () => void;
}

export const BatteryOptimizationTipCard: React.FC<
  BatteryOptimizationTipCardProps
> = ({ batteryStatus, onOpenBatterySettings }) => {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [dismissed, setDismissed] = useState(false);
  const [loadedDismiss, setLoadedDismiss] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(BATTERY_TIP_DISMISSED_KEY)
      .then((val) => {
        if (mounted) {
          setDismissed(val === 'true');
          setLoadedDismiss(true);
        }
      })
      .catch(() => {
        if (mounted) setLoadedDismiss(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (Platform.OS !== 'android' || !loadedDismiss) {
    return null;
  }

  const isUnrestricted = Boolean(batteryStatus?.unrestricted);
  const statusKnown = Boolean(batteryStatus?.nativeModuleAvailable);

  const handleDismiss = () => {
    setDismissed(true);
    AsyncStorage.setItem(BATTERY_TIP_DISMISSED_KEY, 'true').catch(() => {});
  };

  const handleRestore = () => {
    setDismissed(false);
    AsyncStorage.removeItem(BATTERY_TIP_DISMISSED_KEY).catch(() => {});
  };

  if (isUnrestricted) {
    return (
      <View style={[styles.card, styles.cardSuccess]}>
        <View style={styles.rowTop}>
          <View style={[styles.iconWrap, styles.iconWrapSuccess]}>
            <Ionicons
              name="battery-charging-outline"
              size={18}
              color={theme.colors.successGlow}
            />
          </View>
          <View style={styles.textCol}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>Unrestricted Battery Active</Text>
              <View style={styles.badgeSuccess}>
                <Text style={styles.badgeSuccessText}>Optimal</Text>
              </View>
            </View>
            <Text style={styles.subtitle}>
              Background alarms, reminders, and Google Drive auto-sync can run reliably without OS battery delays.
            </Text>
          </View>
        </View>
      </View>
    );
  }

  if (dismissed) {
    return (
      <Pressable
        onPress={handleRestore}
        style={({ pressed }) => [
          styles.collapsedStrip,
          pressed && { opacity: 0.75 },
        ]}
      >
        <View style={styles.collapsedLeft}>
          <Ionicons
            name="alarm-outline"
            size={15}
            color={theme.colors.secondaryGlow}
          />
          <Text style={styles.collapsedText}>
            Background Alarm Tip ({statusKnown ? 'Optimized' : 'Check Settings'})
          </Text>
        </View>
        <Text style={styles.collapsedAction}>Show tip</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.rowTop}>
        <View style={styles.iconWrap}>
          <Ionicons
            name="alarm-outline"
            size={18}
            color={theme.colors.secondaryGlow}
          />
        </View>
        <View style={styles.textCol}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Background Alarm Tip</Text>
            <View style={styles.badgeInfo}>
              <Text style={styles.badgeInfoText}>Recommended</Text>
            </View>
          </View>
          <Text style={styles.subtitle}>
            To keep background alarms, reminders, and Google Drive auto-sync firing on time—especially on Samsung, Xiaomi, Oppo & Vivo devices—set Battery to{' '}
            <Text style={styles.boldText}>Unrestricted</Text> (avoid Restricted).
          </Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={onOpenBatterySettings}
          style={({ pressed }) => [
            styles.primaryBtn,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Ionicons
            name="settings-outline"
            size={14}
            color={theme.colors.onSecondary}
          />
          <Text style={styles.primaryBtnText}>Battery Settings</Text>
        </Pressable>

        <Pressable
          onPress={handleDismiss}
          style={({ pressed }) => [
            styles.dismissBtn,
            pressed && { opacity: 0.75 },
          ]}
        >
          <Text style={styles.dismissBtnText}>Got it</Text>
        </Pressable>
      </View>
    </View>
  );
};

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: `${theme.colors.secondaryGlow}45`,
      padding: 14,
      marginTop: 12,
      gap: 12,
      ...theme.shadows.subtle,
    },
    cardSuccess: {
      borderColor: `${theme.colors.successGlow}45`,
    },
    rowTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    iconWrap: {
      width: 36,
      height: 36,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.secondary}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.secondaryGlow}40`,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    iconWrapSuccess: {
      backgroundColor: `${theme.colors.successGlow}18`,
      borderColor: `${theme.colors.successGlow}45`,
    },
    textCol: {
      flex: 1,
      gap: 4,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    title: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    badgeInfo: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.secondary}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.secondaryGlow}45`,
    },
    badgeInfoText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.secondaryGlow,
    },
    badgeSuccess: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.successGlow}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.successGlow}45`,
    },
    badgeSuccessText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.successGlow,
    },
    subtitle: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      lineHeight: 17,
    },
    boldText: {
      color: theme.colors.text,
      fontWeight: theme.fonts.weight.bold,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      paddingHorizontal: 12,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.secondary,
    },
    primaryBtnText: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.onSecondary,
    },
    dismissBtn: {
      paddingVertical: 9,
      paddingHorizontal: 14,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    dismissBtnText: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    collapsedStrip: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    collapsedLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    collapsedText: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      fontWeight: theme.fonts.weight.medium,
    },
    collapsedAction: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.secondaryGlow,
      fontWeight: theme.fonts.weight.bold,
    },
  });
