# =============================================================================
# VERSUS - Simple Development Commands
# =============================================================================

# Service directories
SERVICES = backend frontend jackpot oracle scraper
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
		cd $$service && npm install --silent >/dev/null 2>&1 || (cd .. && exit 1); \
		HIGH_VULNS=$$(npm audit --audit-level=high --json 2>/dev/null | grep -c '"severity": "high"' | tr -d ' ' || echo "0"); \
		if [ -n "$$HIGH_VULNS" ] && [ "$$HIGH_VULNS" != "0" ] && [ "$$HIGH_VULNS" -gt 0 ] 2>/dev/null; then \
			echo "$(BLUE)$$service...$(NC) $(YELLOW)⚠️  $$HIGH_VULNS high vuln. found$(NC)"; \
		else \
			echo "$(BLUE)$$service...$(NC) $(GREEN)✓$(NC)"; \
		fi; \
		cd ..; \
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
	@echo ""
	@TOTAL_LINT_ERRORS=0; TOTAL_LINT_WARNINGS=0; FORMAT_ERRORS=0; TYPE_ERRORS=0; BUILD_ERRORS=0; \
	echo "$(BLUE)1. Linting (autofix)...$(NC)"; \
	for service in $(SERVICES); do \
		echo "  $(BLUE)$$service:$(NC)"; \
		cd $$service && npm run lint:fix >/dev/null 2>&1 || true; \
		cd ..; \
	done; \
	echo "$(BLUE)   Checking remaining issues...$(NC)"; \
	echo ""; \
	for service in $(SERVICES); do \
		cd $$service && \
		npm run lint 2>&1 | grep -v "^>" | grep -v "^$$" >/tmp/$${service}_lint.log || true; \
		cd ..; \
	done; \
	echo "$(RED)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	echo "$(RED)❌ ERRORS (Priority)$(NC)"; \
	echo "$(RED)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	for service in $(SERVICES); do \
		LINT_LOG="/tmp/$${service}_lint.log"; \
		SERVICE_ERRORS=$$(grep -E "^\s+[0-9]+:[0-9]+\s+error\s|^[0-9]+:[0-9]+\s+Error:" "$$LINT_LOG" 2>/dev/null | wc -l | tr -d ' '); \
		if [ -z "$$SERVICE_ERRORS" ] || [ "$$SERVICE_ERRORS" = "" ]; then SERVICE_ERRORS=0; fi; \
		if [ "$$SERVICE_ERRORS" -gt 0 ]; then \
			echo ""; \
			echo "$(RED)  [$$service] $$SERVICE_ERRORS error(s):$(NC)"; \
			grep -E "^/.*\.(ts|tsx|js|jsx)$$|^\./.*\.(ts|tsx|js|jsx)$$|^\s+[0-9]+:[0-9]+\s+error\s|^[0-9]+:[0-9]+\s+Error:" "$$LINT_LOG" 2>/dev/null | sed "s|^|    $$service/|"; \
			TOTAL_LINT_ERRORS=$$((TOTAL_LINT_ERRORS + SERVICE_ERRORS)); \
		fi; \
	done; \
	if [ "$$TOTAL_LINT_ERRORS" -eq 0 ]; then \
		echo "  $(GREEN)✓ No errors found$(NC)"; \
	fi; \
	echo ""; \
	echo "$(YELLOW)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	echo "$(YELLOW)⚠️  WARNINGS$(NC)"; \
	echo "$(YELLOW)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	for service in $(SERVICES); do \
		LINT_LOG="/tmp/$${service}_lint.log"; \
		SERVICE_WARNINGS=$$(grep -E "^\s+[0-9]+:[0-9]+\s+warning\s|^[0-9]+:[0-9]+\s+Warning:" "$$LINT_LOG" 2>/dev/null | wc -l | tr -d ' '); \
		if [ -z "$$SERVICE_WARNINGS" ] || [ "$$SERVICE_WARNINGS" = "" ]; then SERVICE_WARNINGS=0; fi; \
		if [ "$$SERVICE_WARNINGS" -gt 0 ]; then \
			echo ""; \
			echo "$(YELLOW)  [$$service] $$SERVICE_WARNINGS warning(s):$(NC)"; \
			grep -E "^/.*\.(ts|tsx|js|jsx)$$|^\./.*\.(ts|tsx|js|jsx)$$|^\s+[0-9]+:[0-9]+\s+warning\s|^[0-9]+:[0-9]+\s+Warning:" "$$LINT_LOG" 2>/dev/null | sed "s|^|    $$service/|"; \
			TOTAL_LINT_WARNINGS=$$((TOTAL_LINT_WARNINGS + SERVICE_WARNINGS)); \
		fi; \
	done; \
	if [ "$$TOTAL_LINT_WARNINGS" -eq 0 ]; then \
		echo "  $(GREEN)✓ No warnings found$(NC)"; \
	fi; \
	rm -f /tmp/*_lint.log 2>/dev/null; \
	echo ""; \
	echo ""; \
	echo "$(BLUE)2. Formatting...$(NC)"; \
	if npm run format >/dev/null 2>&1; then \
		echo "  $(GREEN)✓ Formatting OK$(NC)"; \
	else \
		echo "  $(RED)✗ Formatting failed$(NC)"; \
		FORMAT_ERRORS=1; \
	fi; \
	echo ""; \
	echo "$(BLUE)3. Type checking...$(NC)"; \
	if $(MAKE) type-check >/tmp/typecheck.log 2>&1; then \
		echo "  $(GREEN)✓ Type check OK$(NC)"; \
	else \
		echo "  $(RED)✗ Type check failed$(NC)"; \
		cat /tmp/typecheck.log | grep -E "(error|Error)" | head -5 | sed 's/^/    /'; \
		TYPE_ERRORS=1; \
	fi; \
	echo ""; \
	echo "$(BLUE)4. Building...$(NC)"; \
	if $(MAKE) build >/tmp/build.log 2>&1; then \
		echo "  $(GREEN)✓ Build OK$(NC)"; \
	else \
		echo "  $(RED)✗ Build failed$(NC)"; \
		cat /tmp/build.log | grep -E "(error|Error|failed)" | head -5 | sed 's/^/    /'; \
		BUILD_ERRORS=1; \
	fi; \
	echo ""; \
	echo "$(GREEN)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	echo "$(GREEN)📊 SUMMARY$(NC)"; \
	echo "$(GREEN)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	if [ "$$TOTAL_LINT_ERRORS" -gt 0 ]; then \
		echo "  $(RED)✗ Errors: $$TOTAL_LINT_ERRORS$(NC)"; \
	else \
		echo "  $(GREEN)✓ Errors: 0$(NC)"; \
	fi; \
	if [ "$$TOTAL_LINT_WARNINGS" -gt 0 ]; then \
		echo "  $(YELLOW)⚠ Warnings: $$TOTAL_LINT_WARNINGS$(NC)"; \
	else \
		echo "  $(GREEN)✓ Warnings: 0$(NC)"; \
	fi; \
	if [ "$$FORMAT_ERRORS" -eq 0 ]; then \
		echo "  $(GREEN)✓ Formatting: OK$(NC)"; \
	else \
		echo "  $(RED)✗ Formatting: FAILED$(NC)"; \
	fi; \
	if [ "$$TYPE_ERRORS" -eq 0 ]; then \
		echo "  $(GREEN)✓ Type Check: OK$(NC)"; \
	else \
		echo "  $(RED)✗ Type Check: FAILED$(NC)"; \
	fi; \
	if [ "$$BUILD_ERRORS" -eq 0 ]; then \
		echo "  $(GREEN)✓ Build: OK$(NC)"; \
	else \
		echo "  $(RED)✗ Build: FAILED$(NC)"; \
	fi; \
	echo "$(GREEN)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	if [ "$$TOTAL_LINT_ERRORS" -gt 0 ] || [ "$$FORMAT_ERRORS" -gt 0 ] || [ "$$TYPE_ERRORS" -gt 0 ] || [ "$$BUILD_ERRORS" -gt 0 ]; then \
		echo "$(RED)❌ Not ready to push - errors found$(NC)"; \
		exit 1; \
	elif [ "$$TOTAL_LINT_WARNINGS" -gt 0 ]; then \
		echo "$(YELLOW)⚠️  Ready to push (warnings present)$(NC)"; \
	else \
		echo "$(GREEN)✅ All checks passed! Ready to push!$(NC)"; \
	fi

type-check:
	@for service in $(SERVICES); do \
		echo -n "$(BLUE)  $$service...$(NC) "; \
		cd $$service && \
		if [ "$$service" = "backend" ] || [ "$$service" = "jackpot" ] || [ "$$service" = "oracle" ]; then \
			if npm run type-check >/dev/null 2>&1; then \
				echo "$(GREEN)✓$(NC)"; \
			else \
				echo "$(RED)✗$(NC)"; \
				cd ..; \
				exit 1; \
			fi; \
		elif npx tsc --noEmit >/dev/null 2>&1; then \
			echo "$(GREEN)✓$(NC)"; \
		else \
			echo "$(RED)✗$(NC)"; \
			cd ..; \
			exit 1; \
		fi; \
		cd ..; \
	done

build: install
	@for service in $(SERVICES); do \
		echo -n "$(BLUE)  $$service...$(NC) "; \
		cd $$service && npm run build >/dev/null 2>&1 && echo "$(GREEN)✓$(NC)" || (echo "$(RED)✗$(NC)" && cd .. && exit 1); \
		cd ..; \
	done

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
