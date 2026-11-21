# EduCred

EduCred is a full-stack credential management platform for issuing, storing, verifying, and anchoring academic credentials.

## Repository layout

- `client/` - React and Vite frontend
- `server/` - Express API, database models, authentication, and background services
- `blockchain/` - Hardhat project and credential smart contracts
- `docs/` - Product and delivery documentation
- `scripts/` - Local environment orchestration

## Prerequisites

- Node.js 18 or newer
- npm
- PostgreSQL
- Optional: Redis, for BullMQ background jobs

## Setup

1. Copy the environment template:

   ```bash
   cp .env.example .env
   ```

2. Install all workspace dependencies:

   ```bash
   npm run install:all
   ```

3. Add the required database, authentication, email, and blockchain values to `.env`.

4. Start the complete local environment:

   ```bash
   npm start
   ```

The launcher starts the local blockchain, backend API, and frontend development server when their dependencies are installed.

## Common commands

Run services independently:

```bash
npm run server
npm run client
npm run blockchain
```

Compile smart contracts:

```bash
npm run compile:contracts
```

Reset local system data:

```bash
npm run system:reset
```

## Tests

Run the backend test suite:

```bash
cd server
npm test
```

Build the frontend:

```bash
cd client
npm run build
```

## Environment

Use `.env.example` as the source of truth for local and production configuration. Never commit a populated `.env` file or credentials.
