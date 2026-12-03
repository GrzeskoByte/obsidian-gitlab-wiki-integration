const GITLAB_FOLDER = "Gitlab_Repositories";
const GITHUB_FOLDER = "Github_Repositories";

export const REPOSITORY_FOLDERS = [GITLAB_FOLDER, GITHUB_FOLDER];

export interface WikiRepository {
	name: string;
	/** Vault path of the clone. */
	path: string;
	isGitHub: boolean;
	/** URL of the wiki's own git repository. */
	wikiUrl: string;
}

const SCP_LIKE_URL = /^[\w.-]+@([\w.-]+):(?!\/\/)\S+$/;

/**
 * Turns a project URL into its wiki repository.
 * Throws an error with a message that is safe to show to the user.
 */
export function parseRepositoryUrl(input: string): WikiRepository {
	const url = input.trim().replace(/\/+$/, "");
	let host = SCP_LIKE_URL.exec(url)?.[1];

	if (!host) {
		let parsed: URL;
		try {
			parsed = new URL(url);
		} catch {
			throw new Error("Enter a full HTTPS or SSH repository URL.");
		}
		if (!["https:", "http:", "ssh:"].includes(parsed.protocol)) {
			throw new Error("Only HTTPS, HTTP and SSH URLs are supported.");
		}
		// Settings are stored as plain text, so never accept a token here.
		if (
			parsed.password ||
			(parsed.protocol !== "ssh:" && parsed.username)
		) {
			throw new Error(
				"Remove the username and token from the URL. Use SSH or a Git credential helper instead.",
			);
		}
		if (
			/\s/.test(url) ||
			parsed.search ||
			parsed.hash ||
			parsed.pathname.length < 2
		) {
			throw new Error("The URL must point to a repository.");
		}
		host = parsed.hostname;
	}

	// Matches github.com and GitHub Enterprise hosts such as github.example.com.
	const isGitHub = /(^|\.)github\./i.test(host);
	const base = stripWikiPage(url, isGitHub)
		.replace(/\.git$/, "")
		.replace(/\.wiki$/, "");
	const name = base.split(/[/:]/).pop() ?? "";
	if (!/^\w[\w.-]*$/.test(name)) {
		throw new Error("The URL must end with a valid repository name.");
	}

	return {
		name,
		path: `${isGitHub ? GITHUB_FOLDER : GITLAB_FOLDER}/${name}`,
		isGitHub,
		wikiUrl: `${base}.wiki.git`,
	};
}

/** Accepts the address of a wiki page, as copied from the browser. */
function stripWikiPage(url: string, isGitHub: boolean): string {
	return isGitHub
		? url.replace(/^(https?:\/\/[^/]+\/[^/]+\/[^/]+)\/wiki(\/.*)?$/, "$1")
		: url.replace(/^(https?:\/\/.+?)\/-\/wikis(\/.*)?$/, "$1");
}

/** Configured repositories with a valid URL. */
export function getRepositories(urls: string[]): WikiRepository[] {
	return urls.flatMap((url) => {
		try {
			return [parseRepositoryUrl(url)];
		} catch {
			return [];
		}
	});
}
