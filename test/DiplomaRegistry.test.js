const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

// Enums côté Solidity
const Reason = { None: 0, Error: 1, Fraud: 2, Plagiarism: 3 };
const Status = { NotFound: 0, Valid: 1, Revoked: 2, HashMismatch: 3 };

const h = (s) => ethers.sha256(ethers.toUtf8Bytes(s));

async function deployFixture() {
  const [owner, ecole, ecole2, etudiant, etudiant2, intrus] = await ethers.getSigners();
  const Registry = await ethers.getContractFactory("DiplomaRegistry");
  const registry = await Registry.deploy(owner.address);
  await registry.addIssuer(ecole.address);
  return { registry, owner, ecole, ecole2, etudiant, etudiant2, intrus };
}

describe("DiplomaRegistry", () => {
  describe("Déploiement et administration", () => {
    it("définit le bon owner", async () => {
      const { registry, owner } = await loadFixture(deployFixture);
      expect(await registry.owner()).to.equal(owner.address);
    });

    it("l'owner peut ajouter un émetteur", async () => {
      const { registry, ecole2 } = await loadFixture(deployFixture);
      await expect(registry.addIssuer(ecole2.address))
        .to.emit(registry, "IssuerAdded").withArgs(ecole2.address);
      expect(await registry.isIssuer(ecole2.address)).to.equal(true);
    });

    it("refuse l'ajout par un non-owner", async () => {
      const { registry, intrus, ecole2 } = await loadFixture(deployFixture);
      await expect(registry.connect(intrus).addIssuer(ecole2.address))
        .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
    });

    it("refuse l'adresse zéro et les doublons d'émetteur", async () => {
      const { registry, ecole } = await loadFixture(deployFixture);
      await expect(registry.addIssuer(ethers.ZeroAddress)).to.be.revertedWithCustomError(registry, "ZeroAddress");
      await expect(registry.addIssuer(ecole.address)).to.be.revertedWithCustomError(registry, "AlreadyIssuer");
    });

    it("l'owner peut retirer un émetteur", async () => {
      const { registry, ecole } = await loadFixture(deployFixture);
      await expect(registry.removeIssuer(ecole.address))
        .to.emit(registry, "IssuerRemoved").withArgs(ecole.address);
      expect(await registry.isIssuer(ecole.address)).to.equal(false);
    });

    it("refuse de retirer une adresse qui n'est pas émetteur", async () => {
      const { registry, intrus } = await loadFixture(deployFixture);
      await expect(registry.removeIssuer(intrus.address)).to.be.revertedWithCustomError(registry, "NotAnIssuer");
    });

    it("rotation de clé : ancienne adresse désactivée, nouvelle activée", async () => {
      const { registry, ecole, ecole2 } = await loadFixture(deployFixture);
      await expect(registry.rotateIssuer(ecole.address, ecole2.address))
        .to.emit(registry, "IssuerRotated").withArgs(ecole.address, ecole2.address);
      expect(await registry.isIssuer(ecole.address)).to.equal(false);
      expect(await registry.isIssuer(ecole2.address)).to.equal(true);
    });

    it("rotation : cas d'erreur", async () => {
      const { registry, ecole, ecole2, intrus } = await loadFixture(deployFixture);
      await registry.addIssuer(ecole2.address);
      await expect(registry.rotateIssuer(ecole.address, ethers.ZeroAddress)).to.be.revertedWithCustomError(registry, "ZeroAddress");
      await expect(registry.rotateIssuer(intrus.address, ethers.Wallet.createRandom().address)).to.be.revertedWithCustomError(registry, "NotAnIssuer");
      await expect(registry.rotateIssuer(ecole.address, ecole2.address)).to.be.revertedWithCustomError(registry, "AlreadyIssuer");
      await expect(registry.connect(intrus).rotateIssuer(ecole.address, intrus.address)).to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
    });
  });

  describe("F1 / F4 : émission", () => {
    it("un émetteur autorisé peut émettre un diplôme", async () => {
      const { registry, ecole, etudiant } = await loadFixture(deployFixture);
      await expect(registry.connect(ecole).issueDiploma(etudiant.address, h("diplome-1"), "ipfs://abc"))
        .to.emit(registry, "Issued")
        .withArgs(1, ecole.address, etudiant.address, h("diplome-1"), "ipfs://abc");
      expect(await registry.totalDiplomas()).to.equal(1);
      const d = await registry.getDiploma(1);
      expect(d.issuer).to.equal(ecole.address);
      expect(d.student).to.equal(etudiant.address);
      expect(d.metadataURI).to.equal("ipfs://abc");
    });

    it("refuse un non-émetteur", async () => {
      const { registry, intrus, etudiant } = await loadFixture(deployFixture);
      await expect(registry.connect(intrus).issueDiploma(etudiant.address, h("x"), ""))
        .to.be.revertedWithCustomError(registry, "NotIssuer");
    });

    it("refuse même l'owner s'il n'est pas déclaré émetteur", async () => {
      const { registry, owner, etudiant } = await loadFixture(deployFixture);
      await expect(registry.connect(owner).issueDiploma(etudiant.address, h("x"), ""))
        .to.be.revertedWithCustomError(registry, "NotIssuer");
    });

    it("valide les entrées (adresse nulle, hash vide)", async () => {
      const { registry, ecole, etudiant } = await loadFixture(deployFixture);
      await expect(registry.connect(ecole).issueDiploma(ethers.ZeroAddress, h("x"), ""))
        .to.be.revertedWithCustomError(registry, "ZeroAddress");
      await expect(registry.connect(ecole).issueDiploma(etudiant.address, ethers.ZeroHash, ""))
        .to.be.revertedWithCustomError(registry, "EmptyHash");
    });

    it("refuse un hash déjà ancré (anti-doublon)", async () => {
      const { registry, ecole, etudiant, etudiant2 } = await loadFixture(deployFixture);
      await registry.connect(ecole).issueDiploma(etudiant.address, h("d"), "");
      await expect(registry.connect(ecole).issueDiploma(etudiant2.address, h("d"), ""))
        .to.be.revertedWithCustomError(registry, "AlreadyIssued").withArgs(1);
    });

    it("un émetteur retiré ne peut plus émettre", async () => {
      const { registry, ecole, etudiant } = await loadFixture(deployFixture);
      await registry.removeIssuer(ecole.address);
      await expect(registry.connect(ecole).issueDiploma(etudiant.address, h("d"), ""))
        .to.be.revertedWithCustomError(registry, "NotIssuer");
    });

    it("liste les diplômes d'un étudiant", async () => {
      const { registry, ecole, etudiant } = await loadFixture(deployFixture);
      await registry.connect(ecole).issueDiploma(etudiant.address, h("a"), "");
      await registry.connect(ecole).issueDiploma(etudiant.address, h("b"), "");
      expect((await registry.getStudentDiplomas(etudiant.address)).map(Number)).to.deep.equal([1, 2]);
    });

    it("getDiploma échoue pour un id inconnu", async () => {
      const { registry } = await loadFixture(deployFixture);
      await expect(registry.getDiploma(42)).to.be.revertedWithCustomError(registry, "UnknownDiploma");
    });
  });

  describe("Émission par lot", () => {
    it("émet un lot valide", async () => {
      const { registry, ecole, etudiant, etudiant2 } = await loadFixture(deployFixture);
      await registry.connect(ecole).issueBatch(
        [etudiant.address, etudiant2.address], [h("1"), h("2")], ["u1", "u2"]);
      expect(await registry.totalDiplomas()).to.equal(2);
    });

    it("refuse un lot vide, déséquilibré ou trop grand", async () => {
      const { registry, ecole, etudiant } = await loadFixture(deployFixture);
      await expect(registry.connect(ecole).issueBatch([], [], [])).to.be.revertedWithCustomError(registry, "BadBatch");
      await expect(registry.connect(ecole).issueBatch([etudiant.address], [], ["u"])).to.be.revertedWithCustomError(registry, "BadBatch");
      const n = 51;
      const s = Array(n).fill(etudiant.address);
      const hs = Array.from({ length: n }, (_, i) => h("b" + i));
      const us = Array(n).fill("u");
      await expect(registry.connect(ecole).issueBatch(s, hs, us)).to.be.revertedWithCustomError(registry, "BadBatch");
    });

    it("un non-émetteur ne peut pas émettre en lot", async () => {
      const { registry, intrus, etudiant } = await loadFixture(deployFixture);
      await expect(registry.connect(intrus).issueBatch([etudiant.address], [h("z")], ["u"]))
        .to.be.revertedWithCustomError(registry, "NotIssuer");
    });
  });

  describe("F3 : vérification", () => {
    it("retourne Valid pour un diplôme authentique", async () => {
      const { registry, ecole, etudiant } = await loadFixture(deployFixture);
      await registry.connect(ecole).issueDiploma(etudiant.address, h("ok"), "");
      const r = await registry.verify(1, h("ok"));
      expect(r.valid).to.equal(true);
      expect(r.status).to.equal(Status.Valid);
      expect(r.issuer).to.equal(ecole.address);
      expect(r.issuedAt).to.be.gt(0);
    });

    it("retourne NotFound pour un id inconnu", async () => {
      const { registry } = await loadFixture(deployFixture);
      const r = await registry.verify(99, h("x"));
      expect(r.valid).to.equal(false);
      expect(r.status).to.equal(Status.NotFound);
    });

    it("retourne HashMismatch si le PDF a été modifié", async () => {
      const { registry, ecole, etudiant } = await loadFixture(deployFixture);
      await registry.connect(ecole).issueDiploma(etudiant.address, h("ok"), "");
      const r = await registry.verify(1, h("falsifie"));
      expect(r.valid).to.equal(false);
      expect(r.status).to.equal(Status.HashMismatch);
    });

    it("verifyByHash : valide, inconnu, révoqué", async () => {
      const { registry, ecole, etudiant } = await loadFixture(deployFixture);
      await registry.connect(ecole).issueDiploma(etudiant.address, h("ok"), "");
      let r = await registry.verifyByHash(h("ok"));
      expect(r.status).to.equal(Status.Valid);
      expect(r.diplomaId).to.equal(1);
      r = await registry.verifyByHash(h("inconnu"));
      expect(r.status).to.equal(Status.NotFound);
      await registry.connect(ecole).revokeDiploma(1, Reason.Fraud);
      r = await registry.verifyByHash(h("ok"));
      expect(r.status).to.equal(Status.Revoked);
      expect(r.valid).to.equal(false);
    });
  });

  describe("F2 : révocation", () => {
    async function withDiploma() {
      const ctx = await loadFixture(deployFixture);
      await ctx.registry.connect(ctx.ecole).issueDiploma(ctx.etudiant.address, h("ok"), "");
      return ctx;
    }

    it("l'émetteur d'origine peut révoquer avec un motif", async () => {
      const { registry, ecole } = await withDiploma();
      await expect(registry.connect(ecole).revokeDiploma(1, Reason.Error))
        .to.emit(registry, "Revoked").withArgs(1, ecole.address, Reason.Error);
      const r = await registry.verify(1, h("ok"));
      expect(r.status).to.equal(Status.Revoked);
      const d = await registry.getDiploma(1);
      expect(d.reason).to.equal(Reason.Error);
      expect(d.revokedAt).to.be.gt(0);
    });

    it("l'owner peut révoquer (clé d'émetteur compromise)", async () => {
      const { registry, owner } = await withDiploma();
      await registry.connect(owner).revokeDiploma(1, Reason.Fraud);
      expect((await registry.verify(1, h("ok"))).status).to.equal(Status.Revoked);
    });

    it("un tiers ne peut pas révoquer", async () => {
      const { registry, intrus } = await withDiploma();
      await expect(registry.connect(intrus).revokeDiploma(1, Reason.Fraud))
        .to.be.revertedWithCustomError(registry, "NotAllowedToRevoke");
    });

    it("un autre émetteur ne peut pas révoquer le diplôme d'une autre école", async () => {
      const { registry, ecole2 } = await withDiploma();
      await registry.addIssuer(ecole2.address);
      await expect(registry.connect(ecole2).revokeDiploma(1, Reason.Fraud))
        .to.be.revertedWithCustomError(registry, "NotAllowedToRevoke");
    });

    it("un émetteur retiré perd le droit de révoquer, l'owner garde la main", async () => {
      const { registry, ecole, owner } = await withDiploma();
      await registry.removeIssuer(ecole.address);
      await expect(registry.connect(ecole).revokeDiploma(1, Reason.Error))
        .to.be.revertedWithCustomError(registry, "NotAllowedToRevoke");
      await registry.connect(owner).revokeDiploma(1, Reason.Fraud);
    });

    it("refuse : id inconnu, double révocation, motif None", async () => {
      const { registry, ecole } = await withDiploma();
      await expect(registry.connect(ecole).revokeDiploma(7, Reason.Error)).to.be.revertedWithCustomError(registry, "UnknownDiploma");
      await expect(registry.connect(ecole).revokeDiploma(1, Reason.None)).to.be.revertedWithCustomError(registry, "InvalidReason");
      await registry.connect(ecole).revokeDiploma(1, Reason.Plagiarism);
      await expect(registry.connect(ecole).revokeDiploma(1, Reason.Error)).to.be.revertedWithCustomError(registry, "AlreadyRevoked");
    });

    it("le hash d'un diplôme révoqué ne peut pas être réémis (pas de résurrection)", async () => {
      const { registry, ecole, etudiant } = await withDiploma();
      await registry.connect(ecole).revokeDiploma(1, Reason.Error);
      await expect(registry.connect(ecole).issueDiploma(etudiant.address, h("ok"), ""))
        .to.be.revertedWithCustomError(registry, "AlreadyIssued");
    });
  });

  describe("Horodatage", () => {
    it("issuedAt correspond au timestamp du bloc", async () => {
      const { registry, ecole, etudiant } = await loadFixture(deployFixture);
      await time.increase(1000);
      const tx = await registry.connect(ecole).issueDiploma(etudiant.address, h("t"), "");
      const block = await ethers.provider.getBlock((await tx.wait()).blockNumber);
      expect((await registry.getDiploma(1)).issuedAt).to.equal(block.timestamp);
    });
  });
});
