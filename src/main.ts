import { FileSystemAdapter, Notice, Plugin } from "obsidian";
import {
	clearExplorer,
	createExplorerObserver,
	observeExplorer,
	updateExplorer,
} from "./explorer";
import {
	cloneRepository,
	getChanges,
	RepositoryChanges,
	syncRepository,
} from "./git";
import { getRepositories, parseRepositoryUrl } from "./repository";
import {
	DEFAULT_SETTINGS,
	GitlabWikiSettingTab,
	ObsidianGitlabWikiIntegrationSettings,
} from "./settings";

export default class ObsidianGitlabWikiIntegration extends Plugin {
	settings: ObsidianGitlabWikiIntegrationSettings = DEFAULT_SETTINGS;
	private changesByRepo = new Map<string, RepositoryChanges>();
	private explorerObserver = createExplorerObserver(() => this.render());
	private syncing = new Set<string>();
	private unloaded = false;
	private refreshId = 0;
	private refreshTimer: number | undefined;

	/**
	 * Refreshes once changes settle. Obsidian's debounce() is not used because
	 * its timer is lost when the settings window closes while it is waiting.
	 */
	private requestRefresh = () => {
		window.clearTimeout(this.refreshTimer);
		if (this.unloaded) return;
		this.refreshTimer = window.setTimeout(() => void this.refresh(), 300);
	};

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new GitlabWikiSettingTab(this.app, this));

		// Before the layout is ready, "create" fires for every existing file.
		this.app.workspace.onLayoutReady(() => {
			if (this.unloaded) return;
			const { vault, workspace } = this.app;
			this.registerEvent(vault.on("modify", this.requestRefresh));
			this.registerEvent(vault.on("create", this.requestRefresh));
			this.registerEvent(vault.on("delete", this.requestRefresh));
			this.registerEvent(vault.on("rename", this.requestRefresh));
			this.registerEvent(
				workspace.on("layout-change", this.requestRefresh),
			);
			this.requestRefresh();
		});
	}

	onunload() {
		this.unloaded = true;
		window.clearTimeout(this.refreshTimer);
		this.explorerObserver.disconnect();
		clearExplorer(this.app);
	}

	/** Reads the git status of every cloned repository and shows it. */
	async refresh() {
		const id = ++this.refreshId;
		const changesByRepo = new Map<string, RepositoryChanges>();

		for (const { path } of getRepositories(this.settings.repositories)) {
			if (!(await this.isCloned(path))) continue;
			try {
				changesByRepo.set(
					path,
					await getChanges(this.getFullPath(path)),
				);
			} catch (error) {
				console.error(`Could not read git status for ${path}`, error);
			}
		}

		// Skip outdated results when a newer refresh has started.
		if (this.unloaded || id !== this.refreshId) return;
		this.changesByRepo = changesByRepo;
		observeExplorer(this.app, this.explorerObserver);
		this.render();
	}

	private render() {
		updateExplorer(
			this.app,
			this.changesByRepo,
			(path) => void this.sync(path),
		);
	}

	/** Clones the wiki on first use and syncs it afterwards. */
	async cloneOrSync(url: string) {
		try {
			const { name, path, isGitHub, wikiUrl } = parseRepositoryUrl(url);
			const sameName = getRepositories(this.settings.repositories).some(
				(repo) => repo.path === path && repo.wikiUrl !== wikiUrl,
			);
			if (sameName) {
				throw new Error(
					`Another configured repository is also named ${name}.`,
				);
			}

			if (await this.isCloned(path)) {
				await this.sync(path);
				return;
			}
			await this.runExclusive(path, async () => {
				new Notice(`Cloning wiki ${name}...`);
				await cloneRepository(
					wikiUrl,
					this.getFullPath(path),
					isGitHub,
				);
				new Notice(`Wiki ${name} cloned.`);
			});
		} catch (error) {
			new Notice((error as Error).message);
		}
	}

	private async sync(path: string) {
		const name = getName(path);
		await this.runExclusive(path, async () => {
			new Notice(`Syncing wiki ${name}...`);
			const result = await syncRepository(
				this.getFullPath(path),
				`update wiki for ${name}`,
			);
			new Notice(
				result === "pushed"
					? `Changes to ${name} pushed.`
					: `Latest changes to ${name} pulled.`,
			);
		});
	}

	/** Prevents two git operations from running in the same repository. */
	private async runExclusive(path: string, action: () => Promise<void>) {
		if (this.syncing.has(path)) return;
		this.syncing.add(path);
		try {
			await action();
		} catch (error) {
			new Notice(
				`Failed to sync ${getName(path)}: ${(error as Error).message}`,
			);
		} finally {
			this.syncing.delete(path);
			this.requestRefresh();
		}
	}

	private isCloned(path: string): Promise<boolean> {
		return this.app.vault.adapter.exists(`${path}/.git`);
	}

	private getFullPath(path: string): string {
		const { adapter } = this.app.vault;
		if (!(adapter instanceof FileSystemAdapter)) {
			throw new Error("This plugin needs a vault on the local disk.");
		}
		return adapter.getFullPath(path);
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<ObsidianGitlabWikiIntegrationSettings>,
		);
		// Never share the default array between plugin reloads.
		this.settings.repositories = [...this.settings.repositories];
	}

	async saveSettings() {
		await this.saveData(this.settings);
		this.requestRefresh();
	}
}

function getName(path: string): string {
	return path.split("/").pop() ?? path;
}
