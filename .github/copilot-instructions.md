# GitHub Copilot Review Instructions

## Code Quality Standards

### TypeScript & Type Safety

- Enforce strict TypeScript typing - avoid `any` types unless absolutely necessary
- Prefer explicit return types for functions
- Use proper type definitions for all interfaces and types
- Ensure all imports are properly typed

### Code Organization

- Follow the monorepo structure: `backend/`, `frontend/`, `oracle/`, `scraper/`, `jackpot/`
- Keep service-specific code within their respective directories
- Use proper import sorting (simple-import-sort plugin rules)
- Group imports: external packages → internal modules → relative imports

### React/Next.js Best Practices (Frontend)

- Use React 19 features appropriately
- Follow Next.js 15 App Router conventions
- Ensure proper component structure and separation of concerns
- Use TypeScript for all React components and hooks
- Prefer functional components with hooks over class components

### Backend Best Practices

- Use Fastify patterns consistently
- Ensure proper error handling and validation
- Follow RESTful API conventions
- Implement proper authentication/authorization checks
- Use Drizzle ORM patterns correctly

### Security

- Never commit sensitive data (API keys, private keys, etc.)
- Validate all user inputs
- Use environment variables for configuration
- Ensure proper CORS and rate limiting implementation

### Performance

- Avoid unnecessary re-renders in React components
- Optimize database queries
- Use proper caching strategies
- Minimize bundle sizes

### Documentation

- Add JSDoc comments for complex functions
- Ensure README files are updated when adding new features
- Document API endpoints and their parameters

### Testing & Quality

- Ensure code passes ESLint checks
- Follow Prettier formatting rules
- Check for potential runtime errors
- Verify error handling paths

## Review Focus Areas

1. **Type Safety**: Check for proper TypeScript usage and type definitions
2. **Code Consistency**: Ensure code follows existing patterns in the codebase
3. **Security**: Identify potential security vulnerabilities
4. **Performance**: Spot performance bottlenecks or optimization opportunities
5. **Error Handling**: Verify proper error handling and edge cases
6. **Monorepo Structure**: Ensure changes don't break service boundaries

## Common Issues to Flag

- Missing error handling
- Unused variables or imports
- Hardcoded values that should be environment variables
- Potential memory leaks (especially in React components)
- Missing type definitions
- Breaking changes to API contracts
- Security vulnerabilities (SQL injection, XSS, etc.)
