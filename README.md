# Novelty

Novelty is a focused desktop PDF reader with a PDF-grounded AI conversation panel. It combines continuous, selectable PDF rendering with persistent document contexts and private, in-session chat through your preferred model provider.

## Prerequisites

- Apple Silicon Mac
- Node.js 22 or newer
- npm 10 or newer

## Development

```bash
npm install
npm run dev
```

Vite starts the renderer and Electron opens the desktop window. Choose **Open PDF** on the dashboard to select a local document through the native macOS file picker.

Useful verification commands:

```bash
npm test
npm run typecheck
npm run build
```

## Reader controls

- Scroll vertically to move through every page. The centered toolbar indicator follows the page occupying the greatest visible area.
- Select document text directly with the mouse.
- Use the controls at bottom left to zoom from 50% to 200% or reset to 100%.
- Choose **Open another** in the toolbar to replace the active document.
- Enter sends a chat message; Shift+Enter inserts a line break.

## Agent setup

After opening a PDF, choose one of the supported models and enter the corresponding provider API key:

- OpenAI — GPT-5 mini
- Anthropic — Claude Haiku 4.5
- Google — Gemini 2.5 Flash

The key is encrypted through macOS secure storage before being written to LevelDB. Decrypted credentials stay in Electron's main process and are never exposed to the React renderer.

Chat is enabled after creating or selecting a PDF context. A temporary context can cover up to 20 inclusive pages. Novelty extracts those pages locally, asks the selected model to produce a durable summary, and stores only that summary. Temporary summaries can be consolidated into one global context.

- **Create context** starts a new page-range summary or regenerates an exact existing range.
- **Merge into global** consolidates the selected temporary context and removes that temporary entry after a successful model response.
- **New chat** clears messages while keeping the selected context.
- **Stop** cancels an active streamed response.
- Changing context, model, or PDF starts a fresh in-memory chat.

## Architecture

- `electron/main.ts` owns the desktop window, native file dialog, LevelDB lifecycle, encrypted settings, context operations, and model requests.
- `electron/preload.ts` exposes a narrow typed API for settings, contexts, and request-scoped chat events. Context isolation and Chromium sandboxing remain enabled, and the renderer has no Node.js access.
- `src/` contains the React interface, PDF.js rendering/text extraction, prompt construction, and ephemeral conversation state.

The renderer exposes `window.noveltyChat` while the reader is mounted:

```ts
window.noveltyChat?.appendUserMessage('A note from the host')
window.noveltyChat?.appendAssistantMessage('A response from a future agent')
window.noveltyChat?.submit('Equivalent to sending from the composer')
```

Each method returns `false` for blank input and `true` when a message is accepted. User messages appear on the right; assistant messages appear on the left.

## Local data and boundaries

LevelDB data is stored beneath Electron's per-user application-data directory. Model settings and generated PDF contexts persist between launches and are separated by the PDF's macOS inode. Chat messages never enter LevelDB and are cleared by New chat, context/model/document changes, or application exit.

PDF source text and prompts are sent directly to the provider selected by the user. Novelty does not run a backend server. This development milestone does not provide signed macOS packaging, API-key verification during setup, drag-and-drop, password entry for encrypted PDFs, or cross-device data synchronization.
