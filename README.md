# Goal Management 🚀

<a id="overview"></a>
A premium, highly-gamified application designed to help users establish habits, manage short-term actions, and track long-term goals. Built with a sleek, futuristic **Deep Space Dark** aesthetic, this app blends productivity tracking with game-like reward mechanics (such as streak tracking, visual activity timelines, and real-time completion analytics).

## Table of Contents

- [Overview](#overview)
- [Features](#features)
  - [Gamified Streak Tracker](#gamified-streak-tracker)
  - [High-Fidelity Analytics](#high-fidelity-analytics)
  - [Focus Board](#focus-board)
  - [Advanced Goal Customization & Categories](#advanced-goal-customization)
  - [Recurring Habits vs. Standard Tasks](#recurring-vs-standard)
- [Architecture & Tech Stack](#architecture-tech-stack)
- [Design System (Theme.ts)](#design-system)
- [Directory Structure](#directory-structure)
- [Getting Started](#getting-started)
- [Data Models & Context](#data-models-and-context)
- [License](#license)

<a id="features"></a>

## 🌟 Features Overview

<a id="gamified-streak-tracker"></a>

### 1. ⚡ Gamified Streak Tracker

Keep your momentum alive! The dashboard features an active daily streak system:

- **Intense Flame Orange Glow:** Represents your active consecutive completion days.
- **7-Day Activity Matrix:** A visual grid showing the last 7 calendar days with dynamic states—ticks for successful days, glowing pulses for today's focus, and empty slots for remaining goals.
- **Trophy System:** Automatically calculates and displays your **Longest Streak** all-time using local storage.

<a id="high-fidelity-analytics"></a>

### 2. 📊 High-Fidelity Analytics

- **Interactive Progress Rings:** A custom-rendered SVG circular indicator representing your daily completion percentage in real-time.
- **Metrics Grid:** Quick-glance metrics for **Total Goals**, **Completed**, and **Pending** items.

<a id="focus-board"></a>

### 3. 🎯 Focus Board

- A minimalist section showing the top three pending goals to reduce cognitive overload.
- Toggle-complete buttons let you tick goals off directly from the home feed without jumping between views.

<a id="advanced-goal-customization"></a>

### 4. 🗂️ Advanced Goal Customization & Categories

- **Prioritization:** Assign goals `Low`, `Medium`, or `High` priority, color-coded instantly in the interface.
- **Smart Category Management:** Group goals into default categories (`Personal`, `Work`, `Health`, `Finance`) or create your own custom categories with personalized names, color palettes, and any icon from the **Ionicons** suite.
- **Cascading Deletion Safe-guards:** Deleting a custom category automatically re-routes its active goals to the `Personal` fallback category to protect your data.

<a id="recurring-vs-standard"></a>

### 5. 🔄 Recurring Habits vs. Standard Tasks

- **Standard Tasks:** Simple one-off actions that mark as completed permanently.
- **Recurring Goals:** Dynamically reset daily! Complete them multiple times, and the app will track historical timestamps, daily completion statuses, and overall trends.
- **Timelined Logs:** View a comprehensive feed of every single completion event for each goal (complete with date & exact hour/minute). The app supports removing individual logging mistakes.

<a id="architecture-tech-stack"></a>

## 🛠️ Architecture & Tech Stack

- **Framework:** [Expo v58.0.0](https://docs.expo.dev/) (React Native)
- **Navigation:** [Expo Router v2](https://docs.expo.dev/router/introduction/)
- **Data Persistence:** [@react-native-async-storage/async-storage v2](https://github.com/react-native-async-storage/async-storage)
- **Animation & Visuals:** `react-native-reanimated`, custom HSL tailored gradients, and premium custom shadows (`Theme.ts`)
- **Icons:** `@expo/vector-icons` (Ionicons)
- **Language:** TypeScript

<a id="design-system"></a>

## 🌌 The Design System (`Theme.ts`)

The app uses a carefully curated **Deep Space Dark** palette to provide an immersive and modern visual experience:

- **Background:** `#090d16` (Deep Space Dark)
- **Card Elements:** `#131b2e` (Slate Card) & `rgba(19, 27, 46, 0.75)` (Glassmorphism card overlays)
- **Primary Brand Glow:** `#6366f1` (Indigo 500)
- **Vibrant Accent Glow:** `#06b6d4` (Cyan 500)
- **Flame Accent:** `#ff6b00` (Intense Orange) / `#ff9e00` (Yellow-Orange Glow)

<a id="directory-structure"></a>

## 📁 Directory Structure

```text
├── assets/                  # App icon, splash screens, and static images
├── src/
│   ├── app/                 # Expo Router file-based screens
│   │   ├── _layout.tsx      # Main application entry point & Provider wrapper
│   │   ├── (tabs)/          # Tab navigation directory
│   │   │   ├── _layout.tsx  # Bottom tab controller styling
│   │   │   ├── index.tsx    # Gamified Dashboard / Stats
│   │   │   ├── all.tsx      # Goals library with Search, Filter & Sort
│   │   │   └── add.tsx      # Interactive Add Goal Form
│   │   └── goal/
│   │       └── [id].tsx     # In-depth Goal Analytics & Completion Logs
│   ├── components/          # Reusable UI widgets
│   │   ├── CircularProgress.tsx  # Custom SVG progress tracker
│   │   ├── GoalEditModal.tsx     # Animated goal properties modal
│   │   └── Theme.ts         # Central design tokens & shadows
│   └── context/
│       └── GoalContext.tsx  # Core state machine, CRUD operations, & streak logic
├── package.json             # NPM package scripts & dependencies
└── tsconfig.json            # TypeScript configuration compiler flags
```

<a id="getting-started"></a>

## 🚀 Getting Started

Follow these steps to set up and run the project locally on your system:

### 1. Prerequisites

Ensure you have [Node.js](https://nodejs.org/) installed. We recommend installing the [Expo Go](https://expo.dev/go) app on your physical iOS or Android device for instant previewing.

### 2. Installation

Clone the repository and install all dependencies:

```bash
npm install
```

### 3. Start Development Server

Launch the Expo development server:

```bash
npm run start
```

### 4. Running on Emulators or Devices

- **Physical Device:** Scan the QR code printed in the terminal using your phone's camera (iOS) or the Expo Go App (Android).
- **Android Emulator:** Press `a` in the terminal to launch on an active Android Studio emulator.
- **iOS Simulator:** Press `i` in the terminal to launch on an Apple Xcode simulator.
- **Web Browser:** Press `w` to spin up the web-compatible dashboard in your browser.

<a id="data-models-and-context"></a>

## 💾 Data Models & Context

### Goal Interface

```typescript
export interface Goal {
  id: string;
  title: string;
  description: string;
  completed: boolean; // For standard: boolean. For recurring: dynamically calculated as "completed today"
  priority: 'low' | 'medium' | 'high';
  category: string; // ID of the Category
  createdAt: string; // ISO string
  isRecurring: boolean; // Habit vs Task flag
  completedDates: string[]; // ISO timestamps of completions history
}
```

### Category Interface

```typescript
export interface Category {
  id: string;
  label: string;
  icon: string; // Ionicons glyph name
  color: string; // Custom color hex
  isCustom?: boolean; // Distinguishes system categories from user categories
}
```

<a id="license"></a>

## 🔒 License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
