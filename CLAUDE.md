# Froggy MIDI Sound Lab: working rules

- **Music and Sound FX stay in step.** Any change that can apply to both the Music (.uge) side and the
  Sound FX (.vgm) side is made on both, in the same release: menus, right-click options, effects,
  editing tools, file handling, checks, hotkeys and the manual. If something only makes sense on one
  side (for example pages or tempo for music, or frames for Sound FX), say so in the release notes.
- The whole editor is `app/index.html`. The desktop shell is `main.js` (native dialogs, menu, updates)
  plus `preload.js` (the `window.froggyDesktop` bridge).
- Every release: bump `version` in package.json, then commit and push an annotated tag
  (`git tag -a vX.Y.Z -m "vX.Y.Z"` and `git push --follow-tags`); GitHub Actions builds the installer.
