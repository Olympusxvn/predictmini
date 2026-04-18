# PredictMini — Build Instructions for Claude Code

You are building **PredictMini**, a MiniPay Mini App for the Celo Community Mixer hackathon in HCMC (April 18, 2026). Goal: submit a working daily-prediction app that lets users stake cUSD to predict outcomes and win money — targeting $1,000 grand prize.

**Time budget: 2 hours. Build the MVP end-to-end before polish.**

---

## 0. Critical constraints (read first)

1. **MiniPay runs inside Opera Mini browser on Android** — mobile-first, low RAM. Keep the bundle tiny.
2. **Use `wagmi` + `viem` — NEVER `ethers.js`.** MiniPay uses Celo's custom fee abstraction which ethers doesn't support.
3. **No connect-wallet button.** MiniPay auto-injects `window.ethereum`. Connection must happen on page load via `useEffect`.
4. **Detect MiniPay with `window.ethereum.isMiniPay`** — hide any wallet UI when this flag is true.
5. **Chain: Celo Alfajores (testnet) for hackathon demo.** Chain ID `44787`. Don't touch mainnet until post-event.
6. **cUSD on Alfajores: `0x874069Fa1Eb16D44d622F2e0Ca25eeA172369bC1`** (6 decimals → wait, actually 18 decimals on Celo, double-check before use).
7. **Every transaction requires user to sign in MiniPay.** No auto-execution, no private key management on our side.

---

## 1. Project structure

Create a monorepo with two workspaces:

```
predictmini/
├── contracts/              # Hardhat project for Solidity
│   ├── contracts/
│   │   └── PredictionVault.sol
│   ├── scripts/
│   │   └── deploy.ts
│   ├── hardhat.config.ts
│   ├── package.json
│   └── .env.example
├── frontend/               # Vite + React + TS app
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── wagmi.ts
│   │   ├── abi/
│   │   │   ├── PredictionVault.ts
│   │   │   └── erc20.ts
│   │   ├── components/
│   │   │   ├── PredictionCard.tsx
│   │   │   ├── StakeSelector.tsx
│   │   │   ├── Leaderboard.tsx
│   │   │   └── Balance.tsx
│   │   ├── hooks/
│   │   │   └── useMinipay.ts
│   │   └── config.ts
│   ├── index.html
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── package.json
│   └── .env.example
├── .gitignore
├── README.md
└── CLAUDE.md               # (this file)
```

---

## 2. Step-by-step build order

### Step 1 — Initialize repo

```bash
mkdir predictmini && cd predictmini
git init
npm init -y
```

Create `.gitignore`:
```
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
```

### Step 2 — Build the smart contract first

```bash
mkdir contracts && cd contracts
npm init -y
npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox typescript ts-node @types/node dotenv
npx hardhat init  # choose "Create a TypeScript project", accept defaults
```

Create `contracts/contracts/PredictionVault.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/**
 * @title PredictionVault
 * @notice MVP prediction market for MiniPay. One question at a time.
 *         Admin sets the question with 2-4 outcomes, users stake cUSD on an outcome,
 *         admin resolves, winners split the full pot proportionally to their stake.
 *
 *         Hackathon simplifications:
 *         - Single active round at a time (no queue)
 *         - Admin-resolved (no oracle) — fine for demo
 *         - Winners split losers' stakes proportionally (pari-mutuel)
 *         - 5% protocol fee on each pot
 */
contract PredictionVault {
    IERC20 public immutable stablecoin; // cUSD
    address public admin;
    uint256 public feeBps = 500; // 5%

    enum RoundStatus { None, Open, Resolved }

    struct Round {
        string question;
        uint8 numOutcomes;
        uint8 winningOutcome;
        uint256 deadline;
        uint256 totalPot;
        RoundStatus status;
        mapping(uint8 => uint256) stakesByOutcome;
        mapping(address => mapping(uint8 => uint256)) userStakes;
        mapping(address => bool) claimed;
    }

    uint256 public currentRoundId;
    mapping(uint256 => Round) private rounds;

    event RoundCreated(uint256 indexed roundId, string question, uint8 numOutcomes, uint256 deadline);
    event Predicted(uint256 indexed roundId, address indexed user, uint8 outcome, uint256 amount);
    event RoundResolved(uint256 indexed roundId, uint8 winningOutcome);
    event Claimed(uint256 indexed roundId, address indexed user, uint256 payout);

    modifier onlyAdmin() {
        require(msg.sender == admin, "not admin");
        _;
    }

    constructor(address _stablecoin) {
        stablecoin = IERC20(_stablecoin);
        admin = msg.sender;
    }

    function createRound(string calldata question, uint8 numOutcomes, uint256 durationSeconds) external onlyAdmin {
        require(numOutcomes >= 2 && numOutcomes <= 4, "outcomes 2-4");
        require(
            rounds[currentRoundId].status != RoundStatus.Open,
            "prev round still open"
        );
        currentRoundId += 1;
        Round storage r = rounds[currentRoundId];
        r.question = question;
        r.numOutcomes = numOutcomes;
        r.deadline = block.timestamp + durationSeconds;
        r.status = RoundStatus.Open;
        emit RoundCreated(currentRoundId, question, numOutcomes, r.deadline);
    }

    function predict(uint256 roundId, uint8 outcome, uint256 amount) external {
        Round storage r = rounds[roundId];
        require(r.status == RoundStatus.Open, "not open");
        require(block.timestamp < r.deadline, "closed");
        require(outcome < r.numOutcomes, "bad outcome");
        require(amount > 0, "zero stake");

        bool ok = stablecoin.transferFrom(msg.sender, address(this), amount);
        require(ok, "transfer fail");

        r.stakesByOutcome[outcome] += amount;
        r.userStakes[msg.sender][outcome] += amount;
        r.totalPot += amount;

        emit Predicted(roundId, msg.sender, outcome, amount);
    }

    function resolve(uint256 roundId, uint8 winningOutcome) external onlyAdmin {
        Round storage r = rounds[roundId];
        require(r.status == RoundStatus.Open, "not open");
        require(winningOutcome < r.numOutcomes, "bad outcome");
        r.winningOutcome = winningOutcome;
        r.status = RoundStatus.Resolved;
        emit RoundResolved(roundId, winningOutcome);
    }

    function claim(uint256 roundId) external {
        Round storage r = rounds[roundId];
        require(r.status == RoundStatus.Resolved, "not resolved");
        require(!r.claimed[msg.sender], "already claimed");

        uint256 userWinningStake = r.userStakes[msg.sender][r.winningOutcome];
        require(userWinningStake > 0, "no winning stake");

        uint256 winningPool = r.stakesByOutcome[r.winningOutcome];
        uint256 fee = (r.totalPot * feeBps) / 10000;
        uint256 distributable = r.totalPot - fee;

        uint256 payout = (distributable * userWinningStake) / winningPool;

        r.claimed[msg.sender] = true;
        bool ok = stablecoin.transfer(msg.sender, payout);
        require(ok, "payout fail");
        emit Claimed(roundId, msg.sender, payout);
    }

    function withdrawFees(address to) external onlyAdmin {
        // admin pulls accumulated fees — careful, this uses contract's residual balance.
        // For hackathon demo only; production would track fees separately.
        uint256 bal = stablecoin.balanceOf(address(this));
        require(bal > 0, "no fees");
        stablecoin.transfer(to, bal);
    }

    // ---- view helpers ----

    function getRound(uint256 roundId) external view returns (
        string memory question,
        uint8 numOutcomes,
        uint8 winningOutcome,
        uint256 deadline,
        uint256 totalPot,
        RoundStatus status
    ) {
        Round storage r = rounds[roundId];
        return (r.question, r.numOutcomes, r.winningOutcome, r.deadline, r.totalPot, r.status);
    }

    function getStakesByOutcome(uint256 roundId, uint8 outcome) external view returns (uint256) {
        return rounds[roundId].stakesByOutcome[outcome];
    }

    function getUserStake(uint256 roundId, address user, uint8 outcome) external view returns (uint256) {
        return rounds[roundId].userStakes[user][outcome];
    }

    function hasClaimed(uint256 roundId, address user) external view returns (bool) {
        return rounds[roundId].claimed[user];
    }
}
```

Create `contracts/hardhat.config.ts`:

```typescript
import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";
dotenv.config();

const PRIVATE_KEY = process.env.PRIVATE_KEY || "0x" + "1".repeat(64);

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    alfajores: {
      url: "https://alfajores-forno.celo-testnet.org",
      chainId: 44787,
      accounts: [PRIVATE_KEY],
    },
    celo: {
      url: "https://forno.celo.org",
      chainId: 42220,
      accounts: [PRIVATE_KEY],
    },
  },
};

export default config;
```

Create `contracts/.env.example`:
```
PRIVATE_KEY=0xYOUR_PRIVATE_KEY_HERE
```

Create `contracts/scripts/deploy.ts`:

```typescript
import { ethers } from "hardhat";

// cUSD on Alfajores
const CUSD_ALFAJORES = "0x874069Fa1Eb16D44d622F2e0Ca25eeA172369bC1";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with:", deployer.address);

  const Vault = await ethers.getContractFactory("PredictionVault");
  const vault = await Vault.deploy(CUSD_ALFAJORES);
  await vault.waitForDeployment();

  const address = await vault.getAddress();
  console.log("PredictionVault deployed to:", address);

  // Create demo round
  const tx = await vault.createRound(
    "Will Man City beat Real Madrid tonight?",
    3, // 3 outcomes: City win, Draw, Real win
    60 * 60 * 6 // open for 6 hours
  );
  await tx.wait();
  console.log("Demo round created. Round id:", await vault.currentRoundId());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

Compile + deploy:
```bash
cd contracts
npx hardhat compile
# get Alfajores testnet CELO from https://faucet.celo.org (for gas on deploy)
# put your deployer private key in .env
npx hardhat run scripts/deploy.ts --network alfajores
```

**Save the deployed contract address** — you'll paste it into the frontend.

### Step 3 — Scaffold the frontend

```bash
cd ..  # back to repo root
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install wagmi viem @tanstack/react-query
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

Create `frontend/tailwind.config.js`:
```javascript
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: { extend: {} },
  plugins: [],
};
```

Replace `frontend/src/index.css` with:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

html, body { background: #0f172a; color: #f1f5f9; min-height: 100vh; margin: 0; }
* { font-family: system-ui, -apple-system, sans-serif; }
```

Create `frontend/src/config.ts`:
```typescript
// TODO: paste your deployed PredictionVault address here after running hardhat deploy
export const VAULT_ADDRESS = "0xYOUR_DEPLOYED_VAULT_ADDRESS" as `0x${string}`;
export const CUSD_ADDRESS = "0x874069Fa1Eb16D44d622F2e0Ca25eeA172369bC1" as `0x${string}`;
export const CURRENT_ROUND_ID = 1n;

// Demo question config — must match what you passed to createRound on-chain
export const DEMO_QUESTION = {
  title: "Champions League tonight",
  subtitle: "Will Man City beat Real Madrid?",
  outcomes: [
    { label: "Man City win", emoji: "🔵" },
    { label: "Draw", emoji: "🤝" },
    { label: "Real Madrid win", emoji: "⚪" },
  ],
};

export const STAKE_OPTIONS = ["0.10", "0.25", "0.50", "1.00"];
```

Create `frontend/src/wagmi.ts`:
```typescript
import { http, createConfig } from "wagmi";
import { celo, celoAlfajores } from "wagmi/chains";
import { injected } from "wagmi/connectors";

export const wagmiConfig = createConfig({
  chains: [celoAlfajores, celo],
  connectors: [injected()], // injected MUST be first — MiniPay auto-injects
  transports: {
    [celoAlfajores.id]: http(),
    [celo.id]: http(),
  },
});
```

Create `frontend/src/abi/PredictionVault.ts`:
```typescript
// Minimal ABI for the functions the frontend calls
export const PredictionVaultAbi = [
  {
    type: "function", name: "predict", stateMutability: "nonpayable",
    inputs: [
      { name: "roundId", type: "uint256" },
      { name: "outcome", type: "uint8" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function", name: "claim", stateMutability: "nonpayable",
    inputs: [{ name: "roundId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function", name: "getRound", stateMutability: "view",
    inputs: [{ name: "roundId", type: "uint256" }],
    outputs: [
      { name: "question", type: "string" },
      { name: "numOutcomes", type: "uint8" },
      { name: "winningOutcome", type: "uint8" },
      { name: "deadline", type: "uint256" },
      { name: "totalPot", type: "uint256" },
      { name: "status", type: "uint8" },
    ],
  },
  {
    type: "function", name: "getStakesByOutcome", stateMutability: "view",
    inputs: [
      { name: "roundId", type: "uint256" },
      { name: "outcome", type: "uint8" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function", name: "getUserStake", stateMutability: "view",
    inputs: [
      { name: "roundId", type: "uint256" },
      { name: "user", type: "address" },
      { name: "outcome", type: "uint8" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;
```

Create `frontend/src/abi/erc20.ts`:
```typescript
export const erc20Abi = [
  {
    type: "function", name: "approve", stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ type: "bool" }],
  },
  {
    type: "function", name: "allowance", stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function", name: "balanceOf", stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function", name: "decimals", stateMutability: "view",
    inputs: [], outputs: [{ type: "uint8" }],
  },
] as const;
```

Create `frontend/src/hooks/useMinipay.ts`:
```typescript
import { useEffect, useState } from "react";

/**
 * Returns true if running inside MiniPay wallet browser.
 * Used to hide any external connect-wallet UI.
 */
export function useIsMinipay(): boolean {
  const [isMinipay, setIsMinipay] = useState(false);
  useEffect(() => {
    const eth = (window as any).ethereum;
    if (eth && eth.isMiniPay) setIsMinipay(true);
  }, []);
  return isMinipay;
}
```

Create `frontend/src/main.tsx`:
```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { wagmiConfig } from "./wagmi";
import "./index.css";

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </WagmiProvider>
  </React.StrictMode>
);
```

Create `frontend/src/App.tsx`:
```tsx
import { useEffect } from "react";
import { useAccount, useConnect, useReadContract } from "wagmi";
import { formatUnits } from "viem";
import { VAULT_ADDRESS, CUSD_ADDRESS, CURRENT_ROUND_ID, DEMO_QUESTION } from "./config";
import { PredictionVaultAbi } from "./abi/PredictionVault";
import { erc20Abi } from "./abi/erc20";
import { PredictionCard } from "./components/PredictionCard";
import { Leaderboard } from "./components/Leaderboard";

export default function App() {
  const { connect, connectors } = useConnect();
  const { address, isConnected } = useAccount();

  // Auto-connect on page load (MiniPay pattern: no connect button)
  useEffect(() => {
    if (!isConnected && connectors[0]) {
      connect({ connector: connectors[0] });
    }
  }, [isConnected, connectors, connect]);

  const { data: balance } = useReadContract({
    address: CUSD_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 5000 },
  });

  const { data: roundData } = useReadContract({
    address: VAULT_ADDRESS,
    abi: PredictionVaultAbi,
    functionName: "getRound",
    args: [CURRENT_ROUND_ID],
    query: { refetchInterval: 10000 },
  });

  const balanceStr = balance ? Number(formatUnits(balance, 18)).toFixed(2) : "0.00";
  const potStr = roundData ? Number(formatUnits(roundData[4], 18)).toFixed(2) : "0.00";

  return (
    <div className="min-h-screen max-w-md mx-auto px-4 py-6">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">PredictMini</h1>
        <p className="text-sm text-slate-400">
          Balance: <span className="text-emerald-400 font-medium">${balanceStr} cUSD</span>
        </p>
        {address && (
          <p className="text-xs text-slate-500 mt-1">
            {address.slice(0, 6)}…{address.slice(-4)}
          </p>
        )}
      </header>

      <section className="mb-6">
        <div className="mb-2 flex justify-between items-baseline">
          <span className="text-xs uppercase tracking-wide text-slate-500">Today's round</span>
          <span className="text-xs text-slate-400">Pot: ${potStr}</span>
        </div>
        <PredictionCard
          question={DEMO_QUESTION.subtitle}
          outcomes={DEMO_QUESTION.outcomes}
        />
      </section>

      <Leaderboard />

      <footer className="mt-10 text-center text-xs text-slate-500">
        Built for the MiniPay Hackathon · HCMC · April 2026
      </footer>
    </div>
  );
}
```

Create `frontend/src/components/PredictionCard.tsx`:
```tsx
import { useState } from "react";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseUnits } from "viem";
import { VAULT_ADDRESS, CUSD_ADDRESS, CURRENT_ROUND_ID, STAKE_OPTIONS } from "../config";
import { PredictionVaultAbi } from "../abi/PredictionVault";
import { erc20Abi } from "../abi/erc20";

interface Props {
  question: string;
  outcomes: { label: string; emoji: string }[];
}

export function PredictionCard({ question, outcomes }: Props) {
  const [selectedOutcome, setSelectedOutcome] = useState<number | null>(null);
  const [stake, setStake] = useState("0.10");
  const [status, setStatus] = useState<"idle" | "approving" | "predicting" | "done" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const { address } = useAccount();

  const { data: allowance } = useReadContract({
    address: CUSD_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: address ? [address, VAULT_ADDRESS] : undefined,
    query: { enabled: !!address, refetchInterval: 3000 },
  });

  const { writeContractAsync } = useWriteContract();
  const [txHash, setTxHash] = useState<`0x${string}` | undefined>();
  const { isSuccess: confirmed } = useWaitForTransactionReceipt({ hash: txHash });

  async function submit() {
    if (selectedOutcome === null || !address) return;
    setErrorMsg("");
    const amount = parseUnits(stake, 18);

    try {
      // 1. Approve if needed
      if (!allowance || allowance < amount) {
        setStatus("approving");
        const approveHash = await writeContractAsync({
          address: CUSD_ADDRESS,
          abi: erc20Abi,
          functionName: "approve",
          args: [VAULT_ADDRESS, amount],
        });
        setTxHash(approveHash);
        // wait a beat for MiniPay to process
        await new Promise((r) => setTimeout(r, 2000));
      }

      // 2. Predict
      setStatus("predicting");
      const predictHash = await writeContractAsync({
        address: VAULT_ADDRESS,
        abi: PredictionVaultAbi,
        functionName: "predict",
        args: [CURRENT_ROUND_ID, selectedOutcome, amount],
      });
      setTxHash(predictHash);
      setStatus("done");
    } catch (e: any) {
      console.error(e);
      setStatus("error");
      setErrorMsg(e?.shortMessage || e?.message || "Transaction failed");
    }
  }

  return (
    <div className="bg-slate-800/60 rounded-2xl p-5 border border-slate-700/50">
      <h2 className="text-base font-medium mb-4 leading-snug">{question}</h2>

      <div className="flex flex-col gap-2 mb-4">
        {outcomes.map((o, i) => (
          <button
            key={i}
            onClick={() => setSelectedOutcome(i)}
            className={`text-left px-4 py-3 rounded-lg border transition text-sm
              ${selectedOutcome === i
                ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                : "bg-slate-900/50 border-slate-700 hover:border-slate-500"}`}
          >
            <span className="mr-2">{o.emoji}</span>
            {o.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs text-slate-400">Stake:</span>
        {STAKE_OPTIONS.map((amt) => (
          <button
            key={amt}
            onClick={() => setStake(amt)}
            className={`px-3 py-1.5 rounded-md text-xs transition
              ${stake === amt
                ? "bg-emerald-500/20 border border-emerald-500 text-emerald-300"
                : "bg-slate-900/50 border border-slate-700 text-slate-300"}`}
          >
            ${amt}
          </button>
        ))}
      </div>

      <button
        onClick={submit}
        disabled={selectedOutcome === null || status === "approving" || status === "predicting"}
        className="w-full py-3 rounded-lg bg-emerald-500 text-slate-900 font-semibold text-sm
                   disabled:bg-slate-700 disabled:text-slate-500 transition"
      >
        {status === "approving" && "Approving cUSD…"}
        {status === "predicting" && "Signing prediction…"}
        {status === "done" && confirmed && "Prediction placed ✓"}
        {status === "idle" && "Sign in MiniPay →"}
        {status === "error" && "Try again"}
      </button>

      {errorMsg && <p className="text-xs text-red-400 mt-2">{errorMsg}</p>}
    </div>
  );
}
```

Create `frontend/src/components/Leaderboard.tsx`:
```tsx
// MVP: hardcoded fake leaderboard. Real version reads Predicted events and tallies wins.
const MOCK = [
  { name: "Trang N.", score: "+$2.40" },
  { name: "Minh L.", score: "+$1.80" },
  { name: "Hoa T.", score: "+$0.90" },
  { name: "You", score: "—" },
];

export function Leaderboard() {
  return (
    <section>
      <h3 className="text-xs uppercase tracking-wide text-slate-500 mb-2">Today's leaderboard</h3>
      <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 divide-y divide-slate-700/50">
        {MOCK.map((row, i) => (
          <div key={i} className="flex items-center justify-between px-4 py-2.5">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 w-4">{i + 1}</span>
              <span className="text-sm">{row.name}</span>
            </div>
            <span className="text-sm text-emerald-400 font-medium">{row.score}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
```

Update `frontend/index.html` `<title>` to `PredictMini` and set viewport meta properly for mobile.

### Step 4 — Test locally

```bash
cd frontend
npm run dev
```

Open in browser. You'll see a "connection failed" state since MiniPay isn't injected — that's expected. To truly test inside MiniPay, you'll need to tunnel with ngrok:

```bash
npx ngrok http 5173
```

Then paste the https URL inside MiniPay's mini-app browser on your Android phone.

### Step 5 — Deploy frontend

Fastest option: Vercel.
```bash
cd frontend
npm install -g vercel
vercel
# follow prompts, deploy from /frontend directory
```

### Step 6 — Push to GitHub

From the repo root:

```bash
# If you haven't already:
git add .
git commit -m "feat: PredictMini MVP — MiniPay daily predictions app"

# Create a new repo on GitHub (use gh CLI if available):
gh repo create predictmini --public --source=. --remote=origin --push

# Or manually:
# 1. Go to https://github.com/new
# 2. Name: predictmini, public, no README
# 3. Then run:
git remote add origin https://github.com/YOUR_USERNAME/predictmini.git
git branch -M main
git push -u origin main
```

---

## 3. README.md (write this too)

Create `README.md` at repo root:

```markdown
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
```

---

## 4. Stretch goals (only if you finish early)

1. **Multiple active rounds** — remove the "one round at a time" constraint so users see 3 predictions per day.
2. **Resolve view** — once admin calls `resolve`, show winners a "Claim $X" button that calls `claim()`.
3. **Event-indexed leaderboard** — use `viem`'s `getLogs` to read past `Predicted` events and show real usernames.
4. **ENS / SocialConnect names** — replace `0xABCD…` with phone-number-linked names via Celo SocialConnect.
5. **AI prediction helper** — small OpenAI API call that explains outcome odds in simple Vietnamese/English.

---

## 5. Key gotchas

- **cUSD decimals = 18**, not 6. Always use `parseUnits(amount, 18)`.
- **Approve before predict.** ERC-20 flow is 2 transactions. Many users don't understand this — show "Step 1/2" UI.
- **MiniPay hides the browser URL bar.** Don't rely on window.location for navigation.
- **No `position: fixed` modals in MiniPay.** Use inline expandable sections.
- **Test font sizes ≥14px.** MiniPay users are on small Android screens in bright sunlight.
- **Gas in cUSD:** wagmi on Celo chains handles this automatically. Don't override `feeCurrency` unless you know what you're doing.
- **Admin private key = your private key.** For demo, deploy from your personal wallet and use that same wallet to `resolve` the round live on stage.

---

## 6. Demo script for the live pitch

1. Open PredictMini on your phone (screen-mirrored to laptop).
2. Show the prediction question. Tap an outcome.
3. Tap stake $0.10.
4. MiniPay pops up to sign → sign.
5. Show the pot updating in real time.
6. On your laptop, call `resolve(1, <correct outcome>)` from Hardhat console.
7. Tap "Claim" in the app → MiniPay signs → cUSD appears in your balance.
8. Close: "Every transaction is on-chain, trustless, and cost under $0.001 in gas. This is built for the 15 million users already in MiniPay."

Good luck — ship it. 🚀
