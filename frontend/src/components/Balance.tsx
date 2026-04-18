import { useAccount, useReadContract } from "wagmi";
import { formatUnits } from "viem";
import { CUSD_ADDRESS } from "../config";
import { erc20Abi } from "../abi/erc20";

export function Balance() {
  const { address } = useAccount();

  const { data: balance } = useReadContract({
    address: CUSD_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 5000 },
  });

  const balanceStr = balance ? Number(formatUnits(balance, 18)).toFixed(2) : "0.00";

  return (
    <p className="text-sm text-slate-400">
      Balance: <span className="text-emerald-400 font-medium">${balanceStr} cUSD</span>
    </p>
  );
}
