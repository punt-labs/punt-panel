MODS := plugin providers/biff providers/lux

.PHONY: help check validate test types format format-check docs

help: ## Show this help
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sed 's/:.*## /: /'

check: validate test format-check docs ## Run every gate that CI runs

validate: ## Check each mod as Claude Code will read it
	@set -e; for mod in $(MODS); do claude plugin validate $$mod; done

test: ## Run each mod's tests against the real engine
	@set -e; for mod in $(MODS); do claude plugin test $$mod; done

types: ## Type-check (needs one session run with --plugin-dir, which writes the types)
	@set -e; for mod in $(MODS); do npx tsc --noEmit -p $$mod; done

format: ## Format the code
	npx prettier --write .

format-check: ## Check the formatting
	npx prettier --check .

docs: ## Lint the markdown
	npx markdownlint-cli2 "**/*.md" "#node_modules" "#.tmp"
