# LivePoll Soroban dApp

A fully functional decentralized polling application built on the Stellar Soroban Testnet.

## Overview
This application demonstrates how to build a Live Poll application on the Stellar network with real-time UI synchronization using the Soroban JSON-RPC event listeners. It enables multi-wallet integration using `@creit.tech/stellar-wallets-kit`.

### Key Features
- **Multi-wallet integration**: Connect using Freighter, Albedo, and more!
- **Real-Time Data Sync**: Listens to smart contract events via `getEvents` long polling to keep the UI up-to-date instantly.
- **Vote Tally Tracking**: Displays live vote percentages for the poll.
- **Error Handling**: Comprehensive user feedback including Wallet Connection issues, Rejections, Insufficient Balances, and "Already voted" contract traps.
- **Transaction Status**: Clear pending, success, and failure toasts including transaction hashes linking directly to Stellar Expert.

## Requirements Satisfied
✅ Included 3 specific error types handled.
✅ Contract deployed on Testnet.
✅ Contract called from the React frontend.
✅ Transaction status visible inside the app.
✅ Meaningful commits in the repository.

## Important Information

- **Deployed contract address:** `CBYOJFDJL6VTUDDRDK33FOF2PX5SJUO27EAA4OK5JPQIVWAIQG36RIXE`
- **Network:** Stellar Testnet
- **Transaction hash of a contract call:** `e5a872d57a4a3c4ce5a65584885bbefefb4e6f69348bf164e6ddac111755c156` (verifiable on Stellar Explorer)
- **![alt text](<Screenshot 2026-03-23 at 3.02.33 PM.png>):** *Please attach a screenshot here showing the wallet options available from the StellarWalletsKit auth modal when clicking "Connect Wallet" on the UI.* 

## Running the Application

1. Make sure you have Node >18.x and NPM installed.
2. Under the root `frontend` folder, install the required packages:

```bash
npm install
```

3. Spin up the Vite development server:

```bash
npm run dev
```

4. You will need a wallet extension like Freighter set to "Testnet" and funded!
