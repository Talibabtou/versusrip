# Frontend Service

Modern betting interface built with Next.js 15, React 19, and Tailwind CSS, featuring real-time updates and Solana wallet integration.

## Current Status

**95% Complete** - Core functionality implemented and working. Ready for final cleanup and optimization.

## What it does

- **Real-time betting interface** with live odds and volume updates
- **Solana wallet integration** supporting Phantom, Solflare, and other wallets
- **Mobile-first responsive design** optimized for all devices
- **Live game updates** via Server-Sent Events (SSE)
- **User statistics and achievements** tracking
- **Referral system** with bonus rewards

## Architecture

```
Next.js 15 App → SSE Connection → Backend API
     ↓              ↓              ↓
React Components → Redux State → Database
     ↓              ↓
Solana Wallets → Blockchain
```

## Technology Stack

- **Next.js 15** with App Router
- **React 19** with modern hooks
- **TypeScript 5.9** for type safety
- **Tailwind CSS v4** for styling
- **Redux Toolkit** for state management
- **Solana Wallet Adapter** for blockchain integration

## Environment Variables

```bash
# API Configuration
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com

# Optional
NEXT_PUBLIC_APP_NAME=SoltyBet v2
NEXT_PUBLIC_APP_VERSION=2.0.0
```

## Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Lint code
npm run lint
```

## Component Structure

```
src/
├── components/
│   ├── game/           # Core betting components
│   │   ├── BettingInterface.tsx
│   │   ├── OddsDisplay.tsx
│   │   ├── MatchInfo.tsx
│   │   ├── Leaderboard.tsx
│   │   └── StreamPlayer.tsx
│   ├── layout/         # Layout components
│   │   ├── GameLayout.tsx
│   │   └── Header.tsx
│   ├── ui/            # Reusable UI components
│   │   ├── Button.tsx
│   │   ├── WalletButton.tsx
│   │   └── BackgroundGif.tsx
│   └── providers/     # Context providers
│       └── WalletProvider.tsx
├── hooks/             # Custom React hooks (12 hooks)
├── redux/             # State management (9 slices)
└── lib/               # Utilities and validators
```

## Key Features

- **Real-time updates** via SSE connection
- **Wallet integration** with multiple Solana wallets
- **Responsive design** mobile-first approach
- **State management** with Redux Toolkit
- **Type safety** throughout the application
- **Custom animations** and transitions

## Remaining Tasks

### 🎨 Visual Consistency
- [ ] **Unify design system** - Standardize colors, spacing, and typography
- [ ] **Component styling** - Ensure consistent visual language across all components
- [ ] **Mobile optimization** - Fine-tune responsive breakpoints and touch targets

### 🧹 Code Cleanup
- [ ] **Tailwind organization** - Clean up utility classes and create consistent patterns
- [ ] **Component complexity** - Simplify overly complex components
- [ ] **Remove duplication** - Eliminate duplicate code and styles
- [ ] **Reduce nesting** - Flatten component hierarchies where possible

### 🔧 Technical Optimization
- [ ] **Performance audit** - Optimize bundle size and loading times
- [ ] **Code splitting** - Implement better code splitting strategies
- [ ] **Accessibility** - Ensure ARIA labels and keyboard navigation

## Production Deployment

Currently ready for deployment with:

- Optimized build process
- Environment variable configuration
- Mobile-responsive interface
- Real-time SSE connection
- Secure wallet integration

## Quick Development Guide

1. **Start backend first** - Ensure backend API is running on port 3001
2. **Connect wallet** - Use Phantom or Solflare for testing
3. **Real-time updates** - SSE connection provides live game state
4. **Mobile testing** - Test on mobile devices for responsive design
5. **State management** - Redux DevTools available for debugging

## Architecture Highlights

- **Component-based** - Modular React components with clear responsibilities
- **State-driven** - Redux Toolkit managing all application state
- **Type-safe** - Full TypeScript coverage with strict mode
- **Performance-focused** - Next.js optimizations and code splitting
- **Mobile-first** - Responsive design with touch optimization

The frontend is functionally complete and ready for production. The remaining work focuses on polish, consistency, and optimization rather than core functionality.