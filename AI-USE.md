# How AI is used to make Binary to Atari

Some people in the Atari 2600 scene would rather not use or support things made with AI. This page is here so they can decide with the facts in front of them. It will be updated as the work goes on.

## What generative AI models did

- **Spec.** Wrote the brief and spec ([`docs/spec.md`](docs/spec.md)) from a conversation with me, and drew the architecture diagram. Proposed most of the ways the bytes are read: the colour map, the sprite strip, TV frames, the register stream, opcode music and the rolling Watch picture.
- **Code.** Wrote all of it: the page, its build, the command-line tool, the tests, the video, GIF, ZIP and contact-sheet export, and the TIA sound code, which is a port of 6502.ts's own. The tracing disassembler is a port of the one in my tool Cartwright, which a model also wrote.
- **Cartridge program.** Wrote the 6502 assembly program inside the cartridges that Back to the console saves, and the code that packs the sound and picture into its banks.
- **Sample cart.** Wrote the made-up 4K sample cartridge and drew its ship, face, runner and digit graphics, as code.
- **Everyday examples.** Made the PNG, WAV and text examples from this project's own material: the sample cart's postcard and sound, and the licence.
- **Text.** Wrote the page, the README and this file.
- **Site.** Made the pages of the site that show the spec, the journal and this file, using the studio's landing-kit tool.
- **Research.** Searched for existing tools and for clashes with the name.

## What I did

I had the idea of turning a program into a picture and a sound, and chose to make it about the Atari 2600 only: any file, seen and heard the way a 2600 would show and play it. I chose the name and the tagline, asked for the third view (Watch) and the CRT looks, suggested the square grid, blended and one-piece-at-a-time layouts for big cartridges, chose to keep the remix to a few simple options (tempo, transpose, scale, swing and drums) and leave a mixer to another tool, asked for 128K and 256K carts among the examples so people find them, chose which of the model's later suggestions to build (typed text, the postcard, the hand-off to Title Cart, everyday files), and ruled out running the file in an emulator, since plenty of emulators already play ROMs. [`JOURNAL.md`](JOURNAL.md) records the decisions as they happen.

## What AI did not make

The tools and the knowledge they rest on:

- [6502.ts](https://github.com/6502ts/6502.ts) by Christian Speckner (MIT): the NTSC, PAL and SECAM palettes, the 6502 opcode table, the bank-scheme signatures, the TIA sound code that this project's synth is ported from, and the emulator that the tests run the saved cartridges in and that the page plays them in (Stellerator), with the small packages it is built from.
- [dasm](https://dasm-assembler.github.io/), which assembles the cartridge program, and ffmpeg, which the command-line tool uses to write video.
- How bank switching works comes from Kevin Horton's notes on cartridge schemes, and how to draw a line of playfield and time a frame from Steve Wright's *Stella Programmer's Guide*.
- The note tuning follows Stolberg's frequency guide, and the drum settings follow Paul Slocum's sound guide, as used in my earlier tool Cartwright.
- The MP4, WebM and GIF files are written with mp4-muxer and webm-muxer by Vanilagy and gifenc by Matt DesLauriers (all MIT).
- The Hilbert-curve layout for pictures of files comes from Aldo Cortesi's work behind [binvis.io](https://binvis.io/).
- How the TIA draws the playfield, the players and its sound comes from the people who took the chip apart and wrote it down.

The page carries no one else's ROMs. Its example carts are my own published games, and the sample cart is made up.

## How the work is checked

I check the work by using it: opening files in the page, looking at the pictures and listening to the sound. I do not review the code line by line; the automated checks below do that job.

`make test` does three things. First it checks the core: that every picture, register list and sound it makes for the sample cart and *Still Life* is the same, number for number, as the first prototype made in the browser, and a few rules besides (the TIA ignores bit 0 of a colour; the same file always gives the same sound). It also checks the newer parts: the bank scheme found for each example cart, that the trace marks a known start as code and a known table as data, that the sprite finder finds a pattern it was given and none in random bytes, that a remix at half or double tempo halves or doubles the length and keeps notes in their scale, and that the command-line tool writes the same sound as the page. It runs each kind of saved cartridge in an emulator (6502.ts), frame by frame, and checks that every sound register and every line sent to the TV is the one expected; changing a single bit of the cartridge's picture makes this check fail. A separate checker confirmed that the cartridges keep exact TV timing (262 lines a frame on NTSC, 312 on PAL) through every bank. Then it opens the finished page in Chrome with no window, the way someone who downloaded it would. There it tries every view, screen look and Listen mode, every example cart, a 300 KB file through the window, a comparison, the keys and the settings link, and saves every kind of file, a cartridge and a contact sheet included. It plays a cartridge in the page's emulator and checks that it runs, and opens a 20 MB file, which the page reads one window at a time. It also checks that the page asks the network for nothing, that the browser refuses when the page is told to send something, and that the page and the document pages fit a phone screen without scrolling sideways. Last, it checks that the document pages are up to date with their markdown and that every link between pages reaches its page.

The TIA sound code was compared with 6502.ts's source, line by line, by a model, and the opcode table is taken from 6502.ts when the page is built. The browser test runs in Chrome. Firefox, run by a program with no window, draws the page and its first example; Safari has not been tried by a program. A test checks that the WAV example really plays back in Samples mode (its output follows the WAV's wave) and that the text example's note about its colours is true, and the browser test checks that the Title Cart link carries a 4K cartridge.

Mistakes may remain. If you find one, please [open an issue](https://github.com/retroverse-studios/binary-to-atari/issues) or send a pull request.

## The project history

The idea, spec and prototype were made in a conversation on the web before the folder was under git, so the first commit holds all three at once. Later commits a model helped with carry a co-author line. Treat the whole project as made with AI help.

More of this kind of work is at [2600.retroverse.studio](https://2600.retroverse.studio/) and [worlds.retroverse.studio](https://worlds.retroverse.studio/), and the way of working is the subject of the book [*Design the Game, Direct the AI*](https://michael-borck.github.io/design-the-game-direct-ai/).
