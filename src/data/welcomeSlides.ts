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

export interface WelcomeFeatureItem {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  accentKey: WelcomeAccentKey;
}

export interface WelcomeSlide {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  accentKey: WelcomeAccentKey;
  image: ImageSourcePropType;
  features: WelcomeFeatureItem[];
}

export const WELCOME_SLIDES: WelcomeSlide[] = [
  {
    id: 'goals',
    badge: 'WELCOME',
    title: 'Turn Every Ambition Into Action',
    subtitle:
      'Manage one-time milestones and flexible repeat habits in one place—with starter goals dated from today ready to explore.',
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
        description: 'Six one-time and repeat goals are pre-loaded.',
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
          'Surface your top 3 pending goals on Home and complete them with a single tap.',
        accentKey: 'emerald',
      },
    ],
  },
  {
    id: 'analytics',
    badge: 'INSIGHTS',
    title: 'Track Every Milestone & Trend',
    subtitle:
      'Follow real-time progress rings on your Dashboard and open any goal for deep historical calendars and logs.',
    accentKey: 'emerald',
    image: require('../../assets/images/welcome/welcome-analytics.jpg'),
    features: [
      {
        icon: 'pie-chart-outline',
        title: 'Live Completion Ring',
        description:
          'Watch your completion percentage, total goals, done count, and pending stats update live.',
        accentKey: 'cyan',
      },
      {
        icon: 'calendar-outline',
        title: 'Interactive Monthly Calendar',
        description:
          'Tap any day on a goal’s calendar to inspect timestamps, mark missed past days complete, or skip rest days.',
        accentKey: 'emerald',
      },
      {
        icon: 'stats-chart-outline',
        title: '7 / 30 / 365-Day & Grouped Logs',
        description:
          'Review All, Weekly, or Monthly collapsible completion logs and remove mistakes anytime.',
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
        title: 'Multiple Distinct Reminders',
        description:
          'Add multiple schedules per goal—Once, Daily, Weekly, Monthly (1st–31st), or 1 day / 1 week before.',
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
        title: 'Direct Reminder Deep-Link',
        description:
          'Tap any reminder notification to jump straight into that goal’s details screen.',
        accentKey: 'emerald',
      },
    ],
  },
  {
    id: 'customize',
    badge: 'PERSONALIZE',
    title: 'Tailored to Your Workflow',
    subtitle:
      'Organize every goal your way with custom categories, fast search & sorting, and Light or Dark themes.',
    accentKey: 'purple',
    image: require('../../assets/images/welcome/welcome-customize.jpg'),
    features: [
      {
        icon: 'pricetags-outline',
        title: 'Custom Categories & Emojis',
        description:
          'Use Personal, Work, Health & Finance—or craft custom categories with any color, icon, or emoji.',
        accentKey: 'purple',
      },
      {
        icon: 'search-outline',
        title: 'Search, Filter & Priority Sort',
        description:
          'Find goals fast in All Goals by keyword, Pending/Completed status, Newest, or Priority.',
        accentKey: 'cyan',
      },
      {
        icon: 'contrast-outline',
        title: 'System, Light & Dark Modes',
        description:
          'Switch themes anytime in Settings—where you can also revisit this App Guide anytime.',
        accentKey: 'gold',
      },
    ],
  },
];
