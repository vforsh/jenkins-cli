import type { Command } from "commander";

export type HelpText = { data?: string; examples: string[] };

const BUILD_DATA =
	"ref, number, state (running|finished), complete, result, url, timestamp, duration, description, parameters[]";

/** Keyed by canonical command path. Many callers see only --help, so it must show the JSON shape too. */
const HELP: Record<string, HelpText> = {
	"build list": {
		data: "array of { ref, number, state, complete, result, building, url, timestamp, duration }",
		examples: ["jenkins build ls team/app --limit 5 --json --fields number,state,result"],
	},
	"build info": {
		data: `${BUILD_DATA}; with --include or --fields: scm.revisions[].sha, stages.items[], related`,
		examples: [
			"jenkins build info 'team/app#123' --json",
			"jenkins build info team/app 123 --json --fields number,result,scm.revisions",
		],
	},
	"build logs": {
		data: "text, complete, truncated, filtered, cursor, ref",
		examples: [
			"jenkins build logs 'team/app#123' --tail 80",
			"jenkins build logs 'team/app#123' --grep 'error|failed' -i --context 3",
			"jenkins build logs 'team/app#123' --grep 'https://[^ ]+\\.apk' --only-matching",
		],
	},
	"build watch": {
		data: `${BUILD_DATA}, scm.revisions[]`,
		examples: [
			'jenkins build watch team/app --commit "$(git rev-parse HEAD)" --wait-timeout 20m --check --json',
			"jenkins build watch team/app --after 123 --wait-timeout 20m --check --json",
		],
	},
	"build trigger": {
		data: "queueId, queueUrl; with --wait: { triggered, build: { ref, result, url, ... } }",
		examples: ["jenkins build trigger team/app --param BRANCH=feature/x --wait --wait-timeout 20m --check --json"],
	},
	wait: { data: BUILD_DATA, examples: ["jenkins wait 'team/app#123' --wait-timeout 20m --check --json"] },
	result: {
		data: `${BUILD_DATA}; a queued item has state "queued" and why`,
		examples: ["jenkins result 'team/app#123' --json --fields state,result"],
	},
	"jobs list": {
		data: "array of { name, fullName, url, color, type }",
		examples: ["jenkins jobs ls team --recursive --json"],
	},
	"jobs info": {
		data: "fullName, url, buildable, lastBuild, lastSuccessfulBuild; with --parameters: parameters[] { name, type, defaultValue, choices }",
		examples: ["jenkins jobs info team/app --parameters --json"],
	},
	artifacts: {
		data: "build { ref, result, ... }, artifacts[] { fileName, relativePath, url }",
		examples: [
			"jenkins artifacts 'team/app#123' --json",
			"jenkins artifacts 'team/app#123' --download app.apk --output ./app.apk",
		],
	},
};

const QUICK_START = `Common commands:
  jenkins jobs ls team                         find jobs in a folder
  jenkins build ls team/app --limit 5          recent builds
  jenkins build info 'team/app#123'            one build and its parameters
  jenkins build logs 'team/app#123' --tail 80  end of the console log
JSON (--json) is { ok, data } or { ok, error }: read fields under .data
`;

export function commandPath(command: Command): string[] {
	return command.parent ? [...commandPath(command.parent), command.name()] : [];
}

export function helpTextFor(command: Command): HelpText | undefined {
	return HELP[commandPath(command).join(" ")];
}

export function addHelpTexts(program: Command): void {
	// Placed first because callers often keep only the top of the root help.
	program.addHelpText("before", QUICK_START);
	const visit = (command: Command): void => {
		const help = helpTextFor(command);
		if (help) {
			const data = help.data ? `\nJSON fields under .data:\n  ${help.data}\n` : "";
			command.addHelpText("after", `${data}\nExamples:\n${help.examples.map((line) => `  ${line}`).join("\n")}`);
		}
		command.commands.forEach(visit);
	};
	visit(program);
}

/** The next step for a usage error, specific to the command that rejected its arguments. */
export function usageHint(command: Command): string {
	const name = ["jenkins", ...commandPath(command)].join(" ");
	if (command.commands.length) {
		return `Commands of ${name}: ${command.commands.map((child) => child.name()).join(", ")}. Run ${name} --help.`;
	}
	const example = helpTextFor(command)?.examples[0];
	return `Usage: ${name} ${command.usage()}.${example ? ` Example: ${example}.` : ""} Run ${name} --help.`;
}
