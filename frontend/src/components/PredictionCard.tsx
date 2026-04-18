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
        {status === "approving" && "Approving cUSD..."}
        {status === "predicting" && "Signing prediction..."}
        {status === "done" && confirmed && "Prediction placed!"}
        {status === "idle" && "Sign in MiniPay"}
        {status === "error" && "Try again"}
      </button>

      {errorMsg && <p className="text-xs text-red-400 mt-2">{errorMsg}</p>}
    </div>
  );
}
