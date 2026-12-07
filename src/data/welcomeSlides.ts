import type Ionicons from '@expo/vector-icons/Ionicons';
import { ImageSourcePropType } from 'react-native';
import type { AppTheme } from '../components/Theme';

export type WelcomeAccentKey =
  | 'cyan'
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'flame'
  | 'purple'
  | 'gold';

export function resolveWelcomeAccent(
  key: WelcomeAccentKey,
  theme: AppTheme,
  isDark: boolean,
): string {
  switch (key) {
    case 'cyan':
      return isDark ? theme.colors.secondaryGlow : theme.colors.secondary;
    case 'indigo':
      return isDark ? theme.colors.primaryGlow : theme.colors.primary;
    case 'emerald':
      return isDark ? theme.colors.successGlow : theme.colors.success;
    case 'amber':
      return theme.colors.warning;
    case 'flame':
      return theme.colors.streak;
    case 'purple':
      return theme.colors.categories.personal;
    case 'gold':
      return theme.colors.categories.finance;
  }
}

export type WelcomePermissionKey = 'notifications' | 'exactAlarm';

export interface WelcomePermissionSpec {
  key: WelcomePermissionKey;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export interface WelcomeFeatureItem {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  accentKey: WelcomeAccentKey;
}

export interface WelcomeAccountHighlight {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}

export interface WelcomeAccountOption {
  mode: 'google' | 'guest';
  title: string;
  badge: string;
  tagline: string;
  highlights: WelcomeAccountHighlight[];
}

export interface WelcomeSlide {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  accentKey: WelcomeAccentKey;
  image?: ImageSourcePropType;
  isAccountSlide?: boolean;
  features: WelcomeFeatureItem[];
  accountOptions?: WelcomeAccountOption[];
  permissions?: WelcomePermissionSpec[];
}

export const WELCOME_SLIDES: WelcomeSlide[] = [
  {
    id: 'goals',
    badge: 'WELCOME',
    title: 'Turn Every Ambition Into Action',
    subtitle:
      'Manage one-time milestones and flexible repeat habits in one place—with starter goals ready to explore.',
    accentKey: 'cyan',
    image: require('../../assets/images/welcome/welcome-goals.jpg'),
    features: [
      {
        icon: 'repeat-outline',
        title: 'One-Time & Repeat Goals',
        description:
          'Complete tasks once or schedule custom daily, weekly, monthly, or yearly repeat habits.',
        accentKey: 'cyan',
      },
      {
        icon: 'flag-outline',
        title: 'Color-Coded Priorities',
        description:
          'Tag goals as Low, Medium, or High priority with sub-task notes for instant clarity.',
        accentKey: 'amber',
      },
      {
        icon: 'sparkles-outline',
        title: 'Starter Goals Ready',
        description:
          'New installs include six one-time and repeat goals so you can explore right away.',
        accentKey: 'indigo',
      },
    ],
  },
  {
    id: 'streaks',
    badge: 'MOMENTUM',
    title: 'Keep Your Daily Flame Alive',
    subtitle:
      'Stay consistent with gamified streak tracking and a focused home dashboard built to reduce overwhelm.',
    accentKey: 'flame',
    image: require('../../assets/images/welcome/welcome-streaks.jpg'),
    features: [
      {
        icon: 'flame-outline',
        title: 'Daily & Longest Streak',
        description:
          'Check off at least one goal each day to grow your streak flame and beat your best record.',
        accentKey: 'flame',
      },
      {
        icon: 'pulse-outline',
        title: '7-Day Activity Matrix',
        description:
          'Visualize your past week at a glance with completed badges and today’s live pulse.',
        accentKey: 'cyan',
      },
      {
        icon: 'flash-outline',
        title: 'Quick-Tap Focus Board',
        description:
          'Surface your top 3 scheduled goals for today on Home and complete them with a single tap.',
        accentKey: 'emerald',
      },
    ],
  },
  {
    id: 'analytics',
    badge: 'INSIGHTS',
    title: 'Track Every Milestone & Trend',
    subtitle:
      'Follow live Dashboard rings and open any goal for Completion Trend charts, Visual Insights, and monthly calendars.',
    accentKey: 'emerald',
    image: require('../../assets/images/welcome/welcome-analytics.jpg'),
    features: [
      {
        icon: 'bar-chart-outline',
        title: 'Completion Trend & Visual Insights',
        description:
          'Explore Week, Month, Quarter & Year bar charts, single-goal activity Heatmaps, Weekday rhythm, and 6-month Pace curves.',
        accentKey: 'cyan',
      },
      {
        icon: 'calendar-outline',
        title: 'Interactive Monthly Calendar',
        description:
          'Tap any day on a goal’s calendar to inspect timestamps, backfill missed past days, or skip rest days without breaking streaks.',
        accentKey: 'emerald',
      },
      {
        icon: 'stats-chart-outline',
        title: 'Streaks, Adherence & Logs',
        description:
          'Track live Dashboard rings, per-goal streak, adherence %, and collapsible All, Weekly, or Monthly history logs.',
        accentKey: 'indigo',
      },
    ],
  },
  {
    id: 'reminders',
    badge: 'REMINDERS',
    title: 'Never Miss What Matters',
    subtitle:
      'Schedule smart local reminders tailored to your exact routine—no account or internet connection required.',
    accentKey: 'indigo',
    image: require('../../assets/images/welcome/welcome-reminders.jpg'),
    features: [
      {
        icon: 'notifications-outline',
        title: 'Smart & Synced Reminders',
        description:
          'Add up to 10 reminders per goal—Once, Daily, Weekly, Monthly, or Match Repeat with lead-time offsets.',
        accentKey: 'indigo',
      },
      {
        icon: 'checkmark-circle-outline',
        title: 'Smart Auto-Pause & Resume',
        description:
          'Finishing a one-time goal cancels pending reminders and reschedules if you reopen it.',
        accentKey: 'cyan',
      },
      {
        icon: 'navigate-outline',
        title: 'Direct Deep-Link & Battery Guidance',
        description:
          'Tap any notification to open its goal directly, with Android Unrestricted Battery guidance for punctual alerts.',
        accentKey: 'emerald',
      },
    ],
    permissions: [
      {
        key: 'notifications',
        title: 'Notifications',
        description:
          'Deliver scheduled local reminders for your goals and repeat habits.',
        icon: 'notifications-outline',
      },
      {
        key: 'exactAlarm',
        title: 'Exact Reminder Timing',
        description:
          'Allow Alarms & reminders on Android so alerts arrive right on time.',
        icon: 'alarm-outline',
      },
    ],
  },
  {
    id: 'customize',
    badge: 'PERSONALIZE',
    title: 'Tailored to Your Workflow',
    subtitle:
      'Organize goals with custom categories, fast filters, Light/Dark themes, and portable local JSON backups.',
    accentKey: 'purple',
    image: require('../../assets/images/welcome/welcome-customize.jpg'),
    features: [
      {
        icon: 'pricetags-outline',
        title: 'Categories, Themes & Weekends',
        description:
          'Craft custom categories with icons, emojis & colors, switch Light/Dark modes, and set your country’s Weekends.',
        accentKey: 'purple',
      },
      {
        icon: 'search-outline',
        title: 'Search, Type Filter & Sort',
        description:
          'Find goals fast in All Goals by keyword, Pending/Completed, Normal/Repeat type, Newest, or Priority.',
        accentKey: 'cyan',
      },
      {
        icon: 'shield-checkmark-outline',
        title: 'JSON Backup & Local-First Privacy',
        description:
          'Export, share, merge, or restore JSON backups anytime—zero ads or tracking, with your data always in your control.',
        accentKey: 'gold',
      },
    ],
  },
  {
    id: 'account',
    badge: 'ACCESS & SYNC',
    title: 'Choose How You Save Goals',
    subtitle:
      'Pick Google Drive cloud backup across devices or stay 100% offline as a Guest—switch anytime in Settings.',
    accentKey: 'cyan',
    isAccountSlide: true,
    features: [],
    accountOptions: [
      {
        mode: 'google',
        title: 'Google Account',
        badge: 'Cloud Sync',
        tagline: 'Private Google Drive App Data backup & sync',
        highlights: [
          {
            icon: 'cloud-upload-outline',
            text: 'Auto-backs up goals, streaks & custom categories',
          },
          {
            icon: 'sync-outline',
            text: 'Syncs seamlessly across your Android & iOS devices',
          },
          {
            icon: 'cloud-offline-outline',
            text: 'Works offline and syncs automatically when reconnected',
          },
        ],
      },
      {
        mode: 'guest',
        title: 'Guest User',
        badge: '100% Offline',
        tagline: 'No sign-in needed—everything stays on device',
        highlights: [
          {
            icon: 'flash-outline',
            text: 'Start immediately with zero account setup',
          },
          {
            icon: 'lock-closed-outline',
            text: 'All goals & reminders remain privately on this device',
          },
          {
            icon: 'download-outline',
            text: 'Export, share & restore portable JSON backups anytime',
          },
        ],
      },
    ],
  },
];
