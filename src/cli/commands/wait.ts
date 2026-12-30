import type { Command } from "commander";
import { loadRuntime } from "../context.ts";
import { emitData } from "../io.ts";
import { includesForFields } from "../fields.ts";
import { withBuildNumber } from "../../jenkins/ref.ts";
import { withinWait } from "../../jenkins/timing.ts";
import { checkResult, refSummary, waitFlags, waitOptions, type WaitFlags } from "../build-options.ts";

export function registerWaitCommand(program: Command): void {
	waitFlags(
		program
			.command("wait")
			.description("Wait for an exact queue item or build to complete")
			.argument("<ref>", "queue/build URL, queue:123, job/path#123 or job/path/123")
			.argument("[number]", "build number, when <ref> is a job"),
	).action(async (ref: string, number: string | undefined, options: WaitFlags) => {
		const runtime = await loadRuntime(program);
		const include = includesForFields(runtime.ctx.fields);
		const timing = waitOptions(options, runtime.ctx);
		const client = runtime.client.withDeadline(Date.now() + timing.waitTimeoutMs!);
		let data = await client.waitForRef(withBuildNumber(ref, number), timing);
		if (include.length) data = await withinWait(client.getBuild(data.ref, { include }), data.ref, data);
		checkResult(data, options.check);
		emitData(runtime.ctx, { data, human: refSummary(data) }, [data.url ?? data.ref]);
	});
}
