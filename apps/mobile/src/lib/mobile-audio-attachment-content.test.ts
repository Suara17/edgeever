import { describe, expect, test } from "bun:test";
import { restoreMobileAudioAttachments } from "./mobile-audio-attachment-content";

const audioLinkParagraph = {
  type: "paragraph",
  content: [{
    type: "text",
    text: "附件：五层技术栈-精华版朗读.mp3",
    marks: [{
      type: "link",
      attrs: {
        href: "/api/v1/resources/res_audio/blob",
        target: "_blank",
        class: "edgeever-attachment-link edgeever-attachment-kind-audio",
        attachmentFilename: "五层技术栈-精华版朗读.mp3",
        attachmentMimeType: "audio/mpeg",
        attachmentByteSize: 10898430,
      },
    }],
  }],
};

const docLinkParagraph = {
  type: "paragraph",
  content: [{
    type: "text",
    text: "附件：说明.docx",
    marks: [{
      type: "link",
      attrs: {
        href: "/api/v1/resources/res_doc/blob",
        target: "_blank",
        class: "edgeever-attachment-link edgeever-attachment-kind-document",
        attachmentFilename: "说明.docx",
        attachmentMimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        attachmentByteSize: 856000,
      },
    }],
  }],
};

describe("restoreMobileAudioAttachments", () => {
  test("upgrades an audio attachment link into a FileAttachment node", () => {
    expect(restoreMobileAudioAttachments({
      type: "doc",
      content: [audioLinkParagraph],
    })).toEqual({
      type: "doc",
      content: [{
        type: "paragraph",
        content: [{
          type: "edgeeverFileAttachment",
          attrs: {
            url: "/api/v1/resources/res_audio/blob",
            label: "附件：五层技术栈-精华版朗读.mp3",
            filename: "五层技术栈-精华版朗读.mp3",
            mimeType: "audio/mpeg",
            byteSize: 10898430,
            displayMode: "inline",
          },
        }],
      }],
    });
  });

  test("leaves non-audio attachment links untouched", () => {
    const doc = { type: "doc", content: [docLinkParagraph] };
    expect(restoreMobileAudioAttachments(doc)).toEqual(doc);
  });

  test("upgrades audio by filename extension when mimeType is missing", () => {
    const paragraph = {
      type: "paragraph",
      content: [{
        type: "text",
        text: "附件：朗读.mp3",
        marks: [{
          type: "link",
          attrs: {
            href: "/api/v1/resources/res_mp3/blob",
            target: "_blank",
            class: "edgeever-attachment-link edgeever-attachment-kind-audio",
            attachmentFilename: "朗读.mp3",
            attachmentMimeType: "",
            attachmentByteSize: 555774,
          },
        }],
      }],
    };
    const result = restoreMobileAudioAttachments({ type: "doc", content: [paragraph] });
    expect(result.content[0].content[0].type).toBe("edgeeverFileAttachment");
    expect(result.content[0].content[0].attrs.mimeType).toBe("audio/mpeg");
  });

  test("only upgrades standalone single-link paragraphs", () => {
    const paragraph = {
      type: "paragraph",
      content: [
        { type: "text", text: "听听这段：" },
        audioLinkParagraph.content[0],
      ],
    };
    const doc = { type: "doc", content: [paragraph] };
    expect(restoreMobileAudioAttachments(doc)).toEqual(doc);
  });

  test("does not touch ordinary web links", () => {
    const paragraph = {
      type: "paragraph",
      content: [{
        type: "text",
        text: "EdgeEver",
        marks: [{
          type: "link",
          attrs: { href: "https://example.com/audio.mp3", target: "_blank" },
        }],
      }],
    };
    const doc = { type: "doc", content: [paragraph] };
    expect(restoreMobileAudioAttachments(doc)).toEqual(doc);
  });
});
