import type { Command } from "commander";
import { isPinnedRef } from "../jenkins/ref.ts";

/**
 * Accept the spellings people and agents guess before reading help:
 * `build <job> 570`, `build <job>`, `builds list`, `build scm <ref>`, `jobs <folder>`.
 * Only operands in command position are touched; anything unrecognised is left for commander to report.
 */
export function rewriteArgv(program: Command, argv: string[]): string[] {
	const args = argv.slice(2);
	const groupIndex = nextOperand(program, args, 0);
	const group = program.commands.find((command) => matches(command, args[groupIndex]));
	if (!group || !["build", "jobs"].includes(group.name())) return argv;

	const index = nextOperand(program, args, groupIndex + 1);
	const operand = args[index];
	if (operand === undefined || group.commands.some((command) => matches(command, operand))) return argv;

	const isBuild = group.name() === "build";
	if (isBuild && ["scm", "stages"].includes(operand)) {
		args.splice(index, 1, "info", "--include", operand);
	} else if (isBuild && (namesBuild(operand) || hasBuildNumber(program, args, index))) {
		args.splice(index, 0, "info");
	} else if (operand.includes("/")) {
		args.splice(index, 0, "list");
	} else {
		// A bare word is more likely a mistyped subcommand than a top-level job.
		return argv;
	}
	return [...argv.slice(0, 2), ...args];
}

function matches(command: Command, name: string | undefined): boolean {
	return name !== undefined && (command.name() === name || command.aliases().includes(name));
}

/** Index of the next operand, skipping global options and their values; args.length when it is unclear. */
function nextOperand(program: Command, args: string[], from: number): number {
	for (let i = from; i < args.length; i++) {
		const arg = args[i]!;
		if (arg === "--") return args.length;
		if (!arg.startsWith("-")) return i;
		const option = program.options.find((item) => [item.short, item.long].includes(arg.split("=")[0]));
		// The value of a subcommand option, as in --limit 5, must not pass for an operand.
		if (!option) return args.length;
		if (option.required && !arg.includes("=")) i++;
	}
	return args.length;
}

function hasBuildNumber(program: Command, args: string[], jobIndex: number): boolean {
	return /^\d+$/u.test(args[nextOperand(program, args, jobIndex + 1)] ?? "");
}

/** URLs of numeric branches (.../job/app/job/2026/) are jobs; a plain team/app/123 is a build here. */
function namesBuild(value: string): boolean {
	if (isPinnedRef(value)) return true;
	const isJenkinsPath = value.includes("://") || /(^|\/)job\//u.test(value);
	return !isJenkinsPath && /.\/\d+\/?$/u.test(value);
}
