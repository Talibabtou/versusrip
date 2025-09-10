# SoltyBet v2 Development Makefile
# This Makefile manages the development environment for all services

# Service directories
BACKEND_DIR = backend
FRONTEND_DIR = frontend
SCRAPER_DIR = scraper
ORACLE_DIR = oracle

# Default ports (can be overridden with environment variables)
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

.PHONY: help install install-backend install-frontend install-scraper install-oracle clean run run-backend run-frontend run-scraper run-oracle logs stop status

# Default target
help:
	@echo "$(GREEN)SoltyBet v2 Development Commands:$(NC)"
	@echo ""
	@echo "$(BLUE)Installation:$(NC)"
	@echo "  make install          - Install dependencies for all services"
	@echo "  make install-backend  - Install backend dependencies"
	@echo "  make install-frontend - Install frontend dependencies"
	@echo "  make install-scraper  - Install scraper dependencies"
	@echo "  make install-oracle   - Install oracle dependencies"
	@echo ""
	@echo "$(BLUE)Development:$(NC)"
	@echo "  make run              - Start all services (backend, frontend, scraper, oracle)"
	@echo "  make run-backend      - Start backend service only"
	@echo "  make run-frontend     - Start frontend service only"
	@echo "  make run-scraper      - Start scraper service only"
	@echo "  make run-oracle       - Start oracle service only"
	@echo ""
	@echo "$(BLUE)Utilities:$(NC)"
	@echo "  make logs             - Show logs from all running services"
	@echo "  make stop             - Stop all running services"
	@echo "  make status           - Show status of all services"
	@echo "  make clean            - Clean node_modules and build artifacts"
	@echo ""
	@echo "$(YELLOW)Service Ports:$(NC)"
	@echo "  Backend:  http://localhost:$(BACKEND_PORT)"
	@echo "  Frontend: http://localhost:$(FRONTEND_PORT)"
	@echo "  Scraper:  Background service (no web interface)"
	@echo "  Oracle:   Background service (no web interface)"

# Install dependencies for all services
install: install-backend install-frontend install-scraper install-oracle
	@echo "$(GREEN)✓ All dependencies installed successfully!$(NC)"

# Install backend dependencies
install-backend:
	@echo "$(BLUE)Installing backend dependencies...$(NC)"
	@cd $(BACKEND_DIR) && npm install
	@echo "$(GREEN)✓ Backend dependencies installed$(NC)"

# Install frontend dependencies
install-frontend:
	@echo "$(BLUE)Installing frontend dependencies...$(NC)"
	@cd $(FRONTEND_DIR) && npm install
	@echo "$(GREEN)✓ Frontend dependencies installed$(NC)"

# Install scraper dependencies
install-scraper:
	@echo "$(BLUE)Installing scraper dependencies...$(NC)"
	@cd $(SCRAPER_DIR) && npm install
	@echo "$(GREEN)✓ Scraper dependencies installed$(NC)"

# Install oracle dependencies
install-oracle:
	@echo "$(BLUE)Installing oracle dependencies...$(NC)"
	@cd $(ORACLE_DIR) && npm install
	@echo "$(GREEN)✓ Oracle dependencies installed$(NC)"

# Run all services concurrently
run: install
	@echo "$(GREEN)Starting all SoltyBet v2 services...$(NC)"
	@echo "$(YELLOW)Service Information:$(NC)"
	@echo "  Backend:  http://localhost:$(BACKEND_PORT)"
	@echo "  Frontend: http://localhost:$(FRONTEND_PORT)"
	@echo "  Scraper:  Background service"
	@echo "  Oracle:   Background service"
	@echo ""
	@echo "$(BLUE)Starting services in watch mode...$(NC)"
	@echo "$(GREEN)Press Ctrl+C to stop all services$(NC)"
	@echo ""
	@echo "$(CYAN)=== BACKEND ===$(NC)"
	@echo "$(MAGENTA)=== FRONTEND ===$(NC)"
	@echo "$(YELLOW)=== SCRAPER ===$(NC)"
	@echo "$(ORANGE)=== ORACLE ===$(NC)"
	@echo ""
	@trap 'make stop' INT; \
	$(MAKE) -j4 run-backend run-frontend run-scraper run-oracle

# Run backend service
run-backend:
	@echo "$(CYAN)[BACKEND] Starting Backend Service...$(NC)"
	@cd $(BACKEND_DIR) && npm run dev

# Run frontend service
run-frontend:
	@echo "$(MAGENTA)[FRONTEND] Starting Frontend Service...$(NC)"
	@cd $(FRONTEND_DIR) && npm run dev

# Run scraper service
run-scraper:
	@echo "$(YELLOW)[SCRAPER] Starting Scraper Service...$(NC)"
	@cd $(SCRAPER_DIR) && npm run dev

# Run oracle service
run-oracle:
	@echo "$(ORANGE)[ORACLE] Starting Oracle Service...$(NC)"
	@cd $(ORACLE_DIR) && npm run dev

# Show logs from all services (if running)
logs:
	@echo "$(BLUE)Service Logs:$(NC)"
	@echo "$(YELLOW)Note: Start services with 'make run' to see logs$(NC)"

# Stop all running services
stop:
	@echo "$(RED)Stopping all services...$(NC)"
	@pkill -f "npm run dev" || true
	@pkill -f "tsx watch" || true
	@pkill -f "ts-node" || true
	@pkill -f "next dev" || true
	@echo "$(GREEN)✓ All services stopped$(NC)"

# Show status of services
status:
	@echo "$(BLUE)Service Status:$(NC)"
	@if pgrep -f "npm run dev" > /dev/null; then \
		echo "$(GREEN)✓ Services are running$(NC)"; \
		echo "  Backend:  http://localhost:$(BACKEND_PORT)"; \
		echo "  Frontend: http://localhost:$(FRONTEND_PORT)"; \
		echo "  Scraper:  Background service"; \
		echo "  Oracle:   Background service"; \
	else \
		echo "$(RED)✗ No services are running$(NC)"; \
		echo "  Run 'make run' to start all services"; \
	fi

# Clean build artifacts and node_modules
clean:
	@echo "$(YELLOW)Cleaning all services...$(NC)"
	@cd $(BACKEND_DIR) && rm -rf node_modules dist
	@cd $(FRONTEND_DIR) && rm -rf node_modules .next dist
	@cd $(SCRAPER_DIR) && rm -rf node_modules dist
	@cd $(ORACLE_DIR) && rm -rf node_modules dist
	@echo "$(GREEN)✓ Cleaned all services$(NC)"

# Build all services
build: install
	@echo "$(BLUE)Building all services...$(NC)"
	@cd $(BACKEND_DIR) && npm run build
	@cd $(FRONTEND_DIR) && npm run build
	@cd $(SCRAPER_DIR) && npm run build
	@cd $(ORACLE_DIR) && npm run build
	@echo "$(GREEN)✓ All services built successfully$(NC)"

# Quick start (install + run)
start: run

# Development mode with hot reload
dev: run
