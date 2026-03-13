# FastRead

**AI-Powered Research Paper Reading Assistant**

[中文](README.md)

---

## Overview

FastRead is a desktop paper reading tool for individual researchers, built with Electron + React + TypeScript and compatible with OpenAI API. It supports: paper import & management, multi-region AI translation, question recording, and context-aware Q&A based on the full PDF.

**Tech Stack**: Electron 40 · React 19 · TypeScript · Vite 6 · Tailwind CSS · OpenAI-compatible API

---

## Download & Install

### Pre-built Releases

Download installers from [Releases](https://github.com/xinxin40/FastRead/releases):


| Platform | File                                                                      |
| -------- | ------------------------------------------------------------------------- |
| Windows  | `FastRead Setup x.x.x.exe` (installer) or `FastRead x.x.x.exe` (portable) |

### Build from Source

Package the app locally:

```bash
git clone https://github.com/xinxin40/FastRead.git
cd FastRead
cnpm install
npm run dist
```

Output is in `release/`:

| File | Description |
| ---- | ----------- |
| `FastRead Setup x.x.x.exe` | NSIS installer, customizable install path |
| `FastRead x.x.x.exe` | Portable, run without installation |

### Run from Source (Dev Mode)

```bash
git clone https://github.com/xinxin40/FastRead.git
cd FastRead
cnpm install
npm run dev
```

---

## User Manual

### Interface

The function buttons in the top-right of the reader (Translation, Questions, AI Chat, History, etc.): **Left-click** to activate and show the panel, **Right-click** to hide it.

---

### Settings

Configure on first launch before using other features.


| Config                             | Description                                                         |
| ---------------------------------- | ------------------------------------------------------------------- |
| Reading Root Directory             | Root directory for PDFs, questions.md, notes.md                     |
| Internal Data Directory            | For metadata, chats, captures, etc.                                 |
| Base URL                           | OpenAI-compatible API endpoint (e.g. `https://api.openai.com/v1`)   |
| API Key                            | Your API key                                                        |
| Default Model                      | Default model (e.g. `gpt-4o`, `gpt-4o-mini`)                        |
| Translation / Chat / Summary Model | Models for each feature                                             |
| HTTP Proxy                         | Optional, for faster arXiv downloads (e.g. `http://127.0.0.1:7897`) |


---

### Library

- **Import**: Click "Import via arXiv" → paste link (e.g. `https://arxiv.org/abs/2401.12345`) → wait for metadata and PDF download
- **Search**: Use the top search bar for title, author, or keywords
- **Open**: Click a card to open the reader

---

### Annotation

Select regions on the PDF for translation, with multi-round and color grouping.

1. Left-click to enter annotation mode; click again to exit
2. **Left-drag** on the PDF to select regions (multiple allowed)
3. Press **A** to start the next round of annotation
4. Click "Translate All" (second icon) to translate all regions, or "Translate New" (third icon) for new regions only
5. Click the trash icon (first icon) to clear all annotations

---

### Translation

View AI-translated text with LaTeX formula rendering and hover linkage.

1. Left-click to activate the **Translation** panel
2. View translation; LaTeX formulas (`$...$`, `$$...$$`) are rendered
3. **Hover** over translation to highlight the corresponding PDF region
4. During streaming translation, the current region is highlighted

---

### AI Chat

Context-aware Q&A based on the full PDF, with multi-session, streaming, and attachments.

1. Left-click to activate the **AI Chat** panel
2. **New session**: Click "+" or the new button in the sidebar
3. **Send message**: Type in the input box and press Enter; supports image and PDF attachments
4. **Drag & drop**: Drag files into the input area
5. **Jump from Questions**: Click "Jump to AI" in Questions panel to auto-fill reference and question; screenshots are attached automatically

---

### Questions

Quickly record questions with PDF screenshot or text reference.

**Method 1: PDF screenshot**

1. Hold `Alt` key
2. **Left-drag** on the PDF to select a region
3. Enter the question in the popup and save

**Method 2: Text reference**

1. In **Translation** panel, hold `Alt` key
2. Select the text to reference
3. Enter the question in the popup and save

**Question list**

- Each record has: reference (screenshot or text), question, answer
- Click "引用", "问题", "回答" to expand/collapse
- Answer section is collapsed by default when empty
- **Double-click** answer area to edit or add
- Click **Jump to AI** to open Chat with reference and question pre-filled

---

### PDF Reading

- **Zoom**: `Ctrl` + scroll, or click +/- on the bottom floating bar
- **Page navigation**: Use the floating bar or scroll
- **Fit width**: Enabled by default; PDF scales with panel width
- **Search**: Click search icon in top bar, type keyword, use arrow keys to cycle results

---

### History Search

In the History panel, enter keywords to search across all AI Chat messages; click a result to jump to that session.

---

## Completed Features

- Library: One-click arXiv import, search, card list
- Settings: Directories, API, models, proxy
- Reader: PDF rendering, zoom, paging, search
- Annotation: Rectangle selection, multi-round, color groups
- Translation: Streaming output, LaTeX, hover linkage
- AI Chat: Session management, streaming Q&A, attachments
- Quick questions: PDF screenshot and text reference
- Jump to AI: One-click fill Chat with reference and question

---

## Planned Features

- One-click search for question-related chat history
- One-sentence summary generation
- Other UX improvements

---

## License

[MIT](LICENSE) © FastRead Contributors