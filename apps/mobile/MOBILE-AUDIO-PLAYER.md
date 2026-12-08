# Mobile inline audio player

## What this is

Notes with an audio attachment (MP3, M4A, WAV, …) now show an inline
`<audio>` player inside the Android app, instead of only a share/download
link. The player reuses the same authenticated loading path as protected
images: native code fetches the resource blob with the session token and
hands the WebView a data URL.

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
| `apps/mobile/src/components/MobileAudioAttachment.tsx` | **New.** `createMobileAudioAttachmentExtension(loadResource, locale, theme)` — extends the shared `FileAttachment` node with a DOM node view that renders an `<audio controls>` player. Audio bytes come from `loadResource` (the same data-URL loader protected images use). Non-audio nodes fall back to a plain attachment link. |
| `apps/mobile/src/components/LocalTiptapEditor.tsx` | Wiring only: creates the audio extension, passes it as `file:` (was `false`), and applies `restoreMobileAudioAttachments` after `prepareNativeEditorContent` in the three content-preparation sites (initial content, `setContent`, viewer sync). |
| `packages/shared/src/mobile-editor.ts` | **Additive only.** Adds an `audio.loadFailed` string to all nine locales, next to the existing `image` strings. No existing string or behaviour changed. |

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

This branch is a personal fork build, not the official app. Two fork-only
changes are included:

- **In-app updates disabled** (`apps/mobile/src/lib/mobile-update.tsx`):
  the official update channel checks Google Play and the official GitHub
  releases, which point at the official app. That app cannot be installed
  over this fork (different signature), so the prompts would only mislead.
  The fork never prompts to update. Update it by building a new APK from
  this branch instead.
- **Version** (`apps/mobile/app.json`): `android.versionCode` is 288, one
  above the v2.45.0 base (287), so the fork APK is recognised as newer than
  the official 2.45.0 build.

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
