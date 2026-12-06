# Goal Management v2.1.1 — What's New (Play Store Release Notes)

## 1. Ready-to-Paste Play Store "What's new" Text (Under 500 Characters)

Use the block below directly in Google Play Console's **Release notes (en-US)** field (maximum 500 characters):

```text
<en-US>
What's New in v2.1.1:
• Flexible Repeat Schedules: Set every N days, weeks, months (last day or Nth weekday), or years with custom start/end limits, per-goal streaks & adherence %.
• Calendar Backfill & Skip Day: Mark missed past days done or skip rest days without breaking streaks.
• Multi-Reminders & Exact Alarms: Up to 10 reminders per goal, Repeat-synced offsets (1d / 1w before), Monthly 1st–31st & reliable exact alarms.
• Country Weekends, Normal/Repeat filters & In-App Privacy Policy.
</en-US>
```

---

## 2. Detailed Summary of New Features Added in v2.1.1

### Flexible Repeat Schedules & Per-Goal Adherence

- **Google Calendar-Style Repeat Rules:** Repeat goals every *N* days, weeks, months (specific day 1–31, *Last day of month*, or *Nth weekday* such as *2nd Tuesday* or *Last Friday*), or years.
- **Custom Start & End Bounds:** Choose a *Starts On* date and end *Never*, *On a specific date*, *After N scheduled occurrences*, or *After N completions*.
- **Per-Goal Consistency Analytics:** Track individual **Goal Streak**, **Best Streak**, and **Adherence %** on the Goal Details screen.
- **Smart Today Filtering:** The Dashboard Progress Ring and Focus Board surface one-time goals alongside Repeat goals scheduled or active today, while **All Goals** adds `All Types`, `Normal`, and `Repeat` filter chips plus `Next: <date>` badges.

### Interactive Calendar Backfill & Skip Day

- **Past-Day Completion Toggling:** Tap any past or current day on a goal's monthly calendar to mark missed days complete or undo mistakes.
- **Skip / Rest Days:** Mark scheduled days as **Skip Day** to preserve your per-goal streak on rest days without counting them as missed.

### Multi-Reminders, Lead-Time Offsets & Exact Alarm Reliability

- **Up to 10 Distinct Reminders per Goal:** Add multiple reminder schedules per goal with automatic duplicate prevention.
- **Match Repeat Schedule + Offsets:** Sync reminders automatically with a Repeat goal's dates—on the scheduled day, *1 day before*, *1 week before*, or any custom 0–365 day offset.
- **Monthly 1st–31st Auto-Fallback:** Schedule monthly reminders on any date from the 1st through 31st; shorter months automatically adjust (e.g., Feb 28/29 or Apr 30).
- **Reliable Exact-Alarm Delivery (Android):** Uses `alarmClock` scheduling, foreground/boot/update reconciliation, and an in-app **Exact Reminder Timing** permission helper.

### Weekends & Weekdays + In-App Privacy Policy

- **Country-Specific Weekends:** Configure your Weekends & Weekdays in Settings (e.g., *Sat & Sun*, *Fri & Sat*, *Fri Only*, or custom days) to power `Weekdays` and `Weekends` presets everywhere.
- **Full In-App Privacy Policy:** Tap **About & Privacy** in Settings to read the complete offline Privacy Policy and Google Play Data Safety overview.

---

## 3. Previous Highlights (v2.1.0 & v2.0.0)

### Data Backup, Export & Restore (JSON v2)

- **Save & Share Backups:** Export goals, Repeat rules, skipped dates, completion history, streak records, custom categories, reminder schedules, theme preference, and weekend settings as a `.json` file or share via WhatsApp, Telegram, Gmail, or Google Drive.
- **Live Preview & Safe Merge / Replace:** Inspect counts before importing, then choose **Merge with Existing Data** or **Replace All Data** with automatic reminder rescheduling.

### Custom Categories, Adaptive Themes & Onboarding

- **Full Category Builder:** Create, edit, and delete custom categories with vector icons, keyboard emojis, and a live HSL + Hex color picker.
- **System, Light & Dark Modes:** Automatic surface adaptation across all screens, plus a 5-slide Welcome & Feature Guide and 6 starter goals.
