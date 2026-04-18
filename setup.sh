#!/bin/bash
# PredictMini — one-shot setup script
# Run this AFTER you have Node.js 20+ installed
# Usage: bash setup.sh

set -e

echo "🚀 PredictMini setup — MiniPay Hackathon HCMC"
echo ""

# --- Repo root ---
git init -q 2>/dev/null || true

cat > .gitignore << 'EOF'
node_modules/
.env
.env.local
dist/
build/
cache/
artifacts/
typechain-types/
coverage/
.DS_Store
*.log
EOF

# --- Contracts workspace ---
echo "📝 Setting up contracts/..."
mkdir -p contracts/contracts contracts/scripts
cd contracts

npm init -y > /dev/null
npm install --save-dev \
  hardhat \
  @nomicfoundation/hardhat-toolbox \
  typescript \
  ts-node \
  @types/node \
  dotenv \
  > /dev/null 2>&1

echo "  ✓ Hardhat deps installed"
echo "  → Copy PredictionVault.sol from CLAUDE.md into contracts/contracts/"
echo "  → Copy hardhat.config.ts and deploy.ts per CLAUDE.md"

cd ..

# --- Frontend workspace ---
echo "📝 Setting up frontend/..."
npm create vite@latest frontend -- --template react-ts -y 2>/dev/null || npm create vite@latest frontend -- --template react-ts
cd frontend

npm install > /dev/null 2>&1
npm install wagmi viem @tanstack/react-query > /dev/null 2>&1
npm install -D tailwindcss postcss autoprefixer > /dev/null 2>&1
npx tailwindcss init -p > /dev/null 2>&1

echo "  ✓ Vite + wagmi + Tailwind installed"
echo ""
echo "✅ Scaffolding done. Now:"
echo "   1. Copy source files from CLAUDE.md into the right paths"
echo "   2. cd contracts && npx hardhat compile"
echo "   3. Get testnet CELO: https://faucet.celo.org"
echo "   4. Put PRIVATE_KEY in contracts/.env"
echo "   5. npx hardhat run scripts/deploy.ts --network alfajores"
echo "   6. Paste deployed address into frontend/src/config.ts"
echo "   7. cd ../frontend && npm run dev"
echo ""
echo "Then: git add . && git commit -m 'init' && gh repo create predictmini --public --source=. --push"
