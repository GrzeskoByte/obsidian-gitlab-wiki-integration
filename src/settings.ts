import { App, PluginSettingTab, Setting, SettingDefinitionItem } from "obsidian";
import ObsidianGitlabIntegration from "./main";
import { parseRepositoryUrl } from "./repository";

export interface ObsidianGitlabWikiIntegrationSettings {
	gitlabUrl: string;
	repositories: string[];
}

export const DEFAULT_SETTINGS: ObsidianGitlabWikiIntegrationSettings = {
	gitlabUrl: "default",
	repositories: [],
};

const URL_DESCRIPTION =
	"HTTPS or SSH URL of a GitLab or GitHub project. Do not include a username or token.";

export class GitlabWikiSettingTab extends PluginSettingTab {
	plugin: ObsidianGitlabIntegration;

	constructor(app: App, plugin: ObsidianGitlabIntegration) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const { repositories } = this.plugin.settings;

		return [
			{
				type: "list",
				heading: "Repositories",
				emptyState: "No repositories yet. Add one to clone its wiki.",
				addItem: {
					name: "Add repository",
					action: () => {
						repositories.push("");
						void this.saveAndUpdate();
					},
				},
				onDelete: (index) => {
					repositories.splice(index, 1);
					void this.saveAndUpdate();
				},
				items: repositories.map((url, index) => ({
					name: `Repository ${index + 1}`,
					desc: URL_DESCRIPTION,
					aliases: ["GitLab", "GitHub", "wiki", "URL"],
					render: (setting) =>
						this.renderRepository(setting, url, index),
				})),
			},
		];
	}

	private async saveAndUpdate() {
		await this.plugin.saveSettings();
		this.update();
	}

	private renderRepository(setting: Setting, url: string, index: number) {
		const { repositories } = this.plugin.settings;
		let currentUrl = url;

		const validate = (): boolean => {
			try {
				if (currentUrl) parseRepositoryUrl(currentUrl);
				setting.setDesc(URL_DESCRIPTION);
				return true;
			} catch (error) {
				setting.setDesc((error as Error).message);
				return false;
			}
		};
		validate();

		setting
			.addText((text) =>
				text
					.setPlaceholder("https://gitlab.com/group/project")
					.setValue(url)
					.onChange(async (value) => {
						currentUrl = value.trim();
						// Invalid URLs may contain a token, so they are not saved.
						repositories[index] = validate() ? currentUrl : "";
						await this.plugin.saveSettings();
					}),
			)
			.addButton((button) =>
				button
					.setIcon("lucide-refresh-cw")
					.setTooltip("Sync repository")
					.onClick(() => this.plugin.cloneOrSync(currentUrl)),
			);
	}
}
