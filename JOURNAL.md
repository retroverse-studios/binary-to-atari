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

## 2026-12-19, session 2 (in the terminal): into git

Michael asked for the folder to go under git and onto GitHub, to be laid out the way his other tools are, for an audit of the spec and code, and then for questions before building on. "In most cases if there is a choice to do it one way or another, let's make it an option so the user can choose." He asked whether everything can stay in the browser, with a FastAPI app on his server as a fallback.

The first commit holds the web session's files as they came, plus this journal, `AI-USE.md` and the licence. The web conversation went into `journal-raw/`, kept private like the other projects' transcripts.

The model then laid the folder out like Title Cart: `page/` and `src/` build into `site/index.html` and a copy to download, `make test` drives the page in Chrome with no window, and a Pages workflow publishes `site/`. On the way it found and removed what only made sense on claude.ai: fonts loaded from Google, an MP3 encoder fetched from a CDN (WAV export now, as the spec said), and claude.ai's own save and hot-reload hooks. It added the rule that stops the page sending anything. It checked the TIA sound port against 6502.ts's source and found it faithful, and checked that taking the opcode table straight from 6502.ts gives the same table as the prototype's copy.

### The audit

The model read the spec and the prototype. The TIA sound code matched 6502.ts's source line by line. What it found to fix: the claude.ai leftovers (above); all the code was one dense file, so nothing could be tested on its own or shared with a later CLI; video recorded in real time only, as WebM with no duration; no settings link yet; files over 64 KB were cut; and bank-switched carts are split into plain 4K pieces, which is wrong for 3E, 3F and E0 cartridges (already in Future work).

It also said that nothing here needs a server: even a fast MP4 export can be made in the browser.

### Questions and answers

Michael chose:

- **One page.** The tool is the home page, with a short introduction above it, like Title Cart, rather than a landing page with the tool at `/app/`.
- **Big files:** a slider picks which 64 KB to read.
- **Extras, all four offered:** his own carts as examples in the page, fast MP4 video, comparing two files, and full screen with keys and a GIF export.

The model chose the examples from his public repos: *B3/S23* (4K), *Piton* (4K), *Dot & Dash* (8K), *Still Life* (32K) and *Last Spur* (64K), with the made-up sample first. *Wake Diver* (256K) was left out to keep the page small; any big file shows the window.

The model noticed that the MIT muxers for MP4 and WebM are now deprecated in favour of Mediabunny, which is MPL-2.0. It kept the MIT versions so the page stays MIT, and said so in the spec.

### The build

The model split the code into `src/core/` (no page code) and the page. To be sure the split changed nothing, it ran the first prototype in Chrome, recorded a fingerprint of every picture, register list and sound for the sample cart and *Still Life*, in NTSC and PAL, and made the new core match all of them. Then it added the window, examples, compare, fast video, GIF, full screen, keys and the settings link, and grew the browser test to try each one.

The test found two of the model's own mistakes. The video button only locked once the browser had said what it could encode, so a second click could start a second video. And sliding the window to the end stopped 992 bytes short of the end of the file, because windows snapped to 4K steps; the last window now ends at the end of the file.

## 19 December 2026, later: document pages and big carts

Michael asked for the spec, journal and AI statement as pages of the site, like his other sites. They are made with landing-kit from the markdown, in the tool's woodgrain look, and the page's footer now links them instead of GitHub. The tool page keeps its styles inline, so the copy people download still works on its own; its links to the document pages use the full address for the same reason.

He asked about big cartridges, whose colour map is many small squares, one for each 4K piece. Could they be squared up 3 × 3 or 4 × 4, blended into one image, shown a page at a time, or flipped through as an animated GIF? He also asked whether TV frames already did the blending. It does not: TV frames reads the whole file as a run of screens in order, about four to a 4K piece.

All four became options under **Pieces**: in a row (as before), square grid, one at a time (with a slider and a Flip through button, following the sound while it plays), and blended into one. A blended colour map averages the pieces' colours; a blended sprite strip lights a pixel more brightly the more pieces have that bit set. A switch dims the bytes that every piece shares, so what differs between banks stands out. A new save makes a GIF with one frame per piece. One PNG per piece, in a ZIP, went into Future work.

He also wondered about remixing the sound into an instrumental by changing the rhythm or the pitch, perhaps as a separate tool. The model suggested keeping simple remix options (tempo, transpose, scale, swing, which voices play) in Listen, and leaving a mixer with several tracks to a separate tool. Both went into Future work, as a suggestion for him to decide.

## 19 December 2026, later still: all of v2

Michael asked for all of v2. For Listen he wanted only simple remix options, "tempo, transpose, scale, swing and drums", working on the file's own score by changing its notes, with no note editing: "leave to a full mixer style app, not this app".

The model built it in five steps, committing after each: the reading (bank schemes, the trace, the sprite finder, SECAM), Listen (samples, remix, tuning), Watch (screen looks, smooth scrolling, sprite view, cards), output (the command-line tool, a ZIP of every piece, a contact sheet), and Back to the console. The spec's Added in v2 section describes each.

Things that came up on the way:

- With bank schemes found, *Still Life* and *Last Spur* turned out to be 3E cartridges, so they now show as 2K slices. The check against the first prototype now asks for 4K pieces, the way the prototype read every file.
- The trace finds only 1 to 2 per cent of the code in those two games, because they reach their slices through addresses kept in RAM or tables. The page says so, and following those jumps went into Future work.
- Remix leaves samples alone: samples change the volume many times a frame, so tempo and notes do not apply. For the same reason a cartridge cannot be made from samples, and the button says why.
- The cartridge's first build made 261-line frames, one short of NTSC, and a frame of 264 lines where it switched banks. The model lengthened the wait below the picture by one timer step and moved the bank switch inside that wait; every frame then measured 262 lines through all eight banks, and 312 on PAL.
- The model's first try at the cartridge's source was kept out of git by the rule that keeps other people's ROMs out (`rom/`), so the folder became `tools/cartridge/`.

A saved cartridge holds up to 32K. *Piton*'s opcode music, two minutes long, fits its first 68 seconds and then starts again; the sample cart's register stream and *Last Spur*'s opcode music fit whole.

Afterwards Michael asked why *Wake Diver* (256K) was not an example. The model had left it out to keep the page small. He wanted a 128K and a 256K cart among the examples, because people use what they can see. The model added *Many Worlds* (128K) and *Wake Diver* (256K), both 3E, and stored every example gzipped in the page, which the browser unpacks when one is chosen. A 256K cart packs to about 22 KB, so the page went from 321 KB to 267 KB with both added. *Wake Diver* is now the example that shows the 64 KB window. Unpacking made opening an example take a moment, and the test of the settings link caught a link made before the new cart had loaded. Each open now takes a ticket, so a slow open that finishes after a later choice is dropped.

## 20 December 2026: typed text, postcards, Title Cart and everyday files

Michael asked for other ideas that keep the page simple. The model suggested five: a box to type text into, a postcard picture to post, handing a cartridge to Title Cart for a title screen, everyday files (a picture, a sound, text, the page itself) as examples, and trying Firefox and Safari. He chose to build all of them, and will try Firefox and Safari himself.

- **Title Cart** takes only 2K and 4K games and adds its own bank. Before building the button, the model made 4K cartridges of three examples and ran them through Title Cart's own test: all three took a title. Title Cart then learnt to open a game handed over in its link (its own repo has the details).
- **The WAV example** was meant to play back in Samples mode. The first check said it did not: its output hardly followed the wave (a correlation of 0.09). A TIA tone is a square wave, so its WAV is long runs of one value, and Samples plays any run of 16 or more as a short rest, which threw the timing out. Samples gained an option to play long runs, the WAV example turns it on, and the check then passed.
- **The text example's note** first said most of its bytes fall in four hues. Measured, four hues held 85%; five hold 97%, and the note says that.
- **Typed text repeated to 4K** was read as a 4K cartridge, and opcode music traced 1.1 seconds of "code" in it. Typed text is now always plain bytes, and any file that is not a cartridge plays every byte in opcode music.
- The browser test's later steps assumed opcode music and a keyboard free for the keys, so after the WAV example and the text box it now puts both back.
- Firefox, run with no window, drew the page and its first example.

## 22 December 2026: an audit, three fixes, and the cartridge on the page

Before moving on to another project, Michael asked for an audit and for ideas. The tests passed, except that the postcard check failed once and passed when run again. The model found three things to fix and suggested four features; Michael chose the fixes and *Play it here*.

- **Big files.** The page showed a 64 KB window but read the whole file first, so a film of a few gigabytes could crash the tab. A file over 4 MB is now read one window at a time. A unit test checks that a window read from part of a file is the same as one read from the whole, and the browser test opens a 20 MB file and slides to its end.
- **The postcard check** waited a fixed 0.8 s for the file; it now waits for the file to appear.
- **The first view.** The sample cart is about 80% unused bytes, so the page opened on a flat yellow square. The model drew five example carts side by side and the page now opens on *Piton*, which fills its picture.
- **Play it here** runs the saved cartridge on the page, in Stellerator, the emulator from 6502.ts, the way Cartwright plays games. Bundled whole it is about 520 KB, which would have nearly tripled the page, so its two parts are stored gzipped (about 170 KB) and unpacked on the first press. The page then grew from 304 KB to 478 KB.

Things that came up on the way:

- The emulator would not start: the page's policy forbids making code from strings, and two packages inside the emulator do it. setimmediate2 uses `(1, eval)("this")` to find the global object, and microevent.ts builds its event dispatchers with `new Function`. The model found them by catching the browser's report of the blocked line. The build now swaps those lines for plain code that does the same, and stops if anything else in the emulator makes code from a string. The page's policy gained `blob:` for scripts and workers, and still allows no network and no `eval`.
- The emulator reports its speed as the TIA's clock, 3.57 MHz on NTSC, which means little to most people; the note now says "100% of a real console's speed".
- In the full browser test the new button stayed disabled: switching Listen away from Samples turned the other two cartridge buttons back on but not this one.
- The other ideas, a microphone input and following code through tables and RAM, were left for later.
