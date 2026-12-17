# Memory Clip (记忆夹) Privacy Policy

Effective date: December 17, 2026

Memory Clip is developed by Xuanyu Pan (PiDesign), referred to below as “the developer” or “we”. This policy explains how the Memory Clip browser extension handles information about you.

## Local-first by default

Memory Clip is designed to keep your data on your own device. We do not operate a server that stores your memories, we do not require an account, and the extension has no advertising, analytics or user-tracking systems.

Pages, screenshots, notes, tags and collections that you choose to save are stored in your browser’s local storage by default. On the desktop edition, you may also choose a local folder on your computer. The developer does not receive, sell or share this content.

## Information stored locally

Depending on how you use the extension, the following may be stored locally in the browser or in a folder you choose:

- titles, URLs, excerpts or summaries of pages you save;
- screenshots or images you capture or upload;
- notes, tags, collection names and collection membership;
- save times and source-site metadata;
- extension settings, appearance preferences, shortcuts and chat history;
- the AI service address, model name and API key that you enter in Settings.

This information is used to provide saving, search, organisation, export and optional AI features. It is not uploaded by Memory Clip to a server controlled by the developer.

## Optional AI features and third-party services

AI features are off by default. You may enable and configure a model provider in Settings, such as OpenAI, DeepSeek, Qwen, Kimi, GLM, Gemini, or another OpenAI-compatible endpoint.

Only after you enable AI and actively request a summary, suggestion or chat will Memory Clip send the selected text, summary or region image directly from your browser to the service you configured. The developer does not operate that request, receive its content, or store it. The provider’s own privacy policy and terms govern how it handles the data.

API keys are kept only in the extension’s local browser storage and are used only to request the service you configured. Exported backups do not include API keys or AI settings. You can clear saved keys or disable AI at any time in Settings.

If you use a local Ollama or LM Studio endpoint, or connect Codex / DSH CLI through the local chat bridge, requests go only to services running on your own computer (such as `127.0.0.1`) and do not pass through a developer server.

Avoid saving or sending sensitive information that you do not want a third-party AI provider to process.

## What we do not do

- We do not require a Memory Clip account or store your account passwords.
- We do not collect contacts, precise location, health or financial information.
- We do not sell, rent or trade your personal data.
- We do not use advertising networks, behavioural tracking or third-party analytics SDKs.
- We do not send page contents to our servers unless you actively save a page or request an AI action.
- We do not use cookies or similar technologies to track you across third-party websites.

## Permissions

- `storage`: saves memories, collections, settings and optional API keys locally.
- `tabs`: identifies the active tab’s title and URL and opens the library or detail page after a save.
- `activeTab`: accesses the current page when you start a save from the extension.
- `<all_urls>`: adds the save entry point on pages you choose to clip, extracts page text, and caches cover images or site icons. The content script reads page information only for the user-initiated save flow or the on-page entry point.

These permissions are used only for the extension’s core functionality.

## Export, deletion and retention

- You can delete any memory, collection or note inside Memory Clip.
- You can clear API keys or model settings in Settings.
- Uninstalling the extension removes its data from browser local storage, subject to the browser’s own backup policies.
- A backup file is created only when you export it and is saved wherever you choose. Encrypted backups require your password, which we do not store and cannot recover.
- Copies that you place in a folder you selected are under your control and must be managed or deleted by you.

## Security

We rely on standard browser local storage and package the extension’s scripts with the extension itself. Requests to cloud AI services use HTTPS. Data stored on your device depends on your device and browser security; we recommend enabling password encryption when exporting backups.

## Children’s privacy

Memory Clip is not directed to children under 13, and we do not knowingly collect personal information from children. If you believe a child has sent information to a third-party service through the extension, please contact us.

## Changes

If our data practices change materially, we will update this page and its effective date. Material changes will be described in the extension update notes or on this page. Continued use of the updated extension means you have read the updated policy.

## Contact

- Developer: Xuanyu Pan (PiDesign)
- Email: xuanyu_pan0623@163.com
- Website: https://designpi.me/

