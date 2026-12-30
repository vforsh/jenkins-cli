import type { BuildInclude } from "../jenkins/types.ts";

const SECTIONS: BuildInclude[] = ["scm", "related", "stages"];

export function requestsField(fields: string[] | undefined, name: string): boolean {
	return Boolean(fields?.some((field) => field.split(".")[0] === name));
}

/** Sections that --fields asks for must be fetched, otherwise they would silently be absent. */
export function includesForFields(fields: string[] | undefined, include: BuildInclude[] = []): BuildInclude[] {
	return [...new Set([...include, ...SECTIONS.filter((name) => requestsField(fields, name))])];
}

/**
 * Requested paths that name no property of the response. A known property without a value is not
 * reported: normalizers always set the key. Empty arrays and absent parents prove nothing either way.
 */
export function unknownFields(data: unknown, fields: string[]): string[] {
	// A queued item legitimately lacks the build fields it will have later.
	if (data && typeof data === "object" && "queueId" in data) return [];
	return fields.filter((field) => !hasPath(data, field.split(".")));
}

function hasPath(value: unknown, path: string[]): boolean {
	const [key, ...rest] = path;
	if (key === undefined || value === undefined || value === null) return true;
	if (Array.isArray(value)) return !value.length || value.some((item) => hasPath(item, path));
	if (typeof value !== "object" || !(key in value)) return false;
	return hasPath((value as Record<string, unknown>)[key], rest);
}

export function availableFields(data: unknown): string[] {
	const sample = Array.isArray(data) ? data[0] : data;
	return sample && typeof sample === "object" ? Object.keys(sample) : [];
}
