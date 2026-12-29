.PHONY: help build up up-build down logs logs-backend logs-frontend logs-ml logs-db clean clean-all restart dev dev-detached prod prod-down health shell-backend shell-frontend shell-ml db-shell install test backup-db restore-db

# Compose command (override with: make COMPOSE=docker-compose <target>)
COMPOSE ?= docker compose
COMPOSE_DEV := $(COMPOSE) -f docker-compose.yml -f docker-compose.dev.yml
COMPOSE_PROD := $(COMPOSE) -f docker-compose.yml -f docker/docker-compose.prod.yml

# Default target
help:
	@echo "Career AI SaaS - DevOps Commands"
	@echo "================================="
	@echo ""
	@echo "Compose command: $(COMPOSE)"
	@echo "  Override with: make COMPOSE=docker-compose <target>"
	@echo ""
	@echo "Development:"
	@echo "  make dev          - Start development environment (root Compose stack)"
	@echo "  make dev-detached - Start development environment in detached mode"
	@echo "  make build        - Build all Docker images"
	@echo "  make up           - Start all services (detached)"
	@echo "  make up-build     - Build and start all services"
	@echo "  make down         - Stop all services"
	@echo "  make restart      - Restart all services"
	@echo ""
	@echo "Production:"
	@echo "  make prod         - Start production environment"
	@echo "  make prod-down    - Stop production environment"
	@echo ""
	@echo "Logs:"
	@echo "  make logs         - View all logs"
	@echo "  make logs-backend - View backend logs"
	@echo "  make logs-frontend- View frontend logs"
	@echo "  make logs-ml      - View ML service logs"
	@echo "  make logs-db      - View MongoDB logs"
	@echo ""
	@echo "Utilities:"
	@echo "  make health       - Check services health"
	@echo "  make clean        - Stop stack and remove orphan containers (keeps volumes/images)"
	@echo "  make clean-all    - DESTRUCTIVE (opt-in): remove containers, volumes, and local images"
	@echo "  make shell-backend- Shell into backend"
	@echo "  make shell-ml     - Shell into ML service"
	@echo "  make db-shell     - MongoDB shell"

# Development (with live code reloading)
dev:
	$(COMPOSE_DEV) up --build

dev-detached:
	$(COMPOSE_DEV) up --build -d

# Build images
build:
	$(COMPOSE) build --no-cache

# Start services (rebuild image with latest code)
up-build:
	$(COMPOSE) up --build

# Start existing services (detached)
up:
	$(COMPOSE) up -d

# Stop services
down:
	$(COMPOSE) down

# Production
prod:
	$(COMPOSE_PROD) up --build -d

prod-down:
	$(COMPOSE_PROD) down

# View all logs
logs:
	$(COMPOSE) logs -f

# Individual service logs
logs-backend:
	$(COMPOSE) logs -f backend

logs-frontend:
	$(COMPOSE) logs -f frontend

logs-ml:
	$(COMPOSE) logs -f ml-service

logs-db:
	$(COMPOSE) logs -f mongodb

# Restart services
restart:
	$(COMPOSE) restart

# Safe cleanup (keeps named volumes and images; no global Docker prune)
clean:
	$(COMPOSE) down --remove-orphans

# Opt-in destructive cleanup (removes volumes and local images for this stack only)
clean-all:
	$(COMPOSE) down -v --rmi local --remove-orphans

# Shell access
shell-backend:
	docker exec -it career-ai-backend sh

shell-ml:
	docker exec -it career-ai-ml bash

shell-frontend:
	docker exec -it career-ai-frontend sh

db-shell:
	docker exec -it career-ai-mongodb mongosh

# Health check
health:
	@echo "🔍 Checking services health..."
	@echo ""
	@echo "Backend API:"
	@curl -s http://localhost:5000/health | python3 -m json.tool 2>/dev/null || echo "  ❌ Backend: DOWN"
	@echo ""
	@echo "ML Service:"
	@curl -s http://localhost:8000/ | python3 -m json.tool 2>/dev/null || echo "  ❌ ML Service: DOWN"
	@echo ""
	@echo "Frontend:"
	@curl -s -o /dev/null -w "  ✅ Frontend: UP (HTTP %{http_code})\n" http://localhost:3001 2>/dev/null || echo "  ❌ Frontend: DOWN"
	@echo ""
	@echo "MongoDB:"
	@docker exec career-ai-mongodb mongosh --eval "db.adminCommand('ping')" --quiet 2>/dev/null && echo "  ✅ MongoDB: UP" || echo "  ❌ MongoDB: DOWN"

# Install dependencies locally
install:
	cd backend && npm install
	cd frontend && npm install
	cd ml-service && pip install -r requirements.txt

# Run tests
test:
	cd backend && npm test
	cd frontend && npm test

# Backup database
backup-db:
	@mkdir -p backups
	docker exec career-ai-mongodb mongodump --out=/dump
	docker cp career-ai-mongodb:/dump ./backups/dump-$$(date +%Y%m%d-%H%M%S)
	@echo "✅ Database backed up to ./backups/"

# Restore database
restore-db:
	@echo "Usage: make restore-db BACKUP=backups/dump-YYYYMMDD-HHMMSS"
	@test -n "$(BACKUP)" || (echo "❌ BACKUP path required" && exit 1)
	docker cp $(BACKUP) career-ai-mongodb:/dump
	docker exec career-ai-mongodb mongorestore /dump
