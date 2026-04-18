// TODO: paste your deployed PredictionVault address here after running hardhat deploy
export const VAULT_ADDRESS = "0xYOUR_DEPLOYED_VAULT_ADDRESS" as `0x${string}`;
export const CUSD_ADDRESS = "0x874069Fa1Eb16D44d622F2e0Ca25eeA172369bC1" as `0x${string}`;
export const CURRENT_ROUND_ID = 1n;

// Demo question config — must match what you passed to createRound on-chain
export const DEMO_QUESTION = {
  title: "Champions League tonight",
  subtitle: "Will Man City beat Real Madrid?",
  outcomes: [
    { label: "Man City win", emoji: "\u{1F535}" },
    { label: "Draw", emoji: "\u{1F91D}" },
    { label: "Real Madrid win", emoji: "\u26AA" },
  ],
};

export const STAKE_OPTIONS = ["0.10", "0.25", "0.50", "1.00"];
