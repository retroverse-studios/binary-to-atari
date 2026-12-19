#   make             the page: site/index.html, and the same page to download
#   make test        checks the core against the first prototype's outputs, then opens the
#                    page in Chrome with no window and tries every view; FILE=x tries x too
#   make serve       look at the page at http://localhost:8601
#   make sample      rebuilds the made-up sample cart in samples/
#   make pages       the spec, journal and AI statement as pages of the site
#                    (needs ../landing-kit and pandoc; make test checks they are current)
#
# You need Node and, for `npm ci`, the internet once. There are no ROMs here: put your
# own in rom/, which git ignores.

all: site/index.html

node_modules: package.json package-lock.json
	npm ci
	touch node_modules

site/index.html: node_modules page/page.html $(wildcard samples/*) $(wildcard src/*.js src/*.mjs src/core/*.js)
	node src/build.mjs

sample:
	python3 tools/make-sample-cart.py

pages:
	node ../landing-kit/pages.mjs

test: all
	node ../landing-kit/pages.mjs check
	node --test test/
	node tools/test-page.mjs $(FILE)

serve: all
	python3 -m http.server 8601 -d site

.PHONY: all test serve sample pages
