import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppTheme } from './Theme';
import { ImportDataMode } from '../context/GoalContext';
import { useTheme } from '../context/ThemeContext';
import {
  BackupSummary,
  GoalBackupPayload,
  parseAndValidateBackup,
} from '../utils/dataBackup';

export interface PendingBackupPreview {
  sourceLabel: string;
  payload: GoalBackupPayload;
  summary: BackupSummary;
}

interface ImportBackupModalProps {
  visible: boolean;
  mode: 'paste' | 'preview';
  initialPreview: PendingBackupPreview | null;
  importing: boolean;
  onClose: () => void;
  onConfirmImport: (payload: GoalBackupPayload, importMode: ImportDataMode) => void;
}

function formatBackupDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ImportBackupModal: React.FC<ImportBackupModalProps> = ({
  visible,
  mode,
  initialPreview,
  importing,
  onClose,
  onConfirmImport,
}) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [rawJson, setRawJson] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PendingBackupPreview | null>(initialPreview);
  const [importMode, setImportMode] = useState<ImportDataMode>('merge');

  useEffect(() => {
    if (visible) {
      setPreview(initialPreview);
      setRawJson('');
      setParseError(null);
      setImportMode('merge');
    }
  }, [visible, initialPreview, mode]);

  const handleInspectPastedJson = () => {
    const parsed = parseAndValidateBackup(rawJson);
    if (!parsed.ok) {
      setParseError(parsed.error);
      return;
    }
    setParseError(null);
    setPreview({
      sourceLabel: 'Pasted JSON Backup',
      payload: parsed.payload,
      summary: parsed.summary,
    });
  };

  const isPreviewStep = preview !== null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!importing) onClose();
      }}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIconWrap}>
                <Ionicons
                  name={isPreviewStep ? 'cloud-download-outline' : 'code-slash-outline'}
                  size={18}
                  color={theme.colors.primaryGlow}
                />
              </View>
              <View>
                <Text style={styles.title}>
                  {isPreviewStep ? 'Restore Backup' : 'Paste Backup JSON'}
                </Text>
                <Text style={styles.subtitle}>
                  {isPreviewStep
                    ? 'Review contents and choose how to import'
                    : 'Paste your exported Goal Management JSON text'}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              disabled={importing}
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons name="close" size={20} color={theme.colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollBody}
          >
            {!isPreviewStep ? (
              <View>
                <TextInput
                  style={styles.jsonInput}
                  value={rawJson}
                  onChangeText={(text) => {
                    setRawJson(text);
                    if (parseError) setParseError(null);
                  }}
                  placeholder={'{\n  "format": "goal-management-backup",\n  ...\n}'}
                  placeholderTextColor={theme.colors.textMuted}
                  multiline
                  textAlignVertical="top"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                {parseError && (
                  <View style={styles.errorBanner}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={16}
                      color={theme.colors.danger}
                    />
                    <Text style={styles.errorText}>{parseError}</Text>
                  </View>
                )}

                <View style={styles.footerActions}>
                  <Pressable
                    onPress={onClose}
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <Text style={styles.secondaryBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleInspectPastedJson}
                    disabled={!rawJson.trim()}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      !rawJson.trim() && styles.disabledBtn,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={16}
                      color={theme.colors.onPrimary}
                    />
                    <Text style={styles.primaryBtnText}>Validate Backup</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View>
                {/* Backup Summary Card */}
                <View style={styles.summaryCard}>
                  <View style={styles.summaryFileRow}>
                    <Ionicons
                      name="document-text-outline"
                      size={16}
                      color={theme.colors.secondaryGlow}
                    />
                    <Text style={styles.summaryFileName} numberOfLines={1}>
                      {preview.sourceLabel}
                    </Text>
                  </View>
                  <Text style={styles.summaryMeta}>
                    Exported {formatBackupDate(preview.summary.exportedAt)} • v
                    {preview.summary.appVersion}
                  </Text>

                  <View style={styles.statsGrid}>
                    <View style={styles.statBox}>
                      <Text style={styles.statValue}>{preview.summary.goalsCount}</Text>
                      <Text style={styles.statLabel}>Goals</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statValue}>
                        {preview.summary.recurringCount}
                      </Text>
                      <Text style={styles.statLabel}>Recurring</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statValue}>
                        {preview.summary.customCategoriesCount}
                      </Text>
                      <Text style={styles.statLabel}>Categories</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statValue}>
                        {preview.summary.longestStreak}
                      </Text>
                      <Text style={styles.statLabel}>Best Streak</Text>
                    </View>
                  </View>
                </View>

                {/* Import Mode Options */}
                <Text style={styles.sectionLabel}>Import Mode</Text>

                <Pressable
                  onPress={() => setImportMode('merge')}
                  disabled={importing}
                  style={({ pressed }) => [
                    styles.modeOption,
                    importMode === 'merge' && styles.modeOptionActive,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <View style={styles.modeRadio}>
                    <View
                      style={[
                        styles.radioOuter,
                        importMode === 'merge' && styles.radioOuterActive,
                      ]}
                    >
                      {importMode === 'merge' && <View style={styles.radioInner} />}
                    </View>
                  </View>
                  <View style={styles.modeContent}>
                    <View style={styles.modeTitleRow}>
                      <Text style={styles.modeTitle}>Merge with Existing Data</Text>
                      <View style={styles.recommendedBadge}>
                        <Text style={styles.recommendedText}>Safe</Text>
                      </View>
                    </View>
                    <Text style={styles.modeDesc}>
                      Keeps your current goals and categories, adds new items from the
                      backup, and skips duplicates.
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => setImportMode('replace')}
                  disabled={importing}
                  style={({ pressed }) => [
                    styles.modeOption,
                    importMode === 'replace' && styles.modeOptionDangerActive,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <View style={styles.modeRadio}>
                    <View
                      style={[
                        styles.radioOuter,
                        importMode === 'replace' && styles.radioOuterDangerActive,
                      ]}
                    >
                      {importMode === 'replace' && (
                        <View style={styles.radioInnerDanger} />
                      )}
                    </View>
                  </View>
                  <View style={styles.modeContent}>
                    <Text style={styles.modeTitle}>Replace All Data</Text>
                    <Text style={styles.modeDesc}>
                      Removes current goals and custom categories on this device and
                      restores everything from the backup.
                    </Text>
                  </View>
                </Pressable>

                <View style={styles.footerActions}>
                  <Pressable
                    onPress={onClose}
                    disabled={importing}
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <Text style={styles.secondaryBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onConfirmImport(preview.payload, importMode)}
                    disabled={importing}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      importMode === 'replace' && styles.dangerBtn,
                      importing && styles.disabledBtn,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    {importing ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Ionicons
                        name="download-outline"
                        size={16}
                        color="#ffffff"
                      />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {importing
                        ? 'Importing...'
                        : importMode === 'replace'
                          ? 'Replace & Restore'
                          : 'Merge & Import'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
      gap: 10,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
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
    },
    title: {
      fontSize: theme.fonts.size.lg,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    subtitle: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      marginTop: 1,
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
    jsonInput: {
      minHeight: 180,
      maxHeight: 260,
      backgroundColor: theme.colors.surfaceSubtle,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 12,
      color: theme.colors.text,
      fontSize: theme.fonts.size.xs,
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      marginBottom: 12,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: `${theme.colors.danger}14`,
      borderWidth: 1,
      borderColor: `${theme.colors.danger}40`,
      borderRadius: theme.radius.md,
      padding: 10,
      marginBottom: 12,
    },
    errorText: {
      flex: 1,
      fontSize: theme.fonts.size.xs,
      color: theme.colors.danger,
      lineHeight: 17,
    },
    summaryCard: {
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 14,
      marginBottom: 16,
    },
    summaryFileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    summaryFileName: {
      flex: 1,
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    summaryMeta: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textMuted,
      marginTop: 4,
      marginBottom: 12,
    },
    statsGrid: {
      flexDirection: 'row',
      gap: 8,
    },
    statBox: {
      flex: 1,
      backgroundColor: theme.colors.surfaceSubtle,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingVertical: 8,
      alignItems: 'center',
    },
    statValue: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.primaryGlow,
    },
    statLabel: {
      fontSize: 11,
      color: theme.colors.textSecondary,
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
    modeOption: {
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
    modeOptionActive: {
      borderColor: theme.colors.primary,
      backgroundColor: `${theme.colors.primary}12`,
    },
    modeOptionDangerActive: {
      borderColor: theme.colors.danger,
      backgroundColor: `${theme.colors.danger}10`,
    },
    modeRadio: {
      paddingTop: 2,
    },
    radioOuter: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: theme.colors.textMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOuterActive: {
      borderColor: theme.colors.primary,
    },
    radioOuterDangerActive: {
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
    modeContent: {
      flex: 1,
    },
    modeTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    modeTitle: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    recommendedBadge: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.successGlow}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.successGlow}45`,
    },
    recommendedText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.successGlow,
    },
    modeDesc: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      marginTop: 3,
      lineHeight: 17,
    },
    footerActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 8,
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
    disabledBtn: {
      opacity: 0.5,
    },
    primaryBtnText: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: '#ffffff',
    },
  });
