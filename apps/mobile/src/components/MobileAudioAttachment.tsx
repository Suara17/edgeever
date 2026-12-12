/**
 * Mobile inline audio player for note attachments.
 *
 * The mobile editor renders note content in a WebView. A plain
 * `<audio>` element cannot fetch a protected resource blob on its own
 * (the WebView cannot attach the `Authorization` header), so the audio bytes
 * are loaded the same way protected images are: native code fetches the blob
 * with the session token and hands the WebView a data URL (`loadResource`).
 *
 * The player is a minimal custom control, not the browser's native
 * `<audio controls>` bar: one round play/pause button, a slim progress
 * line (tap to seek) and a small time readout. The `<audio>` element
 * itself stays hidden and is driven from JavaScript.
 *
 * This extension is deliberately additive and mobile-only:
 * - It extends the shared `FileAttachment` node, so the persisted document
 *   keeps the same node type the web app already writes.
 * - Only audio attachments are upgraded into nodes by
 *   `restoreMobileAudioAttachments`; every other attachment stays a plain
 *   link, exactly as before. Non-audio nodes that reach this view anyway
 *   render as a plain attachment link.
 * - If the player fails to load, the note itself is untouched; the player
 *   just shows a load-failed message and the attachment can still be opened
 *   from the note's attachment actions.
 */
import { FileAttachment, resolveAudioMimeType } from "@edgeever/shared";
import {
  getMobileEditorCopy,
  type MobileEditorLocale,
} from "@edgeever/shared/mobile-editor";

export type MobileAudioAttachmentTheme = "light" | "dark";

const isAudioNode = (attrs: Record<string, unknown>) => {
  const mimeType = typeof attrs.mimeType === "string" ? attrs.mimeType : "";
  const filename = typeof attrs.filename === "string" ? attrs.filename : "";
  return resolveAudioMimeType(mimeType, filename) !== null;
};

const getNodeLabel = (attrs: Record<string, unknown>) => {
  const label = typeof attrs.label === "string" ? attrs.label : "";
  const filename = typeof attrs.filename === "string" ? attrs.filename : "";
  // The stored label usually carries an "附件：" prefix; show the bare
  // filename so the player stays tidy.
  const raw = label || filename || "Attachment";
  return raw.replace(/^附件[:：]\s*/, "");
};

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
};

export const createMobileAudioAttachmentExtension = (
  loadResource: (source: string) => Promise<string | null>,
  locale: MobileEditorLocale,
  theme: MobileAudioAttachmentTheme,
) =>
  FileAttachment.extend({
    addNodeView() {
      return ({ node }) => {
        const attrs = (node.attrs ?? {}) as Record<string, unknown>;
        const isDark = theme === "dark";

        // Non-audio attachments fall back to a plain attachment link so the
        // mobile app's existing attachment tap handling keeps working.
        if (!isAudioNode(attrs)) {
          const link = document.createElement("a");
          link.className = "edgeever-attachment-link";
          link.href = typeof attrs.url === "string" ? attrs.url : "#";
          link.target = "_blank";
          link.contentEditable = "false";
          link.textContent = getNodeLabel(attrs);
          const filename = typeof attrs.filename === "string" ? attrs.filename : "";
          const mimeType = typeof attrs.mimeType === "string" ? attrs.mimeType : "";
          const byteSize = attrs.byteSize;
          if (filename) link.setAttribute("data-attachment-filename", filename);
          if (mimeType) link.setAttribute("data-attachment-mime-type", mimeType);
          if (typeof byteSize === "number") {
            link.setAttribute("data-attachment-byte-size", String(byteSize));
          }
          return { dom: link };
        }

        // Fork literary reading style: warm paper palette to match the
        // note body (see getEditorStyles in LocalTiptapEditor).
        const accent = "#b4552d";
        const trackColor = isDark ? "#453b30" : "#e3d9c8";
        const textMuted = isDark ? "#b3a58f" : "#8a7d6b";

        const wrapper = document.createElement("div");
        wrapper.className = "edgeever-audio-attachment";
        wrapper.contentEditable = "false";
        wrapper.setAttribute("role", "group");
        wrapper.style.display = "flex";
        wrapper.style.flexDirection = "column";
        wrapper.style.gap = "10px";
        wrapper.style.width = "100%";
        wrapper.style.maxWidth = "100%";
        wrapper.style.boxSizing = "border-box";
        wrapper.style.padding = "12px 14px";
        wrapper.style.border = `1px solid ${isDark ? "#453b30" : "#e3d9c8"}`;
        wrapper.style.borderRadius = "14px";
        wrapper.style.background = isDark ? "#2b2620" : "#faf6ee";
        wrapper.style.color = isDark ? "#e6ded2" : "#3b332a";
        wrapper.style.letterSpacing = "normal";
        wrapper.style.textAlign = "left";

        const label = document.createElement("div");
        label.className = "edgeever-audio-attachment-label";
        label.textContent = getNodeLabel(attrs);
        label.style.fontSize = "14px";
        label.style.fontWeight = "600";
        label.style.overflow = "hidden";
        label.style.textOverflow = "ellipsis";
        label.style.whiteSpace = "nowrap";
        wrapper.append(label);

        // Row: round play button + slim progress + time.
        const row = document.createElement("div");
        row.style.display = "flex";
        row.style.alignItems = "center";
        row.style.gap = "12px";
        row.style.width = "100%";
        wrapper.append(row);

        const playButton = document.createElement("button");
        playButton.type = "button";
        playButton.setAttribute("aria-label", "Play");
        playButton.style.flexShrink = "0";
        playButton.style.width = "44px";
        playButton.style.height = "44px";
        playButton.style.borderRadius = "50%";
        playButton.style.border = "none";
        playButton.style.padding = "0";
        playButton.style.display = "flex";
        playButton.style.alignItems = "center";
        playButton.style.justifyContent = "center";
        playButton.style.background = accent;
        playButton.style.color = "#ffffff";
        playButton.style.cursor = "pointer";
        playButton.style.touchAction = "manipulation";
        row.append(playButton);

        // Play triangle / pause bars, drawn as inline SVG so they stay
        // crisp at any size and need no icon font.
        const playIcon =
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.2-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z"/></svg>';
        const pauseIcon =
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
        playButton.innerHTML = playIcon;

        const progressWrap = document.createElement("div");
        progressWrap.style.flex = "1";
        progressWrap.style.minWidth = "0";
        progressWrap.style.display = "flex";
        progressWrap.style.flexDirection = "column";
        progressWrap.style.gap = "6px";
        row.append(progressWrap);

        const progressTrack = document.createElement("div");
        progressTrack.style.position = "relative";
        progressTrack.style.height = "6px";
        progressTrack.style.borderRadius = "3px";
        progressTrack.style.background = trackColor;
        progressTrack.style.cursor = "pointer";
        progressTrack.style.touchAction = "manipulation";
        progressWrap.append(progressTrack);

        const progressFill = document.createElement("div");
        progressFill.style.position = "absolute";
        progressFill.style.left = "0";
        progressFill.style.top = "0";
        progressFill.style.bottom = "0";
        progressFill.style.width = "0%";
        progressFill.style.borderRadius = "3px";
        progressFill.style.background = accent;
        progressTrack.append(progressFill);

        const timeLabel = document.createElement("div");
        timeLabel.style.fontSize = "12px";
        timeLabel.style.lineHeight = "1.2";
        timeLabel.style.color = textMuted;
        timeLabel.style.fontVariantNumeric = "tabular-nums";
        timeLabel.textContent = "0:00 / 0:00";
        progressWrap.append(timeLabel);

        const status = document.createElement("div");
        status.className = "edgeever-audio-attachment-status";
        status.style.display = "none";
        status.style.alignItems = "center";
        status.style.gap = "8px";
        status.style.fontSize = "13px";
        status.style.color = textMuted;
        const spinner = document.createElement("span");
        spinner.className = "edgeever-image-upload-spinner";
        spinner.setAttribute("aria-hidden", "true");
        status.append(spinner);
        wrapper.append(status);

        // Hidden audio element: driven entirely by the custom controls.
        const audio = document.createElement("audio");
        audio.controls = false;
        audio.preload = "metadata";
        audio.style.display = "none";
        wrapper.append(audio);

        let requestId = 0;
        let renderedUrl = "";
        let durationSeconds = 0;

        const setPlaying = (playing: boolean) => {
          playButton.innerHTML = playing ? pauseIcon : playIcon;
          playButton.setAttribute("aria-label", playing ? "Pause" : "Play");
        };

        const setPhase = (phase: "loading" | "ready" | "failed") => {
          // Toggle visibility through style.display only. The `hidden`
          // attribute alone does not hide an element that also carries an
          // inline display style, which is how the loading spinner used to
          // keep spinning after the audio was ready.
          if (phase === "loading") {
            status.style.display = "flex";
            status.replaceChildren(spinner);
            row.style.display = "none";
          } else if (phase === "ready") {
            status.style.display = "none";
            row.style.display = "flex";
          } else {
            status.style.display = "flex";
            status.replaceChildren();
            const message = document.createElement("span");
            message.textContent = getMobileEditorCopy(locale).audio.loadFailed;
            status.append(message);
            row.style.display = "none";
          }
        };

        const syncProgress = () => {
          const current = audio.currentTime || 0;
          const total = durationSeconds || audio.duration || 0;
          progressFill.style.width = total > 0 ? `${(current / total) * 100}%` : "0%";
          timeLabel.textContent = `${formatTime(current)} / ${formatTime(total)}`;
        };

        audio.addEventListener("loadedmetadata", () => {
          durationSeconds = audio.duration || 0;
          syncProgress();
        });
        audio.addEventListener("timeupdate", syncProgress);
        audio.addEventListener("play", () => setPlaying(true));
        audio.addEventListener("pause", () => setPlaying(false));
        audio.addEventListener("ended", () => {
          setPlaying(false);
          audio.currentTime = 0;
          syncProgress();
        });

        playButton.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!audio.getAttribute("src")) return;
          if (audio.paused) {
            void audio.play().catch(() => setPlaying(false));
          } else {
            audio.pause();
          }
        });

        const seekToEvent = (event: PointerEvent | MouseEvent) => {
          const total = durationSeconds || audio.duration || 0;
          if (!total || !audio.getAttribute("src")) return;
          const rect = progressTrack.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
          audio.currentTime = ratio * total;
          syncProgress();
        };
        progressTrack.addEventListener("click", seekToEvent);

        const renderNode = (nextAttrs: Record<string, unknown>) => {
          const url = typeof nextAttrs.url === "string" ? nextAttrs.url : "";
          label.textContent = getNodeLabel(nextAttrs);
          if (!url) {
            setPhase("failed");
            return;
          }
          if (url === renderedUrl && audio.getAttribute("src")) {
            setPhase("ready");
            return;
          }
          requestId += 1;
          const activeRequestId = requestId;
          renderedUrl = url;
          audio.removeAttribute("src");
          audio.load();
          durationSeconds = 0;
          progressFill.style.width = "0%";
          timeLabel.textContent = "0:00 / 0:00";
          setPlaying(false);
          setPhase("loading");
          void loadResource(url)
            .then((dataUrl) => {
              if (activeRequestId !== requestId) return;
              if (!dataUrl) {
                setPhase("failed");
                return;
              }
              audio.src = dataUrl;
              setPhase("ready");
            })
            .catch(() => {
              if (activeRequestId === requestId) {
                setPhase("failed");
              }
            });
        };

        renderNode(attrs);

        return {
          dom: wrapper,
          update: (updatedNode) => {
            if (updatedNode.type !== node.type) return false;
            renderNode((updatedNode.attrs ?? {}) as Record<string, unknown>);
            return true;
          },
          destroy: () => {
            requestId += 1;
            audio.pause();
            audio.removeAttribute("src");
            audio.load();
          },
        };
      };
    },
  });
