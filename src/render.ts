import { generateDiffString, type Theme } from "@earendil-works/pi-coding-agent";

import type { ToolDetails } from "./tool.ts";

type Paint = Pick<Theme, "fg" | "bold">;

const COLLAPSED_LINES = 8;
const LABELS: Record<string, string> = {
	execute: "$",
	switch_mode: "mode",
	other: "tool",
};

export function callLine(args: { kind: string; title: string }, theme: Paint): string {
	const label = (Object.hasOwn(LABELS, args.kind) ? LABELS[args.kind] : undefined) ?? args.kind;
	return `${theme.fg("toolTitle", theme.bold(label))} ${theme.fg("accent", args.title)}`;
}

export function resultLines(
	details: ToolDetails,
	view: { expanded: boolean; isPartial: boolean },
	theme: Paint,
): string[] {
	if (view.isPartial) return [theme.fg("muted", details.status === "pending" ? "waiting for approval…" : "running…")];
	if (details.declined) return [theme.fg("warning", "declined")];
	const failed = details.status === "failed";
	const diffs = details.diffs.flatMap((diff) => {
		// Rows use the format of Pi's edit card: `+N text`, `-N text`, ` N text`, and `...` for skipped lines.
		const { diff: text } = generateDiffString(diff.oldText, diff.newText);
		const rows = text === "" ? [] : text.split("\n");
		const added = rows.filter((row) => row.startsWith("+")).length;
		const removed = rows.filter((row) => row.startsWith("-")).length;
		const header = `${theme.fg("muted", diff.path)} ${theme.fg("toolDiffAdded", `+${added}`)} ${theme.fg("toolDiffRemoved", `-${removed}`)}`;
		if (!view.expanded) return [header];
		const painted = rows.map((row) => {
			if (row.startsWith("+")) return theme.fg("toolDiffAdded", row);
			if (row.startsWith("-")) return theme.fg("toolDiffRemoved", row);
			return theme.fg("toolDiffContext", row);
		});
		return [header, ...painted];
	});
	const trimmed = details.output.trimEnd();
	const output = trimmed === "" ? [] : trimmed.split("\n");
	const shown = view.expanded ? output : output.slice(0, COLLAPSED_LINES);
	const hidden = output.length - shown.length;
	const lines = [
		...diffs,
		...shown.map((line) => theme.fg(failed ? "error" : "toolOutput", line)),
		...(hidden > 0 ? [theme.fg("muted", `… ${hidden} more lines`)] : []),
	];
	if (lines.length > 0) return lines;
	if (failed) return [theme.fg("error", "failed")];
	return [details.status === "completed" ? theme.fg("muted", "done") : theme.fg("warning", "stopped")];
}
