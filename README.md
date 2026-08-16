# Novelty

Novelty is a focused desktop PDF reader with a conversation panel ready for future AI-assisted reading features. Milestone 0 provides a secure Electron shell, continuous PDF rendering, selectable text, page tracking, zoom controls, and a local chat UI contract.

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

## Architecture

- `electron/main.ts` owns the desktop window, native file dialog, and local file reading.
- `electron/preload.ts` exposes only the typed `openPdf()` IPC method. Context isolation and Chromium sandboxing remain enabled, and the renderer has no Node.js access.
- `src/` contains the React interface. PDF.js renders each page to a canvas and overlays its text layer for selection.

The renderer exposes `window.noveltyChat` while the reader is mounted:

```ts
window.noveltyChat?.appendUserMessage('A note from the host')
window.noveltyChat?.appendAssistantMessage('A response from a future agent')
window.noveltyChat?.submit('Equivalent to sending from the composer')
```

Each method returns `false` for blank input and `true` when a message is appended. User messages appear on the right; assistant messages appear on the left.

## Milestone 0 boundaries

Chat history stays in memory and is cleared when the app closes. This milestone does not call an AI model, extract PDF context for responses, ask for credentials, accept PDF drag-and-drop, or produce a signed/packageable macOS build. Password-protected PDFs show a supported error state.
