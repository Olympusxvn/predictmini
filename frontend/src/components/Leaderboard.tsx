// MVP: hardcoded fake leaderboard. Real version reads Predicted events and tallies wins.
const MOCK = [
  { name: "Trang N.", score: "+$2.40" },
  { name: "Minh L.", score: "+$1.80" },
  { name: "Hoa T.", score: "+$0.90" },
  { name: "You", score: "---" },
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
