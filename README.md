# Froggy MIDI Sound Lab

MIDI keyboard → Game Boy music (`.uge`) and sound effects (`.vgm`) for GB Studio.
Desktop app (Electron) with a one-click **Update** button.

- The whole editor is `app/index.html` (it also still works opened straight in Chrome or Edge).
- `main.js` / `preload.js` are the desktop shell: window, MIDI permission, native Save/Open
  (your linked `.uge` stays linked between sessions) and updates from GitHub Releases.

## Releasing a new version

```
npm run release          # bumps 19.0.0 -> 19.1.0, commits, tags v19.1.0 and pushes
```

GitHub Actions (`.github/workflows/release.yml`) then builds the Windows installer and the Mac app
and publishes them as a Release (about 5–10 minutes). Installed apps show **⬇ Update to v19.1.0**.
Use `npm version patch` / `npm version major` + `git push --follow-tags` for other bumps.

## Running from source

```
npm install
npm start
```

## Notes

- The repo must be **public** for the in-app updater to see releases without a password.
- Windows: the installer isn't code-signed, so the first install shows a SmartScreen
  "Windows protected your PC" box → **More info → Run anyway**. Updates install silently after that.
- Mac: the app isn't signed/notarized, so the Update button opens the download page instead of
  installing in place. First launch: right-click the app → **Open**.
