# Binary to Atari: brief and spec

*What does your binary look, sound and play like on an Atari?*

Michael Borck · Retroverse Studios · 19 December 2026

## Brief

Binary to Atari turns any file into what an Atari 2600 would make of it: a picture drawn with the console's colours and sprite rules, a sound played through its TIA chip, and a short video of the bytes rolling up a TV screen in time with the sound. The first use is 2600 cartridge ROMs. It runs as one web page, and the file never leaves the browser.

It is a converter, not a player. It never runs the file as a program: emulators such as Stella already play ROMs well. Every output comes from reading the bytes the way one part of the 2600's hardware would.

**What makes it different.** Existing binary visualisers ([binvis.io](https://binvis.io/), arbvis) and sonifiers (raw import in Audacity, Executable Animator) treat bytes as abstract numbers. None uses one machine's hardware as the lens. Here the lens is the 2600: its 128-colour palette, its 8-pixel player graphics, its playfield, its two-channel TIA sound, and the 6502 instruction set. A cart ROM shows its own sprites and plays its own idea of sound. A JPEG shows and plays what a 2600 would make of it.

**Who it is for.** 2600 homebrew authors and players (the AtariAge crowd), visitors to Retroverse Studios, and anyone curious about what is inside a cartridge. It also makes a plain point for teaching: the same bytes are code, pictures and sound, depending on who reads them.

**It works when:**

- A 2K or 4K ROM dropped on the page shows a picture and is ready to play within a second, with nothing uploaded.
- The sprite strip shows recognisable characters, digits and fonts in known homebrew ROMs.
- The sound comes from the same TIA code as the 6502.ts emulator, so it is the sound a 2600 makes for those register values.
- Watch keeps picture and sound locked together: the line in the middle of the screen is the one being heard.
- The same file and settings always give the same picture and sound, and a link can carry the settings.
- The page works offline as one file, like Title Cart.

## Scope for v1

Version 1 is one static page with three options, **Look**, **Listen** and **Watch**, an NTSC/PAL switch, and PNG, WAV, MP4, WebM, GIF and JSON export. The tool is the home page, with a short introduction above it, as Title Cart is. Where there is a choice of how to do something, the page offers it as an option.

**In v1**

- Any file. The page reads 64 KB at a time; for a larger file a **Window** slider picks which 64 KB, starting at the beginning.
- Look: colour map (rows or Hilbert curve), sprite strip, TV frames.
- Listen: register stream, opcode music.
- Watch: the rolling picture with sound, in four screen looks, recorded as a video.
- A playhead that shows, in the Look picture, which bytes are sounding.
- One NTSC/PAL switch for colours, frame rate and audio clock.
- Export: picture as PNG, sound as WAV, Watch as MP4 or WebM video or a GIF, register list as JSON.
- A link that carries the settings (never the file).
- Example carts: Retroverse Studios' own games, inside the page, beside the made-up sample.
- Compare two files: two pictures side by side, with the bytes that match dimmed.
- Full screen, and keys for the main controls.

**Not planned**

- Running the file in an emulator. Plenty of emulators already play ROMs; this tool only converts.
- Changing bytes. Hack Kit does that for its own games.

**Not in v1** (both added in v2, below)

- Telling code from data by following the program. v1 decodes every byte as an instruction, in order.
- A CLI and batch export.

## Input

The page takes any file, splits it into the pieces a 2600 would see, and reads each piece's start address. Nothing about the file is assumed to be a cartridge until its size and vectors say so.

| File size | Treated as | Pieces shown |
| --- | --- | --- |
| 2 KB | 2K cartridge | 1 piece at $F800 |
| 4 KB | 4K cartridge | 1 piece at $F000 |
| 8, 16, 32 KB | Bank-switched cartridge (F8, F6, F4 and their kin) | 2, 4 or 8 banks of 4 KB |
| 64 KB | Larger schemes (3E, 3F, E0 and others) | Their real slices (v2), or 4 KB pieces |
| Any other size | Raw bytes | 4 KB pieces, last piece short |

**Vectors.** The last six bytes of each 4 KB piece hold the NMI, RESET and IRQ/BRK addresses. The page shows each piece's RESET address and marks it plausible when it points into cartridge space ($1000 to $1FFF and its mirrors, such as $F000 to $FFFF). A non-cartridge file almost never passes this, which is a useful clue in itself.

**Unused space.** Runs of 16 or more identical bytes (usually $00 or $FF) are marked as unused. They show as flat colour in the picture and play as one short rest in the sound, which is how padding should look and sound.

**TV standard.** One switch, NTSC or PAL, sets everything that differs between them:

| Setting | NTSC | PAL |
| --- | --- | --- |
| Palette | 6502.ts NTSC table, 128 colours | 6502.ts PAL table, 128 colours |
| Frames per second | 60 | 50 |
| Lines per frame | 262 | 312 |
| Audio samples per second (2 per line) | 31,440 | 31,200 |
| Visible lines in TV frames and Watch | 192 | 228 |

A ROM carries no flag for its TV standard, so the switch is left to the person.

**Privacy.** The file is read with the browser's file API and never sent anywhere. The page carries the same rule as Title Cart: a Content-Security-Policy with `connect-src 'none'`, so the browser refuses any network request.

## Look

There are three ways to look, and each reads the bytes the way one part of the TIA would. The colour map and sprite strip draw each 4 KB piece separately, side by side, so banks stay apart.

| Mode | One byte becomes | Layout | What it reveals |
| --- | --- | --- | --- |
| Colour map | One cell in the colour a colour register would show | Rows of 64, or a Hilbert curve | Structure: code, tables, padding, bank edges |
| Sprite strip | A row of 8 pixels, as a player graphics register (GRP0) draws it | Columns of 128 bytes, left to right | Pictures: characters, digits, fonts, playfield shapes |
| TV frames | Part of one TV line: background, playfield colour, and the three playfield registers | 160 × 192 frames (228 on PAL), stepped through or animated | What the bytes would put on a screen if a program sent them straight to the TIA |

**Colour map.** The colour is palette entry `byte >> 1`. The TIA ignores bit 0 of a colour value, so $1E and $1F show the same colour, as they would on a console. The high 4 bits choose one of 16 hues, bits 1 to 3 one of 8 brightnesses. The Hilbert layout keeps bytes that are near each other in the file near each other in the picture. A 4 KB piece is one 64 × 64 square, a 2 KB piece two 32 × 32 squares stacked.

**Sprite strip.** Bit 7 is the left pixel, as on the console. Many games store graphics upside down, because their drawing loops count down, so a **Flip** switch reverses each column. Column height is adjustable (8 to 256 bytes): at the height of a game's sprites, the frames line up side by side. **Wide pixels** draws each bit two pixels wide, closer to a TV. The foreground colour is picked from the palette.

**TV frames.** Each line takes 5 bytes: COLUBK, COLUPF, PF0, PF1, PF2. The playfield follows the TIA's bit order (PF0 bits 4 to 7, PF1 bits 7 to 0, PF2 bits 0 to 7), each bit 4 pixels wide, and the right half repeats or mirrors the left (a **Mirror** switch, like CTRLPF bit 0). A frame of 192 lines uses 960 bytes, so a 4 KB ROM makes about 4 frames. A **Background only** option uses 1 byte a line (COLUBK alone) and makes about 21 frames from 4 KB. Pixels are drawn wider than tall, close to how a TV shows them.

**Pieces.** A file of more than one piece can lay them out four ways, for the colour map and the sprite strip:

| Pieces | What it shows |
| --- | --- |
| In a row | Every piece side by side, up to 8 across (the default) |
| Square grid | Every piece in a square: 8 pieces 3 × 3, 16 pieces 4 × 4, so a PNG of a big cart comes out square |
| One at a time | One piece, picked with a slider or flipped through like slides; while sound plays it follows the piece being heard |
| Blended into one | Every piece drawn on top of the others. In the colour map each cell takes the average of the pieces' colours; in the sprite strip a pixel is brighter the more pieces have that bit set. **Dim what every piece shares** darkens the bytes that are the same in every piece, so what differs between banks stands out, such as each bank's copy of the bank-switching code |

TV frames already reads the file as a run of screens, so these do not apply to it. A **Pieces as a GIF** save makes one frame per piece, at ¼, ½ or 1 second each.

**Playhead.** While sound plays, a marker in the picture shows the bytes being heard. In the colour map and sprite strip it outlines the cells; in TV frames it moves to the frame that holds them.

**Hover and click.** Pointing at any cell shows its offset, its address as the console would see it (for example $F3A2 in bank 2), its value in hex and binary, and the instruction that starts there. Clicking a cell plays from that byte.

## Listen

Both ways to listen turn the file into a list of register settings, one entry per TV frame, and play that list through one TIA synth. The register list is the shared format: Watch rolls the picture along it, and it can be saved as JSON.

**The TIA synth.** A port of 6502.ts's `PCMChannel` and its mixing table (MIT). It has two channels, each with AUDC (tone, 4 bits), AUDF (pitch divider, 5 bits) and AUDV (volume, 4 bits), and makes two samples per TV line: 31,440 a second on NTSC, 31,200 on PAL. The browser resamples to the speaker's rate. A one-pole high-pass filter removes the DC offset.

### Register stream

Each frame reads the next 6 bytes as AUDC0, AUDF0, AUDV0, AUDC1, AUDF1, AUDV1, keeping only the bits each register has. This is what a 2600 music driver does once a frame, with the file as the score.

| File | Frames | NTSC | PAL |
| --- | --- | --- | --- |
| 2 KB | 341 | 5.7 s | 6.8 s |
| 4 KB | 683 | 11.4 s | 13.7 s |
| 32 KB | 5,462 | 91 s | 109 s |

These are upper limits: unused runs shorten them. A **Hold** setting keeps each entry for 1 to 8 frames, to slow it down. A **One channel** option reads 3 bytes a frame. Each run of unused space plays as one short rest, whatever its byte value: $FF padding would otherwise play at full volume.

### Opcode music

The bytes are decoded as 6502 instructions, and each instruction is one step of a tune (4 frames by default, 15 steps a second on NTSC). Channel 0 plays notes, channel 1 plays drums. Pitches come from AUDF values that land within 20 cents of an A minor pentatonic scale, from the same tuning table as Cartwright's Music tab (Stolberg's frequency guide). Drum settings follow Cartwright's, after Paul Slocum's guide.

| Instructions | Channel | Sound |
| --- | --- | --- |
| Loads: LDA, LDX, LDY, LAX | 0 | Clear tone (AUDC 12), note chosen by the operand |
| Stores: STA, STX, STY, SAX | 0 | Bright tone (AUDC 4), higher, note chosen by the operand |
| Stores to AUDC0 to AUDV1 ($15 to $1A) | 0 | The same, at full volume: the program's own sound code stands out |
| Arithmetic and compare: ADC, SBC, AND, ORA, EOR, CMP, CPX, CPY, BIT | 0 | Clear tone, lower half of the scale, softer |
| Branches | 1 | Hi-hat (AUDC 8, AUDF 0) |
| JSR, JMP | 1 | Kick (AUDC 15, AUDF 30) |
| RTS, RTI | 1 | Snare (AUDC 8, AUDF 8) |
| Undocumented and invalid opcodes | 1 | Buzz (AUDC 3) |
| BRK ($00) and NOP | both | Rest |
| Everything else (transfers, flags, stack, INC, DEC) | both | The last note rings on and fades |

Drums fade by 2 volume steps a frame. Each unused run is one short rest, and $00 is BRK, so a file of text or pictures sounds very different from a program.

**Length cap.** The page renders at most 18,000 frames (5 minutes on NTSC) from the starting byte.

## Watch

Watch is the picture and the sound together: the file's bytes roll up a TV screen as they play. It uses the Listen settings, so the same file can be watched as a register stream or as opcode music.

**The rolling picture.** Each video frame draws 192 TV lines (228 on PAL), as in TV frames, starting from the byte being heard. The middle line of the screen is always the current byte, marked with a small arrow at each edge. As the sound moves on, the picture scrolls up:

| Lines setting | Bytes a line | Register stream (6 bytes a frame) | Opcode music (about 2 bytes a step) |
| --- | --- | --- | --- |
| Playfield | 5 (COLUBK, COLUPF, PF0, PF1, PF2) | About 1 line a frame | Slow crawl |
| Background | 1 (COLUBK) | 6 lines a frame | About 1 line a frame |

The effect is an old TV whose vertical hold has slipped, rolling through the cartridge. Unused runs are skipped in the sound, so the picture jumps past padding rather than scrolling through it. A **Mirror** switch works as in TV frames.

**Screen looks.** A **Screen** choice draws the picture four ways:

| Look | What it adds |
| --- | --- |
| Clean pixels | Nothing: sharp TIA pixels, 4 × 3 screen pixels each |
| Scanlines | A dark gap under every TV line |
| CRT glow | Scanlines, a soft phosphor glow, and darker corners |
| Poor reception | CRT glow plus snow, a rolling hum bar, and lines that slip sideways now and then |

The snow uses a seeded random generator, so the same file and settings give the same video.

**Saving a video.** Three choices: **Format** (MP4 or WebM), **Length** (all of it, the first minute, 30 seconds or 10 seconds) and **How**:

- **Fast** draws every frame and encodes it with the browser's WebCodecs, faster than real time: H.264 and AAC in MP4 (VP9 or AV1 and Opus where H.264 or AAC are missing), or VP9 and Opus in WebM, 640 × 576 on NTSC. The file has a proper duration. The muxers are mp4-muxer and webm-muxer (MIT).
- **Live** plays the sound and records the screen in real time with MediaRecorder, for browsers without WebCodecs. Its WebM files carry no duration; `ffmpeg -i in.webm -c copy out.webm` adds one.

Videos start from the byte being played from.

**GIF.** A 3, 5 or 10 second loop at half size (320 × 288 on NTSC), 20 frames a second on NTSC and 25 on PAL, each frame with its own 256 colours (gifenc, MIT).

**Still.** In Watch, the PNG export saves the current screen with its look applied.

## Added in v2

Built on 19 December 2026. Where there was a choice, it became an option.

**Reading the file**

- **Real bank layouts.** The page recognises the cartridge's bank scheme from its size and the signatures 6502.ts uses (3E, 3F, E0, E7, F8, F6, F4, FE and others) and cuts the file the way that cartridge does: 2K slices for 3E and 3F, 1K for E0, 2K for E7, 4K banks for the rest. **Cut into** overrides it (as the cartridge does, 4K, 2K or 1K). Each slice is shown at the address it runs at, and the slice that holds the vectors at the top of the file.
- **Code versus data.** A tracing disassembler, ported from Cartwright's, follows the program from its start address through jumps, branches and calls, in every bank. Bytes it reaches as instructions are code; the rest is data. The colour map can tint code and data (**Mark**), opcode music plays only code unless told to play every byte, and the listing shows data as `.byte` rows and names the TIA and RIOT registers. Games that jump through addresses kept in RAM or tables (*Last Spur*, *Still Life*) trace only a little of their code; the page says so.
- **Sprite finder.** **Guess** looks for a repeating pattern in the data (same bytes a fixed distance apart, with blank rows counting less) and sets the sprite strip's column height and a start shift to match.
- **SECAM.** A third TV standard: SECAM's 8 colours at PAL timing.

**Watch**

- **More screen looks.** *Through the aerial socket* (RF noise and ghosting), and three switches that go with any look: curved glass, colour bleed, and poor reception (a short roll and flash, like a TV changing channel).
- **Smooth scrolling** (on by default): the picture rolls by part of a line each frame, following an average of where the sound is, instead of jumping a line at a time.
- **Sprite view.** *Each line shows* can be one byte as an 8-pixel sprite, so Watch rolls the sprite strip past a window.
- **Title and end cards.** Saved videos and GIFs can start with the file name and the kind of sound, drawn in TIA-style blocks, and end with the tool's name.

**Listen**

- **Samples**, a third mode: each byte is two 4-bit volumes (or one) written to AUDV0 every few TV lines, the trick games use for speech.
- **Remix**, for the register stream and opcode music: tempo, swing, transpose, a scale to snap notes to (as the file has them, pentatonic, minor, major, blues, chromatic) and drums on or off. It changes the file's own score; it adds no notes or tracks. A mixer is a different tool.
- **Better tuning.** When a remix moves a note, the page picks the AUDF value closest in pitch, and if that is off by half a semitone or more it tries the other pure-tone AUDC settings and takes the closest.

**Output**

- **Every piece as a PNG**, in a ZIP, for the colour map or sprite strip.
- **Contact sheet.** Choose several files; one PNG shows a picture of each, named, in the Look settings.
- **Back to the console.** Saves the conversion as a 2600 cartridge file (.a26): it plays the sound you hear in Listen (register stream or opcode music) and rolls the file's lines up the screen as Watch does, five bytes a line as background colour, playfield colour and the three playfield registers, or one byte a line as background colour. It plays the conversion, not the original file. The cartridge is 4K, 8K (F8), 16K (F6) or 32K (F4); each 4K bank holds the same small program, one stretch of the tune and the lines shown during it, and switches to the next bank at the end of its stretch. A long tune is cut at 32K and starts again. The program is `tools/cartridge/kernel.asm`, assembled with dasm when it changes; the page and CLI build cartridges without it.
- **CLI.** `binary-to-atari look|listen|watch|sheet|rom` on files or folders, writing PNG (one per piece with `--each`), WAV and JSON, MP4 or WebM through ffmpeg, a contact sheet, or a cartridge. It uses the same core as the page, so the same settings give the same output. Run it with no arguments for the options.

## Added after v2

Built on 20 December 2026, from the model's suggestions, all of which Michael chose to build.

- **Type text.** A box for typing anything, read as a file of its letters (UTF-8). A few words make a tiny file, so an option repeats them once, to 1K or to 4K (the default). Typed text is always read as plain bytes, never as a cartridge, and is never put in a link.
- **Postcard.** One 1200 × 630 PNG to post: the Look picture, the file's name, what was played, and the sound's shape coloured by the file's bytes, in the cards' TIA-style letters. The CLI makes one with `postcard`.
- **Title Cart hand-off.** *Give it a title in Title Cart* makes a 4K cartridge of the conversion and opens [Title Cart](https://title-cart.retroverse.studio/) with it in the link, after `#rom=`, which the browser keeps to itself. Title Cart opens it as a dropped file. The cartridge button gained a size option (up to 4K, 8K, 16K or 32K).
- **Everyday files.** Examples beside the carts, made from this project's own material by `tools/make-everyday.mjs`: a PNG (the sample cart's postcard), a WAV of the sample cart's sound, the MIT licence as plain text, and this page itself. The WAV is 8-bit at one sample per TV line, and opening it sets Listen to play it back at 4 bits.
- **Long runs in Samples.** An option to play runs of one value instead of a short rest, which a WAV needs: a square wave is long runs.
- **Files that are not cartridges** play every byte in opcode music, since there is no program to follow.
- **Examples stored gzipped** and unpacked in the browser, which made room for *Many Worlds* (128K) and *Wake Diver* (256K).

## Added on 22 December 2026

After an audit of the page, Michael chose three fixes and one feature.

- **Play it here.** Back to the console runs the cartridge on the page, in Stellerator, the emulator from 6502.ts, as Cartwright does. Its two parts (the worker that runs the console and the screen that draws it) are bundled on their own, stored gzipped in the page (about 170 KB of its 478 KB) and unpacked the first time someone presses the button. They start from `blob:` URLs, so the page's policy allows `blob:` scripts and workers; it still allows no network and no `eval`. Two packages in the emulator make code from strings (setimmediate2 and microevent.ts), so the build changes those few lines to plain code that does the same, and fails if anything else in the emulator still does it. The note under the screen gives its speed as a share of a real console's.
- **Big files a window at a time.** A file over 4 MB is never read whole: the page reads only the 64 KB window in view, and reads again when the window moves. Before, a film of a few gigabytes was read into memory first and could crash the tab. Files that big are never cartridges, so they are read as plain bytes.
- **The page opens on *Piton*.** The sample cart is mostly unused bytes, so the first view was a flat yellow square; *Piton* fills its picture.
- **A steadier browser test.** The postcard check waited a fixed 0.8 s for the file and failed once; it now waits for the file to appear.

## Architecture

One core of plain functions does the work, with no page code in it. The web page and a later CLI are thin layers on that core, and one register list drives both the sound and the rolling picture.

![One register list drives the sound and the rolling picture](img/architecture.svg)

The file is split into pieces once. Look reads the pieces directly. Listen first turns them into the register list, from raw bytes or from decoded instructions, and only the synth makes sound. The synth reports where it is: Look draws that as the playhead, and Watch rolls its TV lines to it.

**Language.** The core is JavaScript (ES modules), not Python, because everything worth reusing (6502.ts, Title Cart's build, Cartwright's disassembler) is already JavaScript or TypeScript. The CLI runs the same core in Node. A PyPI package can wait or be skipped.

**What to take from the Retroverse repos**

| From | Take | For |
| --- | --- | --- |
| 6502.ts, as Cartwright and Title Cart already import it | Palettes (`lib/machine/stella/tia/palette`), opcode table (`lib/machine/cpu/Instruction`), `PCMChannel` and the `PCMAudio` mixing table | Colours, disassembly, the TIA synth |
| Title Cart, `src/build.mjs` and `page/page.html` | esbuild into one HTML file, licence notices gathered from the packages, no-network rule | Packaging v1 |
| Cartwright, `src/lib/learn/disasm.ts` | Tracing from the vectors through jumps and calls; banks and slices (3E, 3F, E0); unused runs; register reads and writes | Code versus data and real slices (v2) |
| Cartwright, `src/lib/learn/hardware.ts` | TIA and RIOT register names, each with a plain-words description | Hover text and listing labels |
| Cartwright, `src/lib/music.ts` | `frequency()` and the drum table | Opcode music tuning |

## Licensing and dependencies

The project can be MIT, like Title Cart and Hack Kit, because everything it needs is MIT or Michael's own. The one thing to avoid is copying from Stella (GPL v2) or Ron Fries' TIASound.c (LGPL v2).

| Dependency | Used for | Licence | Note |
| --- | --- | --- | --- |
| [6502.ts](https://github.com/6502ts/6502.ts) 1.1.4, Christian Speckner | NTSC and PAL palettes, opcode table, TIA sound code, and Stellerator, the emulator behind Play it here | MIT | Already used by Cartwright, Title Cart and Hack Kit |
| worker-rpc, microevent.ts, async-mutex, thumbulator.ts (Christian Speckner), screenfull, setimmediate2, seedrandom, tslib | Parts of 6502.ts's emulator | MIT; tslib 0BSD | In the page only as part of the emulator |
| Title Cart | Single-page build, licence notices, no-network rule | MIT | Michael's own |
| Cartwright | Tracing disassembler, register names, tuning and drum tables | GPL-3.0 | GPL-3.0 only because it bundles batari Basic. The files used here are Michael's own and depend only on 6502.ts, so they can be used under MIT |
| esbuild | Bundling the page into one file | MIT | Build time only |
| mp4-muxer, webm-muxer 5, Vanilagy | Writing MP4 and WebM files from WebCodecs | MIT | Their author now points to Mediabunny (MPL-2.0); these MIT versions are kept so the page stays MIT |
| gifenc 1.0.3, Matt DesLauriers | GIF export | MIT | |
| [dasm](https://dasm-assembler.github.io/) | Assembling the cartridge program | GPL-2.0 | A tool, run only when `tools/cartridge/kernel.asm` changes; its output is the project's own and is not covered by its licence |
| ffmpeg | The CLI's video | LGPL/GPL | Run as a separate program if it is installed; nothing of it is bundled |

The built page carries every bundled package's licence text, as Title Cart's build already does. The only ROMs in the page are Retroverse Studios' own published cartridges (*B3/S23*, *Piton*, *Dot & Dash*, *Still Life*, *Last Spur*, *Many Worlds* and *Wake Diver*), stored gzipped and unpacked in the browser, and a made-up sample cart. Tests use the same.

## Roadmap

The prototype from the first session is now packaged the way Title Cart is: one page built from `page/` and `src/`, with WAV export, the licence notices and the no-network rule (19 December 2026). What remains of v1 is below.

1. **v1, the page.** Done on 19 December 2026: the core split out of the page code into `src/core/` (checked against the first prototype's outputs), the 64 KB window, the settings link, example carts, compare, fast MP4 and WebM, GIF, full screen and keys. Left: trying it in Firefox and Safari, and Michael's own use.
   The spec, journal and AI statement became pages of the site, made with landing-kit, and the piece layouts above were added (19 December 2026).
2. **v2, deeper reading, more output and a CLI.** Done on 19 December 2026: everything in Added in v2 above.

## Future work

What is left, roughly in order of value.

- **Firefox and Safari.** The browser test runs in Chrome only, and Play it here needs WebGL. Firefox, run with no window, draws the page and its first example.
- **Tracing through RAM.** Follow jumps whose address is built in RAM or read from a table, so cartridges like *Last Spur* show their code.
- **More from the cartridge.** The sprite view and the samples mode in Back to the console; samples need a program that changes the volume many times a line.
- **Other voices.** More ways to map instructions to sound in opcode music.
- **A mixer.** Several tracks, with a file as one part of an arrangement, perhaps handing its result to Cartwright's Music tab. A different tool.

**Parked**

- **Generator seeds.** Feeding a file's hash and features to an image or music generator. Interesting, but outside the "as an Atari would" idea.

## Open questions

- **Sprite strip defaults.** Is 128 bytes per column and no flip the best first view for most ROMs? Testing on a set of homebrew ROMs will tell.
- **Watch default.** Should Watch open with the register stream (fast, lively) or opcode music (slower, more musical)?
- **Recording length.** Is 5 minutes the right cap for a video, or should Watch default to a shorter clip, such as the first 60 seconds?
