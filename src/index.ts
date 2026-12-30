import { CommanderError } from "commander";
import { buildProgram } from "./cli/program.ts";
import { rewriteArgv } from "./cli/argv.ts";
import { usageHint } from "./cli/help-text.ts";
import { CliError, ExitCode } from "./cli/errors.ts";
import { handleFatalError } from "./cli/io.ts";

export async function main(argv: string[]): Promise<void> {
	const program = buildProgram();
	// Error formatting must work even when parsing fails before reaching global options.
	const raw = {
		verbose: argv.includes("--verbose") || argv.includes("-v"),
		json: argv.slice(2, argv.indexOf("--") < 0 ? undefined : argv.indexOf("--")).includes("--json"),
	};
	let diagnostic = "";
	let failed = program;
	const configure = (command: typeof program): void => {
		command.exitOverride((error) => {
			failed = command;
			throw error;
		});
		command.configureOutput({
			writeErr: (text) => {
				diagnostic += text;
			},
		});
		command.commands.forEach(configure);
	};
	configure(program);
	try {
		if (argv.length <= 2) {
			program.outputHelp();
			return;
		}
		await program.parseAsync(rewriteArgv(program, argv));
	} catch (error) {
		if (error instanceof CommanderError) {
			if (error.exitCode === 0) return;
			const code = COMMANDER_ERROR_CODES[error.code] ?? "INVALID_ARGUMENT";
			const suggestion = /\(Did you mean[^\n]+/u.exec(diagnostic)?.[0];
			handleFatalError(
				new CliError(error.message.replace(/^error:\s*/iu, "").split("\n")[0]!, {
					exitCode: ExitCode.BadArgs,
					code,
					hint: [suggestion, usageHint(failed)].filter(Boolean).join(" "),
				}),
				raw,
			);
		}
		handleFatalError(error, raw);
	}
}

const COMMANDER_ERROR_CODES: Record<string, string> = {
	"commander.unknownCommand": "UNKNOWN_COMMAND",
	"commander.unknownOption": "UNKNOWN_OPTION",
};
