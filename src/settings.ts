import { App, PluginSettingTab, Setting } from "obsidian";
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

	display(): void {
		const {
			containerEl,
			plugin: { settings },
		} = this;

		containerEl.empty();

		if (settings.repositories.length === 0) {
			this.createRepositorySetting("", 0);
		}

		settings.repositories.forEach((repoUrl, index) => {
			this.createRepositorySetting(repoUrl, index);
		});

		new Setting(containerEl).addButton((button) =>
			button.setButtonText("Add repository").onClick(async () => {
				settings.repositories.push("");
				await this.plugin.saveSettings();
				this.display();
			}),
		);
	}

	private createRepositorySetting(repoUrl: string, index: number) {
		const { settings } = this.plugin;
		let currentUrl = repoUrl;

		const setting = new Setting(this.containerEl).setName(
			"Repository URL",
		);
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
					.setValue(repoUrl)
					.onChange(async (value) => {
						currentUrl = value.trim();
						// Invalid URLs may contain a token, so they are not saved.
						settings.repositories[index] = validate()
							? currentUrl
							: "";
						await this.plugin.saveSettings();
					}),
			)
			.addButton((button) =>
				button
					.setIcon("lucide-trash-2")
					.setTooltip("Remove repository")
					.onClick(async () => {
						settings.repositories.splice(index, 1);
						await this.plugin.saveSettings();
						this.display();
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
