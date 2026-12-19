; Binary to Atari: the program inside a cartridge made by "Back to the console".
;
; It plays a conversion, not the original file: every frame it sets the two sound channels
; from a list, and draws 192 TV lines (228 on PAL), each from five bytes of the file as
; background colour, playfield colour and the three playfield registers, the same reading as
; the page's Watch view. The picture rolls up the screen in time with the sound.
;
; The same program sits at $F000 in every bank. Each bank holds one stretch of the tune and
; the lines the picture passes through during it, described by a header at $F100 that the
; page's builder (src/core/rom.js) writes. At the end of a stretch the program switches to
; the next bank and carries on: the code it runs is the same in every bank.
;
; Build: node tools/build-rom-kernel.mjs (runs dasm kernel.asm -f3, for NTSC and with -DPAL=1)

        processor 6502

; TIA and RIOT registers (Stella Programmer's Guide)
VSYNC   = $00
VBLANK  = $01
WSYNC   = $02
COLUPF  = $08
COLUBK  = $09
CTRLPF  = $0A
PF0     = $0D
PF1     = $0E
PF2     = $0F
AUDC0   = $15
AUDC1   = $16
AUDF0   = $17
AUDF1   = $18
AUDV0   = $19
AUDV1   = $1A
INTIM   = $284
TIM64T  = $296

        IFCONST PAL
VISIBLE = 228
VBTIME  = 53            ; about 45 lines above the picture
OSTIME  = 43            ; about 36 lines below it
        ELSE
VISIBLE = 192
VBTIME  = 43            ; about 37 lines above the picture
OSTIME  = 36            ; about 30 lines below it (35 gave 261-line frames in the checker)
        ENDIF

; RAM: a copy of the header, then the program's own
FRAMES  = $80           ; frames left in this bank (2 bytes)
SND     = $82           ; the next frame's sound bytes
PBK     = $84           ; where the background-colour lines are, for this frame's top line
PPF     = $86           ; playfield colour
PP0     = $88           ; PF0
PP1     = $8A           ; PF1
PP2     = $8C           ; PF2
HOT     = $8E           ; the first bank-switch address (2 bytes)
MIRROR  = $90           ; CTRLPF
NEXT    = $91           ; the bank to go to after this one
BANK    = $92
DELTA   = $93
HEADLEN = 18

HEADER  = $F100

        SEG CODE
        ORG $F000
Start
        sei
        cld
        ldx #$FF
        txs
        lda #0
.clear  sta $00,x       ; clear the TIA and RAM
        dex
        bne .clear
        sta $00
        jsr CopyHeader  ; for HOT, from whichever bank the console started in
        lda #0
        jsr Switch

Frame
        lda #2
        sta VBLANK
        sta VSYNC
        sta WSYNC
        sta WSYNC
        sta WSYNC
        lda #0
        sta VSYNC
        lda #VBTIME
        sta TIM64T

; this frame's sound: AUDC0<<4|AUDV0, AUDF0, AUDC1<<4|AUDV1, AUDF1, then how many lines to roll
        ldy #0
        lda (SND),y
        tax
        and #$0F
        sta AUDV0
        txa
        lsr
        lsr
        lsr
        lsr
        sta AUDC0
        iny
        lda (SND),y
        sta AUDF0
        iny
        lda (SND),y
        tax
        and #$0F
        sta AUDV1
        txa
        lsr
        lsr
        lsr
        lsr
        sta AUDC1
        iny
        lda (SND),y
        sta AUDF1
        iny
        lda (SND),y
        sta DELTA
        clc
        lda SND
        adc #5
        sta SND
        bcc .snd
        inc SND+1
.snd
; roll: each line pointer moves back by DELTA (the lines are stored bottom of the file first)
        ldx #8
.roll   sec
        lda PBK,x
        sbc DELTA
        sta PBK,x
        bcs .nob
        dec PBK+1,x
.nob    dex
        dex
        bpl .roll

        ldy #VISIBLE-1
.waitvb lda INTIM
        bne .waitvb
        sta WSYNC
        sta VBLANK      ; A is 0: the picture starts
        lda (PBK),y     ; the first line's background colour and PF0, ready
        tax
        lda (PP0),y

; one TV line a pass: COLUBK, PF0, COLUPF, PF1 and PF2 are all written before the beam reaches
; the part of the line each one draws; then the next line's COLUBK and PF0 are fetched.
Line    sty WSYNC
        stx COLUBK
        sta PF0
        lda (PPF),y
        sta COLUPF
        lda (PP1),y
        sta PF1
        lda (PP2),y
        sta PF2
        dey
        cpy #$FF
        beq Done
        lda (PBK),y
        tax
        lda (PP0),y
        jmp Line

Done    sta WSYNC
        lda #0
        sta COLUBK
        sta PF0
        sta PF1
        sta PF2
        lda #2
        sta VBLANK
        lda #OSTIME
        sta TIM64T
        lda FRAMES
        bne .dec
        dec FRAMES+1
.dec    dec FRAMES
        lda FRAMES
        ora FRAMES+1
        bne .waitos
; this bank's stretch is over: switch to the next while the timer runs, so the frame keeps time
        lda NEXT
        jsr Switch
.waitos lda INTIM
        bne .waitos
        jmp Frame

; Switch to bank A: touch its bank-switch address, then read the new bank's header. The code
; carries on at the same address, because every bank holds the same code.
Switch
        sta BANK
        tay
        lda (HOT),y
CopyHeader
        ldx #HEADLEN-1
.copy   lda HEADER,x
        sta FRAMES,x
        dex
        bpl .copy
        lda MIRROR
        sta CTRLPF
        rts

        ECHO "code ends at", *
        IF * > HEADER
        ERR
        ENDIF

        ORG HEADER
        ds HEADLEN, 0

        ORG $FFFC
        .word Start
        .word Start
