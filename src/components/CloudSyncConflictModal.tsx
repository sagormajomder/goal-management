import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import {
  FirstLoginConflictChoice,
  PendingSyncConflict,
} from '../types/sync';
import { AppTheme } from './Theme';

interface CloudSyncConflictModalProps {
  conflict: PendingSyncConflict | null;
  busy: boolean;
  onResolve: (choice: FirstLoginConflictChoice) => void;
  onCancel: () => void;
}

function formatSyncDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Unknown time';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const CloudSyncConflictModal: React.FC<CloudSyncConflictModalProps> = ({
  conflict,
  busy,
  onResolve,
  onCancel,
}) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [choice, setChoice] = useState<FirstLoginConflictChoice>('merge');

  useEffect(() => {
    if (conflict) {
      setChoice('merge');
    }
  }, [conflict]);

  if (!conflict) return null;

  const isAccountSwitch = conflict.reason === 'account_switched';

  return (
    <Modal
      visible={Boolean(conflict)}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onCancel();
      }}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIconWrap}>
                <Ionicons
                  name="git-merge-outline"
                  size={18}
                  color={theme.colors.primaryGlow}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>
                  {isAccountSwitch
                    ? 'Different Google Account'
                    : 'Cloud Backup Found'}
                </Text>
                <Text style={styles.subtitle} numberOfLines={2}>
                  {isAccountSwitch
                    ? `This device has data from ${conflict.previousAccountEmail ?? 'a previous session'}. Choose how to sync with ${conflict.incomingUser.email}.`
                    : `Existing Google Drive data found for ${conflict.incomingUser.email}. Choose how to combine with your local goals.`}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onCancel}
              disabled={busy}
              hitSlop={8}
              style={styles.closeBtn}
            >
              <Ionicons
                name="close"
                size={20}
                color={theme.colors.textSecondary}
              />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* Side-by-Side Comparison */}
            <View style={styles.compareRow}>
              <View style={styles.compareCard}>
                <View style={styles.compareHeader}>
                  <Ionicons
                    name="phone-portrait-outline"
                    size={14}
                    color={theme.colors.secondaryGlow}
                  />
                  <Text style={styles.compareLabel}>This Device</Text>
                </View>
                <Text style={styles.compareValue}>
                  {conflict.localSummary.goalsCount} goals
                </Text>
                <Text style={styles.compareSub}>
                  {conflict.localSummary.totalCompletions} logs • Best{' '}
                  {conflict.localSummary.longestStreak}d
                </Text>
              </View>

              <View style={styles.compareCard}>
                <View style={styles.compareHeader}>
                  <Ionicons
                    name="cloud-outline"
                    size={14}
                    color={theme.colors.primaryGlow}
                  />
                  <Text style={styles.compareLabel}>Google Drive</Text>
                </View>
                <Text style={styles.compareValue}>
                  {conflict.cloudSummary.goalsCount} goals
                </Text>
                <Text style={styles.compareSub}>
                  {conflict.cloudSummary.totalCompletions} logs • Best{' '}
                  {conflict.cloudSummary.longestStreak}d
                </Text>
                <Text style={styles.compareDate} numberOfLines={1}>
                  {formatSyncDate(conflict.cloudSummary.updatedAt)}
                </Text>
              </View>
            </View>

            {/* Resolution Options */}
            <Text style={styles.sectionLabel}>Choose Sync Action</Text>

            <Pressable
              onPress={() => setChoice('merge')}
              disabled={busy}
              style={[
                styles.optionCard,
                choice === 'merge' && styles.optionCardActive,
              ]}
            >
              <View
                style={[
                  styles.radioOuter,
                  choice === 'merge' && styles.radioOuterActive,
                ]}
              >
                {choice === 'merge' && <View style={styles.radioInner} />}
              </View>
              <View style={styles.optionTextWrap}>
                <View style={styles.optionTitleRow}>
                  <Text style={styles.optionTitle}>Smart Merge</Text>
                  <View style={styles.recBadge}>
                    <Text style={styles.recBadgeText}>Recommended</Text>
                  </View>
                </View>
                <Text style={styles.optionDesc}>
                  Combines goals, custom categories, completion logs, and keeps the highest streak from both without losing data.
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => setChoice('use_cloud')}
              disabled={busy}
              style={[
                styles.optionCard,
                choice === 'use_cloud' && styles.optionCardActive,
              ]}
            >
              <View
                style={[
                  styles.radioOuter,
                  choice === 'use_cloud' && styles.radioOuterActive,
                ]}
              >
                {choice === 'use_cloud' && <View style={styles.radioInner} />}
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={styles.optionTitle}>Use Cloud Data Only</Text>
                <Text style={styles.optionDesc}>
                  Replaces this device’s local goals with the backup stored in Google Drive.
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => setChoice('keep_local')}
              disabled={busy}
              style={[
                styles.optionCard,
                choice === 'keep_local' && styles.optionCardDangerActive,
              ]}
            >
              <View
                style={[
                  styles.radioOuter,
                  choice === 'keep_local' && styles.radioOuterDanger,
                ]}
              >
                {choice === 'keep_local' && (
                  <View style={styles.radioInnerDanger} />
                )}
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={styles.optionTitle}>
                  Keep Local & Overwrite Cloud
                </Text>
                <Text style={styles.optionDesc}>
                  Discards the older cloud backup and uploads this device’s current goals to Google Drive.
                </Text>
              </View>
            </Pressable>

            {/* Footer Buttons */}
            <View style={styles.footerActions}>
              <Pressable
                onPress={onCancel}
                disabled={busy}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => onResolve(choice)}
                disabled={busy}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  choice === 'keep_local' && styles.dangerBtn,
                  busy && { opacity: 0.6 },
                  pressed && { opacity: 0.85 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons
                    name="cloud-done-outline"
                    size={16}
                    color="#ffffff"
                  />
                )}
                <Text style={styles.primaryBtnText}>
                  {busy
                    ? 'Syncing...'
                    : choice === 'merge'
                      ? 'Merge & Sync'
                      : choice === 'use_cloud'
                        ? 'Restore Cloud'
                        : 'Overwrite Cloud'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: theme.colors.overlay,
      justifyContent: 'center',
      padding: 16,
    },
    sheet: {
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.xl,
      borderWidth: 1,
      borderColor: theme.colors.border,
      maxHeight: '88%',
      paddingTop: 18,
      paddingHorizontal: 18,
      ...theme.shadows.subtle,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: 14,
      gap: 10,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      flex: 1,
    },
    headerIconWrap: {
      width: 36,
      height: 36,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.primary}18`,
      borderWidth: 1,
      borderColor: theme.colors.borderGlow,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    title: {
      fontSize: theme.fonts.size.lg,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    subtitle: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      marginTop: 3,
      lineHeight: 17,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollBody: {
      paddingBottom: 6,
    },
    compareRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 16,
    },
    compareCard: {
      flex: 1,
      backgroundColor: theme.colors.surfaceSubtle,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 12,
      gap: 3,
    },
    compareHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginBottom: 2,
    },
    compareLabel: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.textSecondary,
    },
    compareValue: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    compareSub: {
      fontSize: 11,
      color: theme.colors.textSecondary,
    },
    compareDate: {
      fontSize: 10,
      color: theme.colors.textMuted,
      marginTop: 2,
    },
    sectionLabel: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 8,
    },
    optionCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      padding: 12,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSubtle,
      marginBottom: 10,
    },
    optionCardActive: {
      borderColor: theme.colors.primary,
      backgroundColor: `${theme.colors.primary}12`,
    },
    optionCardDangerActive: {
      borderColor: theme.colors.danger,
      backgroundColor: `${theme.colors.danger}10`,
    },
    radioOuter: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: theme.colors.textMuted,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    radioOuterActive: {
      borderColor: theme.colors.primary,
    },
    radioOuterDanger: {
      borderColor: theme.colors.danger,
    },
    radioInner: {
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: theme.colors.primary,
    },
    radioInnerDanger: {
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: theme.colors.danger,
    },
    optionTextWrap: {
      flex: 1,
    },
    optionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    optionTitle: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    recBadge: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.successGlow}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.successGlow}45`,
    },
    recBadgeText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.successGlow,
    },
    optionDesc: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      marginTop: 3,
      lineHeight: 17,
    },
    footerActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 6,
    },
    secondaryBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryBtnText: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    primaryBtn: {
      flex: 1.5,
      flexDirection: 'row',
      gap: 6,
      paddingVertical: 12,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dangerBtn: {
      backgroundColor: theme.colors.danger,
    },
    primaryBtnText: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: '#ffffff',
    },
  });
