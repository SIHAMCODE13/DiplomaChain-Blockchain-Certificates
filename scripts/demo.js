// Scénario complet pour la vidéo : émission -> vérification -> révocation
// Lancer : npx hardhat run scripts/demo.js --network localhost
const hre = require("hardhat");

async function main() {
  const [owner, ecole, etudiant] = await hre.ethers.getSigners();
  const Registry = await hre.ethers.getContractFactory("DiplomaRegistry");
  const registry = await Registry.deploy(owner.address);
  await registry.waitForDeployment();
  await (await registry.addIssuer(ecole.address)).wait();

  const hash = hre.ethers.sha256(hre.ethers.toUtf8Bytes("contenu-du-diplome.pdf"));

  const tx = await registry.connect(ecole).issueDiploma(etudiant.address, hash, "ipfs://demo");
  const rc = await tx.wait();
  console.log("1) Émission     | gas =", rc.gasUsed.toString());

  let r = await registry.verify(1, hash);
  console.log("2) Vérification | valide =", r.valid, "| statut =", r.status.toString());

  r = await registry.verify(1, hre.ethers.sha256(hre.ethers.toUtf8Bytes("faux")));
  console.log("3) PDF falsifié | valide =", r.valid, "| statut =", r.status.toString(), "(3 = HashMismatch)");

  const rv = await (await registry.connect(ecole).revokeDiploma(1, 2)).wait();
  console.log("4) Révocation   | gas =", rv.gasUsed.toString());

  r = await registry.verify(1, hash);
  console.log("5) Après révoc. | valide =", r.valid, "| statut =", r.status.toString(), "(2 = Revoked)");
}
main().catch((e) => { console.error(e); process.exit(1); });
