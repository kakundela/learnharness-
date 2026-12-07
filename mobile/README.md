# LearnHarness mobile shell

A small native app (Capacitor) that opens a LearnHarness server running on your own computer. It holds no learning data and runs no agents: on first launch you enter the server address, and from then on it opens straight into LearnHarness. **Switch server** at the bottom of the sidebar returns to the address screen.

Set up the server first: see [docs/mobile.md](../docs/mobile.md).

## Android

**Build on GitHub (no tools needed):** in your fork's **Actions** tab, enable workflows if asked, open **Android APK**, and choose **Run workflow**. When the run finishes, download **LearnHarness-android** from its Artifacts, unzip it, and open `app-debug.apk` on the phone (allow installing from that source when asked).

**Build locally** (Node 24+, JDK 21, Android SDK):

```bash
cd mobile
npm ci
npm run android:apk      # → android/app/build/outputs/apk/debug/app-debug.apk
```

The app allows plain `http://` so a LAN or Tailscale IP works, and asks for the microphone when you first dictate (dictation needs an `https://` server address).

## iOS

Building an iOS app needs a Mac with Xcode and an Apple developer signature. Without one, use Safari → Share → **Add to Home Screen**, which opens LearnHarness full-screen with its icon. With a Mac: `npx cap add ios`, add `NSMicrophoneUsageDescription` and an App Transport Security exception for your server to `ios/App/App/Info.plist`, then open `ios/App/App.xcodeproj` in Xcode.

## Files

- `www/index.html`: the connect screen (address entry, reachability check, saved address).
- `capacitor.config.json`: app id, user-agent marker `LearnHarnessMobile` (the web app shows **Switch server** when it sees it), navigation allowed to any server address.
- `android/`: the generated Android project, with microphone permissions and LearnHarness icons.
