# PACT Android Pilot Readiness Checklist

Before distributing the APK to 30–50 pilot participants, run these checks on **multiple physical Android devices** using an Expo development or preview build (`eas build --platform android --profile development` or `--profile preview`). Do **not** rely on Expo Go for background GPS validation.

## Local verification on 15 December 2026

All four workspaces passed typechecking. Lint, 67 backend tests, 6 mobile tests, the admin and backend builds, and Android Hermes export passed. The mobile tests use mocked location and storage interfaces.

A clean Expo prebuild and local Gradle 8.2 build produced `dist/PACT-arm64-local.apk` (ignored by Git). The default Gradle 8.3 download timed out. Android SDK tools verified the APK signature, package name and location permissions. This debug-signed build uses the emulator API address and has no Maps key. Use it only for local build verification. No physical device checks have been completed.

## 1. Build & Environment
- [ ] Run the [repository verification steps](../README.md#verification) from a clean install. Use a dedicated test project for the backend integration suite.
- [ ] Set `EXPO_PUBLIC_API_URL` to your deployed Render/HTTPS backend URL (`https://<backend>/api/v1`).
- [ ] Set `GOOGLE_MAPS_ANDROID_API_KEY` in the Android build environment. Restrict the Maps SDK for Android key to `app.pact.mobile` and the build signing certificate. Without it, the run screen displays metrics and records GPS with a map-unavailable notice.
- [ ] Set `NEXT_PUBLIC_API_URL` for the admin dashboard and verify it points to the same backend as the mobile build.
- [ ] Verify `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` are **absent** from `apps/mobile` and any `EXPO_PUBLIC_*` env vars.
- [ ] Set `DEMO_TOPUP_ENABLED=true` on the pilot backend so participants can add clearly labelled `[DEMO]` simulated funds.
- [ ] Build the preview APK from `apps/mobile` with `npx eas-cli build --platform android --profile preview`. Verify the API URL and map on the installed build.

## 2. Physical Android Device Verification
- [ ] **Permissions:** Foreground + "Allow all the time" background location prompt displays clear PACT rationale; denying permission shows actionable message without crashing.
- [ ] **Outdoor GPS accuracy:** Walk/run a measured 1.0+ km route outdoors and verify server-computed `distanceMeters` matches expected distance within normal GPS tolerance.
- [ ] **Screen lock & backgrounding:** Start a run, lock the screen and switch apps for 10+ minutes; confirm persistent Android foreground service notification stays visible and GPS points continue recording into SQLite.
- [ ] **Battery optimization:** Test on at least two OEMs (e.g. Pixel + Xiaomi/Samsung/OnePlus) to verify OEM battery savers do not silently kill `PACT_BACKGROUND_RUN_TRACKING`.
- [ ] **Network loss & recovery:** Turn on Airplane Mode (or disable Wi-Fi/mobile data) mid-run, collect GPS points, reconnect, and verify SQLite drains unsynced batches with zero duplicate `GpsPoint` rows.
- [ ] **Offline finish and review:** Queue over 100 samples. Try finishing offline, then retry after reconnecting. Verify the complete route is stored before settlement. Repeat with a technical issue and verify the reviewer can inspect the last point.
- [ ] **Process termination & recovery:** Force-close / relaunch app mid-run; confirm active session banner recovers local GPS points and lets the user finish or report a technical interruption (`under_review`).
- [ ] **Timezone edge cases:** Create commitments across local timezone (`Asia/Kolkata` and another IANA zone) and verify 2-hour cutoff and 20-minute grace window display and enforce correctly.
- [ ] **Full loop:** Register → demo top-up → cancel before cutoff → complete qualifying run → fail short run (charity allocation) → report technical issue → admin approve/reject in `apps/admin`.
