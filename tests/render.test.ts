import { expect, test } from "vitest";

import { callLine, resultLines } from "../src/render.ts";
import { details } from "./support/views.ts";

const plain = { fg: (_color: string, text: string) => text, bold: (text: string) => text };
const closed = { expanded: false, isPartial: false };
const open = { expanded: true, isPartial: false };
const edit = (oldText: string, newText: string) => details({ diffs: [{ path: "a.txt", oldText, newText }] });

test("mirrored calls render as a tool row with progress, diff and output", () => {
	expect(callLine({ kind: "execute", title: "ls -la" }, plain)).toBe("$ ls -la");
	expect(callLine({ kind: "read", title: "File a.txt" }, plain)).toBe("read File a.txt");

	expect(resultLines(details({ status: "pending" }), { ...closed, isPartial: true }, plain)).toStrictEqual([
		"waiting for approval…",
	]);
	expect(resultLines(details({ status: "in_progress" }), { ...closed, isPartial: true }, plain)).toStrictEqual([
		"running…",
	]);
	expect(resultLines(details({ declined: true }), closed, plain)).toStrictEqual(["declined"]);
	expect(resultLines(details({}), closed, plain)).toStrictEqual(["done"]);
	expect(resultLines(details({ status: "failed" }), closed, plain)).toStrictEqual(["failed"]);
	expect(resultLines(details({ status: "in_progress" }), closed, plain)).toStrictEqual(["stopped"]);
	const diff = edit("a\nb\n", "a\nc\n");
	expect(resultLines(diff, closed, plain)).toStrictEqual(["a.txt +1 -1"]);
	expect(resultLines(diff, open, plain)).toStrictEqual(["a.txt +1 -1", " 1 a", "-2 b", "+2 c"]);
	const output = details({ output: Array.from({ length: 12 }, (_, i) => `line ${i}`).join("\n") });
	const collapsed = resultLines(output, closed, plain);
	expect(collapsed.length).toBe(9);
	expect(collapsed.at(-1)).toBe("… 4 more lines");
	expect(resultLines(output, open, plain).length).toBe(12);
});

test("a tool kind that names an object property is shown as it is", () => {
	expect(callLine({ kind: "constructor", title: "x" }, plain)).toBe("constructor x");
	expect(callLine({ kind: "toString", title: "x" }, plain)).toBe("toString x");
});

test("a new file, removed content and unchanged text show their line counts", () => {
	expect(resultLines(edit("", "x\n"), open, plain)).toStrictEqual(["a.txt +1 -0", "+1 x"]);
	expect(resultLines(edit("x\ny\n", ""), open, plain)).toStrictEqual(["a.txt +0 -2", "-1 x", "-2 y"]);
	expect(resultLines(edit("same\n", "same\n"), open, plain)).toStrictEqual(["a.txt +0 -0"]);
	expect(resultLines(edit("", ""), open, plain)).toStrictEqual(["a.txt +0 -0"]);
});

test("an edit in two places shows the changed lines numbered, with nearby context", () => {
	const oldText = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join("\n");
	const newText = oldText.replace("line 2\n", "LINE 2\n").replace("line 19", "LINE 19");
	expect(resultLines(edit(oldText, newText), open, plain)).toStrictEqual([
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
	]);
});

test("diff rows are painted by their change", () => {
	const paint = { fg: (color: string, text: string) => `<${color}>${text}`, bold: (text: string) => text };
	expect(resultLines(edit("a\nb\n", "a\nc\n"), open, paint)).toStrictEqual([
		"<muted>a.txt <toolDiffAdded>+1 <toolDiffRemoved>-1",
		"<toolDiffContext> 1 a",
		"<toolDiffRemoved>-2 b",
		"<toolDiffAdded>+2 c",
	]);
});

test("adding or removing only the final newline still shows as a change", () => {
	expect(resultLines(edit("hello", "hello\n"), open, plain)).toStrictEqual(["a.txt +1 -1", "-1 hello", "+1 hello"]);
	expect(resultLines(edit("hello\n", "hello"), open, plain)).toStrictEqual(["a.txt +1 -1", "-1 hello", "+1 hello"]);
});
