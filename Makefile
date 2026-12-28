NPM := npm run --silent

.PHONY: help check check-plugins check-lint check-test build clean format format-check lint inventory \
        unused spelling typecheck types validate test test-tools test-pi test-pi-live coverage test-live \
        workflows audit secrets secrets-staged release-notes docs

help: ## Show this help
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sed 's/:.*## /: /'

check: check-plugins docs secrets ## Run every gate that a pull request must pass

check-lint: format-check lint inventory typecheck unused spelling validate workflows ## Check the code without running it

check-plugins: check-lint check-test ## The name every Punt Labs repo uses for these checks

check-test: test test-tools test-pi coverage test-live test-pi-live ## Run the code

node_modules: package-lock.json
	npm ci --ignore-scripts
	@touch node_modules

build: validate ## Nothing is compiled: check each mod as Claude Code will read it

clean: ## Remove what the checks wrote, Claude Code's type files included
	rm -rf .tmp/quality .tmp/release-notes.md plugin/.claude-plugin/types providers/*/.claude-plugin/types

format: node_modules ## Format the code
	$(NPM) format

format-check: node_modules ## Check the formatting
	$(NPM) format:check

lint: format-check types ## Check the formatting, and lint with type-aware rules
	$(NPM) lint

inventory: types ## Check that no file is left out of the other checks
	$(NPM) inventory

unused: types ## Look for files, exports and packages that nothing uses
	$(NPM) unused

spelling: node_modules ## Check the spelling in code and docs
	$(NPM) spelling

typecheck: types ## Type-check the mods, their tests and the tools
	$(NPM) typecheck

types: node_modules ## Have Claude Code write its type files, when missing or old
	$(NPM) types

validate: node_modules ## Check each mod as Claude Code will read it
	$(NPM) validate

test: node_modules ## Run each mod's tests in the real engine
	$(NPM) test

test-tools: node_modules ## Test the coverage and release tools
	$(NPM) test:tools

test-pi: node_modules ## Test what Pi runs, without Claude Code
	$(NPM) test:pi

coverage: node_modules ## Measure coverage and compare it with coverage.json
	$(NPM) coverage

test-pi-live: node_modules ## Exercise docking and fallback in the pinned Pi host
	node tools/pi-installed.mts

test-live: node_modules ## Install the mods in an empty home and use them in a real session
	$(NPM) test:installed

workflows: ## Lint the GitHub workflows, and look for ways to attack them
	actionlint
	zizmor --offline --persona pedantic --strict-collection --no-progress .

audit: node_modules ## Look for vulnerable, tampered or duplicated packages, and unsafe actions
	npm audit
	npm audit signatures
	$(NPM) duplicates
	@token="$${GH_TOKEN:-$$(gh auth token)}" && test -n "$$token" && \
	  GH_TOKEN="$$token" zizmor --persona pedantic --strict-collection --no-progress .

secrets: ## Look for keys and passwords in every commit, merges included
	gitleaks git --no-banner --redact --ignore-gitleaks-allow --log-opts='--full-history --all --diff-merges=first-parent' .

secrets-staged: ## Look for them in the change about to be committed
	gitleaks git --pre-commit --staged --no-banner --redact --ignore-gitleaks-allow .

release-notes: node_modules ## Check that TAG may be released, and write its notes
	node tools/release.mts "$$TAG"

docs: node_modules ## Lint the markdown
	$(NPM) docs
