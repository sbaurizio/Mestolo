<p align="center">
  <img src="public/icons/icon-512.png" alt="Mestolo logo" width="128" height="128">
</p>

<h1 align="center">Mestolo</h1>

<p align="center"><em>Ladle · the Italian word for the kitchen ladle</em></p>

<p align="center">The private recipe book: what you cooked, when, and an idea for today.</p>

<p align="center">
  <a href="https://github.com/sbaurizio/Mestolo/releases/latest"><img src="https://img.shields.io/badge/download-APK-FFB59E" alt="Download APK"></a>
  <img src="https://img.shields.io/badge/Android-3A2D29" alt="Android">
  <img src="https://img.shields.io/badge/license-GPL--3.0-3A2D29" alt="GPL-3.0">
</p>

<p align="center">English | <a href="README.it.md">Italiano</a></p>

<p align="center">
  <img src="docs/screenshots/home.webp" alt="Home with today's idea" width="200">
  <img src="docs/screenshots/add.webp" alt="Adding a dish" width="200">
  <img src="docs/screenshots/calendar.webp" alt="Calendar" width="200">
  <img src="docs/screenshots/book.webp" alt="Recipe book" width="200">
</p>

Made for mum and grandma, keepers of the family recipes. Mestolo remembers what you cooked so you
don't have to: a fresh idea every day from dishes you already love, a calendar of what landed on the
table and when, and every recipe with its link and photos. Italian and English, light and dark theme.

## Privacy

- Everything (dishes, links, photos) stays **on the phone only**, in the app's private storage.
- The Android app has **no Internet permission**: it cannot send data anywhere.
- No account, no server, no analytics. Android cloud backup is turned off.
- Photos are resized and re-encoded, which strips hidden metadata such as the GPS location.
- Recipe links open in the phone's browser, and only if they start with `http(s)://`.
- To move to a new phone: *Private → Save backup* creates a file that you keep wherever you like.

## Features

- **Home**: a greeting that follows the time of day with your name ("Good morning / Hi / Good evening, Anna"), asked on first launch and changeable in *Private → Your name*,
  and today's idea, picked at random from the dishes already cooked. "Another" shows a different one.
- **Calendar**: month view with a dot on every day something was cooked; tap a day to see what.
- **Recipe book**: every dish ever cooked, with search and sorting (most cooked, recent, A–Z).
- **+ button**: log a dish with an optional recipe link and photos (camera, gallery or paste).
- Swipe left and right between the three sections.
- **Theme**: the sun/moon button at the top of Home switches light and dark;
  *Private → Theme* also offers "Automatic", which follows the phone setting.
- **Language**: follows the phone (Italian or English) and can be changed in *Private → Language*.

## Installing the APK on the phone

1. On the phone, open this repository's **Releases** page and download `Mestolo-x.y.z.apk` from the latest release
   (or copy a locally built `dist/Mestolo.apk` with a USB cable, Drive, or an email to yourself).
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

### Publishing a new version

Pushing a tag like `v1.2.0` runs `.github/workflows/release.yml`: it tests the app, builds the signed APK
and publishes it as a GitHub Release. The version shown in Android comes from the tag. The workflow needs four
repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | the signing key file, base64-encoded |
| `ANDROID_KEYSTORE_PASSWORD` | `storePassword` from `android/keystore.properties` |
| `ANDROID_KEY_ALIAS` | `keyAlias` from `android/keystore.properties` |
| `ANDROID_KEY_PASSWORD` | `keyPassword` from `android/keystore.properties` |

```bash
git tag v1.0.0
```

```bash
git push origin v1.0.0
```

**Important:** the signing key is `tools/mestolo-release.jks` and its password is in `android/keystore.properties`.
Keep both safe: future updates must be signed with the same key to install over the app without losing data.
Never share them or put them in git (both are already ignored).

## Credits

Created and maintained by **sbaurizio**.
Built with the help of Claude (Anthropic) as an AI coding assistant.

## License

Copyright (C) 2026 sbaurizio

Mestolo is free software: you can redistribute it and/or modify it under the terms of the
[GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3
of the License, or (at your option) any later version. It is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; see the license for details.
