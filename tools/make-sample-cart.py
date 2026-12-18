# Assembles the made-up 4K sample cart in samples/. Run from the repo top: python3 tools/make-sample-cart.py
# The opcodes this little program uses: (mnemonic, addressing mode) -> opcode byte
T={('SEI','imp'):0x78,('CLD','imp'):0xD8,('LDX','imm'):0xA2,('TXA','imp'):0x8A,('TAY','imp'):0xA8,
   ('DEX','imp'):0xCA,('TXS','imp'):0x9A,('PHA','imp'):0x48,('BNE','rel'):0xD0,('BEQ','rel'):0xF0,
   ('LDA','imm'):0xA9,('LDA','zp'):0xA5,('LDA','abx'):0xBD,('LDA','aby'):0xB9,('STA','zp'):0x85,
   ('ADC','zp'):0x65,('INC','zp'):0xE6,('DEC','zp'):0xC6,('LSR','imp'):0x4A,('AND','imm'):0x29,
   ('JSR','abs'):0x20,('JMP','abs'):0x4C,('RTS','imp'):0x60}
L={'imp':1,'imm':2,'zp':2,'zpx':2,'zpy':2,'izx':2,'izy':2,'rel':2,'abs':3,'abx':3,'aby':3,'ind':3}
# program: (label, mnem, mode, operand)
P=[
('start','SEI','imp',None),('', 'CLD','imp',None),('', 'LDX','imm',0),('', 'TXA','imp',None),('', 'TAY','imp',None),
('clr','DEX','imp',None),('', 'TXS','imp',None),('', 'PHA','imp',None),('', 'BNE','rel','clr'),
('frame','LDA','imm',2),('', 'STA','zp',0x00),('', 'STA','zp',0x02),('', 'STA','zp',0x02),('', 'STA','zp',0x02),('', 'LDA','imm',0),('', 'STA','zp',0x00),
('', 'LDX','imm',37),('vb','STA','zp',0x02),('', 'DEX','imp',None),('', 'BNE','rel','vb'),
('', 'LDA','imm',0),('', 'STA','zp',0x01),('', 'LDX','imm',192),
('kern','TXA','imp',None),('', 'ADC','zp',0x81),('', 'STA','zp',0x09),('', 'LDA','abx','sprite'),('', 'STA','zp',0x1B),('', 'LDA','abx','cols'),('', 'STA','zp',0x06),('', 'STA','zp',0x02),('', 'DEX','imp',None),('', 'BNE','rel','kern'),
('', 'LDA','imm',2),('', 'STA','zp',0x01),
('', 'INC','zp',0x81),('', 'LDA','zp',0x81),('', 'LSR','imp',None),('', 'LSR','imp',None),('', 'LSR','imp',None),('', 'AND','imm',15),('', 'TAY','imp',None),
('', 'LDA','aby','tune'),('', 'STA','zp',0x17),('', 'LDA','imm',12),('', 'STA','zp',0x15),('', 'LDA','imm',6),('', 'STA','zp',0x19),
('', 'JSR','abs','drum'),
('', 'LDX','imm',30),('os','STA','zp',0x02),('', 'DEX','imp',None),('', 'BNE','rel','os'),('', 'JMP','abs','frame'),
('drum','LDA','zp',0x81),('', 'AND','imm',7),('', 'BNE','rel','quiet'),('', 'LDA','imm',8),('', 'STA','zp',0x16),('', 'LDA','imm',0),('', 'STA','zp',0x18),('', 'LDA','imm',10),('', 'STA','zp',0x1A),('', 'RTS','imp',None),
('quiet','LDA','zp',0x1A),('', 'BEQ','rel','done'),('', 'DEC','zp',0x1A),('done','RTS','imp',None),
]
# data
digits=[[0x3C,0x66,0x6E,0x76,0x66,0x66,0x3C,0],[0x18,0x38,0x18,0x18,0x18,0x18,0x7E,0],[0x3C,0x66,0x06,0x1C,0x30,0x60,0x7E,0],[0x3C,0x66,0x06,0x1C,0x06,0x66,0x3C,0],[0x0C,0x1C,0x3C,0x6C,0x7E,0x0C,0x0C,0],[0x7E,0x60,0x7C,0x06,0x06,0x66,0x3C,0],[0x3C,0x60,0x7C,0x66,0x66,0x66,0x3C,0],[0x7E,0x06,0x0C,0x18,0x30,0x30,0x30,0],[0x3C,0x66,0x66,0x3C,0x66,0x66,0x3C,0],[0x3C,0x66,0x66,0x3E,0x06,0x0C,0x38,0]]
ship=[0x18,0x18,0x3C,0x7E,0xFF,0xDB,0x99,0x18,0x3C,0x7E,0x5A,0x18,0,0,0,0]
face=[0x3C,0x42,0xA5,0x81,0xA5,0x99,0x42,0x3C]
runner=[[0x18,0x18,0x30,0x3C,0x18,0x14,0x22,0x41],[0x18,0x18,0x10,0x18,0x18,0x18,0x28,0x28],[0x18,0x18,0x30,0x3C,0x18,0x28,0x44,0x82]]
sprite=[]
# 192 lines of sprite data (indexed by X 1..192): repeat ship + faces + digits
pat=ship+[0]*8+face+[0]*8
while len(sprite)<256: sprite+=pat
sprite=sprite[:256]
cols=[(i*2)&0xFE for i in range(256)]
tune=[19,17,15,11,15,17,19,23,19,15,11,9,11,15,17,19]
def assemble():
    addr=0xF000; lab={}
    # first pass
    a=addr
    for l,m,md,op in P:
        if l: lab[l]=a
        a+=L[md]
    code_end=a
    # data layout
    data={}
    a=0xF400; lab['sprite']=a; data[a]=sprite; a+=256
    lab['cols']=a; data[a]=cols; a+=256
    lab['tune']=a; data[a]=tune; a+=16
    lab['digits']=0xF600; data[0xF600]=[b for d in digits for b in d]
    data[0xF660]=[b for r in runner for b in r]
    out=bytearray([0xFF]*4096)
    a=addr
    for l,m,md,op in P:
        oc=T[(m,md)]; out[a-0xF000]=oc
        if md=='rel':
            off=lab[op]-(a+2); out[a-0xF000+1]=off&0xFF
        elif L[md]==2: out[a-0xF000+1]=op&0xFF
        elif L[md]==3:
            v=lab[op] if isinstance(op,str) else op
            out[a-0xF000+1]=v&0xFF; out[a-0xF000+2]=v>>8
        a+=L[md]
    for k,v in data.items(): out[k-0xF000:k-0xF000+len(v)]=bytes(v)
    # some text
    msg=b'SAMPLE CART FOR BINARY TO ATARI. NOT A REAL GAME.'
    out[0xF800-0xF000:0xF800-0xF000+len(msg)]=msg
    out[0xFFFA-0xF000:]=bytes([0,0xF0,0,0xF0,0,0xF0])
    print('code bytes',code_end-0xF000)
    return out
b=assemble()
open('samples/sample-cart.bin','wb').write(b)
print('wrote samples/sample-cart.bin',len(b),'bytes')
