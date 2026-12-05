# Goal Management v2.1.0 — What's New (Play Store Release Notes)

## 1. Ready-to-Paste Play Store "What's new" Text (Under 500 Characters)

Use the block below directly in Google Play Console's **Release notes (en-US)** field (maximum 500 characters):

```text
<en-US>
What's New in v2.1.0:
• Export your goals, streaks, completion history, categories & reminders as a JSON backup. Save it on your device or share it with apps like WhatsApp, Gmail and Drive.
• Import a backup file or paste JSON, then preview your data before restoring.
• Active reminders are automatically rescheduled after restore.
• Fixed UI bugs and edge cases; improved performance on smaller devices, with refreshed themes and clearer layouts.
</en-US>
```

---

## 2. Detailed Summary of New Features Added in v2.1.0

### Data Backup, Export & Restore (JSON)

- **Save Backup to Device:** Export all goals, recurring completion history, streak records, custom categories, and reminder schedules to any folder on your device using the system storage picker—no broad storage permissions required.
- **Share Backup to Apps:** Send your `.json` backup directly via the system share sheet to WhatsApp, Telegram, Gmail, Google Drive, or any compatible app.
- **Import from File or Paste JSON:** Restore from any `.json` backup file on your device or paste exported JSON text directly.
- **Live Preview & Safe Merge / Replace:** Inspect goal counts, recurring habits, custom categories, and best streak before importing, then choose **Merge with Existing Data** (skips duplicates) or **Replace All Data** (full restore).
- **Auto Reminder Rescheduling:** Imported active reminders are automatically rescheduled on your device.

---

## 3. Previous Highlights (v2.0.0)

### Smart Goal Reminders & Local Notifications

- **Flexible Repeat Schedules:** Set reminders for **Once** (specific date & time with quick chips like _In 15m_, _In 1 hour_, _Tonight 8 PM_, _Tomorrow 9 AM_), **Daily**, **Weekly** (pick individual days or presets like _Weekdays_, _Weekends_, _M / W / F_, _Every Day_), or **Monthly** (1st–28th).
- **Custom Notification Notes:** Add an optional personal note to each reminder notification.
- **Smart Auto-Pause & Resume:** Completing a one-time goal automatically cancels pending reminder notifications; marking it pending again automatically reschedules them.
- **Notification Deep-Linking:** Tapping a scheduled notification opens that specific goal's details screen directly.
- **Permission Guidance:** Built-in permission prompt during onboarding/scheduling plus a quick-fix banner in Settings if notifications are disabled in system settings.

### Interactive Completion Calendar & Grouped History Logs

- **Monthly Completion Calendar:** View highlighted completion days across any month on the Goal Details screen and tap any date to inspect exact completion timestamps.
- **7 / 30 / 365-Day & All-Time Analytics:** Track completion counts across weekly, monthly, yearly, and all-time windows.
- **Collapsible Grouped Logs:** Switch Completion Logs between **All**, **Week**, and **Month** views with expandable groups and individual log deletion.

### Custom Categories with Icons, Emojis & HSL Color Picker

- **Full Category Builder:** Create, edit, and delete custom categories directly from **Settings** or inline while creating/editing a goal.
- **Icon & Emoji Support:** Choose from preset vector icons, preset emojis, or any emoji from your keyboard.
- **Custom HSL & Hex Color Picker:** Fine-tune Hue, Saturation, Brightness, or enter any 3- or 6-digit Hex code with automatic contrast-safe text/icon legibility.
- **Safe Deletion:** Deleting a custom category safely moves affected goals to the built-in _Personal_ category.

### Adaptive Themes & Dedicated Settings Tab

- **System, Light & Dark Modes:** Switch themes anytime in the new **Settings** tab with automatic status bar and surface adaptation.
- **About & Local-First Privacy Card:** View app version and privacy guarantees right inside Settings.

### Welcome Onboarding, Starter Goals & Editor Polish

- **5-Slide Welcome & Feature Guide:** Introduces goals, streaks, analytics, reminders, and customization on first launch, and remains accessible anytime from Settings.
- **6 Pre-Loaded Starter Goals:** New installs start with 6 one-time and recurring sample goals dated from install day so users can explore streaks and analytics immediately.
- **Dedicated Full-Screen Goal Editor:** Replaces the legacy edit modal with an unsaved-changes guard on back navigation, plus modern animated popups and toast feedback.
- **Refreshed Brand Identity:** Updated app icon, adaptive monochrome icon, notification icon, and splash screen.
