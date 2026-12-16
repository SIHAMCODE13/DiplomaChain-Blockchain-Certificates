// Fonctions utilitaires : hachage + accès au contrat
import { BrowserProvider, JsonRpcProvider, Contract } from "ethers";
import contractData from "./contract.json";

// RPC public (lecture seule, sans wallet). Modifiable via VITE_RPC_URL
export const RPC_URL = import.meta.env.VITE_RPC_URL || "http://127.0.0.1:8545";
export const STATUS = ["Introuvable", "Valide", "Révoqué", "Hash différent"];
export const REASONS = ["", "Erreur de saisie", "Fraude", "Plagiat"];

// SHA-256 du fichier calculé dans le navigateur : le PDF ne quitte jamais l'ordinateur
export async function sha256File(file) {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return "0x" + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function readContract() {
  return new Contract(contractData.address, contractData.abi, new JsonRpcProvider(RPC_URL));
}

export async function connectWallet() {
  if (!window.ethereum) throw new Error("MetaMask n'est pas installé");
  const provider = new BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  const signer = await provider.getSigner();
  const contract = new Contract(contractData.address, contractData.abi, signer);
  return { signer, contract, account: await signer.getAddress() };
}

export const fmtDate = (ts) => new Date(Number(ts) * 1000).toLocaleString("fr-FR");
export const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
