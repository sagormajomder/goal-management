import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppTheme } from '../components/Theme';
import { useNotification } from '../context/NotificationContext';
import { useTheme } from '../context/ThemeContext';
import {
  DATA_SAFETY_OVERVIEW,
  PRIVACY_POLICY_META,
  PRIVACY_POLICY_SECTIONS,
} from '../data/privacyPolicy';

export default function PrivacyPolicyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { showToast } = useNotification();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const appVersion = Constants.expoConfig?.version ?? '2.1.2';

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings' as any);
    }
  };

  const handleContactDeveloper = async () => {
    const mailUrl = `mailto:${PRIVACY_POLICY_META.contactEmail}?subject=${encodeURIComponent(
      `${PRIVACY_POLICY_META.appName} Privacy Policy`,
    )}`;
    try {
      const supported = await Linking.canOpenURL(mailUrl);
      if (supported) {
        await Linking.openURL(mailUrl);
      } else {
        showToast({
          title: 'Email Address',
          message: PRIVACY_POLICY_META.contactEmail,
          variant: 'info',
          icon: 'mail-outline',
        });
      }
    } catch {
      showToast({
        title: 'Email Address',
        message: PRIVACY_POLICY_META.contactEmail,
        variant: 'info',
        icon: 'mail-outline',
      });
    }
  };

  return (
    <View style={styles.container}>
      {/* Custom Navigation Bar */}
      <View style={[styles.navBar, { paddingTop: insets.top + 12 }]}>
        <Pressable
          onPress={handleBack}
          style={({ pressed }) => [
            styles.backArrow,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Ionicons name="chevron-back" size={24} color={theme.colors.text} />
          <Text style={styles.navBackText}>Back</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          Privacy Policy
        </Text>
        <View style={styles.navSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 40) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.badgePill}>
            <Ionicons
              name="shield-checkmark-outline"
              size={14}
              color={theme.colors.successGlow}
            />
            <Text style={styles.badgeText}>{PRIVACY_POLICY_META.badge}</Text>
          </View>

          <Text style={styles.heroTitle}>{PRIVACY_POLICY_META.title}</Text>

          <View style={styles.metaGrid}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Effective Date:</Text>
              <Text style={styles.metaValue}>
                {PRIVACY_POLICY_META.effectiveDate}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Version:</Text>
              <Text style={styles.metaValue}>{appVersion}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Package:</Text>
              <Text style={styles.metaCode}>
                {PRIVACY_POLICY_META.packageName}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Developer:</Text>
              <Text style={styles.metaValue}>
                {PRIVACY_POLICY_META.developer}
              </Text>
            </View>
          </View>

          <Text style={styles.introText}>{PRIVACY_POLICY_META.intro}</Text>

          <View style={styles.calloutBox}>
            <Text style={styles.calloutText}>
              <Text style={styles.calloutBold}>Summary: </Text>
              {PRIVACY_POLICY_META.summaryCallout}
            </Text>
          </View>
        </View>

        {/* Google Play Data Safety Overview */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Ionicons
              name="lock-closed-outline"
              size={18}
              color={theme.colors.primaryGlow}
            />
            <Text style={styles.sectionHeading}>
              Google Play Data Safety Overview
            </Text>
          </View>

          {DATA_SAFETY_OVERVIEW.map((row, idx) => (
            <View
              key={row.practice}
              style={[
                styles.safetyRow,
                idx === DATA_SAFETY_OVERVIEW.length - 1 && styles.safetyRowLast,
              ]}
            >
              <View style={styles.safetyTop}>
                <Text style={styles.safetyPractice}>{row.practice}</Text>
                <View style={styles.safetyStatusBadge}>
                  <Text style={styles.safetyStatusText}>{row.status}</Text>
                </View>
              </View>
              <Text style={styles.safetyDetails}>{row.details}</Text>
            </View>
          ))}
        </View>

        {/* Full Policy Sections */}
        {PRIVACY_POLICY_SECTIONS.map((section) => (
          <View key={section.id} style={styles.card}>
            <Text style={styles.sectionHeading}>{section.title}</Text>

            {section.intro ? (
              <Text style={styles.bodyText}>{section.intro}</Text>
            ) : null}

            {section.bullets && section.bullets.length > 0 ? (
              <View style={styles.bulletList}>
                {section.bullets.map((bullet, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <View style={styles.bulletDot} />
                    <Text style={styles.bulletText}>
                      {bullet.label ? (
                        <Text style={styles.bulletLabel}>
                          {bullet.label}:{' '}
                        </Text>
                      ) : null}
                      {bullet.text}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {section.outro ? (
              <Text style={[styles.bodyText, styles.outroText]}>
                {section.outro}
              </Text>
            ) : null}

            {section.id === 'contact' ? (
              <Pressable
                onPress={handleContactDeveloper}
                style={({ pressed }) => [
                  styles.contactButton,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={16}
                  color={theme.colors.onPrimary}
                />
                <Text style={styles.contactButtonText}>
                  Email {PRIVACY_POLICY_META.contactEmail}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    navBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: 14,
      paddingHorizontal: 16,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
      backgroundColor: theme.colors.background,
    },
    backArrow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      width: 72,
    },
    navBackText: {
      color: theme.colors.text,
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.medium,
    },
    navTitle: {
      fontSize: theme.fonts.size.lg,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
      textAlign: 'center',
      flex: 1,
    },
    navSpacer: {
      width: 72,
    },
    scrollContent: {
      padding: 16,
      gap: 14,
    },
    heroCard: {
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 18,
      ...theme.shadows.subtle,
    },
    badgePill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.successGlow}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.successGlow}45`,
      marginBottom: 12,
    },
    badgeText: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.successGlow,
    },
    heroTitle: {
      fontSize: theme.fonts.size.xl,
      fontWeight: theme.fonts.weight.black,
      color: theme.colors.text,
      marginBottom: 12,
      lineHeight: 28,
    },
    metaGrid: {
      gap: 6,
      paddingBottom: 14,
      marginBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 6,
    },
    metaLabel: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.textSecondary,
    },
    metaValue: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textMuted,
    },
    metaCode: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.primaryGlow,
      backgroundColor: theme.colors.surfaceSubtle,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    introText: {
      fontSize: theme.fonts.size.sm,
      color: theme.colors.textSecondary,
      lineHeight: 21,
    },
    calloutBox: {
      marginTop: 14,
      padding: 12,
      borderRadius: theme.radius.md,
      backgroundColor: `${theme.colors.primary}12`,
      borderWidth: 1,
      borderColor: `${theme.colors.primaryGlow}40`,
    },
    calloutText: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      lineHeight: 19,
    },
    calloutBold: {
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    card: {
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 16,
      ...theme.shadows.subtle,
    },
    cardTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 4,
    },
    sectionHeading: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.secondaryGlow,
      marginBottom: 8,
    },
    safetyRow: {
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    safetyRowLast: {
      borderBottomWidth: 0,
      paddingBottom: 0,
    },
    safetyTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: 4,
    },
    safetyPractice: {
      flex: 1,
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    safetyStatusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.successGlow}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.successGlow}45`,
    },
    safetyStatusText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.successGlow,
    },
    safetyDetails: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      lineHeight: 18,
    },
    bodyText: {
      fontSize: theme.fonts.size.sm,
      color: theme.colors.textSecondary,
      lineHeight: 20,
    },
    bulletList: {
      marginTop: 10,
      gap: 8,
    },
    bulletRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    bulletDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: theme.colors.primaryGlow,
      marginTop: 7,
    },
    bulletText: {
      flex: 1,
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      lineHeight: 19,
    },
    bulletLabel: {
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    outroText: {
      marginTop: 10,
      fontSize: theme.fonts.size.xs,
      lineHeight: 18,
    },
    contactButton: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.colors.primary,
      paddingVertical: 11,
      paddingHorizontal: 16,
      borderRadius: theme.radius.md,
      ...theme.shadows.glowIndigo,
    },
    contactButtonText: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.onPrimary,
    },
  });
