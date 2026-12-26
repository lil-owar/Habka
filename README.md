# Nibras (نبراس)

<img src="assets/icon.png" width="96" alt="Nibras">

**A quiet space for your words**

Nibras is a desktop writing application designed to provide a focused and organized environment for literary writing and long-form projects.

Whether you're writing a novel, essays, articles, or personal journals, Nibras brings your writing workspace, ideas, notes, and references together in one place.

Combining a clean, book-inspired interface with practical writing and organization tools, Nibras helps you focus on what matters most: your words.

## Features

- **Project Management:** Organize your work into projects, chapters, sections, and drafts.
- **Distraction-Free Writing:** Enjoy a clean writing environment with focus mode and light and dark themes.
- **Rich Text Editing:** Write and format your content in a flexible, comfortable editor.
- **Visual Canvas:** Connect cards, pages, images, PDF files and web links; search the canvas and save it as a picture.
- **Notes & References:** Keep notes, footnotes, and references alongside your writing.
- **Local-First Storage:** Your projects and files stay stored locally on your device.
- **Backups & History:** Back up everything to a folder, restore it, and return to earlier versions of a page.
- **Find & Replace:** Search inside a page, ignoring Arabic vowel marks and letter variants.
- **Word Import:** Bring in .docx files with their headings, formatting, footnotes and pictures.
- **Export Options:** Export your work to PDF, Word, and HTML.
- **Bilingual Support:** Write in both Arabic and English, with an English or a right-to-left Arabic interface (Settings, then Language).

## Philosophy

Nibras is built around a simple idea: writing deserves its own space.

Instead of treating writing as just another document-editing task, Nibras aims to create an environment where ideas can grow, projects can take shape, and words can become finished works.

## Screenshots

![Library](docs/home.png)

![Writing page](docs/editor.png)

## Install (Windows)

Download `Nibras-Setup` from the [releases page](https://github.com/omarnasser279-web/Nibras/releases/latest) and run it. If Windows warns you, choose **More info**, then **Run anyway**. The app keeps itself up to date after that.

## Run from source

1. Install Node.js 22.13 or later from https://nodejs.org
2. Open a terminal in the project folder and run:

```
npm install
npm start
```

The first run needs an internet connection to download the libraries and Electron. Run the tests with `npm test`.

With Node.js installed you can also double-click `Nibras.bat` (Windows) or `Nibras.command` (macOS). On Windows, `Create Shortcut.bat` adds a desktop shortcut.

## Home screen

Nibras opens on your library: continue the last page, browse projects by cover, and open recent documents. Projects without a picture get a cloth binding whose colour you can change, and the shelf can be sorted and filtered. Press **Library** at the top of the sidebar to return to it.

## Writing tools

| Tool | How to reach it |
|---|---|
| Search all projects | Ctrl+K, or Search |
| Find and replace in a page | Ctrl+F to find, Ctrl+H to replace |
| Import from Word | The + beside Manuscript, Project notes or Research. Tables become plain paragraphs; alignment and page layout are not kept |
| Note on selected text | Ctrl+Alt+M (left out of exports) |
| Footnote | Ctrl+Alt+F (end of document in PDF and HTML, bottom of page in Word) |
| Page setup | Export, then Page setup (per project) |
| Canvas | From the sidebar: double-click to add a card, drag from a card's edge to draw an arrow, double-click an arrow to label it. + PDF and + Link add files and web pages, Ctrl+F searches, Export image saves a PNG |
| Add to references | Right-click selected text or an image |
| Cut, paste and spelling | Right-click |

## Shortcuts (Ctrl, or ⌘ on macOS)

| Shortcut | Action |
|---|---|
| Ctrl+Shift+F | Focus mode (Esc to leave) |
| Ctrl+\ | Show or hide the sidebar |
| Ctrl+S | Save now (saving is already automatic) |
| Ctrl+B / I / U | Bold, italic, underline |

## Where your writing is stored

Windows: `%APPDATA%\Nibras\library`. macOS: `~/Library/Application Support/Nibras/library`.

```
library.sqlite    projects and pages
assets/<project>/ images and PDF files
backups/          daily database copy (last 14, without images)
ui.json           interface preferences only
```

For a full backup, close the app and copy the whole folder. The daily copies sit on the same disk, so they do not protect against disk failure.

## Project layout

```
electron/
  main.cjs          start-up: connects the pieces
  window.cjs        the window, spelling, saving on close
  ipc.cjs           every request the interface can make
  preload.cjs       the limited bridge to the interface
  export-file.cjs   save dialog and PDF printing
  open.cjs          opens links and PDFs, saves canvas pictures
  export/           HTML and Word export
  store/            the only code that touches data (no Electron dependency)
    index.cjs       puts the data layer together
    migrations.cjs  schema history
    methods.cjs     what the interface may call
    projects, documents, trash, purge, revisions, library,
    boards, references, backup, full-backup
  backups.cjs       backup schedule and restore
  data-folder.cjs, preferences.cjs, update.cjs
src/editor/         Tiptap extensions (new block types go here)
src/components/     sidebar, page, toolbar, side panel
src/lib/saver.js    autosave
src/content.css     text styling, shared by the editor and exports
tests/              data layer, export and interface tests (npm test)
```

## Keeping your writing safe

- **Settings → Backup:** save a full backup (writing and pictures), restore one, or back up automatically every day or week to a folder you choose. The newest 5 automatic backups are kept, and they are made while Nibras is open. Restoring keeps the replaced library in a `library-before-restore-…` folder next to it.
- **Earlier versions** (clock icon): see and restore previous versions of a page.
- **Trash:** delete items permanently, empty it, or have old items removed after 7, 30, 90 or 365 days (off unless you turn it on).

## Patch notes

Settings shows what changed in every version. The list lives in `src/lib/changelog.js`; a test fails when the version in `package.json` has no entry there.

## Export notes

- PDF and HTML embed fonts and images.
- Word does not embed fonts: install the font on the machine or another will be substituted. Some layout details (image width and text wrapping) are simplified.

## Network

Your writing is never sent anywhere. The app checks GitHub for updates, and Electron's spell checker may download a dictionary from Google's servers on Windows and Linux.
