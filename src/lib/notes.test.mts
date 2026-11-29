// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { blocksToPlainText, byRecent, excerpt, lectureTitle, noteLinkId, noteMatches, PLAIN_TEXT_MAX } from "./notes.ts";

const para = (text: string, children: unknown[] = []) => ({
  type: "paragraph",
  content: [{ type: "text", text, styles: {} }],
  children,
});

describe("blocksToPlainText", () => {
  it("joins blocks with new lines and skips empty ones", () => {
    const doc = [para("Hello"), { type: "paragraph", content: [], children: [] }, para("สวัสดี")];
    assert.equal(blocksToPlainText(doc), "Hello\nสวัสดี");
  });

  it("joins styled pieces of one block and reads link text", () => {
    const doc = [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "See ", styles: {} },
          { type: "text", text: "this", styles: { bold: true } },
          { type: "link", href: "https://example.com", content: [{ type: "text", text: " page", styles: {} }] },
        ],
        children: [],
      },
    ];
    assert.equal(blocksToPlainText(doc), "See this page");
  });

  it("includes nested children after their parent", () => {
    const doc = [para("Chapter 1", [para("Point A", [para("Detail")]), para("Point B")])];
    assert.equal(blocksToPlainText(doc), "Chapter 1\nPoint A\nDetail\nPoint B");
  });

  it("reads table cells", () => {
    const doc = [
      {
        type: "table",
        content: {
          type: "tableContent",
          rows: [
            { cells: [[{ type: "text", text: "a", styles: {} }], [{ type: "text", text: "b", styles: {} }]] },
            { cells: [{ type: "tableCell", content: [{ type: "text", text: "c", styles: {} }] }, []] },
          ],
        },
        children: [],
      },
    ];
    assert.equal(blocksToPlainText(doc), "a b\nc");
  });

  it("ignores junk instead of throwing", () => {
    assert.equal(blocksToPlainText(null), "");
    assert.equal(blocksToPlainText("text"), "");
    assert.equal(blocksToPlainText([null, 3, { type: "image", props: { url: "x" } }]), "");
  });

  it("caps very long notes", () => {
    const doc = Array.from({ length: 500 }, () => para("x".repeat(100)));
    assert.equal(blocksToPlainText(doc).length, PLAIN_TEXT_MAX);
  });
});

describe("excerpt", () => {
  it("flattens whitespace", () => assert.equal(excerpt("a\n\n b   c"), "a b c"));
  it("cuts long text with an ellipsis", () => assert.equal(excerpt("abcdefghij", 5), "abcd…"));
  it("keeps short text as is", () => assert.equal(excerpt("abc", 5), "abc"));
});

describe("lectureTitle", () => {
  const d = new Date(2026, 10, 28);
  it("English", () => assert.equal(lectureTitle("Lecture", d, "en-GB"), "Lecture · 28 Nov"));
  it("Thai", () => assert.equal(lectureTitle("เลคเชอร์", d, "th-TH"), "เลคเชอร์ · 28 พ.ย."));
});

describe("noteMatches", () => {
  const note = { title: "Lecture · Software Engineering", plainText: "สถาปัตยกรรมซอฟต์แวร์\nMVC pattern" };
  it("matches the title and the text, any case", () => {
    assert.ok(noteMatches(note, "software"));
    assert.ok(noteMatches(note, "mvc"));
  });
  it("matches Thai inside a word", () => assert.ok(noteMatches(note, "ซอฟต์แวร์")));
  it("needs every word", () => {
    assert.ok(noteMatches(note, "mvc lecture"));
    assert.ok(!noteMatches(note, "mvc database"));
  });
  it("an empty query matches everything", () => assert.ok(noteMatches(note, "  ")));
});

describe("ids and order", () => {
  it("link id is the same for the same pair", () => assert.equal(noteLinkId("n1", "t1"), noteLinkId("n1", "t1")));
  it("most recent first", () => {
    const list = [{ updatedAt: "2026-01-01T00:00:00Z" }, { updatedAt: "2026-03-01T00:00:00Z" }];
    assert.deepEqual(list.sort(byRecent)[0], { updatedAt: "2026-03-01T00:00:00Z" });
  });
});
