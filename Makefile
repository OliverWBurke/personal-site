.PHONY: help dev down logs preview build test check format shell

export UID := $(shell id -u)
export GID := $(shell id -g)
export PLAYWRIGHT_VERSION := $(shell grep -A1 '"node_modules/@playwright/test"' package-lock.json | grep -oE '[0-9]+\.[0-9]+\.[0-9]+')

RUN := docker compose run --rm site
INSTALLED := node_modules/.package-lock.json

help:
	@echo ""
	@echo "Usage: make <target>    (needs Docker, nothing else)"
	@echo ""
	@echo "  dev      Run the site at http://localhost:4400, updating as you edit"
	@echo "  down     Stop it"
	@echo "  logs     Tail its logs"
	@echo "  preview  Build the site and serve the result, as it will be when live"
	@echo ""
	@echo "  check    Run every check: formatting, types, tests and build"
	@echo "  test     Run the unit and browser tests"
	@echo "  build    Build the site into dist/"
	@echo "  format   Fix the formatting"
	@echo "  shell    Open a shell in the container, for example to add a package"
	@echo ""

# Runs only when package-lock.json has changed.
$(INSTALLED): package-lock.json
	$(RUN) npm ci --no-fund --no-audit

dev: $(INSTALLED)
	docker compose up site

down:
	docker compose --profile tests down

logs:
	docker compose logs -f

preview: $(INSTALLED)
	docker compose run --rm --service-ports site sh -c "npm run build && npm run preview -- --host --port 4400"

build: $(INSTALLED)
	$(RUN) npm run build

test: $(INSTALLED)
	$(RUN) sh -c "npm run test:unit && npm run build"
	docker compose run --rm browser-tests

check: $(INSTALLED)
	$(RUN) sh -c "npm run lint && npm run check"
	$(MAKE) test

format: $(INSTALLED)
	$(RUN) npm run format

shell:
	$(RUN) bash
