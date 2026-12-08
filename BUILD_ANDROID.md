# Building the HIVE FITNESS Android APK & Google Play App Bundle (AAB)

The native Capacitor Android project for **HIVE FITNESS** (`com.hivefitness.app`) is scaffolded in `/android/` with:
- Configured App Name: **HIVE FITNESS** (`android/app/src/main/res/values/strings.xml`)
- Launcher Icons (`mipmap-mdpi` through `mipmap-xxxhdpi` `ic_launcher.png`, `ic_launcher_round.png`, `ic_launcher_foreground.png`)
- Splash Screen (`android/app/src/main/res/drawable/splash.png` + `capacitor.config.json`)
- Shared Backend Sync via `VITE_API_BASE_URL` in `src/lib/api.ts`

> **Why an APK/AAB binary is not pre-built inside this workspace:**
> Java Development Kit (`JDK 17+`), Android SDK / `ANDROID_HOME`, and Gradle are not installed in this web container environment, and production Play Store signing requires your own release keystore (`.jks`).

---

## Prerequisites (Local Machine or CI Runner)

1. **Node.js 20+** and npm
2. **Java Development Kit (JDK 17 or 21)** (`JAVA_HOME` configured)
3. **Android Studio** (or Android SDK Command-Line Tools with **Android API 34+**, Build-Tools, and Platform-Tools)

---

## Step 1: Point the Mobile Bundle to Your Live Backend Server

The Android WebView loads static assets locally (`https://localhost` inside Capacitor), so API requests must point to your deployed HIVE FITNESS backend URL:

```bash
VITE_API_BASE_URL=https://your-hive-fitness-backend.example.com npm run build
npx cap sync android
```

All Member, Staff, and Admin sessions use Bearer token headers (`Authorization: Bearer <token>`) and stay synchronized in real time with the same SQLite database used by the web portal.

---

## Step 2: Build an Installable Android APK (Debug / Direct Sideload)

```bash
cd android
./gradlew assembleDebug
```

Output APK:
`android/app/build/outputs/apk/debug/app-debug.apk`

Install on a connected Android device with USB Debugging enabled:
```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

---

## Step 3: Build a Signed Release APK & Google Play App Bundle (AAB)

1. Generate a signing keystore (keep this file and passwords private, never commit to git):
```bash
keytool -genkey -v -keystore hive-fitness-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias hivefitness
```

2. Configure signing in `android/app/build.gradle` (or pass signing properties via Gradle/CI secrets), then build:

- **Signed Release APK**:
```bash
cd android
./gradlew assembleRelease
# Output: android/app/build/outputs/apk/release/app-release.apk
```

- **Google Play Store App Bundle (AAB)**:
```bash
cd android
./gradlew bundleRelease
# Output: android/app/build/outputs/bundle/release/app-release.aab
```

---

## Instant Browser-to-Android Installation (PWA)

Even before compiling the native `.apk`, **HIVE FITNESS** is configured as a standalone Progressive Web App (`vite-plugin-pwa` + `dist/manifest.webmanifest` + `dist/sw.js`). Open the live website on **Android Chrome** and tap **Install App** (or Chrome menu -> **Add to Home screen**) to install it as a standalone mobile app connected directly to the live backend.
