# Privacy Policy for Goal Management

**Effective Date:** December 5, 2026  
**Version:** 2.1.0  
**Developer:** Sagor Majomder  
**Application:** Goal Management (`com.sagormajomder.goalmanagement`)

## 1. Overview

Goal Management is built with a **100% local-first, privacy-first** architecture. We respect your privacy and designed the app so that you can manage your goals, daily habits, completion calendars, and reminders without creating an account or sharing personal information.

**In short: Goal Management does not collect, transmit, sell, or share any personal data.**

---

## 2. Information Storage & Collection

### Data Stored Locally on Your Device
All information you enter or generate inside Goal Management is stored **exclusively on your device** using local app storage (`AsyncStorage`). This includes:
- Goal titles, descriptions/notes, priorities, categories, and recurring status
- Goal completion dates, timestamps, current streak calculations, and longest streak records
- Custom category names, hex colors, icons, and emojis
- Local reminder schedules (Once, Daily, Weekly, Monthly) and optional reminder notes
- App preferences and local setup state, including theme selection (System, Light, or Dark), onboarding completion status, and first-install date (used only to date starter sample goals)

We do **not** have access to this data, and it is never uploaded to any external server or cloud database.

### Data We Do Not Collect
Goal Management does **not**:
- Require user registration, login, email, or phone number
- Collect personal identifiers, location data, contacts, photos, or files
- Use third-party analytics, crash-reporting trackers, or advertising SDKs
- Display ads or track user behavior across apps or websites

---

## 3. Device Permissions

Goal Management requests only the permissions strictly necessary to deliver core local reminder features:

- **Notifications (`POST_NOTIFICATIONS` on Android 13+):** Used solely to display scheduled local goal and habit reminders configured by you. Remote push notifications are disabled.
- **Run at Startup / Boot Receiver (`RECEIVE_BOOT_COMPLETED`):** Used by the local notification scheduler to restore your scheduled on-device reminders after your phone restarts.
- **No Broad Storage Permissions:** Legacy broad external storage permissions (`READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE`) are explicitly blocked. Backup export and import rely on your device's native folder picker, document picker, and system share sheet only when triggered by you.

You can grant, deny, or revoke notification permission at any time in your device's system settings. All other app features continue to work normally even if notifications are disabled.

---

## 4. Data Retention, Backup & Deletion

Because all app data resides solely on your device, you have complete control over your data at all times:
- **Delete specific items:** Remove individual goals, completion logs, or custom categories directly inside the app.
- **Delete all app data:** Clear the app's storage in your device settings or uninstall Goal Management to permanently erase all locally stored data and cancel pending local reminders.
- **User-initiated backup & restore:** You can optionally export a local `.json` backup to a device folder you select, share it via your system share sheet, or restore from a `.json` file or pasted JSON text using **Merge with Existing Data** or **Replace All Data**. These actions are strictly user-initiated, require no broad storage permissions, and never send data to developer servers. If you share a backup file to a third-party app (such as email, cloud drive, or messaging), that app's privacy policy applies to the shared file.

---

## 5. Third-Party Services

Goal Management does not integrate third-party advertising networks, social logins, cloud storage providers, or analytics services.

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
