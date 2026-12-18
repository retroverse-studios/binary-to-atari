# Builds ../index.html from page.tpl.html and the data files. Run from this folder: python3 build.py
import json
t = open('page.tpl.html').read()
p = json.load(open('data/palettes.json'))
t = (t.replace('/*NTSC*/', p['NTSC']).replace('/*PAL*/', p['PAL'])
      .replace('/*OPS*/', open('data/opcodes.txt').read().strip())
      .replace('/*SAMPLE*/', open('data/sample-cart.b64').read().strip()))
open('../index.html', 'w').write(t)
print('wrote ../index.html', len(t), 'bytes')
