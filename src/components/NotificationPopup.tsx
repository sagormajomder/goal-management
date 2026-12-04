import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from './Theme';
import { getContrastTextColor } from '../utils/categoryAppearance';

export type NotificationVariant =
  | 'success'
  | 'error'
  | 'warning'
  | 'danger'
  | 'info';

export interface NotificationAction {
  text: string;
  style?: 'default' | 'cancel' | 'destructive' | 'primary';
  onPress?: () => void | Promise<void>;
}

export interface NotificationPopupData {
  title: string;
  message?: string;
  variant?: NotificationVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  actions?: NotificationAction[];
  dismissible?: boolean;
}

export interface NotificationToastData {
  id: number;
  title: string;
  message?: string;
  variant?: NotificationVariant;
  icon?: keyof typeof Ionicons.glyphMap;
}

const VARIANT_CONFIG: Record<
  NotificationVariant,
  { color: string; glowColor: string; icon: keyof typeof Ionicons.glyphMap; badgeLabel: string }
> = {
  success: {
    color: Theme.colors.successGlow,
    glowColor: Theme.colors.success,
    icon: 'checkmark-circle',
    badgeLabel: 'Success',
  },
  info: {
    color: Theme.colors.secondaryGlow,
    glowColor: Theme.colors.secondary,
    icon: 'sparkles',
    badgeLabel: 'Notice',
  },
  warning: {
    color: Theme.colors.warning,
    glowColor: Theme.colors.warning,
    icon: 'warning',
    badgeLabel: 'Heads Up',
  },
  danger: {
    color: Theme.colors.danger,
    glowColor: Theme.colors.danger,
    icon: 'trash',
    badgeLabel: 'Confirm Action',
  },
  error: {
    color: Theme.colors.danger,
    glowColor: Theme.colors.danger,
    icon: 'alert-circle',
    badgeLabel: 'Error',
  },
};

interface NotificationPopupProps {
  visible: boolean;
  data: NotificationPopupData | null;
  onDismiss: () => void;
}

export const NotificationPopup: React.FC<NotificationPopupProps> = ({
  visible,
  data,
  onDismiss,
}) => {
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(0.9)).current;
  const cardTranslateY = useRef(new Animated.Value(16)).current;
  const isActionPendingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      isActionPendingRef.current = false;
      backdropOpacity.setValue(0);
      cardScale.setValue(0.9);
      cardTranslateY.setValue(16);

      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.spring(cardScale, {
          toValue: 1,
          friction: 7,
          tension: 95,
          useNativeDriver: true,
        }),
        Animated.spring(cardTranslateY, {
          toValue: 0,
          friction: 7,
          tension: 95,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, backdropOpacity, cardScale, cardTranslateY]);

  if (!data) return null;

  const variant = data.variant ?? 'info';
  const config = VARIANT_CONFIG[variant];
  const iconName = data.icon ?? config.icon;
  const dismissible = data.dismissible !== false;
  const actions: NotificationAction[] =
    data.actions && data.actions.length > 0
      ? data.actions
      : [{ text: 'Got it', style: 'primary' }];

  const isTwoButtonRow = actions.length === 2;

  const handleActionPress = (action: NotificationAction) => {
    if (isActionPendingRef.current) return;
    isActionPendingRef.current = true;
    onDismiss();
    if (action.onPress) {
      Promise.resolve(action.onPress()).catch((err) => {
        console.error('Notification action error:', err);
      });
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="none"
      statusBarTranslucent={true}
      onRequestClose={dismissible ? onDismiss : undefined}
    >
      <View style={styles.overlayRoot}>
        <Animated.View
          style={[styles.backdrop, { opacity: backdropOpacity }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={dismissible ? onDismiss : undefined}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.cardContainer,
            {
              opacity: backdropOpacity,
              borderColor: `${config.color}40`,
              transform: [{ scale: cardScale }, { translateY: cardTranslateY }],
            },
          ]}
        >
          {/* Top Accent Glow Line */}
          <View
            style={[
              styles.topAccentBar,
              { backgroundColor: config.color },
            ]}
          />

          {/* Subtle Close Button */}
          {dismissible && (
            <Pressable
              onPress={onDismiss}
              hitSlop={10}
              style={({ pressed }) => [
                styles.closeIconButton,
                pressed && { opacity: 0.6 },
              ]}
            >
              <Ionicons
                name="close"
                size={18}
                color={Theme.colors.textSecondary}
              />
            </Pressable>
          )}

          {/* Glowing Icon Halo */}
          <View
            style={[
              styles.iconOuterHalo,
              {
                backgroundColor: `${config.glowColor}14`,
                borderColor: `${config.color}28`,
              },
            ]}
          >
            <View
              style={[
                styles.iconInnerCircle,
                {
                  backgroundColor: `${config.glowColor}24`,
                  borderColor: `${config.color}65`,
                },
              ]}
            >
              <Ionicons name={iconName} size={26} color={config.color} />
            </View>
          </View>

          {/* Status Pill */}
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: `${config.glowColor}15`,
                borderColor: `${config.color}35`,
              },
            ]}
          >
            <View
              style={[styles.statusDot, { backgroundColor: config.color }]}
            />
            <Text style={[styles.statusPillText, { color: config.color }]}>
              {config.badgeLabel}
            </Text>
          </View>

          {/* Title & Message */}
          <Text style={styles.title}>{data.title}</Text>
          {data.message ? (
            <Text style={styles.message}>{data.message}</Text>
          ) : null}

          {/* Actions */}
          <View
            style={[
              styles.actionsWrapper,
              isTwoButtonRow ? styles.actionsRow : styles.actionsColumn,
            ]}
          >
            {actions.map((action, index) => {
              const btnStyle = action.style ?? 'default';
              const isPrimary = btnStyle === 'primary';
              const isDestructive = btnStyle === 'destructive';
              const isCancel = btnStyle === 'cancel';

              const primaryBg =
                variant === 'info' ? Theme.colors.secondary : config.glowColor;
              const primaryText = getContrastTextColor(primaryBg);

              return (
                <Pressable
                  key={`${action.text}-${index}`}
                  onPress={() => handleActionPress(action)}
                  style={({ pressed }) => [
                    styles.actionButton,
                    isTwoButtonRow && styles.actionButtonHalf,
                    isPrimary && {
                      backgroundColor: primaryBg,
                      borderColor: config.color,
                    },
                    isDestructive && styles.destructiveButton,
                    isCancel && styles.cancelButton,
                    !isPrimary &&
                      !isDestructive &&
                      !isCancel && {
                        backgroundColor: `${Theme.colors.primary}22`,
                        borderColor: `${Theme.colors.primaryGlow}55`,
                      },
                    pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                  ]}
                >
                  <Text
                    style={[
                      styles.actionButtonText,
                      isPrimary && { color: primaryText },
                      isDestructive && { color: '#ffffff' },
                      isCancel && { color: Theme.colors.textSecondary },
                      !isPrimary &&
                        !isDestructive &&
                        !isCancel && { color: Theme.colors.text },
                    ]}
                    numberOfLines={1}
                  >
                    {action.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

interface NotificationToastProps {
  toast: NotificationToastData | null;
  onDismiss: () => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({
  toast,
  onDismiss,
}) => {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-90)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (toast) {
      translateY.setValue(-90);
      opacity.setValue(0);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          friction: 8,
          tension: 85,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [toast, translateY, opacity]);

  if (!toast) return null;

  const variant = toast.variant ?? 'success';
  const config = VARIANT_CONFIG[variant];
  const iconName = toast.icon ?? config.icon;
  const topOffset = Math.max(insets.top + 8, Platform.OS === 'ios' ? 48 : 16);

  return (
    <View pointerEvents="box-none" style={[styles.toastHost, { top: topOffset }]}>
      <Animated.View
        style={[
          styles.toastCard,
          {
            borderColor: `${config.color}55`,
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        <Pressable onPress={onDismiss} style={styles.toastContent}>
          <View
            style={[
              styles.toastIconBadge,
              {
                backgroundColor: `${config.glowColor}20`,
                borderColor: `${config.color}45`,
              },
            ]}
          >
            <Ionicons name={iconName} size={20} color={config.color} />
          </View>
          <View style={styles.toastTextCol}>
            <Text style={styles.toastTitle} numberOfLines={1}>
              {toast.title}
            </Text>
            {toast.message ? (
              <Text style={styles.toastMessage} numberOfLines={2}>
                {toast.message}
              </Text>
            ) : null}
          </View>
          <Ionicons
            name="close"
            size={16}
            color={Theme.colors.textMuted}
            style={styles.toastClose}
          />
        </Pressable>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(5, 7, 12, 0.8)',
  },
  cardContainer: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: Theme.colors.card,
    borderRadius: Theme.radius.xl,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 24,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 16,
  },
  topAccentBar: {
    position: 'absolute',
    top: 0,
    left: 28,
    right: 28,
    height: 3,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    opacity: 0.9,
  },
  closeIconButton: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: Theme.radius.round,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOuterHalo: {
    width: 68,
    height: 68,
    borderRadius: Theme.radius.round,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  iconInnerCircle: {
    width: 48,
    height: 48,
    borderRadius: Theme.radius.round,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Theme.radius.round,
    borderWidth: 1,
    marginBottom: 12,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: Theme.radius.round,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: Theme.fonts.weight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: Theme.fonts.size.xl,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    textAlign: 'center',
    lineHeight: 26,
  },
  message: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 8,
    paddingHorizontal: 4,
  },
  actionsWrapper: {
    width: '100%',
    marginTop: 24,
    gap: 10,
  },
  actionsRow: {
    flexDirection: 'row',
  },
  actionsColumn: {
    flexDirection: 'column',
  },
  actionButton: {
    minHeight: 46,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  actionButtonHalf: {
    flex: 1,
  },
  cancelButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: Theme.colors.borderGlow,
  },
  destructiveButton: {
    backgroundColor: Theme.colors.danger,
    borderColor: '#fb7185',
  },
  actionButtonText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
  },
  toastHost: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
    alignItems: 'center',
  },
  toastCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: 'rgba(19, 27, 46, 0.96)',
    borderRadius: Theme.radius.lg,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 12,
  },
  toastContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  toastIconBadge: {
    width: 36,
    height: 36,
    borderRadius: Theme.radius.round,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastTextCol: {
    flex: 1,
  },
  toastTitle: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  toastMessage: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  toastClose: {
    padding: 4,
  },
});
