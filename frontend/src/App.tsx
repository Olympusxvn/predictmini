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
            {address.slice(0, 6)}...{address.slice(-4)}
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
        Built for the MiniPay Hackathon &middot; HCMC &middot; April 2026
      </footer>
    </div>
  );
}
