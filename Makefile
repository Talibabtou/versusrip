# =============================================================================
# VERSUS - Simple Development Commands
# =============================================================================

# Service directories
SERVICES = backend frontend oracle scraper
NODE_VERSION = 24.3.0

# Colors
GREEN = \033[0;32m
BLUE = \033[0;34m
YELLOW = \033[1;33m
RED = \033[0;31m
NC = \033[0m

# =============================================================================
# HELP
# =============================================================================

help:
	@echo "$(GREEN)Versus Development Commands:$(NC)"
	@echo ""
	@echo "$(BLUE)Development:$(NC)"
	@echo "  make dev              - All services (local dev)"
	@echo "  make frontend-prod    - Frontend → Production backend"
	@echo "  make frontend-local   - Frontend → Local backend"
	@echo ""
	@echo "$(BLUE)Quality:$(NC)"
	@echo "  make ci               - Run all checks (lint, format, type-check, build)"
	@echo "  make build            - Test all builds"
	@echo "  make type-check       - TypeScript type checking for all services"
	@echo ""
	@echo "$(BLUE)Utils:$(NC)"
	@echo "  make install          - Install all dependencies"
	@echo "  make clean            - Clean all artifacts"
	@echo "  make stop             - Stop all services"

# =============================================================================
# INSTALLATION
# =============================================================================

install:
	@echo "$(GREEN)Installing all services...$(NC)"
	@for service in $(SERVICES); do \
		echo "$(BLUE)Installing $$service...$(NC)"; \
		cd $$service && npm install && cd ..; \
	done
	@echo "$(GREEN)✅ All services ready!$(NC)"

# =============================================================================
# DEVELOPMENT
# =============================================================================

dev: install
	@echo "$(GREEN)🚀 Starting all services (local dev)...$(NC)"
	@cd frontend && cp .env.dev .env.local
	@trap 'make stop' INT; \
	$(MAKE) -j4 _run-backend _run-frontend _run-oracle _run-scraper

frontend-prod: 
	@cd frontend && npm install && cp .env.prod .env.local && npm run dev

frontend-local:
	@cd frontend && npm install && cp .env.dev .env.local && npm run dev

# Internal runners (parallel execution)
_run-backend:
	@cd backend && npm install && npm run dev

_run-frontend:
	@cd frontend && npm run dev

_run-oracle:
	@cd oracle && npm install && npm run dev

_run-scraper:
	@cd scraper && npm install && npm run dev

# =============================================================================
# QUALITY CHECKS
# =============================================================================

ci: install
	@echo "$(GREEN)🧪 Running all checks...$(NC)"
	@echo "$(BLUE)1. Linting (autofix first)...$(NC)"
	@npm run lint:fix || true
	@echo "$(BLUE)Checking for remaining errors...$(NC)"
	@npm run lint || echo "$(YELLOW)⚠️  Linting issues found$(NC)"
	@echo "$(BLUE)2. Formatting...$(NC)"
	@npm run format || (echo "$(RED)❌ Formatting failed$(NC)" && exit 1)
	@echo "$(BLUE)3. Type checking...$(NC)"
	@$(MAKE) type-check || (echo "$(RED)❌ Type checking failed$(NC)" && exit 1)
	@echo "$(BLUE)4. Building...$(NC)"
	@$(MAKE) build || (echo "$(RED)❌ Build failed$(NC)" && exit 1)
	@if npm run lint 2>&1 | grep -q "error"; then \
		echo "$(YELLOW)⚠️  Not ready to push - linting errors remain$(NC)"; \
	else \
		echo "$(GREEN)✅ All checks passed! Ready to push!$(NC)"; \
	fi

type-check:
	@echo "$(GREEN)🔍 Type checking all services...$(NC)"
	@echo "$(BLUE)Checking backend...$(NC)"
	@cd backend && npm run type-check || (echo "$(RED)❌ Backend type check failed$(NC)" && exit 1)
	@echo "$(BLUE)Checking oracle...$(NC)"
	@cd oracle && npx tsc --noEmit || (echo "$(RED)❌ Oracle type check failed$(NC)" && exit 1)
	@echo "$(BLUE)Checking scraper...$(NC)"
	@cd scraper && npx tsc --noEmit || (echo "$(RED)❌ Scraper type check failed$(NC)" && exit 1)
	@echo "$(BLUE)Checking frontend...$(NC)"
	@cd frontend && npx tsc --noEmit || (echo "$(RED)❌ Frontend type check failed$(NC)" && exit 1)
	@echo "$(GREEN)✅ All type checks passed!$(NC)"

build: install
	@echo "$(GREEN)🔨 Testing builds...$(NC)"
	@echo "$(BLUE)Building backend...$(NC)"
	@cd backend && npm run build || (echo "$(RED)❌ Backend build failed$(NC)" && exit 1)
	@echo "$(BLUE)Building oracle...$(NC)"
	@cd oracle && npm run build || (echo "$(RED)❌ Oracle build failed$(NC)" && exit 1)
	@echo "$(BLUE)Building scraper...$(NC)"
	@cd scraper && npm run build || (echo "$(RED)❌ Scraper build failed$(NC)" && exit 1)
	@echo "$(BLUE)Building frontend...$(NC)"
	@cd frontend && npm run build || (echo "$(RED)❌ Frontend build failed$(NC)" && exit 1)
	@echo "$(GREEN)✅ All builds successful!$(NC)"

# =============================================================================
# UTILITIES
# =============================================================================

clean:
	@echo "$(YELLOW)Cleaning...$(NC)"
	@for service in $(SERVICES); do \
		cd $$service && rm -rf node_modules dist .next || true && cd ..; \
	done
	@rm -rf frontend/.env.local || true

stop:
	@echo "$(RED)Stopping services...$(NC)"
	@pkill -f "npm run dev" || true
	@pkill -f "tsx watch" || true
	@echo "$(GREEN)✅ Stopped$(NC)"

.PHONY: help install dev frontend-prod frontend-local ci build type-check clean stop