/**
 * The few Node.js APIs this plugin uses. Declared here so that type checks do
 * not depend on @types/node being installed.
 */
declare module "child_process" {
	export function execFile(
		file: string,
		args: string[],
		options: {
			cwd?: string;
			env?: Record<string, string | undefined>;
			maxBuffer?: number;
		},
		callback: (
			error: (Error & { code?: string | number | null }) | null,
			stdout: string,
			stderr: string,
		) => void,
	): void;
}

declare module "process" {
	export const env: Record<string, string | undefined>;
}
