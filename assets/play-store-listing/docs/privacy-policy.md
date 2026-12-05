# Privacy Policy for Goal Management

**Effective Date:** December 5, 2026  
**Developer:** Sagor Majomder  
**Application:** Goal Management (`com.sagormajomder.goalmanagement`)

## 1. Overview

Goal Management is built with a **100% local-first, privacy-first** architecture. We respect your privacy and designed the app so that you can manage your goals, daily habits, analytics, and reminders without creating an account or sharing personal information.

**In short: Goal Management does not collect, transmit, sell, or share any personal data.**

---

## 2. Information Storage & Collection

### Data Stored Locally on Your Device
All information you enter or generate inside Goal Management is stored **exclusively on your device** using local app storage (`AsyncStorage`). This includes:
- Goal titles, descriptions/notes, priorities, categories, and recurring status
- Goal completion dates, timestamps, and streak statistics
- Custom category names, colors, icons, and emojis
- Reminder schedules and optional reminder notes
- App preferences such as theme selection (System, Light, or Dark) and onboarding completion state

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

You can grant, deny, or revoke notification permission at any time in your device's system settings. All other app features continue to work normally even if notifications are disabled.

---

## 4. Data Retention and Deletion

Because all app data resides solely on your device, you have complete control over your data at all times:
- **Delete specific items:** Remove individual goals, completion logs, or custom categories directly inside the app.
- **Delete all app data:** Clear the app's storage in your device settings or uninstall Goal Management to permanently erase all locally stored data and cancel pending local reminders.
- **User-initiated backup & restore:** You can optionally export your data to a local `.json` file, share it to another app using your device's system share sheet, or import a `.json` backup file via the system file picker. These actions are strictly user-initiated, require no broad storage permissions, and never send data to our servers.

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
- **Email:** [Insert Your Play Console Support Email Here]
