# Mobile inline audio player

## What this is

Notes with an audio attachment (MP3, M4A, WAV, …) now show a minimal
inline player inside the Android app, instead of only a share/download
link. The player is a custom control — one round play/pause button, a
slim progress line (tap to seek) and a small time readout — not the
browser's native `<audio controls>` bar. The hidden `<audio>` element is
driven from JavaScript. The player reuses the same authenticated loading
path as protected images: native code fetches the resource blob with the
session token and hands the WebView a data URL.

## Why mobile needed its own implementation

The mobile editor deliberately disables the `FileAttachment` node
(`file: false` in `LocalTiptapEditor`) and `resolveMobileAttachmentContent`
converts attachment nodes into plain resource links — the stable native
schema, also used by iOS. The web app upgrades those links back into
`FileAttachment` nodes on load and renders its own player; mobile did not.

This change adds the same upgrade, audio-only, on the mobile side, plus a
WebView node view that renders the player. Nothing else changes.

## Files changed

| File | Change |
| --- | --- |
| `apps/mobile/src/lib/mobile-audio-attachment-content.ts` | **New.** `restoreMobileAudioAttachments(doc)` — converts standalone audio attachment links back into `FileAttachment` nodes. Audio only: PDFs, documents, images and ordinary web links are returned untouched. |
| `apps/mobile/src/lib/mobile-audio-attachment-content.test.ts` | **New.** Unit tests for the helper (5 cases). |
| `apps/mobile/src/components/MobileAudioAttachment.tsx` | **New.** `createMobileAudioAttachmentExtension(loadResource, locale, theme)` — extends the shared `FileAttachment` node with a DOM node view that renders a minimal custom player (round play/pause button, slim seekable progress line, small time readout). The `<audio>` element stays hidden and is driven from JavaScript; audio bytes come from `loadResource` (the same data-URL loader protected images use). Non-audio nodes fall back to a plain attachment link. Visibility is driven by `style.display` only — the `hidden` attribute alone does not hide an element that also carries an inline display style, which is how the loading spinner used to keep spinning after the audio was ready. The player label drops the `附件：` prefix so the bare filename shows. |
| `apps/mobile/src/components/LocalTiptapEditor.tsx` | Wiring only: creates the audio extension, passes it as `file:` (was `false`), and applies `restoreMobileAudioAttachments` after `prepareNativeEditorContent` in the three content-preparation sites (initial content, `setContent`, viewer sync). |
| `packages/shared/src/mobile-editor.ts` | **Additive only.** Adds an `audio.loadFailed` string to all nine locales, next to the existing `image` strings. No existing string or behaviour changed. |
| `assets/brand/edgeever-icon.svg` | **Fork-only redesign.** The user's notebook-and-pen icon (her raster, cropped to the cream tile, 1024px; the SVG embeds the raster as base64 so `prepare:mobile:icons` regenerates the same PNG). |
| `apps/mobile/assets/adaptive-icon-transparent.svg`, `apps/mobile/assets/adaptive-icon-foreground.svg` | **Fork-only.** The same user icon (transparent background) for the Android adaptive icon. |
| `apps/mobile/assets/icon.png`, `apps/mobile/assets/adaptive-icon-transparent.png`, `apps/mobile/assets/adaptive-icon-foreground.png` | Regenerated from the SVGs with `bun run prepare:mobile:icons` (plus a one-off sharp render for the foreground PNG). |
| `apps/mobile/app.json` | Splash and adaptive-icon backgrounds `#24CF83` → tile cream `#F5F6F0`; `android.versionCode` 288 → 290. |

## What is deliberately NOT changed

- `packages/shared/src/native-attachment-content.ts` (`resolveNativeAttachmentContent`) is untouched — it is shared with iOS, and changing it would alter the native resource-link schema for both apps.
- `packages/shared/src/mobile-content-compatibility.ts` (`NATIVE_EDITOR_NODE_TYPES`, `prepareNativeEditorContent`) is untouched. The audio upgrade runs *after* `prepareNativeEditorContent`, so the `FileAttachment` node bypasses the native-schema filter without widening the shared node set.
- The API, the server, the database and the persisted document format are untouched. The editor saves a `FileAttachment` node (the same node the web app already writes); a later mobile load converts it to a link and back to a node again. The round trip is stable in both directions.

## Verification

```bash
bun run typecheck          # root: shared + web + api
bun run typecheck:mobile   # mobile app
bun run build:web          # web bundle still builds
bun test apps/mobile/src/lib/mobile-audio-attachment-content.test.ts
bun test apps/mobile/src/lib/mobile-attachment-content.test.ts packages/shared/src/mobile-editor.test.mjs
```

All of the above pass. Real-device playback testing is still open: Android
testing in this repo is USB real-device only (`adb`), no emulators. The
player must be verified on a real phone before it is relied on, especially
for long audio (a ~11-minute MP3 is ~11 MB; the data URL is ~33% larger).

## Fork notes (not upstream)

This branch is a personal fork build, not the official app. Fork-only
changes are included:

- **Literary reading style** (`LocalTiptapEditor.tsx` `getEditorStyles`,
  `MobileAudioAttachment.tsx`): the Android app does not read the account
  typography settings the web client uses, so the user's web reading
  style is baked into the fork editor — LXGW WenKai (bundled from
  `apps/web/src/assets/fonts/editor-body/kai.woff2` via a Metro asset
  require, ~1.9 MB in the APK), 16px body, line-height 1.85, 16px
  paragraph spacing, justified text, 1px letter-spacing, warm ink and
  clay accents. The reading surface matches the native detail header
  background (light `#f8fafc` / dark `#020617`) instead of a separate
  warm-paper tone, so the note page does not split into two colors.
  Toolbar and AI panel keep the neutral chrome. Shared
  `MEMO_CONTENT_STYLE` is untouched, so native lists keep upstream
  sizing. `android.versionCode` 293.
- **In-app updates disabled** (`apps/mobile/src/lib/mobile-update.tsx`):
  the official update channel checks Google Play and the official GitHub
  releases, which point at the official app. That app cannot be installed
  over this fork (different signature), so the prompts would only mislead.
  The fork never prompts to update. Update it by building a new APK from
  this branch instead.
- **Version** (`apps/mobile/app.json`): `android.versionCode` is 289, above
  the v2.45.0 base (287), so the fork APK is recognised as newer than the
  official 2.45.0 build.
- **Icon + splash redesigned** (fork-only, not the official brand):
  the icon is now the notebook-and-pen design supplied by the user
  (her 2048px raster, cropped to the cream tile and resized to 1024px;
  the brand and adaptive SVGs embed that raster). Splash and
  adaptive-icon backgrounds use the tile cream `#F5F6F0` so the icon
  blends in (`apps/mobile/app.json`, `android.versionCode` 290).
  The mobile icon PNGs are regenerated with
  `bun run prepare:mobile:icons`. Note: do NOT run the full
  `bun run prepare:brand:icons` on this branch — its first step
  (`trace-brand-icon.mjs`) re-traces the icon from the official concept
  PNG and would revert the fork icon. The web/desktop/iOS brand assets
  are intentionally left on the official icon.
  (Earlier the fork briefly used a minimal cream cat on a deep green
  tile; the user replaced it with her own notebook design.)

Because the fork APK has a different signature from the official Play Store
app, Android will refuse to install it over the official app: uninstall the
official EdgeEver app first, then install the fork APK. Notes live on the
server, so uninstalling does not delete them; just re-enter the server
address and sign in again after installing. Make sure everything is synced
before uninstalling.

## Keeping this through upstream updates

This change is designed to survive `main` syncs with as little friction as
possible:

1. **New code lives in new files** (`mobile-audio-attachment-content.ts`,
   `MobileAudioAttachment.tsx`, the test). Upstream changes to existing files
   do not touch them.
2. **The wiring in `LocalTiptapEditor.tsx` is small and local**: one memo, one
   `file:` option, and one wrapper call in each of the three
   content-preparation sites. If a sync conflicts, re-applying those four
   spots is the whole merge.
3. **The shared-package change is additive** (one new i18n key per locale).
   It cannot break existing keys.
4. **No fork-only behaviour**: the player uses only public shared helpers
   (`FileAttachment`, `resolveAudioMimeType`, `loadProtectedResourceDataUrl`)
   and the existing `onLoadResource` prop. There is no private API or
   local-only flag.

If the feature is wanted for everyone, the cleanest long-term home is
upstream: the change is already structured as a self-contained feature
(new files + minimal wiring) and can be submitted as a pull request to the
official repository. Once merged, no re-application is needed at all.

## Rollback

To disable the player without deleting code, revert the `file:` option in
`LocalTiptapEditor.tsx` to `false` and remove the three
`restoreMobileAudioAttachments(...)` wrappers. Audio attachments then render
as plain links again, exactly as before this change. No data migration is
needed: notes saved while the player was enabled keep a valid
`FileAttachment` node, which the web app renders and a later mobile load
converts back to a link.
