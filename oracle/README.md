# Oracle Service

The core blockchain component that manages betting gates, processes Solana transactions, and calculates payouts for SoltyBet v2.

## What it does

- **Gate management** - Opens/closes betting on Solana blockchain
- **Transaction processing** - Fetches and validates betting transactions
- **Payout calculation** - Computes winnings, referral fees, and house cuts
- **Bulk transfers** - Executes SOL transfers to winners and referrers
- **Backend integration** - Sends match results to backend API

## How it works

```
Twitch IRC → Phase Detection → Gate Control → Transaction Processing → Payouts
     ↓             ↓             ↓              ↓                ↓
Phase Signals → Oracle Logic → Blockchain → Backend API → Frontend Updates
```

1. Listens to Twitch chat for game phases
2. Opens/closes betting gate on Solana
3. Fetches transactions from blockchain
4. Calculates payouts and fees
5. Executes bulk SOL transfers
6. Sends results to backend API

## Environment Variables

```bash
# Solana Configuration
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
DEPOSIT_GATE_PROGRAM_ID=your_program_id_here
HOUSE_WALLET_ADDRESS=your_house_wallet_here
DEPOSIT_GATE_JSON=your_wallet_keypair_json  # For Railway
ORACLE_WALLET_PATH=/path/to/keypair.json    # For local dev

# Backend API
BACKEND_API_URL=http://localhost:3001/api
ORACLE_API_KEY=your_oracle_api_key

# Twitch Configuration
TWITCH_CHANNEL=saltybet
TARGET_USER_ID=55853880
TARGET_ROOM_ID=43201452

# Optional
PRIORITY_FEE_LAMPORTS=5000
```

## Development

```bash
# Install dependencies
npm install

# Start development mode
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

## Architecture

The oracle consists of clean, separated components:

- **`index.ts`** - Main orchestrator and phase handling
- **`oracle/oracle.ts`** - Core betting operations and blockchain interactions
- **`oracle/compute.ts`** - Payout calculations and validations
- **`oracle/state.ts`** - State management and tracking
- **`api/oracleClient.ts`** - Backend API communication
- **`solana/`** - Blockchain operations (gates, transactions, transfers)
- **`utils/`** - Configuration, logging, and Twitch integration

## Key Features

- **Automatic gate control** - Opens/closes betting based on Twitch signals
- **Transaction fetching** - Scans Solana blocks for betting transactions
- **Payout calculation** - Handles winners, referrals, and house fees
- **Bulk transfers** - Efficient batch SOL transfers
- **Error recovery** - Robust retry mechanisms and failure handling
- **Unresolved bet tracking** - Automatic retry for failed transactions

## Production Deployment

Currently deployed and working in production with:

- **Railway deployment** with environment variables
- **Mainnet Solana integration** for real transactions
- **Automatic reconnection** to Twitch and Solana
- **Comprehensive logging** and error tracking
- **Health monitoring** and status checks

## Three Operation Scenarios

1. **Normal Match** - Process payouts for winners
2. **Invalid Match** - Full refunds to all bettors  
3. **Security Protection** - Partial refunds for imbalanced betting

## Workflow

### Bets Open Phase
- Process any unresolved bets from previous match
- Reset state for new match
- Open betting gate on Solana

### Bets Locked Phase  
- Close betting gate
- Fetch transactions from blockchain
- Validate and compute bet results
- Handle invalid matches with refunds

### Match End Phase
- Determine winner from Twitch message
- Calculate payouts with fees and referrals
- Execute bulk SOL transfers
- Send results to backend API

## Technology Stack

- **TypeScript + Node.js** for core logic
- **Solana Web3.js** for blockchain integration
- **WebSocket** for Twitch IRC connection
- **Fetch API** for backend communication
- **Clean architecture** with separation of concerns

## Monitoring

- Real-time transaction tracking
- Connection health monitoring  
- Comprehensive error logging
- State validation and debugging
- Performance metrics collection

The oracle successfully handles the complete betting lifecycle from detecting game phases to executing blockchain payouts, with robust error handling and production-ready deployment.