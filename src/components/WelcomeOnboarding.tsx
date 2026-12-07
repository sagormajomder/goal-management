import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoogleLogoSvg } from './GoogleSyncCard';
import { AppTheme } from './Theme';
import { useCloudSync } from '../context/CloudSyncContext';
import { useTheme } from '../context/ThemeContext';
import {
  resolveWelcomeAccent,
  WELCOME_SLIDES,
  WelcomePermissionKey,
  WelcomeSlide,
} from '../data/welcomeSlides';
import { useReminderPermissions } from '../hooks/useReminderPermissions';
import { getContrastTextColor } from '../utils/categoryAppearance';
import type { AppAccessMode } from '../utils/onboardingStorage';

const APP_ICON = require('../../assets/images/brand-icon.png');

interface WelcomeOnboardingProps {
  mode?: 'onboarding' | 'guide';
  initialSlideIndex?: number;
  onFinish: (accessMode?: AppAccessMode) => void | Promise<void>;
}

export const WelcomeOnboarding: React.FC<WelcomeOnboardingProps> = ({
  mode = 'onboarding',
  initialSlideIndex = 0,
  onFinish,
}) => {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);

  const totalSlides = WELCOME_SLIDES.length;
  const clampedInitialIndex = Math.max(
    0,
    Math.min(totalSlides - 1, initialSlideIndex),
  );

  const listRef = useRef<FlatList<WelcomeSlide>>(null);
  const requestedSlideIdsRef = useRef<Set<string>>(new Set());
  const didInitialScrollRef = useRef(false);
  const [activeIndex, setActiveIndex] = useState(clampedInitialIndex);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingGoogleOnboarding, setAwaitingGoogleOnboarding] = useState(false);

  const {
    supported: cloudSupported,
    user: cloudUser,
    busy: cloudBusy,
    pendingConflict,
    signInWithGoogle,
  } = useCloudSync();

  const [selectedAccountMode, setSelectedAccountMode] =
    useState<AppAccessMode>(() => {
      if (cloudUser) return 'google';
      if (mode === 'guide') return 'guest';
      return cloudSupported ? 'google' : 'guest';
    });

  useEffect(() => {
    if (cloudUser) {
      setSelectedAccountMode('google');
    } else if (!cloudSupported) {
      setSelectedAccountMode('guest');
    }
  }, [cloudSupported, cloudUser]);

  const {
    notificationPermission,
    exactAlarmStatus,
    requestingNotification,
    requestNotificationPermission,
    requestExactAlarmPermission,
  } = useReminderPermissions();

  const isLastSlide = activeIndex === totalSlides - 1;
  const currentSlide = WELCOME_SLIDES[activeIndex] ?? WELCOME_SLIDES[0];

  useEffect(() => {
    const slidePermissions = currentSlide.permissions ?? [];
    const requestsNotifications = slidePermissions.some(
      (perm) => perm.key === 'notifications',
    );
    if (
      mode !== 'onboarding' ||
      Platform.OS === 'web' ||
      !requestsNotifications ||
      requestedSlideIdsRef.current.has(currentSlide.id)
    ) {
      return;
    }

    if (
      notificationPermission &&
      (notificationPermission.granted ||
        notificationPermission.unsupportedWeb ||
        !notificationPermission.canAskAgain)
    ) {
      requestedSlideIdsRef.current.add(currentSlide.id);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled || requestedSlideIdsRef.current.has(currentSlide.id)) return;
      requestedSlideIdsRef.current.add(currentSlide.id);
      try {
        await requestNotificationPermission();
      } catch {
        // Ignore permission prompt errors during onboarding
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    mode,
    currentSlide.id,
    currentSlide.permissions,
    notificationPermission,
    requestNotificationPermission,
  ]);

  const pageWidth = Math.max(windowWidth, 320);

  useEffect(() => {
    if (didInitialScrollRef.current || clampedInitialIndex <= 0) return;
    didInitialScrollRef.current = true;
    const timer = setTimeout(() => {
      listRef.current?.scrollToOffset({
        offset: clampedInitialIndex * pageWidth,
        animated: false,
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [clampedInitialIndex, pageWidth]);
  const heroSize = Math.min(
    Math.max(windowWidth - 96, 156),
    Math.min(236, Math.max(156, windowHeight * 0.25)),
  );
  const isCompactHeight = windowHeight < 700;
  const guestAccent = resolveWelcomeAccent('emerald', theme, isDark);
  const guestButtonTextColor = getContrastTextColor(theme.colors.success);
  const currentAccent =
    currentSlide.isAccountSlide && selectedAccountMode === 'guest'
      ? guestAccent
      : resolveWelcomeAccent(currentSlide.accentKey, theme, isDark);
  const nextButtonColor = isLastSlide
    ? theme.colors.secondaryGlow
    : theme.colors.secondary;
  const nextButtonTextColor = getContrastTextColor(nextButtonColor);

  const handleFinish = useCallback(
    async (accessMode?: AppAccessMode) => {
      if (submitting) return;
      setSubmitting(true);
      try {
        await onFinish(accessMode);
      } finally {
        setSubmitting(false);
      }
    },
    [onFinish, submitting],
  );

  useEffect(() => {
    if (mode !== 'onboarding' || !awaitingGoogleOnboarding) return;
    if (cloudBusy || pendingConflict) return;

    if (cloudUser) {
      setAwaitingGoogleOnboarding(false);
      handleFinish('google');
    } else {
      setAwaitingGoogleOnboarding(false);
    }
  }, [
    awaitingGoogleOnboarding,
    cloudBusy,
    cloudUser,
    handleFinish,
    mode,
    pendingConflict,
  ]);

  const handleContinueWithGoogle = async () => {
    if (submitting || cloudBusy) return;
    if (cloudUser) {
      if (mode === 'onboarding') {
        await handleFinish('google');
      }
      return;
    }
    setAwaitingGoogleOnboarding(true);
    const started = await signInWithGoogle();
    if (!started) {
      setAwaitingGoogleOnboarding(false);
    }
  };

  const handleContinueAsGuest = () => {
    handleFinish('guest');
  };

  const goToIndex = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(totalSlides - 1, index));
      setActiveIndex(clamped);
      listRef.current?.scrollToOffset({
        offset: clamped * pageWidth,
        animated: true,
      });
    },
    [pageWidth, totalSlides],
  );

  const handleNext = () => {
    if (isLastSlide) {
      handleFinish();
      return;
    }
    goToIndex(activeIndex + 1);
  };

  const handlePrev = () => {
    if (activeIndex > 0) {
      goToIndex(activeIndex - 1);
    }
  };

  const syncIndexFromOffset = useCallback(
    (offsetX: number) => {
      const nextIdx = Math.round(offsetX / pageWidth);
      if (nextIdx >= 0 && nextIdx < totalSlides && nextIdx !== activeIndex) {
        setActiveIndex(nextIdx);
      }
    },
    [activeIndex, pageWidth, totalSlides],
  );

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    syncIndexFromOffset(e.nativeEvent.contentOffset.x);
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (Platform.OS !== 'web') return;
    const offsetX = e.nativeEvent.contentOffset.x;
    const nearestIdx = Math.round(offsetX / pageWidth);
    if (Math.abs(offsetX - nearestIdx * pageWidth) < 2) {
      syncIndexFromOffset(offsetX);
    }
  };

  const isPermissionApplicable = (key: WelcomePermissionKey): boolean => {
    if (Platform.OS === 'web') return false;
    if (key === 'notifications') {
      return !notificationPermission?.unsupportedWeb;
    }
    if (key === 'exactAlarm') {
      return Boolean(
        exactAlarmStatus?.supported && exactAlarmStatus?.nativeModuleAvailable,
      );
    }
    return false;
  };

  const isPermissionGranted = (key: WelcomePermissionKey): boolean => {
    if (key === 'notifications') {
      return Boolean(notificationPermission?.granted);
    }
    if (key === 'exactAlarm') {
      return Boolean(exactAlarmStatus?.granted);
    }
    return false;
  };

  const handlePermissionAction = (key: WelcomePermissionKey) => {
    if (key === 'notifications') {
      requestNotificationPermission();
    } else if (key === 'exactAlarm') {
      requestExactAlarmPermission();
    }
  };

  const renderSlide = ({ item }: { item: WelcomeSlide }) => {
    const isGuestSelected =
      item.isAccountSlide && selectedAccountMode === 'guest';
    const slideAccent = isGuestSelected
      ? guestAccent
      : resolveWelcomeAccent(item.accentKey, theme, isDark);
    const slidePermissions = (item.permissions ?? []).filter((perm) =>
      isPermissionApplicable(perm.key),
    );

    return (
      <View style={[styles.slidePage, { width: pageWidth }]}>
        <ScrollView
          style={styles.slideScroll}
          contentContainerStyle={[
            styles.slideScrollContent,
            isCompactHeight && styles.slideScrollContentCompact,
          ]}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Visual Hero Showcase */}
          <View
            style={[
              styles.heroWrapper,
              item.isAccountSlide && styles.accountHeroWrapper,
            ]}
          >
            {item.isAccountSlide ? (
              <View
                style={[
                  styles.accountSpotlightCard,
                  {
                    borderColor: `${slideAccent}55`,
                    shadowColor: slideAccent,
                  },
                ]}
              >
                <View style={styles.accountSpotlightBadgeWrap}>
                  <View
                    style={[
                      styles.accountSpotlightIconBox,
                      isGuestSelected
                        ? {
                            backgroundColor: `${guestAccent}18`,
                            borderColor: `${guestAccent}50`,
                          }
                        : styles.accountSpotlightGoogleBox,
                    ]}
                  >
                    {isGuestSelected ? (
                      <Ionicons
                        name="phone-portrait-outline"
                        size={28}
                        color={guestAccent}
                      />
                    ) : (
                      <GoogleLogoSvg size={28} />
                    )}
                  </View>
                  <View
                    style={[
                      styles.accountSpotlightMiniChip,
                      {
                        backgroundColor: slideAccent,
                        borderColor: theme.colors.card,
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        isGuestSelected
                          ? 'shield-checkmark'
                          : 'cloud-done'
                      }
                      size={11}
                      color={getContrastTextColor(slideAccent)}
                    />
                  </View>
                </View>

                <View style={styles.accountSpotlightTextCol}>
                  <Text style={styles.accountSpotlightEyebrow}>
                    {isGuestSelected
                      ? 'LOCAL-FIRST MODE'
                      : cloudUser
                        ? 'CONNECTED ACCOUNT'
                        : 'CLOUD BACKUP MODE'}
                  </Text>
                  <Text style={styles.accountSpotlightTitle} numberOfLines={1}>
                    {isGuestSelected
                      ? 'Offline Guest on This Device'
                      : cloudUser
                        ? cloudUser.name || cloudUser.email
                        : 'Google Drive App Data Sync'}
                  </Text>
                  <Text
                    style={styles.accountSpotlightSub}
                    numberOfLines={2}
                  >
                    {isGuestSelected
                      ? 'Zero sign-in required. Export JSON backups anytime.'
                      : cloudUser
                        ? `Syncing as ${cloudUser.email}`
                        : 'Automatic encrypted cloud backup across devices.'}
                  </Text>
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.heroCard,
                  {
                    width: heroSize,
                    height: heroSize,
                    borderColor: `${slideAccent}45`,
                    shadowColor: slideAccent,
                  },
                ]}
              >
                {item.image && (
                  <Image
                    source={item.image}
                    style={styles.heroImage}
                    resizeMode="cover"
                  />
                )}
              </View>
            )}
          </View>

          {/* Badge + Headline */}
          <View style={styles.headlineBlock}>
            <View
              style={[
                styles.badgePill,
                {
                  backgroundColor: `${slideAccent}18`,
                  borderColor: `${slideAccent}50`,
                },
              ]}
            >
              <View
                style={[styles.badgeDot, { backgroundColor: slideAccent }]}
              />
              <Text style={[styles.badgeText, { color: slideAccent }]}>
                {item.badge}
              </Text>
            </View>

            <Text
              style={[
                styles.slideTitle,
                isCompactHeight && styles.slideTitleCompact,
              ]}
            >
              {item.title}
            </Text>
            <Text style={styles.slideSubtitle}>{item.subtitle}</Text>
          </View>

          {/* Feature Breakdown Cards */}
          {item.features.length > 0 && (
            <View style={styles.featuresList}>
              {item.features.map((feat) => {
                const featAccent = resolveWelcomeAccent(
                  feat.accentKey,
                  theme,
                  isDark,
                );
                return (
                  <View key={feat.title} style={styles.featureCard}>
                    <View
                      style={[
                        styles.featureIconBox,
                        {
                          backgroundColor: `${featAccent}16`,
                          borderColor: `${featAccent}40`,
                        },
                      ]}
                    >
                      <Ionicons
                        name={feat.icon}
                        size={19}
                        color={featAccent}
                      />
                    </View>
                    <View style={styles.featureTextWrap}>
                      <Text style={styles.featureTitle}>{feat.title}</Text>
                      <Text style={styles.featureDesc}>
                        {feat.description}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Interactive Account vs Guest Selector */}
          {item.isAccountSlide && item.accountOptions && (
            <View style={styles.accountOptionsWrap}>
              {item.accountOptions.map((option) => {
                const isGoogle = option.mode === 'google';
                const isSelected = selectedAccountMode === option.mode;
                const isDisabled = isGoogle && !cloudSupported && !cloudUser;
                const optionAccent = isGoogle
                  ? resolveWelcomeAccent('cyan', theme, isDark)
                  : guestAccent;
                const selectedCardBg = isGoogle
                  ? isDark
                    ? '#14263d'
                    : '#f0f9ff'
                  : isDark
                    ? '#122a2a'
                    : '#ecfdf5';

                const statusPillText = isGoogle
                  ? cloudUser
                    ? 'Connected'
                    : !cloudSupported
                      ? 'Mobile Only'
                      : option.badge
                  : !cloudUser && mode === 'guide'
                    ? 'Active'
                    : option.badge;

                const isStatusActive =
                  (isGoogle && Boolean(cloudUser)) ||
                  (!isGoogle && !cloudUser && mode === 'guide');

                const optionTagline =
                  isGoogle && cloudUser
                    ? `Signed in as ${cloudUser.email}`
                    : isDisabled
                      ? 'Available on Android & iOS mobile apps'
                      : option.tagline;

                return (
                  <Pressable
                    key={option.mode}
                    onPress={() => {
                      if (!isDisabled) {
                        setSelectedAccountMode(option.mode);
                      }
                    }}
                    disabled={isDisabled}
                    accessibilityRole="radio"
                    accessibilityState={{
                      selected: isSelected,
                      disabled: isDisabled,
                    }}
                    accessibilityLabel={`${option.title}, ${optionTagline}`}
                    style={({ pressed }) => [
                      styles.accountOptionCard,
                      isSelected && {
                        borderColor: optionAccent,
                        backgroundColor: selectedCardBg,
                        shadowColor: optionAccent,
                      },
                      isDisabled && styles.accountOptionCardDisabled,
                      pressed && !isDisabled && { opacity: 0.92 },
                    ]}
                  >
                    <View style={styles.accountOptionHeader}>
                      <View
                        style={[
                          styles.accountOptionIconWrap,
                          isGoogle
                            ? styles.accountOptionGoogleIcon
                            : {
                                backgroundColor: `${guestAccent}18`,
                                borderColor: `${guestAccent}45`,
                              },
                        ]}
                      >
                        {isGoogle ? (
                          <GoogleLogoSvg size={20} />
                        ) : (
                          <Ionicons
                            name="person-outline"
                            size={19}
                            color={guestAccent}
                          />
                        )}
                      </View>

                      <View style={styles.accountOptionTitleCol}>
                        <View style={styles.accountOptionTitleRow}>
                          <Text
                            style={styles.accountOptionTitle}
                            numberOfLines={1}
                          >
                            {option.title}
                          </Text>
                          <View
                            style={[
                              styles.accountOptionPill,
                              isStatusActive
                                ? styles.accountOptionPillActive
                                : isSelected
                                  ? {
                                      backgroundColor: `${optionAccent}1a`,
                                      borderColor: `${optionAccent}45`,
                                    }
                                  : undefined,
                            ]}
                          >
                            {isStatusActive && (
                              <Ionicons
                                name="checkmark"
                                size={10}
                                color={theme.colors.successGlow}
                              />
                            )}
                            <Text
                              style={[
                                styles.accountOptionPillText,
                                isStatusActive
                                  ? { color: theme.colors.successGlow }
                                  : isSelected
                                    ? { color: optionAccent }
                                    : undefined,
                              ]}
                            >
                              {statusPillText}
                            </Text>
                          </View>
                        </View>
                        <Text
                          style={styles.accountOptionTagline}
                          numberOfLines={2}
                        >
                          {optionTagline}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.accountRadioOuter,
                          isSelected && {
                            borderColor: optionAccent,
                            backgroundColor: optionAccent,
                          },
                        ]}
                      >
                        {isSelected && (
                          <Ionicons
                            name="checkmark"
                            size={13}
                            color={getContrastTextColor(optionAccent)}
                          />
                        )}
                      </View>
                    </View>

                    {isSelected && (
                      <View style={styles.accountOptionExpanded}>
                        <View style={styles.accountOptionDivider} />
                        <View style={styles.accountHighlightsList}>
                          {option.highlights.map((hl) => (
                            <View
                              key={hl.text}
                              style={styles.accountHighlightRow}
                            >
                              <Ionicons
                                name={hl.icon}
                                size={15}
                                color={optionAccent}
                                style={styles.accountHighlightIcon}
                              />
                              <Text style={styles.accountHighlightText}>
                                {hl.text}
                              </Text>
                            </View>
                          ))}
                        </View>

                        {mode === 'guide' &&
                          isGoogle &&
                          cloudSupported &&
                          !cloudUser && (
                            <Pressable
                              onPress={handleContinueWithGoogle}
                              disabled={cloudBusy}
                              style={({ pressed }) => [
                                styles.guideGoogleSignInBtn,
                                cloudBusy && { opacity: 0.7 },
                                pressed && { opacity: 0.9 },
                              ]}
                            >
                              {cloudBusy ? (
                                <ActivityIndicator
                                  size="small"
                                  color="#0f172a"
                                />
                              ) : (
                                <GoogleLogoSvg size={16} />
                              )}
                              <Text style={styles.guideGoogleSignInText}>
                                {cloudBusy
                                  ? 'Connecting Google...'
                                  : 'Sign In with Google'}
                              </Text>
                            </Pressable>
                          )}
                      </View>
                    )}
                  </Pressable>
                );
              })}

              <View style={styles.accountSwitchHint}>
                <Ionicons
                  name="swap-horizontal-outline"
                  size={14}
                  color={theme.colors.textMuted}
                />
                <Text style={styles.accountSwitchHintText}>
                  Switch anytime in Settings → Data Backup & Restore
                </Text>
              </View>
            </View>
          )}

          {/* Slide-Driven Permissions Card */}
          {slidePermissions.length > 0 && (
            <View style={styles.permissionsCard}>
              <View style={styles.permissionsHeaderRow}>
                <Text style={styles.permissionsHeaderTitle}>
                  Permissions for Reminders
                </Text>
                <Text style={styles.permissionsHeaderHint}>
                  Optional • Manage anytime in Settings
                </Text>
              </View>

              {slidePermissions.map((perm, idx) => {
                const granted = isPermissionGranted(perm.key);
                const isNotif = perm.key === 'notifications';
                const actionLabel =
                  isNotif &&
                  notificationPermission &&
                  !notificationPermission.canAskAgain
                    ? 'Open Settings'
                    : 'Allow';
                const actionTextColor = getContrastTextColor(slideAccent);

                return (
                  <View
                    key={perm.key}
                    style={[
                      styles.permissionRow,
                      idx === slidePermissions.length - 1 &&
                        styles.permissionRowLast,
                    ]}
                  >
                    <View style={styles.permissionLeft}>
                      <View
                        style={[
                          styles.permissionIconBox,
                          {
                            backgroundColor: granted
                              ? `${theme.colors.successGlow}18`
                              : `${slideAccent}16`,
                            borderColor: granted
                              ? `${theme.colors.successGlow}45`
                              : `${slideAccent}40`,
                          },
                        ]}
                      >
                        <Ionicons
                          name={granted ? 'checkmark-circle-outline' : perm.icon}
                          size={18}
                          color={granted ? theme.colors.successGlow : slideAccent}
                        />
                      </View>
                      <View style={styles.featureTextWrap}>
                        <Text style={styles.featureTitle}>{perm.title}</Text>
                        <Text style={styles.featureDesc}>{perm.description}</Text>
                      </View>
                    </View>

                    {granted ? (
                      <View style={styles.permissionGrantedPill}>
                        <Ionicons
                          name="checkmark"
                          size={12}
                          color={theme.colors.successGlow}
                        />
                        <Text style={styles.permissionGrantedText}>Allowed</Text>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => handlePermissionAction(perm.key)}
                        disabled={isNotif && requestingNotification}
                        style={({ pressed }) => [
                          styles.permissionAllowBtn,
                          { backgroundColor: slideAccent },
                          isNotif && requestingNotification && { opacity: 0.65 },
                          pressed && { opacity: 0.85 },
                        ]}
                      >
                        <Text
                          style={[
                            styles.permissionAllowText,
                            { color: actionTextColor },
                          ]}
                        >
                          {actionLabel}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View
        style={[
          styles.topBar,
          { paddingTop: Math.max(insets.top + 8, 16) },
        ]}
      >
        <View style={styles.brandChip}>
          <Image source={APP_ICON} style={styles.brandIcon} />
          <View>
            <Text style={styles.brandTitle}>Goal Management</Text>
            <Text style={styles.brandSubtitle}>
              {mode === 'guide'
                ? 'App Feature Guide'
                : 'Smart Habit & Goal Tracker'}
            </Text>
          </View>
        </View>

        {(!isLastSlide || mode === 'guide') && (
          <Pressable
            onPress={
              mode === 'guide'
                ? () => handleFinish()
                : () => goToIndex(totalSlides - 1)
            }
            disabled={submitting}
            hitSlop={8}
            style={({ pressed }) => [
              styles.skipButton,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={styles.skipText}>
              {mode === 'guide' ? 'Close' : 'Skip'}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Paged Slides */}
      <FlatList
        ref={listRef}
        data={WELCOME_SLIDES}
        initialScrollIndex={clampedInitialIndex > 0 ? clampedInitialIndex : undefined}
        extraData={{
          notificationPermission,
          exactAlarmStatus,
          requestingNotification,
          cloudUser,
          cloudBusy,
          cloudSupported,
          selectedAccountMode,
        }}
        keyExtractor={(item) => item.id}
        renderItem={renderSlide}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumEnd}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        getItemLayout={(_, index) => ({
          length: pageWidth,
          offset: pageWidth * index,
          index,
        })}
        style={styles.pager}
      />

      {/* Footer Navigation */}
      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom + 12, 20) },
        ]}
      >
        {/* Pagination Dots + Counter */}
        <View style={styles.paginationRow}>
          <View style={styles.dotsWrap}>
            {WELCOME_SLIDES.map((slide, idx) => {
              const isActive = idx === activeIndex;
              return (
                <Pressable
                  key={slide.id}
                  onPress={() => goToIndex(idx)}
                  hitSlop={8}
                  accessibilityLabel={`Go to step ${idx + 1}`}
                  style={[
                    styles.dot,
                    isActive && [
                      styles.dotActive,
                      { backgroundColor: currentAccent },
                    ],
                  ]}
                />
              );
            })}
          </View>
          <Text style={styles.stepCounter}>
            {activeIndex + 1} / {totalSlides}
          </Text>
        </View>

        {/* Action Buttons */}
        {mode === 'onboarding' && isLastSlide ? (
          <View style={styles.actionsRow}>
            <Pressable
              onPress={handlePrev}
              disabled={submitting || cloudBusy}
              style={({ pressed }) => [
                styles.backButton,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Ionicons
                name="chevron-back"
                size={18}
                color={theme.colors.textSecondary}
              />
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>

            {selectedAccountMode === 'google' && cloudSupported ? (
              <Pressable
                onPress={handleContinueWithGoogle}
                disabled={submitting || cloudBusy}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google to sign in and sync"
                style={({ pressed }) => [
                  styles.googleChoiceBtn,
                  (submitting || cloudBusy) && { opacity: 0.7 },
                  pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
                ]}
              >
                {cloudBusy ? (
                  <ActivityIndicator size="small" color="#0f172a" />
                ) : (
                  <GoogleLogoSvg size={18} />
                )}
                <Text style={styles.googleChoiceBtnText} numberOfLines={1}>
                  {cloudBusy
                    ? 'Connecting...'
                    : cloudUser
                      ? `Continue as ${cloudUser.name || cloudUser.email}`
                      : 'Continue with Google'}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={handleContinueAsGuest}
                disabled={submitting || cloudBusy}
                accessibilityRole="button"
                accessibilityLabel="Continue offline as a Guest user"
                style={({ pressed }) => [
                  styles.guestChoiceBtn,
                  (submitting || cloudBusy) && { opacity: 0.7 },
                  pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
                ]}
              >
                <Ionicons
                  name="phone-portrait-outline"
                  size={17}
                  color={guestButtonTextColor}
                />
                <Text
                  style={[
                    styles.guestChoiceBtnText,
                    { color: guestButtonTextColor },
                  ]}
                  numberOfLines={1}
                >
                  Continue as Guest
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.actionsRow}>
            {activeIndex > 0 ? (
              <Pressable
                onPress={handlePrev}
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Ionicons
                  name="chevron-back"
                  size={18}
                  color={theme.colors.textSecondary}
                />
                <Text style={styles.backButtonText}>Back</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={handleNext}
              disabled={submitting}
              style={({ pressed }) => [
                styles.nextButton,
                activeIndex === 0 && styles.nextButtonFull,
                isLastSlide && styles.nextButtonFinish,
                pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
              ]}
            >
              <Text style={[styles.nextButtonText, { color: nextButtonTextColor }]}>
                {isLastSlide
                  ? mode === 'guide'
                    ? 'Done Exploring'
                    : 'Get Started'
                  : 'Continue'}
              </Text>
              <Ionicons
                name={
                  isLastSlide
                    ? mode === 'guide'
                      ? 'checkmark-circle-outline'
                      : 'rocket-outline'
                    : 'arrow-forward'
                }
                size={18}
                color={nextButtonTextColor}
              />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
};

const createStyles = (theme: AppTheme, isDark: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingBottom: 10,
      gap: 12,
    },
    brandChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    brandIcon: {
      width: 34,
      height: 34,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: theme.colors.borderGlow,
    },
    brandTitle: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    brandSubtitle: {
      fontSize: 11,
      color: theme.colors.textMuted,
      marginTop: 1,
    },
    skipButton: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    skipText: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    pager: {
      flex: 1,
    },
    slidePage: {
      flex: 1,
    },
    slideScroll: {
      flex: 1,
    },
    slideScrollContent: {
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 16,
      alignItems: 'center',
    },
    slideScrollContentCompact: {
      paddingTop: 2,
      paddingBottom: 12,
    },
    heroWrapper: {
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    heroCard: {
      borderRadius: 28,
      overflow: 'hidden',
      backgroundColor: '#090d16',
      borderWidth: 1.5,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.32 : 0.2,
      shadowRadius: 18,
      elevation: 8,
    },
    heroImage: {
      width: '100%',
      height: '100%',
    },
    headlineBlock: {
      width: '100%',
      maxWidth: 520,
      alignItems: 'center',
      marginBottom: 18,
    },
    badgePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: theme.radius.round,
      borderWidth: 1,
      marginBottom: 10,
    },
    badgeDot: {
      width: 6,
      height: 6,
      borderRadius: theme.radius.round,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      letterSpacing: 1.1,
    },
    slideTitle: {
      fontSize: theme.fonts.size.xxl,
      fontWeight: theme.fonts.weight.black,
      color: theme.colors.text,
      textAlign: 'center',
      lineHeight: 30,
      marginBottom: 8,
    },
    slideTitleCompact: {
      fontSize: theme.fonts.size.xl,
      lineHeight: 26,
    },
    slideSubtitle: {
      fontSize: theme.fonts.size.sm,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
      paddingHorizontal: 4,
    },
    featuresList: {
      width: '100%',
      maxWidth: 520,
      gap: 10,
    },
    featureCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: 12,
      ...theme.shadows.subtle,
    },
    featureIconBox: {
      width: 36,
      height: 36,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    featureTextWrap: {
      flex: 1,
    },
    featureTitle: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
      marginBottom: 2,
    },
    featureDesc: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      lineHeight: 17,
    },
    permissionsCard: {
      width: '100%',
      maxWidth: 520,
      marginTop: 14,
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.borderGlow,
      paddingHorizontal: 12,
      paddingTop: 12,
      ...theme.shadows.subtle,
    },
    permissionsHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 4,
    },
    permissionsHeaderTitle: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    permissionsHeaderHint: {
      fontSize: 10,
      color: theme.colors.textMuted,
    },
    permissionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 11,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    permissionRowLast: {
      borderBottomWidth: 0,
    },
    permissionLeft: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    permissionIconBox: {
      width: 34,
      height: 34,
      borderRadius: theme.radius.round,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    permissionGrantedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: theme.radius.round,
      backgroundColor: `${theme.colors.successGlow}18`,
      borderWidth: 1,
      borderColor: `${theme.colors.successGlow}45`,
    },
    permissionGrantedText: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.successGlow,
    },
    permissionAllowBtn: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: theme.radius.sm,
    },
    permissionAllowText: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.bold,
    },
    footer: {
      paddingHorizontal: 20,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
      backgroundColor: theme.colors.card,
      gap: 14,
    },
    paginationRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    dotsWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.borderGlow,
    },
    dotActive: {
      width: 24,
    },
    stepCounter: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textMuted,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    backButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    backButtonText: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    nextButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 14,
      paddingHorizontal: 20,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.secondary,
      ...theme.shadows.glowCyan,
    },
    nextButtonFull: {
      flex: 1,
    },
    nextButtonFinish: {
      backgroundColor: theme.colors.secondaryGlow,
    },
    nextButtonText: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: isDark ? '#000' : '#fff',
    },
    accountHeroWrapper: {
      width: '100%',
      maxWidth: 520,
      marginBottom: 14,
    },
    accountSpotlightCard: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: theme.colors.card,
      borderRadius: 22,
      borderWidth: 1.5,
      paddingHorizontal: 16,
      paddingVertical: 14,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: isDark ? 0.28 : 0.14,
      shadowRadius: 14,
      elevation: 6,
    },
    accountSpotlightBadgeWrap: {
      position: 'relative',
      flexShrink: 0,
    },
    accountSpotlightIconBox: {
      width: 54,
      height: 54,
      borderRadius: 18,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accountSpotlightGoogleBox: {
      backgroundColor: '#ffffff',
      borderColor: '#e2e8f0',
    },
    accountSpotlightMiniChip: {
      position: 'absolute',
      right: -4,
      bottom: -4,
      width: 22,
      height: 22,
      borderRadius: theme.radius.round,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accountSpotlightTextCol: {
      flex: 1,
      minWidth: 0,
    },
    accountSpotlightEyebrow: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.textMuted,
      letterSpacing: 0.9,
      marginBottom: 2,
    },
    accountSpotlightTitle: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
      marginBottom: 2,
    },
    accountSpotlightSub: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      lineHeight: 16,
    },
    accountOptionsWrap: {
      width: '100%',
      maxWidth: 520,
      gap: 10,
    },
    accountOptionCard: {
      width: '100%',
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.lg,
      borderWidth: 1.5,
      borderColor: theme.colors.border,
      padding: 14,
      ...theme.shadows.subtle,
    },
    accountOptionCardDisabled: {
      opacity: 0.62,
    },
    accountOptionHeader: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    accountOptionIconWrap: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    accountOptionGoogleIcon: {
      backgroundColor: '#ffffff',
      borderColor: '#e2e8f0',
    },
    accountOptionTitleCol: {
      flex: 1,
      minWidth: 0,
    },
    accountOptionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 2,
    },
    accountOptionTitle: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
      flexShrink: 1,
    },
    accountOptionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: theme.colors.border,
      flexShrink: 0,
    },
    accountOptionPillActive: {
      backgroundColor: `${theme.colors.successGlow}18`,
      borderColor: `${theme.colors.successGlow}45`,
    },
    accountOptionPillText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.textMuted,
    },
    accountOptionTagline: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      lineHeight: 17,
    },
    accountRadioOuter: {
      width: 22,
      height: 22,
      borderRadius: theme.radius.round,
      borderWidth: 1.5,
      borderColor: theme.colors.borderGlow,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    accountOptionExpanded: {
      width: '100%',
      marginTop: 12,
    },
    accountOptionDivider: {
      height: 1,
      backgroundColor: theme.colors.border,
      marginBottom: 10,
    },
    accountHighlightsList: {
      width: '100%',
      gap: 7,
    },
    accountHighlightRow: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
    accountHighlightIcon: {
      marginTop: 1,
      flexShrink: 0,
    },
    accountHighlightText: {
      flex: 1,
      minWidth: 0,
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      lineHeight: 17,
    },
    guideGoogleSignInBtn: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: isDark ? '#ffffff' : '#f8fafc',
      borderWidth: 1,
      borderColor: isDark ? '#e2e8f0' : '#cbd5e1',
      borderRadius: theme.radius.md,
      paddingVertical: 10,
      paddingHorizontal: 14,
    },
    guideGoogleSignInText: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: '#0f172a',
    },
    accountSwitchHint: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingTop: 2,
    },
    accountSwitchHintText: {
      fontSize: 11,
      color: theme.colors.textMuted,
      flexShrink: 1,
    },
    googleChoiceBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: isDark ? '#ffffff' : '#f8fafc',
      borderWidth: 1,
      borderColor: isDark ? '#e2e8f0' : '#cbd5e1',
      borderRadius: theme.radius.md,
      paddingVertical: 14,
      paddingHorizontal: 16,
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.24 : 0.08,
      shadowRadius: 4,
      elevation: 3,
    },
    googleChoiceBtnText: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: '#0f172a',
      flexShrink: 1,
    },
    guestChoiceBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.success,
      shadowColor: theme.colors.success,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.35 : 0.2,
      shadowRadius: 8,
      elevation: 4,
    },
    guestChoiceBtnText: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      flexShrink: 1,
    },
  });
