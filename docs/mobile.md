# Phones and tablets

LearnHarness runs its server (agents, records, keys) on your own computer. A phone or tablet is a screen for that server: the browser, a home-screen app, or the Android app in [`mobile/`](../mobile/). Nothing runs offline on the phone; the computer must be awake with the server running.

## 1. Start the server on your computer

Remote access needs an access token: with `LH_REMOTE_TOKEN` set, every page and API request must be signed in. Without it, browser-only mode trusts anyone who can reach the port, so **never listen beyond localhost without a token**.

**Windows:** from the repository folder, run

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-mobile-server.ps1
```

The first run creates a random token in `.env.local`, installs, builds, and prints the token and the addresses to use. Add `-UseDesktopData` to share the desktop app's records and keys (`%APPDATA%\LearnHarness`); quit the desktop app first, because two servers must never write the same records. Add `-Rebuild` after pulling updates. When Windows asks about the firewall, allow Node.js on private networks.

**macOS / Linux:**

```bash
echo "LH_REMOTE_TOKEN=$(node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))")" >> .env.local
npm ci && npm run plugins:setup && npm run build
npm run serve:remote        # next start -H 0.0.0.0
```

Keep the computer from sleeping while you use it (screen off is fine).

## 2. Reach it from the phone

| Where you are | Address | Notes |
| --- | --- | --- |
| Same Wi-Fi | `http://192.168.x.x:3000` | Simplest. |
| Anywhere, via [Tailscale](https://tailscale.com) | `http://100.x.y.z:3000` (the computer's Tailscale IP) | Install Tailscale on both and sign in to the same account. Traffic is encrypted by Tailscale. |
| Anywhere, with HTTPS | `https://<computer>.<tailnet>.ts.net` | Run `tailscale serve --bg 3000` once and add that name to `LH_ALLOWED_HOSTS` in `.env.local`. Needed for **dictation**: phones only allow the microphone on HTTPS pages. |

IP addresses are always accepted as host names; any other name must be listed in `LH_ALLOWED_HOSTS`. Do not expose the port to the public internet.

The first visit asks for the access token; the phone then stays signed in for a year. Changing the token signs every device out.

## 3. Use it like an app

- **iPhone / iPad:** open the address in Safari → Share → **Add to Home Screen**. It opens full-screen with the LearnHarness icon.
- **Android:** install the APK built from [`mobile/`](../mobile/README.md), or in Chrome use ⋮ → **Add to Home screen**.

## Layout

Below 768px wide the sidebar becomes a drawer (☰ at the top left), toolbars collapse to icons, and Settings opens full-screen. Tablets use the desktop layout. Desktop-only features stay desktop-only: file paths on the phone refer to the computer's disk, and keyboard shortcuts need a keyboard.
