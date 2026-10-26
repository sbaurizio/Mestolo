# Mestolo

*[Leggi in italiano](README.it.md)*

Anna's personal recipe book. Every day it suggests a dish she has already cooked, keeps a calendar of
what she cooked and when, and collects every recipe with its link and photos.
Italian and English, light and dark theme.

## Privacy

- Everything (dishes, links, photos) stays **on the phone only**, in the app's private storage.
- The Android app has **no Internet permission**: it cannot send data anywhere.
- No account, no server, no analytics. Android cloud backup is turned off.
- Photos are resized and re-encoded, which strips hidden metadata such as the GPS location.
- Recipe links open in the phone's browser, and only if they start with `http(s)://`.
- To move to a new phone: *Private → Save backup* creates a file that you keep wherever you like.

## Features

- **Home**: a greeting that follows the time of day ("Good morning / Hi / Good evening, Anna")
  and today's idea, picked at random from the dishes already cooked. "Another" shows a different one.
- **Calendar**: month view with a dot on every day something was cooked; tap a day to see what.
- **Recipe book**: every dish ever cooked, with search and sorting (most cooked, recent, A–Z).
- **+ button**: log a dish with an optional recipe link and photos (camera, gallery or paste).
- Swipe left and right between the three sections.
- **Theme**: the sun/moon button at the top of Home switches light and dark;
  *Private → Theme* also offers "Automatic", which follows the phone setting.
- **Language**: follows the phone (Italian or English) and can be changed in *Private → Language*.

## Installing the APK on the phone

1. Copy `dist/Mestolo.apk` to the phone (USB cable, Drive, or an email to yourself).
2. Open it on the phone. Android asks to allow installs from that source: allow it just this once.
3. Open **Mestolo** from the app drawer.

## Project layout

- `public/` the web app (HTML, CSS and JavaScript, no external dependencies)
  - `js/logic.js` pure logic plus Italian and English texts
  - `js/db.js` IndexedDB storage · `js/photos.js` photos · `js/theme.js` theme · `js/app.js` interface
- `android/` Android project generated with Capacitor
- `tests/` automated tests (`npm test`)
- `scripts/` icons (`make-icons.ps1`) and Capacitor copy step (`copy-vendor.mjs`)

## Development

```bash
npm test
```

```bash
npm start
```

Then open http://localhost:8080. To rebuild the APK after a change:

```bash
npm run android:sync
```

then run `android\gradlew.bat assembleRelease` with `JAVA_HOME` and `ANDROID_HOME` pointing into `tools/`.
If the project folder's path contains spaces, the Android tools may fail: run them from the
Windows short (8.3) path of the folder, which you can print with `cmd /c for %I in (.) do @echo %~sI`.

**Important:** the signing key is `tools/mestolo-release.jks` and its password is in `android/keystore.properties`.
Keep both safe: future updates must be signed with the same key to install over the app without losing data.
Never share them or put them in git (both are already ignored).
