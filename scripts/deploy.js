// Déploiement du contrat + export de l'adresse et de l'ABI vers la dApp
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer, ecole] = await hre.ethers.getSigners();
  console.log("Déploiement avec :", deployer.address);

  const Registry = await hre.ethers.getContractFactory("DiplomaRegistry");
  const registry = await Registry.deploy(deployer.address);
  await registry.waitForDeployment();
  const address = await registry.getAddress();
  console.log("DiplomaRegistry déployé à :", address);

  // En local : on déclare aussi le 2e compte Hardhat comme institution de démo
  if (hre.network.name === "localhost" || hre.network.name === "hardhat") {
    await (await registry.addIssuer(ecole.address)).wait();
    console.log("Institution de démo autorisée :", ecole.address);
  }

  // Export pour le frontend
  const artifact = await hre.artifacts.readArtifact("DiplomaRegistry");
  const out = path.join(__dirname, "..", "frontend", "src", "contract.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const chainId = Number((await hre.ethers.provider.getNetwork()).chainId);
  fs.writeFileSync(out, JSON.stringify({ address, chainId, abi: artifact.abi }, null, 2));
  console.log("ABI + adresse exportées vers", out);
}

main().catch((e) => { console.error(e); process.exit(1); });
