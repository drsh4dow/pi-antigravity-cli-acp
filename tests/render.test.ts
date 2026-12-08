import { expect, test } from "vitest";

import { callLine, resultLines } from "../src/render.ts";
import { details } from "./support/views.ts";

const plain = { fg: (_color: string, text: string) => text, bold: (text: string) => text };
const paint = { fg: (color: string, text: string) => `<${color}>${text}`, bold: (text: string) => text };
const keys = { keyText: () => "ctrl+o" };
const closed = { expanded: false, isPartial: false };
const open = { expanded: true, isPartial: false };
const numbered = (count: number) => Array.from({ length: count }, (_, i) => `line ${i + 1}`).join("\n");
const edit = (oldText: string, newText: string) => details({ diffs: [{ path: "a.txt", oldText, newText }] });

test("mirrored calls render as a tool row with progress, diff and output", () => {
	expect(callLine({ kind: "execute", title: "ls -la" }, plain)).toBe("$ ls -la");
	expect(callLine({ kind: "read", title: "File a.txt" }, plain)).toBe("read File a.txt");

	expect(resultLines(details({ status: "pending" }), { ...closed, isPartial: true }, plain, keys)).toStrictEqual([
		"waiting for approval…",
	]);
	expect(resultLines(details({ status: "in_progress" }), { ...closed, isPartial: true }, plain, keys)).toStrictEqual([
		"running…",
	]);
	expect(resultLines(details({ declined: true }), closed, plain, keys)).toStrictEqual(["declined"]);
	expect(resultLines(details({}), closed, plain, keys)).toStrictEqual(["done"]);
	expect(resultLines(details({ status: "failed" }), closed, plain, keys)).toStrictEqual(["failed"]);
	expect(resultLines(details({ status: "in_progress" }), closed, plain, keys)).toStrictEqual(["stopped"]);
	const diff = edit("a\nb\n", "a\nc\n");
	expect(resultLines(diff, closed, plain, keys)).toStrictEqual(["a.txt +1 -1", " 1 a", "-2 b", "+2 c"]);
	expect(resultLines(diff, open, plain, keys)).toStrictEqual(["a.txt +1 -1", " 1 a", "-2 b", "+2 c"]);
});

test("collapsed shell output shows its last lines after a hint naming the expand key", () => {
	expect(resultLines(details({ kind: "execute", output: numbered(12) }), closed, plain, keys)).toStrictEqual([
		"… (4 earlier lines, ctrl+o to expand)",
		"line 5",
		"line 6",
		"line 7",
		"line 8",
		"line 9",
		"line 10",
		"line 11",
		"line 12",
	]);
});

test("other collapsed output shows its first lines before a hint naming the expand key", () => {
	expect(resultLines(details({ kind: "read", output: numbered(12) }), closed, plain, keys)).toStrictEqual([
		"line 1",
		"line 2",
		"line 3",
		"line 4",
		"line 5",
		"line 6",
		"line 7",
		"line 8",
		"… (4 more lines, ctrl+o to expand)",
	]);
});

test("output that fits, or an expanded result, shows every line without a hint", () => {
	const eight = "line 1\nline 2\nline 3\nline 4\nline 5\nline 6\nline 7\nline 8";
	expect(resultLines(details({ kind: "execute", output: `${eight}\n` }), closed, plain, keys)).toStrictEqual(
		eight.split("\n"),
	);
	expect(resultLines(details({ kind: "execute", output: numbered(12) }), open, plain, keys)).toStrictEqual([
		...eight.split("\n"),
		"line 9",
		"line 10",
		"line 11",
		"line 12",
	]);
});

test("failed output is painted as an error", () => {
	expect(resultLines(details({ status: "failed", output: "boom" }), closed, paint, keys)).toStrictEqual([
		"<error>boom",
	]);
	expect(resultLines(details({ output: "ok" }), closed, paint, keys)).toStrictEqual(["<toolOutput>ok"]);
});

test("a tool kind that names an object property is shown as it is", () => {
	expect(callLine({ kind: "constructor", title: "x" }, plain)).toBe("constructor x");
	expect(callLine({ kind: "toString", title: "x" }, plain)).toBe("toString x");
});

test("a new file, removed content and unchanged text show their line counts", () => {
	expect(resultLines(edit("", "x\n"), open, plain, keys)).toStrictEqual(["a.txt +1 -0", "+1 x"]);
	expect(resultLines(edit("x\ny\n", ""), open, plain, keys)).toStrictEqual(["a.txt +0 -2", "-1 x", "-2 y"]);
	expect(resultLines(edit("same\n", "same\n"), open, plain, keys)).toStrictEqual(["a.txt +0 -0"]);
	expect(resultLines(edit("", ""), open, plain, keys)).toStrictEqual(["a.txt +0 -0"]);
});

test("an edit in two places shows the changed lines numbered, with nearby context", () => {
	const oldText = numbered(20);
	const newText = oldText.replace("line 2\n", "LINE 2\n").replace("line 19", "LINE 19");
	const lines = [
		"a.txt +2 -2",
		"  1 line 1",
		"- 2 line 2",
		"+ 2 LINE 2",
		"  3 line 3",
		"  4 line 4",
		"  5 line 5",
		"  6 line 6",
		"    ...",
		" 15 line 15",
		" 16 line 16",
		" 17 line 17",
		" 18 line 18",
		"-19 line 19",
		"+19 LINE 19",
		" 20 line 20",
	];
	expect(resultLines(edit(oldText, newText), open, plain, keys)).toStrictEqual(lines);
	expect(resultLines(edit(oldText, newText), closed, plain, keys)).toStrictEqual([
		...lines.slice(0, 8),
		"… (8 more lines, ctrl+o to expand)",
	]);
});

test("diff rows are painted by their change", () => {
	expect(resultLines(edit("a\nb\n", "a\nc\n"), open, paint, keys)).toStrictEqual([
		"<muted>a.txt <toolDiffAdded>+1 <toolDiffRemoved>-1",
		"<toolDiffContext> 1 a",
		"<toolDiffRemoved>-2 b",
		"<toolDiffAdded>+2 c",
	]);
});

test("adding or removing only the final newline still shows as a change", () => {
	expect(resultLines(edit("hello", "hello\n"), open, plain, keys)).toStrictEqual([
		"a.txt +1 -1",
		"-1 hello",
		"+1 hello",
	]);
	expect(resultLines(edit("hello\n", "hello"), open, plain, keys)).toStrictEqual([
		"a.txt +1 -1",
		"-1 hello",
		"+1 hello",
	]);
});
