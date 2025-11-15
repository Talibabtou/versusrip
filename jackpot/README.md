# Versus Jackpot Worker

Worker qui gère le système de jackpot pour Versus.

## Fonctionnalités

- Reçoit les requêtes du backend pour vérifier si le jackpot doit trigger (1/300 chance)
- Distribue le jackpot proportionnellement aux gagnants selon leur bet amount
- Envoie les SOL directement aux wallets des gagnants
- Notifie le backend du résultat

## Configuration

Variables d'environnement requises :

```env
PORT=3003
BACKEND_URL=https://backend-production.up.railway.app
BACKEND_TOKEN=your_secret_token
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
JACKPOT_WALLET_PRIVATE_KEY=your_wallet_private_key_base58
```

## Installation

```bash
npm install
```

## Développement

```bash
npm run dev
```

## Build

```bash
npm run build
```

## Production

```bash
npm start
```

## Endpoints

### `GET /health`

Health check avec balance du wallet.

### `POST /api/check`

Vérifie si le jackpot doit trigger et distribue si oui.

**Headers:**

- `Authorization: Bearer <token>`

**Body:**

```json
{
  "matchId": "uuid",
  "winner": "red" | "blue",
  "winners": [
    {
      "wallet": "address",
      "betId": "uuid",
      "betAmount": 0.5
    }
  ],
  "timestamp": 1234567890
}
```

**Response:**

```json
{
  "triggered": true,
  "matchId": "uuid",
  "jackpotAmount": 100.5,
  "distributions": [
    {
      "wallet": "address",
      "amount": 50.25,
      "txOut": "transaction_signature"
    }
  ],
  "timestamp": 1234567890
}
```
