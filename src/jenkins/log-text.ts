import { CliError, ExitCode } from "../cli/errors.ts";

const CONSOLE_NOTE = /\x1b\[8mha:[\w+/=]*\x1b\[0m/gu;
const HYPERLINK = /\x1b\]8;[^\x07\x1b]*(?:\x07|\x1b\\)/gu;
const ANSI_SEQUENCE = /\x1b\[[0-?]*[ -/]*[@-~]/gu;

/** Remove Jenkins' serialized console notes and terminal styling, which only waste output and break matches. */
export function cleanLogText(text: string): string {
	return text.replace(CONSOLE_NOTE, "").replace(HYPERLINK, "").replace(ANSI_SEQUENCE, "");
}

export function compileGrep(source: string, ignoreCase = false): RegExp {
	// JavaScript lacks PCRE's leading inline flags, but callers used to grep -P write them.
	const inline = /^\(\?i\)/u.exec(source);
	const body = inline ? source.slice(inline[0].length) : source;
	const flags = inline || ignoreCase ? "i" : "";
	try {
		return new RegExp(body, `${flags}u`);
	} catch {
		// Unicode mode rejects harmless escapes such as \- or \_; retry with the lenient grammar.
	}
	try {
		rejectForeignEscapes(body);
		return new RegExp(body, flags);
	} catch (error) {
		throw new CliError(`Invalid --grep pattern: ${error instanceof Error ? error.message : String(error)}`, {
			exitCode: ExitCode.BadArgs,
			hint: "Use JavaScript regex syntax without / delimiters: 'error|failed'. Add --ignore-case for case-insensitive matching.",
		});
	}
}

/** The lenient grammar reads PCRE escapes such as \Q or \A as plain letters, silently matching nothing. */
function rejectForeignEscapes(source: string): void {
	for (const [escape, letter] of source.matchAll(/\\(.)/gsu)) {
		if (/[A-Za-z]/u.test(letter!) && !/[bBdDwWsSnrtfvcxuk]/u.test(letter!))
			throw new Error(`unsupported escape ${escape}`);
	}
}

export function filterLines(text: string, pattern: RegExp, context: number): string {
	const lines = splitLines(text);
	const keep = new Set<number>();
	for (let i = 0; i < lines.length; i++) {
		if (pattern.test(lines[i]!))
			for (let j = Math.max(0, i - context); j <= Math.min(lines.length - 1, i + context); j++) keep.add(j);
	}
	return [...keep]
		.sort((a, b) => a - b)
		.map((i) => lines[i])
		.join("\n");
}

/** Like grep -o: every non-empty match on its own line. */
export function onlyMatches(text: string, pattern: RegExp): string {
	const global = new RegExp(pattern.source, `${pattern.flags}g`);
	return splitLines(text)
		.flatMap((line) => [...line.matchAll(global)].map((match) => match[0]))
		.filter(Boolean)
		.join("\n");
}

function splitLines(text: string): string[] {
	return text.replace(/\n$/u, "").split("\n");
}
