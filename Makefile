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
	@echo "  make ci               - Run all checks (lint, format, dep-check, type-check, build)"
	@echo "  make build            - Test all builds"
	@echo "  make type-check       - TypeScript type checking for all services"
	@echo "  make dep-check        - Find unused/invalid dependencies in all services"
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
	@TOTAL_LINT_ERRORS=0; TOTAL_LINT_WARNINGS=0; FORMAT_ERRORS=0; TYPE_ERRORS=0; BUILD_ERRORS=0; UNUSED_DEPS=0; \
	echo "$(BLUE)1. Linting (autofix)...$(NC)"; \
	for service in $(SERVICES); do \
		printf "$(BLUE)  %s...$(NC) " "$$service"; \
		cd $$service && npm run lint:fix >/dev/null 2>&1 || true; \
		cd ..; \
		echo "$(GREEN)✓$(NC)"; \
	done; \
	echo "$(BLUE)   Checking remaining issues...$(NC)"; \
	echo ""; \
	for service in $(SERVICES); do \
		cd $$service && \
		npm run lint 2>&1 | grep -v "^>" | grep -v "^$$" >/tmp/$${service}_lint.log || true; \
		cd ..; \
	done; \
	echo "$(RED)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	echo "$(RED)❌ ERRORS$(NC)"; \
	echo "$(RED)━━━━━━━━━━━━━━━━━━━━$(NC)"; \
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
	echo "$(YELLOW)━━━━━━━━━━━━━━━━━━━━$(NC)"; \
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
	echo "$(BLUE)2. Formatting...$(NC)"; \
	if npm run format:check >/dev/null 2>&1; then \
		echo "  $(GREEN)✓ Formatting OK$(NC)"; \
	else \
		echo "  $(YELLOW)⚠️  Formatting issues found (run 'npm run format' to fix)$(NC)"; \
	fi; \
	echo ""; \
	echo "$(BLUE)3. Dependency check...$(NC)"; \
	for service in $(SERVICES); do \
		printf "$(BLUE)  %s...$(NC) " "$$service"; \
		cd $$service && \
		npx --yes depcheck --json >/tmp/$${service}_depcheck.json 2>/tmp/$${service}_depcheck.err || true; \
		if [ -s /tmp/$${service}_depcheck.json ]; then \
			if command -v jq >/dev/null 2>&1; then \
				UNUSED_DEPS_LIST=$$(jq -r '.dependencies[]?' /tmp/$${service}_depcheck.json 2>/dev/null | tr '\n' ' ' || echo ""); \
				UNUSED_DEV_LIST=$$(jq -r '.devDependencies[]?' /tmp/$${service}_depcheck.json 2>/dev/null | tr '\n' ' ' || echo ""); \
			else \
				UNUSED_DEPS_RAW=$$(sed -n 's/.*"dependencies":\s*\[\([^]]*\)\].*/\1/p' /tmp/$${service}_depcheck.json 2>/dev/null | sed 's/"//g' | sed 's/,/ /g' | xargs || echo ""); \
				UNUSED_DEV_RAW=$$(sed -n 's/.*"devDependencies":\s*\[\([^]]*\)\].*/\1/p' /tmp/$${service}_depcheck.json 2>/dev/null | sed 's/"//g' | sed 's/,/ /g' | xargs || echo ""); \
				UNUSED_DEPS_LIST="$$UNUSED_DEPS_RAW"; \
				UNUSED_DEV_LIST="$$UNUSED_DEV_RAW"; \
			fi; \
			UNUSED_COUNT=$$(echo "$$UNUSED_DEPS_LIST $$UNUSED_DEV_LIST" | wc -w | tr -d ' '); \
			if [ "$$UNUSED_COUNT" -gt 0 ]; then \
				echo "$(YELLOW)$$UNUSED_COUNT unused package(s)$(NC)"; \
				if [ -n "$$UNUSED_DEPS_LIST" ] && [ "$$UNUSED_DEPS_LIST" != "" ]; then \
					echo "    $(YELLOW)Dependencies:$(NC) $$UNUSED_DEPS_LIST"; \
				fi; \
				if [ -n "$$UNUSED_DEV_LIST" ] && [ "$$UNUSED_DEV_LIST" != "" ]; then \
					echo "    $(YELLOW)DevDependencies:$(NC) $$UNUSED_DEV_LIST"; \
				fi; \
				UNUSED_DEPS=$$((UNUSED_DEPS + UNUSED_COUNT)); \
			else \
				echo "$(GREEN)✓$(NC)"; \
			fi; \
		else \
			ERROR_MSG=$$(cat /tmp/$${service}_depcheck.err 2>/dev/null | head -10 || echo ""); \
			if [ -n "$$ERROR_MSG" ] && [ "$$ERROR_MSG" != "" ]; then \
				echo "$(RED)depcheck error$(NC)"; \
				echo "$$ERROR_MSG" | sed 's/^/    /'; \
				UNUSED_DEPS=$$((UNUSED_DEPS + 1)); \
			else \
				echo "$(GREEN)✓$(NC)"; \
			fi; \
		fi; \
		cd ..; \
	done; \
	rm -f /tmp/*_depcheck.* 2>/dev/null; \
	if [ "$$UNUSED_DEPS" -eq 0 ]; then \
		echo "  $(GREEN)✓ No unused dependencies$(NC)"; \
	fi; \
	echo ""; \
	echo "$(BLUE)4. Type checking...$(NC)"; \
	for service in $(SERVICES); do \
		printf "$(BLUE)  %s...$(NC) " "$$service"; \
		cd $$service && \
		if [ "$$service" = "backend" ] || [ "$$service" = "jackpot" ] || [ "$$service" = "oracle" ]; then \
			if npm run type-check >/dev/null 2>&1; then \
				echo "$(GREEN)✓$(NC)"; \
			else \
				echo "$(RED)✗$(NC)"; \
				TYPE_ERRORS=1; \
			fi; \
		elif npx tsc --noEmit >/dev/null 2>&1; then \
			echo "$(GREEN)✓$(NC)"; \
		else \
			echo "$(RED)✗$(NC)"; \
			TYPE_ERRORS=1; \
		fi; \
		cd ..; \
	done; \
	if [ "$$TYPE_ERRORS" -eq 0 ]; then \
		echo "  $(GREEN)✓ All type checks passed$(NC)"; \
	fi; \
	echo ""; \
	echo "$(BLUE)5. Building...$(NC)"; \
	for service in $(SERVICES); do \
		printf "$(BLUE)  %s...$(NC) " "$$service"; \
		cd $$service && \
		if npm run build >/dev/null 2>&1; then \
			echo "$(GREEN)✓$(NC)"; \
		else \
			echo "$(RED)✗$(NC)"; \
			BUILD_ERRORS=1; \
		fi; \
		cd ..; \
	done; \
	if [ "$$BUILD_ERRORS" -eq 0 ]; then \
		echo "  $(GREEN)✓ All builds successful$(NC)"; \
	fi; \
	echo ""; \
	echo "$(GREEN)━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	echo "$(GREEN)📊 SUMMARY$(NC)"; \
	echo "$(GREEN)━━━━━━━━━━━━━━━━━━━━$(NC)"; \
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
	if [ "$$UNUSED_DEPS" -gt 0 ]; then \
		echo "  $(YELLOW)⚠ Unused Dependencies: $$UNUSED_DEPS$(NC)"; \
	else \
		echo "  $(GREEN)✓ Unused Dependencies: 0$(NC)"; \
	fi; \
	FORMAT_CHECK=$$(npm run format:check >/dev/null 2>&1 && echo "0" || echo "1"); \
	if [ "$$FORMAT_CHECK" -eq 0 ]; then \
		echo "  $(GREEN)✓ Formatting: OK$(NC)"; \
	else \
		echo "  $(YELLOW)⚠ Formatting: Issues found (run 'npm run format' to fix)$(NC)"; \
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
	echo "$(GREEN)━━━━━━━━━━━━━━━━━━━━$(NC)"; \
	if [ "$$TOTAL_LINT_ERRORS" -gt 0 ] || [ "$$TYPE_ERRORS" -gt 0 ] || [ "$$BUILD_ERRORS" -gt 0 ]; then \
		echo "$(RED)❌ Not ready to push - errors found$(NC)"; \
		exit 1; \
	elif [ "$$TOTAL_LINT_WARNINGS" -gt 0 ] || [ "$$UNUSED_DEPS" -gt 0 ] || [ "$$FORMAT_CHECK" -eq 1 ]; then \
		echo "$(YELLOW)⚠️  Ready to push (warnings present)$(NC)"; \
	else \
		echo "$(GREEN)✅ All checks passed! Ready to push!$(NC)"; \
	fi

dep-check:
	@UNUSED_DEPS=0; \
	for service in $(SERVICES); do \
		printf "$(BLUE)  %s...$(NC) " "$$service"; \
		cd $$service && \
		npx --yes depcheck --json >/tmp/$${service}_depcheck.json 2>/tmp/$${service}_depcheck.err || true; \
		if [ -s /tmp/$${service}_depcheck.json ]; then \
			if command -v jq >/dev/null 2>&1; then \
				UNUSED_DEPS_LIST=$$(jq -r '.dependencies[]?' /tmp/$${service}_depcheck.json 2>/dev/null | tr '\n' ' ' || echo ""); \
				UNUSED_DEV_LIST=$$(jq -r '.devDependencies[]?' /tmp/$${service}_depcheck.json 2>/dev/null | tr '\n' ' ' || echo ""); \
			else \
				UNUSED_DEPS_RAW=$$(sed -n 's/.*"dependencies":\s*\[\([^]]*\)\].*/\1/p' /tmp/$${service}_depcheck.json 2>/dev/null | sed 's/"//g' | sed 's/,/ /g' | xargs || echo ""); \
				UNUSED_DEV_RAW=$$(sed -n 's/.*"devDependencies":\s*\[\([^]]*\)\].*/\1/p' /tmp/$${service}_depcheck.json 2>/dev/null | sed 's/"//g' | sed 's/,/ /g' | xargs || echo ""); \
				UNUSED_DEPS_LIST="$$UNUSED_DEPS_RAW"; \
				UNUSED_DEV_LIST="$$UNUSED_DEV_RAW"; \
			fi; \
			UNUSED_COUNT=$$(echo "$$UNUSED_DEPS_LIST $$UNUSED_DEV_LIST" | wc -w | tr -d ' '); \
			if [ "$$UNUSED_COUNT" -gt 0 ]; then \
				echo "$(YELLOW)$$UNUSED_COUNT unused package(s)$(NC)"; \
				if [ -n "$$UNUSED_DEPS_LIST" ] && [ "$$UNUSED_DEPS_LIST" != "" ]; then \
					echo "    $(YELLOW)Dependencies:$(NC) $$UNUSED_DEPS_LIST"; \
				fi; \
				if [ -n "$$UNUSED_DEV_LIST" ] && [ "$$UNUSED_DEV_LIST" != "" ]; then \
					echo "    $(YELLOW)DevDependencies:$(NC) $$UNUSED_DEV_LIST"; \
				fi; \
				UNUSED_DEPS=$$((UNUSED_DEPS + UNUSED_COUNT)); \
			else \
				echo "$(GREEN)✓$(NC)"; \
			fi; \
		else \
			ERROR_MSG=$$(cat /tmp/$${service}_depcheck.err 2>/dev/null | head -10 || echo ""); \
			if [ -n "$$ERROR_MSG" ] && [ "$$ERROR_MSG" != "" ]; then \
				echo "$(RED)depcheck error$(NC)"; \
				echo "$$ERROR_MSG" | sed 's/^/    /'; \
				UNUSED_DEPS=$$((UNUSED_DEPS + 1)); \
			else \
				echo "$(GREEN)✓$(NC)"; \
			fi; \
		fi; \
		cd ..; \
	done; \
	rm -f /tmp/*_depcheck.* 2>/dev/null; \
	if [ "$$UNUSED_DEPS" -eq 0 ]; then \
		echo "  $(GREEN)✓ No unused dependencies$(NC)"; \
	else \
		echo "  $(YELLOW)⚠ Found $$UNUSED_DEPS unused package(s) across all services$(NC)"; \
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

.PHONY: help install dev frontend-prod frontend-local ci build type-check dep-check clean stop
