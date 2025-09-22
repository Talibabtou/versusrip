# Command list:
# make frontend-prod    # Frontend (local) → Production backend
# make frontend-local   # Frontend (local) → Local backend  
# make backend          # Backend only
# make oracle           # Oracle only (mock mode)
# make scraper          # Scraper only
# make dev              # All services (full local environment)

# Service directories
BACKEND_DIR = backend
FRONTEND_DIR = frontend
SCRAPER_DIR = scraper
ORACLE_DIR = oracle

# Configuration
NODE_VERSION = 24.3.0
BACKEND_PORT ?= 3001
FRONTEND_PORT ?= 3000

# Colors for output
GREEN = \033[0;32m
BLUE = \033[0;34m
YELLOW = \033[1;33m
RED = \033[0;31m
CYAN = \033[0;36m
MAGENTA = \033[0;35m
ORANGE = \033[0;33m
NC = \033[0m # No Color

# Default target
help:
	@echo "$(GREEN)Versus Development Commands:$(NC)"
	@echo ""
	@echo "$(BLUE)Setup:$(NC)"
	@echo "  make install          - Install all dependencies (with correct Node version)"
	@echo "  make setup-dev-db     - Show dev database setup instructions"
	@echo ""
	@echo "$(BLUE)Development:$(NC)"
	@echo "  make frontend-prod    - Frontend → Production backend"
	@echo "  make frontend-local   - Frontend → Local backend"
	@echo "  make backend          - Backend → Dev database"
	@echo "  make oracle           - Oracle → Mock mode"
	@echo "  make scraper          - Scraper → Dev database"
	@echo "  make dev              - All services → Local dev environment"
	@echo ""
	@echo "$(BLUE)Utilities:$(NC)"
	@echo "  make stop             - Stop all services"
	@echo "  make clean            - Clean all build artifacts"
	@echo ""
	@echo "$(YELLOW)Ports:$(NC)"
	@echo "  Frontend: http://localhost:$(FRONTEND_PORT)"
	@echo "  Backend:  http://localhost:$(BACKEND_PORT)"

# =============================================================================
# NODE VERSION MANAGEMENT
# =============================================================================

setup-node:
	@echo "$(BLUE)Setting up Node.js $(NODE_VERSION)...$(NC)"
	@if command -v nvm >/dev/null 2>&1; then \
		bash -c "source ~/.nvm/nvm.sh && nvm install $(NODE_VERSION) && nvm use $(NODE_VERSION)"; \
	else \
		echo "$(YELLOW)NVM not found. Please install Node.js $(NODE_VERSION) manually$(NC)"; \
	fi

# =============================================================================
# INSTALLATION
# =============================================================================

install: setup-node
	@echo "$(GREEN)Installing all dependencies...$(NC)"
	@$(MAKE) install-backend install-frontend install-scraper install-oracle
	@echo "$(GREEN)✓ All services ready!$(NC)"

install-backend:
	@echo "$(CYAN)Installing backend...$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(BACKEND_DIR) && npm install"

install-frontend:
	@echo "$(MAGENTA)Installing frontend...$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(FRONTEND_DIR) && npm install"

install-scraper:
	@echo "$(YELLOW)Installing scraper...$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(SCRAPER_DIR) && npm install"

install-oracle:
	@echo "$(ORANGE)Installing oracle...$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(ORACLE_DIR) && npm install"

# =============================================================================
# DEVELOPMENT MODES
# =============================================================================

# Frontend modes (uses your .env.production and .env.development files)
frontend-prod: install-frontend
	@echo "$(MAGENTA)🚀 Frontend → Production Backend$(NC)"
	@cd $(FRONTEND_DIR) && cp .env.prod .env.local
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(FRONTEND_DIR) && npm run dev"

frontend-local: install-frontend
	@echo "$(MAGENTA)🚀 Frontend → Local Backend$(NC)"
	@cd $(FRONTEND_DIR) && cp .env.dev .env.local
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(FRONTEND_DIR) && npm run dev"

# Individual services
backend: install-backend
	@echo "$(CYAN)🚀 Backend → Dev Database$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(BACKEND_DIR) && npm run dev"

oracle: install-oracle
	@echo "$(ORANGE)🚀 Oracle → Mock Mode$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(ORACLE_DIR) && npm run dev"

scraper: install-scraper
	@echo "$(YELLOW)🚀 Scraper → Dev Database$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(SCRAPER_DIR) && npm run dev"

# Full development environment
dev: install
	@echo "$(GREEN)🚀 Starting Full Development Environment$(NC)"
	@echo "$(YELLOW)Configuration:$(NC)"
	@echo "  Frontend: http://localhost:$(FRONTEND_PORT) → Local Backend"
	@echo "  Backend:  http://localhost:$(BACKEND_PORT) → Dev Database"
	@echo "  Oracle:   Mock Mode (no real transactions)"
	@echo "  Scraper:  Dev Database"
	@echo ""
	@cd $(FRONTEND_DIR) && cp .env.dev .env.local
	@trap 'make stop' INT; \
	$(MAKE) -j4 _run-backend _run-frontend _run-scraper _run-oracle

# Internal runners
_run-backend:
	@echo "$(CYAN)[BACKEND]$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(BACKEND_DIR) && npm run dev"

_run-frontend:
	@echo "$(MAGENTA)[FRONTEND]$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(FRONTEND_DIR) && npm run dev"

_run-scraper:
	@echo "$(YELLOW)[SCRAPER]$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(SCRAPER_DIR) && npm run dev"

_run-oracle:
	@echo "$(ORANGE)[ORACLE]$(NC)"
	@bash -c "source ~/.nvm/nvm.sh && nvm use $(NODE_VERSION) && cd $(ORACLE_DIR) && npm run dev"

# =============================================================================
# UTILITIES
# =============================================================================

setup-dev-db:
	@echo "$(BLUE)Development Database Setup:$(NC)"
	@echo "1. Create new PostgreSQL service in Railway dashboard"
	@echo "2. Name it: 'versus-dev-database'"
	@echo "3. Run this SQL on the new database:"
	@echo "$(CYAN)   psql 'your-dev-connection-string' < $(FRONTEND_DIR)/database-schema.sql$(NC)"

stop:
	@echo "$(RED)Stopping all services...$(NC)"
	@pkill -f "npm run dev" || true
	@pkill -f "tsx watch" || true
	@pkill -f "ts-node" || true
	@pkill -f "next dev" || true
	@echo "$(GREEN)✓ All services stopped$(NC)"

clean:
	@echo "$(YELLOW)Cleaning all services...$(NC)"
	@cd $(BACKEND_DIR) && rm -rf node_modules dist || true
	@cd $(FRONTEND_DIR) && rm -rf node_modules .next dist .env.local || true
	@cd $(SCRAPER_DIR) && rm -rf node_modules dist || true
	@cd $(ORACLE_DIR) && rm -rf node_modules dist || true
	@echo "$(GREEN)✓ Cleaned all services$(NC)"

.PHONY: help setup-node install install-backend install-frontend install-scraper install-oracle frontend-prod frontend-local backend oracle scraper dev stop clean setup-dev-db