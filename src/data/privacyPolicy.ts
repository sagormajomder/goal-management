export interface PrivacyPolicySection {
  id: string;
  title: string;
  intro?: string;
  bullets?: { label?: string; text: string }[];
  outro?: string;
}

export interface DataSafetyRow {
  practice: string;
  status: string;
  details: string;
}

export const PRIVACY_POLICY_META = {
  appName: 'Goal Management',
  badge: 'Local-First Privacy',
  title: 'Privacy Policy for Goal Management',
  effectiveDate: 'December 7, 2026',
  packageName: 'com.sagormajomder.goalmanagement',
  developer: 'Sagor Majomder',
  contactEmail: 'sagormajomder@gmail.com',
  intro:
    'Goal Management is built with a local-first, privacy-first architecture. You can track your goals, flexible repeat habits, completion calendars, custom categories, and local reminders completely offline without signing in—or optionally sign in with Google to auto-sync a backup strictly inside your own private Google Drive App Data folder.',
  summaryCallout:
    'Goal Management does not collect, transmit, sell, or share any personal data with the developer or third-party advertisers. Optional Google Drive sync communicates directly between your device and your own Google Drive.',
};

export const DATA_SAFETY_OVERVIEW: DataSafetyRow[] = [
  {
    practice: 'Data collected by developer',
    status: 'None',
    details: 'The developer operates no servers. All goals, logs, categories, and preferences stay on your device (and optionally your own private Google Drive App Data folder).',
  },
  {
    practice: 'Data shared with third parties',
    status: 'None',
    details: 'No advertising, analytics, or tracking SDKs. Optional Google Sign-In only uses the drive.appdata scope to back up to your own Drive.',
  },
  {
    practice: 'Offline functionality',
    status: '100% Offline',
    details: 'Tracking, analytics, reminders, and JSON backups work without internet access or an account.',
  },
];

export const PRIVACY_POLICY_SECTIONS: PrivacyPolicySection[] = [
  {
    id: 'storage',
    title: '1. Information Storage & Collection',
    intro:
      'All data you create in Goal Management is stored exclusively on your device in local application storage (AsyncStorage), including:',
    bullets: [
      {
        text: 'Goal titles, descriptions/notes, priority levels, categories, and one-time or Repeat flags',
      },
      {
        text: 'Custom Repeat schedules (intervals, weekdays, monthly day/Nth-weekday rules, start dates, and end limits) and skipped/rest dates',
      },
      {
        text: 'Completion dates, timestamps, daily streak calculations, per-goal streaks, and longest streak records',
      },
      {
        text: 'Custom category names, hex colors, icons, and emojis',
      },
      {
        text: 'Local reminder schedules (up to 10 per goal: Once, Daily, Weekly, Monthly 1st–31st, or Repeat-synced offsets) and optional reminder notes',
      },
      {
        text: 'App preferences and local setup state, including theme mode (System, Light, or Dark), Weekends & Weekdays preference, welcome guide completion status, and first-install date (used only to date starter sample goals)',
      },
    ],
    outro:
      'Google Sign-In is completely optional. Goal Management contains no ads, includes no analytics or crash-tracking SDKs, and never sends your data to developer-owned servers. If you enable optional Google Drive Auto-Sync, your goals, categories, streak records, and weekend preferences are backed up directly to your own private Google Drive App Data folder (theme preferences remain local to each device).',
  },
  {
    id: 'permissions',
    title: '2. Device Permissions',
    bullets: [
      {
        label: 'Notifications (POST_NOTIFICATIONS)',
        text: 'Used strictly to deliver local goal and habit reminders you configure. Remote push notifications are disabled.',
      },
      {
        label: 'Exact Alarms (SCHEDULE_EXACT_ALARM)',
        text: 'Optional Android 12+ permission ("Alarms & reminders") used when granted by you so scheduled local reminders fire on time without OS battery delays.',
      },
      {
        label: 'Wake Lock, Boot/Update Receivers & Battery Status',
        text: 'Used locally by the on-device notification scheduler to complete background reminder delivery reliably, check on-device battery optimization status in Settings, and restore scheduled reminders after device restarts or app updates.',
      },
      {
        label: 'Network State (ACCESS_NETWORK_STATE)',
        text: 'Used solely to detect when your device is online or offline so optional Google Drive Auto-Sync can queue edits offline and sync when reconnected. No network data is collected in offline Guest Mode.',
      },
      {
        label: 'No Broad Storage Permissions',
        text: 'Legacy broad external storage permissions (READ_EXTERNAL_STORAGE / WRITE_EXTERNAL_STORAGE) are explicitly disabled. Backup export and import use your operating system’s native folder picker, file picker, and share sheet only when you initiate an action.',
      },
    ],
    outro:
      'You can revoke notification or exact alarm permissions anytime in your device settings without losing access to your goals, streaks, or completion history.',
  },
  {
    id: 'retention',
    title: '3. Data Retention, Backup & Deletion',
    intro: 'You maintain complete control over your data at all times:',
    bullets: [
      {
        label: 'In-app deletion',
        text: 'Delete individual goals, completion timestamps, skipped dates, reminders, or custom categories directly inside the app.',
      },
      {
        label: 'Full device erase',
        text: 'Clear app storage in device settings or uninstall Goal Management to permanently erase all local data and cancel scheduled reminders.',
      },
      {
        label: 'Google Drive App Data Deletion',
        text: 'If you enabled optional Google Drive Auto-Sync, you can permanently delete your cloud backup from inside Settings ("Delete Backup"), which also signs out and disconnects your Google account, or remove access via Google Drive Settings ("Manage Apps") at any time without affecting your local goals.',
      },
      {
        label: 'User-initiated JSON backup & restore',
        text: 'You can export a local .json backup to a device folder you select, share it via your device’s system share sheet, or restore from a .json file or pasted JSON text using Merge with Existing Data or Replace All Data. Backups never touch developer servers; if you choose to share a backup with another app (such as Gmail, Google Drive, WhatsApp, or Telegram), that destination app’s privacy policy governs the shared file.',
      },
    ],
  },
  {
    id: 'third-party',
    title: '4. Optional Google Drive Sync & Children’s Privacy',
    intro:
      'Goal Management does not integrate third-party advertising networks or analytics trackers. If you choose to use optional Google Sign-In, the app requests only basic profile display info (name, email, avatar) and the restricted Google Drive App Data scope (drive.appdata), which grants access exclusively to this app’s hidden folder in your own Google Drive—never to your personal Drive files. Google’s use of authentication and Drive infrastructure is governed by Google’s Privacy Policy. Goal Management does not knowingly collect personal information from children under 13 (or the applicable age of digital consent in your jurisdiction).',
  },
  {
    id: 'changes',
    title: '5. Changes to This Policy',
    intro:
      'If future versions introduce optional cloud features or changes to data handling, this Privacy Policy will be updated before release with a revised effective date.',
  },
  {
    id: 'contact',
    title: '6. Contact',
    intro:
      'For questions about this Privacy Policy or Goal Management, contact Sagor Majomder at sagormajomder@gmail.com.',
  },
];
