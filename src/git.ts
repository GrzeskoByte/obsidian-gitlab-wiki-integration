import { execFile } from "child_process";
import { env } from "process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export interface RepositoryChanges {
	modified: string[];
	created: string[];
	deleted: string[];
}

/** Runs git without a shell, so arguments are never interpreted as commands. */
async function git(args: string[], cwd?: string): Promise<string> {
	try {
		const { stdout } = await execFileAsync("git", args, {
			cwd,
			// Fail instead of waiting for a password in a terminal nobody sees.
			env: { ...env, GIT_TERMINAL_PROMPT: "0" },
			maxBuffer: 16 * 1024 * 1024,
		});
		return stdout;
	} catch (error) {
		throw new Error(describeGitError(error));
	}
}

/** Short error text with any credentials removed from URLs. */
function describeGitError(error: unknown): string {
	const { code, stderr, stdout } = error as {
		code?: unknown;
		stderr?: string;
		stdout?: string;
	};
	if (code === "ENOENT") return "Git was not found. Is it installed?";

	const lines = (stderr || stdout || "Git command failed.")
		.trim()
		.split("\n");
	const line =
		lines.find((text) => /^(fatal|error):/.test(text)) ??
		lines[lines.length - 1] ??
		"";
	return line.replace(/(\w+:\/\/)[^\s/]*@/g, "$1");
}

export async function cloneRepository(
	url: string,
	target: string,
	isGitHub: boolean,
): Promise<void> {
	try {
		await git(["clone", "--", url, target]);
	} catch (error) {
		const { message } = error as Error;
		// GitHub creates the wiki repository together with its first page and
		// answers the same way for missing and private ones.
		if (
			isGitHub &&
			/could not read Username|not found|Authentication failed/i.test(
				message,
			)
		) {
			throw new Error(
				"GitHub did not find this wiki. If it has no pages yet, create the first one on GitHub. If it is private, sign in to Git first.",
			);
		}
		throw error;
	}
}

export async function getChanges(repoPath: string): Promise<RepositoryChanges> {
	const changes: RepositoryChanges = {
		modified: [],
		created: [],
		deleted: [],
	};
	// -z keeps spaces and non-ASCII file names unquoted.
	const output = await git(
		["status", "--porcelain", "-z", "--untracked-files=all"],
		repoPath,
	);
	const entries = output.split("\0");

	for (let i = 0; i < entries.length; i++) {
		const entry = entries[i];
		if (!entry) continue;

		const status = entry.slice(0, 2);
		const path = entry.slice(3);

		if (/[RC]/.test(status)) {
			// Renames and copies are followed by the original path.
			i++;
			changes.created.push(path);
		} else if (status === "??" || status.includes("A")) {
			changes.created.push(path);
		} else if (status.includes("D")) {
			changes.deleted.push(path);
		} else {
			changes.modified.push(path);
		}
	}

	return changes;
}

/** Commits local changes, applies them on top of the remote and pushes. */
export async function syncRepository(
	repoPath: string,
	commitMessage: string,
): Promise<"pushed" | "pulled"> {
	// Fails during an unfinished rebase, which must not be touched.
	await git(["symbolic-ref", "HEAD"], repoPath);

	const status = await git(["status", "--porcelain"], repoPath);
	if (status.trim()) {
		await git(["add", "."], repoPath);
		await git(["commit", "-m", commitMessage], repoPath);
	}

	await git(["fetch"], repoPath);

	// A new wiki has no commits, so either side can be missing.
	if (!(await refExists("HEAD", repoPath))) {
		await git(["pull"], repoPath);
		return "pulled";
	}
	if (await refExists("@{upstream}", repoPath)) {
		try {
			await git(["rebase", "@{upstream}"], repoPath);
		} catch {
			await git(["rebase", "--abort"], repoPath).catch(() => {});
			throw new Error(
				"your changes conflict with changes on the server. They are committed locally but not pushed. Resolve the conflict with Git.",
			);
		}
		const unpushed = await git(
			["rev-list", "--count", "@{upstream}..HEAD"],
			repoPath,
		);
		if (unpushed.trim() === "0") return "pulled";
	}

	await git(["push"], repoPath);
	return "pushed";
}

async function refExists(ref: string, repoPath: string): Promise<boolean> {
	try {
		await git(["rev-parse", "--verify", "--quiet", ref], repoPath);
		return true;
	} catch {
		return false;
	}
}
