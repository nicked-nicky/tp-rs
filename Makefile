.DEFAULT_GOAL := help

COMPOSE ?= docker compose
COMPOSE_FILE := docker-compose.dev.yml
FRONTEND := frontend

.PHONY: help setup env deps db-up db-down dev dev-backend dev-frontend \
	build build-frontend build-backend check lint fmt test clean

help:
	@printf '%s\n' \
		"Usage: make <target>" \
		"" \
		"Setup:" \
		"  setup           Copy .env, start Postgres, install deps, build frontend" \
		"  env             Create .env from .env.example if missing" \
		"  deps            Fetch Rust crates and install npm packages" \
		"  db-up           Start Postgres with Docker Compose" \
		"  db-down         Stop Postgres" \
		"" \
		"Development:" \
		"  dev             Run backend and Vite dev server together" \
		"  dev-backend     Run backend only (cargo run)" \
		"  dev-frontend    Run Vite dev server only (npm run dev)" \
		"" \
		"Build & checks:" \
		"  build           Build frontend into public/ and release backend" \
		"  build-frontend  Build frontend into public/" \
		"  build-backend   Build backend (cargo build --release)" \
		"  check           Run cargo check and frontend TypeScript build" \
		"  lint            Run Clippy and frontend ESLint" \
		"  fmt             Check Rust formatting" \
		"  test            Run cargo tests" \
		"  clean           Remove Cargo and generated frontend artifacts"

setup: env deps db-up build-frontend

env: | .env

.env: .env.example
	cp $< $@
	@echo "Created .env from .env.example"

deps:
	cargo fetch
	npm --prefix $(FRONTEND) install

db-up:
	$(COMPOSE) -f $(COMPOSE_FILE) up -d --wait

db-down:
	$(COMPOSE) -f $(COMPOSE_FILE) down

dev: env db-up
	@echo "Starting backend on http://localhost:3000 and frontend on http://localhost:5173"
	@bash -c ' \
		trap "kill 0" EXIT INT TERM; \
		cargo run & \
		npm --prefix $(FRONTEND) run dev & \
		wait -n \
	'

dev-backend: env
	cargo run

dev-frontend:
	npm --prefix $(FRONTEND) run dev

build: build-frontend build-backend

build-frontend:
	npm --prefix $(FRONTEND) run build

build-backend:
	cargo build --release

check:
	cargo check
	npm --prefix $(FRONTEND) run build

lint:
	cargo clippy --all-targets -- -D warnings
	npm --prefix $(FRONTEND) run lint

fmt:
	cargo fmt --check

test:
	cargo test

clean:
	cargo clean
	rm -rf public $(FRONTEND)/dist
