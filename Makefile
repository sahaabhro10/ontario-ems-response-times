PY ?= .venv/bin/python
NPM ?= npm

.PHONY: all setup data build test lint check site site-dev geo clean

all: build test check site ## Run the full pipeline, tests, number checks and site build

setup: ## Create the virtualenv and install Python + Node dependencies
	python3 -m venv .venv
	$(PY) -m pip install --upgrade pip
	$(PY) -m pip install -r requirements.lock
	$(PY) -m pip install -e . --no-deps
	cd site && $(NPM) ci

data: ## Re-download raw CSVs from the Ontario Data Catalogue
	$(PY) -m ems download

build: ## Clean data, run every analysis, export JSON for README and site
	$(PY) -m ems verify
	$(PY) -m ems build

test: ## Unit and integrity tests
	$(PY) -m pytest

lint:
	$(PY) -m ruff check src tests scripts

check: ## Fail if README / METHODS numbers drift from pipeline output
	$(PY) scripts/check_numbers.py

site: ## Production build of the static site
	cd site && $(NPM) run build

site-dev: ## Local dev server at http://localhost:5173
	cd site && $(NPM) run dev

geo: ## Rebuild the coverage-area boundaries from Ontario GeoHub
	cd site && $(NPM) run geo

clean:
	rm -rf site/dist .pytest_cache .ruff_cache
