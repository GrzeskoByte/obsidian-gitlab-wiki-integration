# Changelog

## 1.0.2

- Repositories now use Obsidian's new settings list, so they show up in settings search.
- Obsidian 1.13.0 or later is required.
- The README explains how and why the plugin runs Git.
- Release files come with GitHub artifact attestations, so you can verify that they were built from this repository.

## 1.0.1

- Renamed the plugin to Git Wiki Integration, with the new ID `git-wiki-sync`. See "Upgrading from 1.0.0" in the README.
- Added support for GitHub wikis.
- Sync now commits, gets the latest version and pushes in one step. On a conflict nothing is pushed.
- Fixed edits not being pushed when several repositories were configured.
- Fixed missing sync buttons and badges after expanding a folder.
- URLs that contain a username or token are rejected, and Git runs without a shell.
