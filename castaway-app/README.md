# Castaway for iPhone, iPad and Android

Packages the game in `../castaway` as an app (Capacitor). The game is copied in at build time, so change it there, not here.

- `npm ci && npm run sync` copies the game into both projects.
- Android: `cd android && ./gradlew assembleDebug` gives an installable APK.
- iPhone and iPad: GitHub builds it on a Mac (`.github/workflows/castaway-app.yml`), starts it on an iPhone and an iPad simulator and keeps pictures.
- TestFlight: with an Apple Developer account, make the app in App Store Connect with the bundle ID `com.tenislands.castaway`, then add four repository secrets: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`. The next push sends a build to TestFlight.

Saved games are kept on the device. Settings, "Move your game to another device" carries one across as a code.
