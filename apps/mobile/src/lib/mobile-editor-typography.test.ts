import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";

const androidEditor = readFileSync(
  new URL("../components/LocalTiptapEditor.tsx", import.meta.url),
  "utf8",
);
const iosEditorStyles = readFileSync(
  new URL("../../../ios/EditorSource/src/styles.css", import.meta.url),
  "utf8",
);
const iosBundledEditor = readFileSync(
  new URL("../../../ios/EdgeEver/Resources/EditorBundle/index.html", import.meta.url),
  "utf8",
);

describe("mobile editor blockquote and reading typography parity", () => {
  // Fork-only divergence: Android bakes in the user's literary reading
  // style (WenKai, 16px, line-height 1.85, 1px letter-spacing, warm ink
  // and clay accents on the native header background) because the
  // app does not read the account typography settings the web client
  // uses. iOS keeps the upstream desktop-aligned rhythm below.
  test("Android uses the fork literary reading style", () => {
    const blockquoteRule = androidEditor.match(
      /\.edgeever-editor-content blockquote \{([^}]+)\}/,
    )?.[1];
    expect(blockquoteRule).toBeDefined();
    expect(blockquoteRule).toContain("margin: 0 0 1.1rem;");
    expect(blockquoteRule).toContain("border-left: 3px solid");
    // The rule capture stops at the theme template literal, so assert the
    // remaining declarations against the whole file.
    expect(androidEditor).toContain(
      "border-radius: 0 8px 8px 0; padding: 0.8rem 1.1rem;",
    );

    expect(androidEditor).toContain(
      ".edgeever-editor-content blockquote > :last-child { margin-bottom: 0; }",
    );
    expect(androidEditor).toContain(
      ".edgeever-editor-content [data-leeef-excerpt-timestamp] { font-size: 0.875em; opacity: 0.75; }",
    );
    expect(androidEditor).toContain("const bodyFontSize = 16;");
    expect(androidEditor).toContain("const bodyLineHeight = 1.85;");
    expect(androidEditor).toContain("letter-spacing: 1px;");
    expect(androidEditor).toContain(
      'background: ${theme === "dark" ? "#020617" : "#f8fafc"};',
    );
    expect(androidEditor).not.toContain("#fdfaf3");
    expect(androidEditor).not.toContain("#1c1814");
    expect(androidEditor).toContain("const paragraphSpacing = 16;");
    expect(androidEditor).toContain('font-family: "LXGW WenKai"');
    expect(androidEditor).toContain(
      "apps/web/src/assets/fonts/editor-body/kai.woff2",
    );
    expect(androidEditor).toMatch(
      /\.edgeever-editor-content h1,[\s\S]*?font-weight:\s*600;/,
    );
  });

  test("iOS uses desktop-aligned borderless blockquote cards, headings, and body rhythm", () => {
    const blockquoteRule = iosEditorStyles.match(
      /\.edgeever-prose blockquote,\s*\.ProseMirror blockquote \{([^}]+)\}/,
    )?.[1];
    expect(blockquoteRule).toBeDefined();
    expect(blockquoteRule).toContain("margin: 0 0 1rem;");
    expect(blockquoteRule).toContain("border: 0;");
    expect(blockquoteRule).toContain("border-radius: 8px;");
    expect(blockquoteRule).toContain("padding: 0.75rem 1rem;");
    expect(blockquoteRule).not.toContain("border-left:");

    expect(iosEditorStyles).toMatch(
      /\.edgeever-prose blockquote > :last-child,\s*\.ProseMirror blockquote > :last-child \{\s*margin-bottom: 0;\s*\}/,
    );
    expect(iosEditorStyles).toMatch(
      /\.edgeever-prose,\s*\.tiptap,\s*\.ProseMirror \{[\s\S]*?line-height:\s*1\.625;/,
    );
    expect(iosEditorStyles).toMatch(
      /\.edgeever-prose h1,[\s\S]*?\.ProseMirror h6 \{[\s\S]*?font-weight:\s*600;/,
    );
    expect(iosBundledEditor).toContain(
      ".edgeever-prose blockquote,.ProseMirror blockquote{margin:0 0 1rem;border:0;border-radius:8px;padding:.75rem 1rem;background:#f3f5f7;color:#3d4450}",
    );
  });
});
