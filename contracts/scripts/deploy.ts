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
