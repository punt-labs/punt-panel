NPM := npm run --silent

.PHONY: help check check-plugins validate lint typecheck types test test-tools coverage \
        test-live format format-check docs

help: ## Show this help
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sed 's/:.*## /: /'

check: check-plugins docs test-live ## Run every gate that CI runs

check-plugins: format-check lint typecheck validate test test-tools coverage ## Check the code

node_modules: package-lock.json
	npm ci --ignore-scripts
	@touch node_modules

format: node_modules ## Format the code
	$(NPM) format

format-check: node_modules ## Check the formatting
	$(NPM) format:check

lint: types ## Lint with type-aware rules, and check that no file is left out
	$(NPM) lint

typecheck: types ## Type-check the mods, their tests and the tools
	$(NPM) typecheck

types: node_modules ## Have Claude Code write its type files, when missing or old
	$(NPM) types

validate: node_modules ## Check each mod as Claude Code will read it
	$(NPM) validate

test: node_modules ## Run each mod's tests in the real engine
	$(NPM) test

test-tools: node_modules ## Test the coverage tool
	$(NPM) test:tools

coverage: node_modules ## Measure coverage and compare it with coverage.json
	$(NPM) coverage

test-live: node_modules ## Install the mods in an empty home and use them in a real session
	$(NPM) test:installed

docs: node_modules ## Lint the markdown
	$(NPM) docs
