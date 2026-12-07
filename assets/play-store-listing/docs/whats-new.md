# Goal Management v2.1.2 — What's New (Play Store Release Notes)

## 1. Ready-to-Paste Play Store "What's new" Text (Under 500 Characters)

Use the block below directly in Google Play Console's **Release notes (en-US)** field (maximum 500 characters):

```text
<en-US>
What's New in v2.1.2:
• Optional Google Drive Sync & Guest Mode: Auto-sync goals, streaks & categories across devices in your private Google Drive App Data folder, or stay 100% offline as a Guest.
• Completion Trend & Visual Insights: Inspect Week/Month/Quarter/Year bar charts, single-goal activity Heatmaps, Weekday rhythm, Adherence breakdown & 6-month Pace.
• Battery Optimization Helper for reliable Android alarms, UI & bug fixes, and smaller app download size.
</en-US>
```

---

## 2. Detailed Summary of New Features Added in v2.1.2

### Optional Google Drive Auto-Sync & Offline Guest Mode

- **Choose Your Mode on Welcome or Settings:** Start immediately as a **Guest User** (100% offline, zero sign-in) or connect a **Google Account** to back up and sync across devices.
- **Private Google Drive App Data (`drive.appdata`):** Cloud backups are stored strictly in this app's private hidden App Data folder inside your own Google Drive—never developer servers or your visible Drive files.
- **Offline Queue & Smart Conflict Merge:** Edits made offline queue automatically and sync when reconnected, with a clear conflict resolver (*Merge Both*, *Use Cloud Backup*, or *Keep This Device*) and one-tap *Delete Backup* in Settings.

### Completion Trend & Visual Insights (Single-Goal Analytics)

- **Interactive Completion Trend Bar Chart:** View completed days or Adherence Rate % across **Week**, **Month**, **Quarter**, and **Year** windows with pagination, window average line, and tap-to-inspect details.
- **Visual Insights Card (3 Tabs):**
  - **Heatmap:** 6M / 1Y scrollable single-goal daily activity grid with Done, Missed, Skip, and Next states and tap-to-inspect day details.
  - **Weekday:** Sun–Sat consistency bar chart highlighting your *Best* and *Focus* weekdays.
  - **Breakdown / Pace:** Scheduled adherence donut chart (*Completed / Skipped / Missed*) alongside a 6-month cumulative completions pace curve.

### Reliability, Bug Fixes & Smaller App Size

- **Android Battery Optimization Guidance:** Detects battery optimization status and offers a one-tap shortcut to *Unrestricted* battery settings so reminders and background sync run on time.
- **Smaller Play Store Download & Bundle Size:** Excludes unused optional native packages and unused Fresco image decoders, strips non-English library resources, and keeps R8 minification & resource shrinking enabled.

---

## 3. Previous Highlights (v2.1.1, v2.1.0 & v2.0.0)

### Flexible Repeat Schedules, Calendar Backfill & Exact Alarms (v2.1.1)

- **Google Calendar-Style Repeat Rules:** Repeat goals every *N* days, weeks, months (specific day 1–31, *Last day of month*, or *Nth weekday*), or years with custom start/end limits, per-goal streaks, and **Adherence %**.
- **Interactive Calendar Backfill & Skip Day:** Mark missed past days complete or mark **Skip Day** rest days to preserve per-goal streaks.
- **Multi-Reminders & Exact Alarms:** Up to 10 reminders per goal, Repeat-synced offsets (`1 day before`, `1 week before`), Monthly `1st–31st` auto-fallback, country-specific **Weekends & Weekdays**, and in-app **Privacy Policy**.

### Data Backup, Custom Categories & Adaptive Themes (v2.1.0 & v2.0.0)

- **JSON Backup & Restore (v2):** Export, share, preview, merge, or replace `.json` backups anytime.
- **Category Builder & Themes:** Custom icons, emojis, HSL + Hex color picker, System/Light/Dark modes, and starter goals.
