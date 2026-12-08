/**
 * Mobile audio-attachment content helper.
 *
 * The mobile editor disables the FileAttachment node (`file: false`) and
 * `resolveMobileAttachmentContent` converts attachment nodes into plain
 * resource links. That is the stable native schema, but it means audio notes
 * have no inline player on mobile.
 *
 * This module restores *audio* attachment links back into FileAttachment
 * nodes (audio only — every other attachment stays a link, unchanged) so the
 * mobile editor can render an inline `<audio>` player for them. The persisted
 * document is unaffected: the editor saves the node, and the web app (and a
 * later mobile load) both understand the FileAttachment node form as well as
 * the plain-link form.
 *
 * Deliberately mobile-only. The shared `resolveNativeAttachmentContent` is
 * also used by iOS, so it is left untouched.
 */
import {
  FILE_ATTACHMENT_NODE_TYPE,
  getAttachmentFilenameFromLabel,
  isFileAttachmentLink,
  normalizeAttachmentByteSize,
  resolveAudioMimeType,
  type TiptapDoc,
  type TiptapMark,
  type TiptapNode,
  type TiptapTextNode,
} from "@edgeever/shared";

const getLinkMark = (node: TiptapTextNode): TiptapMark | undefined =>
  node.marks?.find(
    (mark) => mark.type === "link" && typeof mark.attrs?.href === "string",
  );

const isAudioAttachmentLink = (label: string, link: TiptapMark | undefined) => {
  const href = typeof link?.attrs?.href === "string" ? link.attrs.href : "";
  if (!isFileAttachmentLink(label, href)) return false;
  const mimeType =
    typeof link?.attrs?.attachmentMimeType === "string"
      ? link.attrs.attachmentMimeType
      : "";
  const filename =
    typeof link?.attrs?.attachmentFilename === "string"
      ? link.attrs.attachmentFilename
      : getAttachmentFilenameFromLabel(label);
  return resolveAudioMimeType(mimeType, filename) !== null;
};

const getLinkAttachmentAttrs = (link: TiptapMark | undefined, label: string) => ({
  filename:
    typeof link?.attrs?.attachmentFilename === "string"
      ? link.attrs.attachmentFilename
      : getAttachmentFilenameFromLabel(label),
  mimeType:
    typeof link?.attrs?.attachmentMimeType === "string"
      ? link.attrs.attachmentMimeType
      : "",
  byteSize: normalizeAttachmentByteSize(link?.attrs?.attachmentByteSize),
});

/**
 * Convert standalone audio attachment links back into FileAttachment nodes.
 * Only paragraphs whose single text child is an audio attachment link are
 * upgraded; every other node is returned unchanged.
 */
export const restoreMobileAudioAttachments = (doc: TiptapDoc): TiptapDoc => {
  let changed = false;
  const visitChild = (
    child: TiptapNode | TiptapTextNode,
  ): TiptapNode | TiptapTextNode => {
    if (child.type === "text") return child;
    return visit(child as TiptapNode);
  };
  const visit = (node: TiptapNode): TiptapNode => {
    if (node.type === "paragraph" && node.content?.length === 1) {
      const child = node.content[0];
      if (child.type === "text" && "text" in child) {
        const link = getLinkMark(child);
        const href = link?.attrs?.href;
        if (
          typeof href === "string" &&
          isAudioAttachmentLink(child.text, link)
        ) {
          changed = true;
          const attrs = getLinkAttachmentAttrs(link, child.text);
          return {
            ...node,
            content: [
              {
                type: FILE_ATTACHMENT_NODE_TYPE,
                attrs: {
                  url: href,
                  label: child.text,
                  filename: attrs.filename,
                  mimeType:
                    resolveAudioMimeType(attrs.mimeType, attrs.filename) ??
                    attrs.mimeType,
                  byteSize: attrs.byteSize,
                  displayMode: "inline",
                },
              },
            ],
          };
        }
      }
    }
    return node.content
      ? { ...node, content: node.content.map(visitChild) }
      : node;
  };
  const content = doc.content.map(visit);
  return changed ? { ...doc, content } : doc;
};
