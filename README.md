# Goal Management

> A local-first Expo app for one-time goals, recurring habits, streaks, reminders, and private JSON backups.

Goal Management helps people turn daily intentions into visible momentum. It combines a focused dashboard with goal history, completion analytics, configurable local reminders, and a data model that stays on the device—no account, cloud sync, ads, or analytics SDK required.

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
- [Build profiles](#build-profiles)
- [Contributing](#contributing)
- [License](#license)

## Highlights

- Create **one-time goals** for milestones and **recurring goals** for habits that reset each day while retaining their completion history.
- See daily completion progress, total/completed/pending counts, a 7-day activity view, current streak, and longest streak.
- Keep attention on the three highest-priority pending items in the Dashboard's Focus Board.
- Browse every goal, search title or notes, filter by All/Pending/Completed, and sort by newest or priority.
- Open a goal for a completion calendar, 7/30/365-day activity counts, and timestamped completion logs grouped by week or month.
- Categorize work with the built-in Personal, Work, Health, and Finance categories—or create custom categories with Ionicons or emoji and a custom color. Removing a custom category safely moves its goals to Personal.
- Set optional local reminders for a single date, every day, selected weekdays, or a monthly date; notification taps open the matching goal.
- Switch between system, light, and dark appearance.
- Export, share, preview, merge, or replace a versioned JSON backup containing goals, logs, categories, reminders, streak record, and theme preference.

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
| Notifications | `expo-notifications` local notifications                             |
| Import/export | `expo-file-system`, `expo-document-picker`, `expo-sharing`           |
| UI            | React Native, `react-native-svg`, Expo Ionicons                      |
| Builds        | EAS Build configuration for development, APK preview, and production |

## Requirements

- Node.js (use a current LTS release)
- pnpm, recommended because this repository includes `pnpm-lock.yaml`
- For Android native builds: Android Studio, an emulator or device, and the Android SDK
- For iOS native builds: macOS with Xcode
- [Expo Go](https://expo.dev/go) is convenient for an initial device preview; use a development build when a native capability requires it.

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
```

`npm install` and the equivalent `npm run <script>` commands also work, but pnpm is the lockfile-backed workflow used by the repository.

## Notifications and platform behavior

Reminders are scheduled locally by the operating system. The app requests notification permission only when it is needed, configures the Android `goal-reminders` channel, and cancels a one-time goal's pending reminder when that goal is completed. Reopening the goal schedules it again when applicable.

Notifications are not supported in the web implementation, so reminder creation there is saved without a system notification. Goals, categories, themes, and backup operations remain local to the app. Notification delivery and timing are ultimately controlled by device settings and the operating system.

## Data and privacy

All operational data is stored locally with AsyncStorage:

- goals, descriptions, priorities, categories, completion timestamps, and reminder configuration;
- current/longest streak state and first-run starter goals;
- onboarding and theme preferences.

The app has no sign-in, backend, analytics, advertising, or remote push-notification service. A backup only leaves the device when the user explicitly saves, shares, or imports a JSON file. Treat exported backup files as private because they contain the goal data described above.

For the published policy, see [the privacy policy](assets/play-store-listing/docs/privacy-policy.md).

## Backup format

Backups are JSON documents identified as `goal-management-backup` and currently use schema version `1`. Imports validate the format and normalize supported data before offering either:

- **Merge** — add non-duplicate goals and categories to existing data.
- **Replace** — replace the app's goals and categories with the imported data.

The import preview reports what will be restored. Custom categories referenced by imported goals are preserved where valid; unavailable category references fall back to Personal.

## Project structure

```text
.
├── src/
│   ├── app/                    # Expo Router routes: tabs, goal detail, edit, onboarding
│   ├── components/             # Forms, calendar, reminder, category, and feedback UI
│   ├── context/                # Goal state, theme preference, notification feedback
│   ├── data/                   # First-launch starter goals and onboarding slides
│   ├── types/                  # Shared reminder types
│   └── utils/                  # Dates, reminders, category display, backups, onboarding storage
├── assets/                     # App imagery and Play Store listing assets
├── landing-page/               # Static promotional landing page
├── plugins/                    # Expo config plugin(s)
├── app.json                    # Expo app configuration and native plugin settings
├── eas.json                    # EAS build profiles
└── package.json                # Scripts and dependencies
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
  isRecurring: boolean;
  hasRecurringHistory?: boolean;
  completedDates: string[];
  reminder?: GoalReminder;
}

interface Category {
  id: string;
  label: string;
  icon: string;
  iconType?: 'ionicon' | 'emoji';
  color: string;
  isCustom?: boolean;
}
```

For recurring goals, `completed` represents whether the goal was completed on the current local calendar day; `completedDates` keeps the full timestamp history. Streak calculations also use local calendar dates to avoid UTC-boundary errors.

## Build profiles

[`eas.json`](eas.json) defines three EAS profiles:

- `development`: internal distribution with a development client
- `preview`: internal Android APK
- `production`: auto-incremented production builds

Configure your Expo/EAS credentials before creating or submitting a distributable build. The Android application identifier is `com.sagormajomder.goalmanagement`.

## License

Released under the [MIT License](LICENSE).
