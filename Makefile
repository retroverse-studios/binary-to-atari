#   make             the page: site/index.html, and the same page to download
#   make test        opens the page in Chrome with no window and tries every view;
#                    FILE=some.bin tries that file too
#   make serve       look at the page at http://localhost:8601
#   make sample      rebuilds the made-up sample cart in samples/
#
# You need Node and, for `npm ci`, the internet once. There are no ROMs here: put your
# own in rom/, which git ignores.

all: site/index.html

node_modules: package.json package-lock.json
	npm ci
	touch node_modules

site/index.html: node_modules page/page.html samples/sample-cart.bin $(wildcard src/*.js src/*.mjs)
	node src/build.mjs

sample:
	python3 tools/make-sample-cart.py

test: all
	node tools/test-page.mjs $(FILE)

serve: all
	python3 -m http.server 8601 -d site

.PHONY: all test serve sample
