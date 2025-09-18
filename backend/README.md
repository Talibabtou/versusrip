# Backend API Service

The central API hub for SoltyBet v2, providing real-time updates via Server-Sent Events (SSE) and REST endpoints for the frontend.

## What it does

- **Real-time broadcasting** via SSE to all connected clients
- **REST API endpoints** for user management, betting, and statistics
- **Database operations** using Drizzle ORM with PostgreSQL
- **Service communication** between Oracle, Scraper, and Frontend
- **Security and rate limiting** for production use

## Architecture

```
Frontend ←→ Backend API ←→ PostgreSQL Database
    ↑           ↑
   SSE      REST API
    ↑           ↑
Scraper  →  Internal API
Oracle   →  Endpoints
```

## Key Features

- **Server-Sent Events (SSE)** for real-time game updates
- **Fastify server** for high performance
- **PostgreSQL database** with Drizzle ORM
- **Service authentication** for internal communication
- **CORS protection** and rate limiting
- **Automatic reconnection** handling for SSE clients

## Environment Variables

```bash
# Server Configuration
PORT=3001
NODE_ENV=development
HOST=0.0.0.0

# Database (Railway)
DATABASE_URL=postgresql://... # Internal Railway URL
DATABASE_PUBLIC_URL=postgresql://... # Public Railway URL (dev only)

# Security
CORS_ORIGIN=http://localhost:3000
FRONTEND_URL=http://localhost:3000

# Service Authentication
ORACLE_API_KEY=your_oracle_api_key
SCRAPER_API_KEY=your_scraper_api_key

# Optional
LOG_LEVEL=info
```

## Development

```bash
# Install dependencies
npm install

# Start development server with hot reload
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Type checking
npm run type-check
```

## API Endpoints

### Public Endpoints
- `GET /api/events` - SSE connection for real-time updates
- `GET /api/health` - Health check
- `GET /api/stats/*` - Statistics and leaderboards
- `POST /api/users/*` - User management
- `POST /api/bets/*` - Betting operations

### Internal Service Endpoints
- `POST /api/internal/events/phase` - Phase updates from Scraper
- `POST /api/fighters/check-or-create` - Fighter management
- `PUT /api/fighters/:id/increment-stats` - Fighter statistics
- `POST /api/matches` - Match creation
- `PUT /api/matches/:id` - Match updates

## Database Schema

Core tables managed by Drizzle ORM:

- **users** - User profiles with wallet addresses and referral system
- **fighters** - Fighter statistics and ELO ratings  
- **matches** - Match records with betting volumes
- **bets** - Individual bet transactions

## Real-time System (SSE)

The SSE system broadcasts events to all connected clients:

- **Phase updates** - Game state changes (betting, locked, finished)
- **User count** - Connected client statistics
- **Match data** - Fighter information and results

Clients connect to `/api/events` and receive automatic updates.

## Production Deployment

Currently deployed on **Railway** with:

- PostgreSQL database integration
- Automatic SSL/HTTPS
- Environment variable management
- Health monitoring
- Graceful shutdown handling

## Security Features

- **Rate limiting** - 300 requests per minute per IP
- **CORS protection** - Configurable origins
- **Security headers** - XSS, clickjacking protection
- **Service authentication** - Internal API token validation
- **Input validation** - TypeScript type safety

## Technology Stack

- **Fastify** - High-performance web framework
- **TypeScript** - Full type safety
- **Drizzle ORM** - Type-safe database operations
- **PostgreSQL** - Primary database
- **Server-Sent Events** - Real-time communication

## Monitoring

- Health check endpoint: `/api/health`
- Connected SSE clients tracking
- Database connection monitoring
- Automatic error logging

No complex setup required - the service handles all database connections, SSE client management, and inter-service communication automatically.