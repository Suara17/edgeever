/**
 * Mobile inline audio player for note attachments.
 *
 * The mobile editor renders note content in a WebView. A plain
 * `<audio>` element cannot fetch a protected resource blob on its own
 * (the WebView cannot attach the `Authorization` header), so the audio bytes
 * are loaded the same way protected images are: native code fetches the blob
 * with the session token and hands the WebView a data URL (`loadResource`).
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
  return label || filename || "Attachment";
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

        const wrapper = document.createElement("div");
        wrapper.className = "edgeever-audio-attachment";
        wrapper.contentEditable = "false";
        wrapper.setAttribute("role", "group");
        wrapper.style.display = "flex";
        wrapper.style.flexDirection = "column";
        wrapper.style.gap = "8px";
        wrapper.style.width = "100%";
        wrapper.style.maxWidth = "100%";
        wrapper.style.boxSizing = "border-box";
        wrapper.style.padding = "12px";
        wrapper.style.border = `1px solid ${isDark ? "#334155" : "#e2e8f0"}`;
        wrapper.style.borderRadius = "12px";
        wrapper.style.background = isDark ? "#1e293b" : "#f8fafc";
        wrapper.style.color = isDark ? "#f8fafc" : "#0f172a";

        const label = document.createElement("div");
        label.className = "edgeever-audio-attachment-label";
        label.textContent = getNodeLabel(attrs);
        label.style.fontSize = "14px";
        label.style.fontWeight = "600";
        label.style.overflow = "hidden";
        label.style.textOverflow = "ellipsis";
        label.style.whiteSpace = "nowrap";
        wrapper.append(label);

        const status = document.createElement("div");
        status.className = "edgeever-audio-attachment-status";
        status.style.display = "flex";
        status.style.alignItems = "center";
        status.style.gap = "8px";
        status.style.fontSize = "13px";
        status.style.color = isDark ? "#94a3b8" : "#64748b";
        const spinner = document.createElement("span");
        spinner.className = "edgeever-image-upload-spinner";
        spinner.setAttribute("aria-hidden", "true");
        status.append(spinner);
        wrapper.append(status);

        const audio = document.createElement("audio");
        audio.controls = true;
        audio.preload = "metadata";
        audio.hidden = true;
        audio.style.width = "100%";
        audio.style.maxWidth = "100%";
        audio.style.display = "block";
        // Never leave <audio> without a successful src — an empty src shows
        // the browser's broken-media state before the data URL arrives.
        wrapper.append(audio);

        let requestId = 0;
        let renderedUrl = "";

        const setPhase = (phase: "loading" | "ready" | "failed") => {
          status.hidden = phase === "ready";
          audio.hidden = phase !== "ready";
          if (phase === "failed") {
            status.replaceChildren();
            const message = document.createElement("span");
            message.textContent = getMobileEditorCopy(locale).audio.loadFailed;
            status.append(message);
            status.hidden = false;
          } else if (phase === "loading") {
            status.replaceChildren(spinner);
          }
        };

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
          },
        };
      };
    },
  });
