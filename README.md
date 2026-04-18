# PredictMini

A MiniPay Mini App for daily predictions. Stake cUSD to predict outcomes (sports, crypto, local events) and win real money. Built for the MiniPay Hackathon — HCMC, April 2026.

## Tech

- **Frontend:** Vite + React + TypeScript + Tailwind + wagmi/viem
- **Contracts:** Solidity on Celo Alfajores (`PredictionVault.sol`)
- **Wallet:** MiniPay (injected, auto-connect)
- **Stablecoin:** cUSD

## Run locally

```bash
# contracts
cd contracts
npm install
cp .env.example .env  # add your deployer private key
npx hardhat compile
npx hardhat run scripts/deploy.ts --network alfajores

# paste deployed address into frontend/src/config.ts, then:
cd ../frontend
npm install
npm run dev
```

## Architecture

```
User → MiniPay wallet → Frontend (wagmi) → PredictionVault.sol on Celo → cUSD payout
```

## Prize target

$1,000 grand prize · MiniPay Mini App Roadshow 2026
