import { STAKE_OPTIONS } from "../config";

interface Props {
  value: string;
  onChange: (amount: string) => void;
}

export function StakeSelector({ value, onChange }: Props) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-slate-400">Stake:</span>
      {STAKE_OPTIONS.map((amt) => (
        <button
          key={amt}
          onClick={() => onChange(amt)}
          className={`px-3 py-1.5 rounded-md text-xs transition
            ${value === amt
              ? "bg-emerald-500/20 border border-emerald-500 text-emerald-300"
              : "bg-slate-900/50 border border-slate-700 text-slate-300"}`}
        >
          ${amt}
        </button>
      ))}
    </div>
  );
}
