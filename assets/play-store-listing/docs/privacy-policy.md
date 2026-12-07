# Privacy Policy for Goal Management

**Effective Date:** December 7, 2026  
**Version:** 2.1.2  
**Developer:** Sagor Majomder  
**Application:** Goal Management (`com.sagormajomder.goalmanagement`)

## 1. Overview

Goal Management is built with a **local-first, privacy-first** architecture. We respect your privacy and designed the app so that you can manage your goals, flexible repeat habits, completion calendars, and local reminders completely offline without creating an account—or optionally sign in with Google to auto-sync a backup strictly inside your own private Google Drive App Data folder.

**In short: Goal Management does not collect, transmit, sell, or share any personal data with the developer or third-party advertisers.**

---

## 2. Information Storage & Collection

### Data Stored Locally on Your Device
All information you enter or generate inside Goal Management is stored **exclusively on your device** using local app storage (`AsyncStorage`). This includes:
- Goal titles, descriptions/notes, priority levels, categories, and one-time or Repeat flags
- Custom Repeat schedules (intervals, weekdays, monthly day or Nth-weekday rules, start dates, and end limits) and skipped/rest dates
- Goal completion dates, timestamps, daily streak calculations, per-goal streaks, and longest streak records
- Custom category names, hex colors, icons, and emojis
- Local reminder schedules (up to 10 per goal: Once, Daily, Weekly, Monthly 1st–31st, or Repeat-synced lead-time offsets) and optional reminder notes
- App preferences and local setup state, including theme selection (System, Light, or Dark), Weekends & Weekdays preference, onboarding completion status, and first-install date (used only to date starter sample goals)

We do **not** operate developer servers or have access to this data. If you optionally sign in with Google, your goals, categories, streak records, and weekend preferences are synced directly between your device and your own private Google Drive App Data folder (`drive.appdata`); theme preferences remain local to each device.

### Data We Do Not Collect
Goal Management does **not**:
- Require user registration, login, email, or phone number (Google Sign-In is strictly optional)
- Collect personal identifiers, location data, contacts, photos, or files
- Use third-party analytics, crash-reporting trackers, or advertising SDKs
- Display ads or track user behavior across apps or websites

---

## 3. Device Permissions

Goal Management requests only the permissions strictly necessary to deliver core local reminder features:

- **Notifications (`POST_NOTIFICATIONS` on Android 13+):** Used solely to display scheduled local goal and habit reminders configured by you. Remote push notifications are disabled.
- **Exact Alarms (`SCHEDULE_EXACT_ALARM` on Android 12+):** Optional "Alarms & reminders" permission used when granted by you so scheduled local reminders fire on time without OS battery delays.
- **Wake Lock, Boot/Update Receivers & Battery Status (`WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED`):** Used locally by the notification scheduler to complete background reminder delivery reliably, check on-device battery optimization status for Settings guidance, and restore your scheduled on-device reminders after your phone restarts or the app updates.
- **Network State (`ACCESS_NETWORK_STATE`):** Used solely to detect online/offline connectivity so optional Google Drive Auto-Sync can queue local edits while offline and sync automatically when reconnected. No network data is transmitted in offline Guest Mode.
- **No Broad Storage Permissions:** Legacy broad external storage permissions (`READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE`) are explicitly blocked. Backup export and import rely on your device's native folder picker, document picker, and system share sheet only when triggered by you.

You can grant, deny, or revoke notification or exact alarm permissions at any time in your device's system settings. All other app features continue to work normally even if notifications are disabled.

---

## 4. Data Retention, Backup & Deletion

Because all app data resides solely on your device, you have complete control over your data at all times:
- **Delete specific items:** Remove individual goals, completion logs, skipped dates, reminders, or custom categories directly inside the app.
- **Delete all app data:** Clear the app's storage in your device settings or uninstall Goal Management to permanently erase all locally stored data and cancel pending local reminders.
- **Delete Google Drive backup:** If you enabled optional Google Drive Auto-Sync, tap **Delete Backup** in Settings (which permanently erases your cloud backup and signs out/disconnects your Google account) or revoke access via Google Drive's *Manage Apps* at any time while keeping local goals intact.
- **User-initiated backup & restore:** You can optionally export a local `.json` backup to a device folder you select, share it via your system share sheet, or restore from a `.json` file or pasted JSON text using **Merge with Existing Data** or **Replace All Data**. These actions are strictly user-initiated, require no broad storage permissions, and never send data to developer servers. If you share a backup file to a third-party app (such as email, cloud drive, or messaging), that app's privacy policy applies to the shared file.

---

## 5. Third-Party Services & Optional Google Drive Sync

Goal Management does not integrate third-party advertising networks or analytics services. If you choose to sign in with Google for optional cloud backup, the app requests only basic display info (name, email, avatar) and the `https://www.googleapis.com/auth/drive.appdata` scope, limiting access strictly to this app's private hidden folder in your own Google Drive (not your personal Drive files).

---

## 6. Children's Privacy

Goal Management does not collect personal information from anyone, including children under the age of 13 (or the applicable age of digital consent in your region).

---

## 7. Changes to This Privacy Policy

If future updates introduce new features (such as optional cloud backup or sync), this Privacy Policy will be updated prior to release and the effective date above will be revised.

---

## 8. Contact Us

If you have any questions or concerns about this Privacy Policy or Goal Management, please contact:

- **Developer:** Sagor Majomder
- **Email:** sagormajomder@gmail.com
