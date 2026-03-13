# FastRead

<p align="center">
  <strong>AI-Powered Research Paper Reading Assistant</strong>
</p>

<p align="center">
  [中文](README.md)
</p>

---

## Overview

FastRead is a desktop paper reading tool for individual researchers, built with Electron + React + TypeScript and compatible with OpenAI API. It supports: paper import & management, multi-region AI translation, question recording, and context-aware Q&A based on the full PDF.

**Tech Stack**: Electron 40 · React 19 · TypeScript · Vite 6 · Tailwind CSS · OpenAI-compatible API

---

## Download & Install

### Pre-built Releases

Download installers from [Releases](https://github.com/xinxin40/FastRead/releases):

| Platform | File |
|----------|------|
| Windows | `FastRead-Setup-x.x.x.exe` (installer) or `FastRead-x.x.x.exe` (portable) |
| macOS | `FastRead-x.x.x.dmg` |
| Linux | `FastRead-x.x.x.AppImage` |

### Run from Source

```bash
git clone https://github.com/xinxin40/FastRead.git
cd FastRead
cnpm install
npm run dev
```

---

## User Guide

### 1. Settings Page

Configure on first launch:

- **Reading Root Directory**: Where PDFs, questions.md, notes.md are stored
- **Internal Data Directory**: For metadata, chats, captures, etc.
- **Base URL**: OpenAI-compatible API endpoint
- **API Key**: Your API key
- **Default / Translation / Chat / Summary Model**: Models for each feature
- **HTTP Proxy** (optional): For faster arXiv downloads

### 2. Library (Paper Home)

- **Import**: Click "Import via arXiv" → paste link (e.g. `https://arxiv.org/abs/2401.12345`) → wait for download
- **Search**: Use the top search bar for title, author, or keywords
- **Open**: Click a card to open the reader

### 3. Reader Page

**Layout**: PDF on the left, panels on the right (PDF | Translation | Questions | AI Chat | History)

**PDF Controls**:
- Zoom: `Ctrl` + scroll
- Page navigation: Bottom floating bar
- Search: Top bar search icon, use arrow keys to cycle results

**Annotation & Translation**:
1. Switch to **Annotate** panel → click "Start Session"
2. **Left-drag** on the PDF to select regions (multiple allowed)
3. Click "Next Group" for next round, "Translate New" for new regions, "Translate All" for all
4. Switch to **Translation** panel for output; hover to highlight corresponding PDF regions
5. LaTeX formula rendering supported

**Quick Question Recording (two ways)**:
| Method | Action |
|--------|--------|
| PDF screenshot | Hold `Alt` + left-drag to select → enter question → save |
| Text reference | In Translation panel, hold `Alt` and select text → enter question → save |

**Question List**: Expand/collapse reference, question, answer; double-click answer to edit; click "Jump to AI" to fill Chat with reference and question.

**AI Chat**: Create sessions, send messages, attach images/PDFs; Questions can jump with reference and question pre-filled.

---

## Completed Features

- [x] Library: One-click arXiv import, search, card list
- [x] Settings: Directories, API, models, proxy
- [x] Reader: PDF rendering, zoom, paging, search
- [x] Annotation: Rectangle selection, multi-round, color groups
- [x] Translation: Streaming output, LaTeX, hover linkage
- [x] AI Chat: Session management, streaming Q&A, attachments
- [x] Quick questions: PDF screenshot and text reference
- [x] Jump to AI: One-click fill Chat with reference and question

---

## Planned Features

- [ ] One-click search for question-related chat history
- [ ] Citation matching and jump
- [ ] questions.md file watcher and auto-sync
- [ ] One-sentence summary generation
- [ ] Other UX improvements

---

## Development & Build

```bash
cnpm install
npm run dev      # Development mode
npm run dist     # Build installers (output to release/)
```

---

## License

[MIT](LICENSE) © FastRead Contributors
