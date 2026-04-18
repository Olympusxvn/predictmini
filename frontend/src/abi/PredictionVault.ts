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
