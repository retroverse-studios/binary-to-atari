# Journal

What was asked, what came back, what was turned down and why, in the order it happened. Newest at the bottom. Michael's words are shortened and tidied; where they are in quotation marks, only spelling and slips are changed. "The model" is the generative AI model in the session. This is the raw material for a `MAKING-OF.md` later.

The full record of each session is kept on Michael's machine in `journal-raw/`, which is not in git.

## 2026-12-19, session 1 (on the web): the idea, the spec and a prototype

### 1. Two ideas

Michael asked whether anything turns a program into a picture, and into sound, each in two forms: a raw reading of the bytes, and the bytes used as a seed for an image or music generator. The model found the raw forms well covered (binvis.io, arbvis, Audacity's raw import, Executable Animator) and the seed forms mostly unexplored. It suggested the Atari 2600 as a lens: a 4K cart fills a 64 × 64 grid, the console's palette colours it, and the TIA sound registers can play it.

### 2. Atari only

Michael: "Actually I think that is the unique, how would your binary (mostly cart ROMs initially) look and sound on an Atari." The model agreed and dropped the generic version. It found that none of the existing tools could be imported (no licence, or no library), and listed building blocks instead. The seed versions were parked.

### 3. A web page, not a script

The model first proposed a Python package and CLI. Michael wanted a web page people could drop a ROM on, and pointed at Hack Kit, Title Cart and Cartwright. The model switched the core to JavaScript, since 6502.ts and those repos already are, wrote the brief and spec, and built a prototype page with Look (colour map, sprite strip, TV frames) and Listen (register stream, opcode music). It found that `$FF` padding plays at full volume and made unused runs into short rests.

### 4. Files, not claude.ai

Michael was annoyed that the spec and page lived inside claude.ai: "this is not useful and makes it difficult to take elsewhere and iterate in Claude Code CLI." The model packed everything as plain files in a zip: `SPEC.md`, the diagram, the page and its source. He also corrected the licence note: Cartwright is GPL-3 only because it bundles batari Basic; the parts used here are MIT.

### 5. The name

The model suggested alternatives (Any Cart, Byte Telly, Cart Scope, ROM Radio, TIA Lens, Woodgrain), then searched and withdrew Any Cart and Cart Scope as buried in shopping-cart results. Michael kept **Binary to Atari** ("probably only get geek types anyway") with the tagline *What does your binary look, sound and play like on an Atari?*

### 6. Watch, and no emulator

Byte Telly raised the idea of a movie. The model proposed a rolling picture: the TV lines scroll up in step with the sound, and the line in the middle is the one being heard. Michael asked for it as a third view, Watch, with screen looks ("static or scanlines or something"): clean, scanlines, CRT glow, poor reception. He ruled out running the uploaded ROM: "there are plenty of other ways to play the ROM, this is just a project to convert to image, sound and video." Future ideas went into the spec.

## 2026-12-19, session 2 (Claude Code): into git

Michael asked for the folder to go under git and onto GitHub, to be laid out the way his other tools are, for an audit of the spec and code, and then for questions before building on. "In most cases if there is a choice to do it one way or another, let's make it an option so the user can choose." He asked whether everything can stay in the browser, with a FastAPI app on his server as a fallback.

The first commit holds the web session's files as they came, plus this journal, `AI-USE.md` and the licence. The web conversation went into `journal-raw/`, kept private like the other projects' transcripts.

The model then laid the folder out like Title Cart: `page/` and `src/` build into `site/index.html` and a copy to download, `make test` drives the page in Chrome with no window, and a Pages workflow publishes `site/`. On the way it found and removed what only made sense on claude.ai: fonts loaded from Google, an MP3 encoder fetched from a CDN (WAV export now, as the spec said), and claude.ai's own save and hot-reload hooks. It added the rule that stops the page sending anything. It checked the TIA sound port against 6502.ts's source and found it faithful, and checked that taking the opcode table straight from 6502.ts gives the same table as the prototype's copy.
