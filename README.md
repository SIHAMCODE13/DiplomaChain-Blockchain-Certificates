<div align="center">

# 🎓 DiplomaChain

### Des diplômes impossibles à falsifier, vérifiables en 3 secondes.

Plateforme décentralisée d'émission, de vérification et de révocation de diplômes ancrés sur la blockchain Ethereum.

![Solidity](https://img.shields.io/badge/Solidity-0.8.24-363636?logo=solidity&logoColor=white)
![Hardhat](https://img.shields.io/badge/Hardhat-2.x-F7DF1E?logo=ethereum&logoColor=black)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![ethers.js](https://img.shields.io/badge/ethers.js-v6-2C5FA8)
![OpenZeppelin](https://img.shields.io/badge/OpenZeppelin-5-4E5EE4?logo=openzeppelin&logoColor=white)
![Tests](https://img.shields.io/badge/tests-31%20passing-brightgreen)
![Coverage](https://img.shields.io/badge/couverture-100%25%20fonctions-brightgreen)
![RGPD](https://img.shields.io/badge/RGPD-aucune%20donn%C3%A9e%20personnelle%20on--chain-blue)

**Projet de fin de module « Technologie Blockchain » – ENSA Fès (Université Sidi Mohamed Ben Abdellah)**

Réalisé par **Siham TALBI** et **Ferdaws MASROUR** · Encadrant : Pr. Said Hraoui

</div>

---

## ✨ Pourquoi ce projet ?

La falsification de diplômes pénalise les écoles, les employeurs et les diplômés honnêtes, et la vérification classique est lente et manuelle. **DiplomaChain** ancre uniquement l'empreinte **SHA-256** du diplôme dans un registre immuable et public : n'importe quel employeur peut contrôler un PDF en quelques secondes, **sans compte, sans wallet et sans contacter l'école**.

> 🔒 **Principe RGPD** : aucune donnée personnelle en clair sur la blockchain. Seuls des hash, des identifiants et des adresses (pseudonymes) sont stockés.

## 🚀 Fonctionnalités

| | Fonctionnalité |
|---|---|
| 🏛️ | **Émission** de diplômes par une institution autorisée (unitaire ou par lot de 50 maximum) |
| ✅ | **Vérification publique** par dépôt du PDF : ✅ valide / ❌ invalide / ⚠️ révoqué |
| 🚫 | **Révocation** avec motif (erreur de saisie, fraude, plagiat) |
| 🎓 | **Espace étudiant** avec liste des diplômes et **QR code** de vérification |
| 📜 | **Historique** des émissions et révocations lu depuis les événements |
| 🔑 | **Contrôle d'accès** : administrateur, institutions, rotation des clés en cas de vol |
| 🛡️ | Erreurs personnalisées, pattern *checks-effects-interactions*, validation des entrées |

## 🧩 Architecture

```mermaid
flowchart LR
    PDF[📄 PDF du diplôme] -- SHA-256 côté client --> H[🔐 Hash]
    PDF -. remis à l'étudiant / stockage off-chain .-> OFF[(Stockage off-chain)]
    H -- transaction --> SC{{Smart contract DiplomaRegistry}}
    subgraph dApp React + ethers.js
      I[🏛️ Institution] --> SC
      E[🎓 Étudiant] --> SC
      V[🔍 Vérificateur public] -- lecture seule --> SC
    end
```

| Donnée | Où ? |
|---|---|
| Hash SHA-256, adresse étudiant, émetteur, date, statut, motif | ⛓️ On-chain |
| PDF, nom, intitulé, année, mention | 📁 Off-chain (couverts par le hash) |

## 📸 Démonstration

### 1. Tests et couverture
31 tests unitaires, 100 % des fonctions et des lignes couvertes.

<p align="center">
  <img src="images_Demo_Projet/01-tests.png" width="48%" alt="Tests Hardhat" />
  <img src="images_Demo_Projet/02-coverage.png" width="48%" alt="Couverture de tests" />
</p>

### 2. Déploiement du contrat sur le réseau local Hardhat
<p align="center">
  <img src="images_Demo_Projet/03-deploy.png" width="70%" alt="Déploiement du contrat" />
</p>

### 3. Configuration de MetaMask
Réseau Hardhat Local (chainId 31337) et trois comptes : Admin, Institution, Étudiant.

<p align="center">
  <img src="images_Demo_Projet/04-metamask-reseau.png" width="32%" alt="Ajout du réseau" />
  <img src="images_Demo_Projet/05-metamask-comptes.png" width="32%" alt="Comptes MetaMask" />
</p>

### 4. Page d'accueil et vérification publique (sans wallet)
Avant toute émission, le document est inconnu du registre.

<p align="center">
  <img src="images_Demo_Projet/06-accueil.png" width="48%" alt="Page d'accueil" />
  <img src="images_Demo_Projet/07-verif-inconnu.png" width="48%" alt="Diplôme inconnu" />
</p>

### 5. Émission d'un diplôme par l'institution
Le PDF est haché dans le navigateur, puis la transaction est signée avec MetaMask.

<p align="center">
  <img src="images_Demo_Projet/08-emission-metamask.png" width="48%" alt="Confirmation MetaMask" />
  <img src="images_Demo_Projet/09-emission-ok.png" width="48%" alt="Diplôme ancré" />
</p>

### 6. Vérification : diplôme valide ✅ puis document falsifié ❌
<p align="center">
  <img src="images_Demo_Projet/10-verif-valide.png" width="48%" alt="Diplôme valide" />
  <img src="images_Demo_Projet/11-verif-faux.png" width="48%" alt="Document modifié" />
</p>

### 7. Révocation puis vérification ⚠️
<p align="center">
  <img src="images_Demo_Projet/12-revocation.png" width="48%" alt="Révocation" />
  <img src="images_Demo_Projet/13-verif-revoque.png" width="48%" alt="Diplôme révoqué" />
</p>

### 8. Historique des événements
<p align="center">
  <img src="images_Demo_Projet/14-historique.png" width="70%" alt="Historique" />
</p>

## ⚡ Démarrage rapide

**Prérequis :** Node.js 18+ (idéalement 20 LTS), npm, extension MetaMask.

```bash
# 1. Installation
npm install --legacy-peer-deps
cd frontend && npm install --legacy-peer-deps && cd ..

# 2. Tests et couverture
npx hardhat test
npx hardhat coverage

# 3. Blockchain locale (terminal 1)
npx hardhat node

# 4. Déploiement (terminal 2) : écrit frontend/src/contract.json
npx hardhat run scripts/deploy.js --network localhost

# 5. Application (terminal 3)
cd frontend && npm run dev        # http://localhost:5173
```

Dans MetaMask : réseau `http://127.0.0.1:8545` (chainId `31337`), puis importer les clés de test affichées par `hardhat node` :

| Compte | Rôle |
|---|---|
| #0 | Administrateur (owner) |
| #1 | Institution autorisée |
| #2 | Étudiant |

> ⚠️ Ces clés sont publiques et réservées aux tests locaux. Ne jamais y envoyer de vrais fonds.

Si le téléchargement du compilateur Solidity est bloqué, lancer les commandes Hardhat avec `USE_SOLCJS=1`.

### Déploiement sur Sepolia
```bash
cp .env.example .env        # renseigner SEPOLIA_RPC_URL et PRIVATE_KEY (compte de test)
npx hardhat run scripts/deploy.js --network sepolia
```

## 📁 Structure du dépôt

```
contracts/DiplomaRegistry.sol   Smart contract (Solidity 0.8.24 + OpenZeppelin Ownable)
test/DiplomaRegistry.test.js    31 tests unitaires (Hardhat + Chai)
scripts/deploy.js               Déploiement + export ABI/adresse vers la dApp
scripts/demo.js                 Scénario émission → vérification → révocation
frontend/                       dApp React + ethers.js (Vite)
docs/Rapport_DiplomaChain.docx  Rapport technique
images_Demo_Projet/             Captures d'écran de la démonstration
```

## 🔐 Sécurité

- Émission réservée aux adresses autorisées (`onlyIssuer`), administration par `Ownable`
- Révocation uniquement par l'émetteur d'origine ou l'administrateur (clé d'institution compromise)
- **Rotation de clé** : `rotateIssuer(ancienne, nouvelle)`
- Aucun appel externe, donc pas de réentrance exploitable
- Hash unique : pas de doublon, pas de « résurrection » d'un diplôme révoqué
- Lots bornés (`MAX_BATCH = 50`), erreurs personnalisées, Solidity ≥ 0.8 (arithmétique vérifiée)

L'analyse complète (RGPD, intégrité, cycle de vie des clés, révocation) est dans [`docs/Rapport_DiplomaChain.docx`](docs/Rapport_DiplomaChain.docx).

## 🗺️ Perspectives

Signature numérique des diplômes (EIP-712), Verifiable Credentials W3C, meta-transactions, stockage IPFS chiffré, multisig et `Ownable2Step`, indexation avec The Graph.

## 👩‍💻 Auteurs

- **Siham TALBI** – [@SIHAMCODE13](https://github.com/SIHAMCODE13)
- **Ferdaws MASROUR**

*ENSA Fès – Élèves-ingénieurs 5ᵉ année – 2026/2027*
