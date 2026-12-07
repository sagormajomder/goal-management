# Goal Management

> A local-first Expo app for one-time goals, recurring habits, streaks, visual analytics, reminders, portable JSON backups, and optional private Google Drive sync.

Goal Management helps people turn daily intentions into visible momentum. It combines a focused dashboard with single-goal completion analytics, configurable local reminders, portable JSON backups, and a privacy-first architecture that works 100% offline in Guest Mode—or optionally syncs to your own private Google Drive App Data folder across devices. No ads or tracking SDKs.

![Goal Management dashboard](landing-page/assets/screen-01-dashboard.webp)

## Table of contents

- [Highlights](#highlights)
- [Product tour](#product-tour)
- [Tech stack](#tech-stack)
- [Requirements](#requirements)
- [Run locally](#run-locally)
- [Notifications and platform behavior](#notifications-and-platform-behavior)
- [Data and privacy](#data-and-privacy)
- [Backup format](#backup-format)
- [Project structure](#project-structure)
- [Core data model](#core-data-model)
- [Build profiles & app size optimization](#build-profiles--app-size-optimization)
- [License](#license)

## Highlights

- Create **one-time goals** for milestones and **Repeat goals** with Google Calendar-style rules (every *N* days, weeks, months by date or *Nth* weekday, or years; custom start dates; and end limits by date, scheduled occurrences, or completion count).
- See daily completion progress for today's active goals, total/completed/pending counts, a 7-day activity view, current streak, and longest streak.
- Keep attention on the three highest-priority pending items in the Dashboard's Focus Board.
- Browse every goal, search title or notes, filter by All/Pending/Completed and Normal/Repeat type, and sort by newest or priority.
- Open any goal for single-goal **Completion Trend** bar charts (Week / Month / Quarter / Year windows, Count & Adherence Rate % toggle, average line, tap-to-inspect), **Visual Insights** (6M / 1Y Activity Heatmap, Sun–Sat Weekday rhythm with Best & Focus days, Adherence Breakdown donut, and 6-Month Cumulative Pace), an interactive completion calendar (with past-day backfill and streak-preserving **Skip Day** rest markers), per-goal streak & **Adherence %**, 7/30/365-day counts, and timestamped completion logs grouped by week or month.
- Categorize work with the built-in Personal, Work, Health, and Finance categories—or create custom categories with Ionicons or emoji and an HSL/Hex custom color. Removing a custom category safely moves its goals to Personal.
- Attach up to **10 distinct local reminders** per goal (Once, Daily, Weekly, Monthly `1st–31st` with auto month-end fallback, or **Match Repeat Schedule** with lead-time offsets like `1 day before` or `1 week before`); notification taps open the matching goal.
- Check Android battery optimization status in Settings with one-tap guidance to **Unrestricted** battery for punctual alarms and background sync.
- Customize your country's **Weekends & Weekdays** in Settings, switch between system, light, and dark appearance, and read the full offline **Privacy Policy** right inside Settings.
- Choose **Guest Mode** (100% offline on-device) or **optional Google Drive Auto-Sync** (encrypted in your private `drive.appdata` folder with offline change queuing and multi-device conflict resolution).
- Export, share, preview, merge, or replace a versioned JSON backup (schema v2) containing goals, Repeat rules, skipped dates, logs, categories, reminders, streak record, weekend configuration, and theme preference.

## Product tour

| Dashboard                                                  | Goal library                                               | Goal details                                                        |
| ---------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Dashboard](landing-page/assets/screen-01-dashboard.webp) | ![All goals](landing-page/assets/screen-02-all-goals.webp) | ![Completion calendar](landing-page/assets/screen-03-calendar.webp) |

| Reminders                                                  | Custom categories                                            | Settings and backup                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- |
| ![Reminders](landing-page/assets/screen-04-reminders.webp) | ![Categories](landing-page/assets/screen-05-categories.webp) | ![Settings](landing-page/assets/screen-07-settings-backup.webp) |

## Tech stack

| Area          | Choice                                                               |
| ------------- | -------------------------------------------------------------------- |
| App framework | Expo SDK 58, React Native 0.88, React 19                             |
| Navigation    | Expo Router (file-based routes)                                      |
| Language      | TypeScript with strict mode                                          |
| Persistence   | `@react-native-async-storage/async-storage`                          |
| Cloud sync    | `@react-native-google-signin/google-signin`, Google Drive `appdata`, `@react-native-community/netinfo` |
| Notifications | `expo-notifications` local notifications + custom Android exact-alarm & battery module |
| Import/export | `expo-file-system`, `expo-document-picker`, `expo-sharing`           |
| UI            | React Native, `react-native-svg`, Expo Ionicons                      |
| Builds        | EAS Build configuration for development, APK preview, and production |

## Requirements

- Node.js (use a current LTS release)
- pnpm, recommended because this repository includes `pnpm-lock.yaml`
- For Android native builds: Android Studio, an emulator or device, and the Android SDK
- For iOS native builds: macOS with Xcode
- [Expo Go](https://expo.dev/go) is convenient for an initial UI preview; use a development build for native Google Sign-In and custom exact-alarm capabilities.

## Run locally

```bash
pnpm install
pnpm start
```

From the Expo terminal, press:

- `a` to open Android
- `i` to open the iOS Simulator (macOS)
- `w` to start the web version

Other useful commands:

```bash
pnpm android    # Build and run the native Android project
pnpm ios        # Build and run the native iOS project (macOS)
pnpm web        # Start Expo for web
pnpm lint       # Run Expo's lint command
node --test tests/*.test.mjs  # Run unit test suites
```

`npm install` and the equivalent `npm run <script>` commands also work, but pnpm is the lockfile-backed workflow used by the repository.

## Notifications and platform behavior

Reminders are scheduled locally by the operating system. The app requests notification permission when needed (and on Slide 4 of the onboarding tour), configures the Android `goal-reminders-v2` channel, uses `alarmClock` delivery with `plugins/withReliableNotifications.js` (`SCHEDULE_EXACT_ALARM`, `WAKE_LOCK`, synchronous background broadcast handling, boot/update receivers, and `isIgnoringBatteryOptimizations` / `openBatteryOptimizationSettings` checks) for on-time Android delivery, and automatically pauses/resumes reminders when one-time goals are completed or Repeat schedules end.

Notifications are not supported in the web implementation, so reminder creation there is saved without a system notification. Goals, categories, themes, and backup operations remain local to the app. Notification delivery and timing are ultimately controlled by device settings and the operating system.

## Data and privacy

All operational data is stored locally with AsyncStorage:

- goals, descriptions, priorities, categories, completion timestamps, skipped dates, and reminder configuration;
- current/longest streak state, weekend configuration, sync tombstones, and first-run starter goals;
- onboarding access mode and theme preferences.

The app has no developer backend, analytics, advertising, or remote push-notification service. By default you can use **Guest Mode** completely offline with zero sign-in. If you optionally sign in with Google, goals, categories, streak records, and weekend preferences sync directly between your device and your own private Google Drive App Data folder (`drive.appdata`), never developer servers or your visible Drive files; theme preferences remain local to each device. You can delete your cloud backup and disconnect at any time from Settings. Exported JSON backups only leave the device when explicitly saved or shared by you.

For the published policy, see [the privacy policy](assets/play-store-listing/docs/privacy-policy.md).

## Backup format

Backups are JSON documents identified as `goal-management-backup` and currently use schema version `2` (while remaining backwards-compatible with v1 backups). Imports validate the format and normalize supported data before offering either:

- **Merge** — add non-duplicate goals and categories to existing data.
- **Replace** — replace the app's goals and categories with the imported data.

The import preview reports what will be restored. Custom categories referenced by imported goals are preserved where valid; unavailable category references fall back to Personal.

## Project structure

```text
.
├── src/
│   ├── app/                    # Expo Router routes: tabs, goal detail, edit, onboarding, privacy policy
│   ├── components/             # Forms, charts, heatmap/insights, calendar, sync modals, battery tip, and feedback UI
│   ├── context/                # Goal state, Google Drive cloud sync, theme preference, notification feedback
│   ├── data/                   # First-launch starter goals, onboarding slides, privacy policy content
│   ├── hooks/                  # Notification, exact-alarm, and battery optimization permission hooks
│   ├── types/                  # Shared reminder, repeat, and sync types
│   └── utils/                  # Dates, repeat schedules, goal analytics, Google auth/Drive sync, merge engine, backups
├── assets/                     # App imagery and Play Store listing assets
├── landing-page/               # Static promotional landing page & hosted privacy policy
├── plugins/                    # Expo config plugins (Android size optimization & reliable notifications)
├── tests/                      # Node test runner suites (analytics, Google auth, reminders, repeat schedules, sync merge)
├── app.json                    # Expo app configuration and native plugin settings
├── eas.json                    # EAS build profiles
└── package.json                # Scripts, dependencies, and autolinking exclusions
```

## Core data model

```ts
interface Goal {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  category: string;
  createdAt: string;
  updatedAt?: string;
  isRecurring: boolean;
  hasRecurringHistory?: boolean;
  repeatConfig?: RepeatConfig;
  skippedDates?: string[];
  completedDates: string[];
  completionAddedAt?: Record<string, string>;
  completionTombstones?: Record<string, string>;
  skipAddedAt?: Record<string, string>;
  skipTombstones?: Record<string, string>;
  reminders?: GoalReminder[];
}

interface Category {
  id: string;
  label: string;
  icon: string;
  iconType?: 'ionicon' | 'emoji';
  color: string;
  isCustom?: boolean;
  updatedAt?: string;
}
```

For recurring goals, `completed` represents whether the goal was completed on the current local calendar day; `completedDates` keeps the full timestamp history. Streak calculations also use local calendar dates to avoid UTC-boundary errors.

## Build profiles & app size optimization

[`eas.json`](eas.json) defines three EAS profiles:

- `development`: internal distribution with a development client (all ABIs for devices and emulators)
- `preview`: internal Android APK (`armeabi-v7a,arm64-v8a`)
- `production`: auto-incremented Play Store AAB (`armeabi-v7a,arm64-v8a`)

Release bundle size is minimized via [`plugins/withAndroidSizeOptimization.js`](plugins/withAndroidSizeOptimization.js) (R8 minification, resource shrinking, PNG crunching, English-only `resourceConfigurations`, license metadata stripping, and disabling unused Fresco GIF/WebP native decoders) together with `expo.autolinking.exclude` in [`package.json`](package.json) to skip unused optional native packages (`react-native-reanimated`, `react-native-worklets`, `react-native-gesture-handler`).

Configure your Expo/EAS credentials before creating or submitting a distributable build. The Android application identifier is `com.sagormajomder.goalmanagement`.

## License

Released under the [MIT License](LICENSE).
