import React, { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { readContract, connectWallet, sha256File, STATUS, REASONS, fmtDate, short } from "./lib.js";

// ------------------------------------------------------------------
// Page publique de vérification (F8) : aucun wallet nécessaire
// ------------------------------------------------------------------
function Verify() {
  const [result, setResult] = useState(null);
  const [fileName, setFileName] = useState("");
  const [err, setErr] = useState("");

  // Si on arrive depuis un QR code : ?id=1&hash=0x...
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("id") && p.get("hash")) {
      readContract().verify(p.get("id"), p.get("hash"))
        .then((r) => setResult({ status: Number(r.status), issuer: r.issuer, issuedAt: r.issuedAt, id: p.get("id") }))
        .catch((e) => setErr(e.message));
    }
  }, []);

  async function onFile(e) {
    const f = e.target.files[0];
    if (!f) return;
    setErr(""); setResult(null); setFileName(f.name);
    try {
      const hash = await sha256File(f);
      const r = await readContract().verifyByHash(hash);
      setResult({ status: Number(r.status), issuer: r.issuer, issuedAt: r.issuedAt, id: r.diplomaId.toString(), hash });
    } catch (e) { setErr(e.message); }
  }

  const view = result && {
    1: { icon: "✅", cls: "ok", txt: "Diplôme valide" },
    2: { icon: "⚠️", cls: "warn", txt: "Diplôme révoqué" },
    0: { icon: "❌", cls: "ko", txt: "Diplôme invalide (inconnu du registre)" },
    3: { icon: "❌", cls: "ko", txt: "Diplôme invalide (document modifié)" },
  }[result.status];

  return (
    <section className="card">
      <h2>Vérifier un diplôme</h2>
      <p>Déposez le PDF reçu. Son empreinte SHA-256 est calculée dans votre navigateur, le fichier n'est jamais envoyé.</p>
      <input type="file" accept="application/pdf" onChange={onFile} />
      {fileName && <p className="muted">Fichier : {fileName}</p>}
      {view && (
        <div className={"result " + view.cls}>
          <div className="big">{view.icon} {view.txt}</div>
          {result.status !== 0 && (
            <ul>
              <li>Identifiant : #{result.id}</li>
              <li>Émetteur : {result.issuer}</li>
              <li>Émis le : {fmtDate(result.issuedAt)}</li>
            </ul>
          )}
        </div>
      )}
      {err && <p className="error">{err}</p>}
    </section>
  );
}

// ------------------------------------------------------------------
// Espace institution (F6) : émission, révocation, gestion des émetteurs
// ------------------------------------------------------------------
function Institution({ wallet }) {
  const [role, setRole] = useState({ issuer: false, owner: false });
  const [student, setStudent] = useState("");
  const [uri, setUri] = useState("");
  const [file, setFile] = useState(null);
  const [revId, setRevId] = useState("");
  const [reason, setReason] = useState(1);
  const [newIssuer, setNewIssuer] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!wallet) return;
    Promise.all([wallet.contract.isIssuer(wallet.account), wallet.contract.owner()])
      .then(([i, o]) => setRole({ issuer: i, owner: o.toLowerCase() === wallet.account.toLowerCase() }));
  }, [wallet]);

  if (!wallet) return <section className="card"><p>Connectez votre wallet pour accéder à l'espace institution.</p></section>;

  async function run(label, fn) {
    setMsg("⏳ " + label + "…");
    try { setMsg("✅ " + (await fn())); }
    catch (e) { setMsg("❌ " + (e.reason || e.shortMessage || e.message)); }
  }

  const issue = () => run("Émission", async () => {
    const hash = await sha256File(file);
    const tx = await wallet.contract.issueDiploma(student, hash, uri);
    const rc = await tx.wait();
    const ev = rc.logs.map((l) => { try { return wallet.contract.interface.parseLog(l); } catch { return null; } })
      .find((l) => l && l.name === "Issued");
    return `Diplôme #${ev.args.diplomaId} ancré (hash ${hash.slice(0, 12)}…)`;
  });

  const revoke = () => run("Révocation", async () => {
    await (await wallet.contract.revokeDiploma(revId, reason)).wait();
    return `Diplôme #${revId} révoqué`;
  });

  return (
    <>
      <section className="card">
        <h2>Émettre un diplôme</h2>
        {!role.issuer && <p className="error">Ce compte n'est pas une institution autorisée.</p>}
        <label>Adresse de l'étudiant<input value={student} onChange={(e) => setStudent(e.target.value)} placeholder="0x…" /></label>
        <label>PDF du diplôme<input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files[0])} /></label>
        <label>URI des métadonnées (optionnel, sans donnée personnelle)<input value={uri} onChange={(e) => setUri(e.target.value)} placeholder="ipfs://… ou https://…" /></label>
        <button disabled={!file || !student} onClick={issue}>Hacher et ancrer sur la blockchain</button>
      </section>

      <section className="card">
        <h2>Révoquer un diplôme</h2>
        <label>Identifiant<input type="number" value={revId} onChange={(e) => setRevId(e.target.value)} /></label>
        <label>Motif
          <select value={reason} onChange={(e) => setReason(Number(e.target.value))}>
            {[1, 2, 3].map((r) => <option key={r} value={r}>{REASONS[r]}</option>)}
          </select>
        </label>
        <button className="danger" disabled={!revId} onClick={revoke}>Révoquer</button>
      </section>

      {role.owner && (
        <section className="card">
          <h2>Administration des émetteurs</h2>
          <label>Adresse<input value={newIssuer} onChange={(e) => setNewIssuer(e.target.value)} placeholder="0x…" /></label>
          <div className="row">
            <button onClick={() => run("Ajout", async () => { await (await wallet.contract.addIssuer(newIssuer)).wait(); return "Émetteur ajouté"; })}>Ajouter</button>
            <button className="danger" onClick={() => run("Retrait", async () => { await (await wallet.contract.removeIssuer(newIssuer)).wait(); return "Émetteur retiré"; })}>Retirer</button>
          </div>
        </section>
      )}
      {msg && <p className="toast">{msg}</p>}
    </>
  );
}

// ------------------------------------------------------------------
// Espace étudiant (F7) : liste des diplômes + QR code
// ------------------------------------------------------------------
function Student({ wallet }) {
  const [list, setList] = useState([]);
  useEffect(() => {
    if (!wallet) return;
    (async () => {
      const ids = await wallet.contract.getStudentDiplomas(wallet.account);
      setList(await Promise.all(ids.map((id) => wallet.contract.getDiploma(id).then((d) => ({ id, d })))));
    })();
  }, [wallet]);

  if (!wallet) return <section className="card"><p>Connectez votre wallet pour voir vos diplômes.</p></section>;
  if (!list.length) return <section className="card"><p>Aucun diplôme trouvé pour {short(wallet.account)}.</p></section>;

  return list.map(({ id, d }) => {
    const url = `${window.location.origin}/?id=${id}&hash=${d.diplomaHash}`;
    const revoked = d.revokedAt !== 0n;
    return (
      <section className="card diploma" key={id.toString()}>
        <div>
          <h3>Diplôme #{id.toString()} {revoked ? "⚠️ révoqué" : "✅"}</h3>
          <p>Émetteur : {short(d.issuer)}</p>
          <p>Date : {fmtDate(d.issuedAt)}</p>
          <p className="muted">Hash : {d.diplomaHash.slice(0, 18)}…</p>
          {revoked && <p className="error">Motif : {REASONS[Number(d.reason)]}</p>}
          <a href={url}>Lien de vérification</a>
        </div>
        <QRCodeSVG value={url} size={120} />
      </section>
    );
  });
}

// ------------------------------------------------------------------
// Historique (F9) : lecture des événements Issued / Revoked
// ------------------------------------------------------------------
function History() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    const c = readContract();
    (async () => {
      const [iss, rev] = await Promise.all([c.queryFilter(c.filters.Issued()), c.queryFilter(c.filters.Revoked())]);
      const all = [
        ...iss.map((e) => ({ b: e.blockNumber, i: e.index, t: "Émission", id: e.args.diplomaId, who: e.args.issuer, extra: "→ " + short(e.args.student) })),
        ...rev.map((e) => ({ b: e.blockNumber, i: e.index, t: "Révocation", id: e.args.diplomaId, who: e.args.by, extra: REASONS[Number(e.args.reason)] })),
      ].sort((a, b) => b.b - a.b || b.i - a.i);
      setRows(all);
    })().catch(console.error);
  }, []);

  return (
    <section className="card">
      <h2>Historique des émissions</h2>
      <table>
        <thead><tr><th>Bloc</th><th>Type</th><th>Diplôme</th><th>Acteur</th><th>Détail</th></tr></thead>
        <tbody>
          {rows.map((r, k) => (
            <tr key={k}><td>{r.b}</td><td>{r.t}</td><td>#{r.id.toString()}</td><td>{short(r.who)}</td><td>{r.extra}</td></tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="muted">Aucun événement.</p>}
    </section>
  );
}

export default function App() {
  const [tab, setTab] = useState("verify");
  const [wallet, setWallet] = useState(null);
  const [err, setErr] = useState("");

  async function connect() {
    try { setWallet(await connectWallet()); setErr(""); } catch (e) { setErr(e.message); }
  }

  const tabs = [["verify", "Vérifier"], ["institution", "Institution"], ["student", "Étudiant"], ["history", "Historique"]];

  return (
    <div className="app">
      <header>
        <h1>🎓 DiplomaChain</h1>
        <button onClick={connect}>{wallet ? short(wallet.account) : "Connecter MetaMask"}</button>
      </header>
      <nav>
        {tabs.map(([k, l]) => <button key={k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>{l}</button>)}
      </nav>
      {err && <p className="error">{err}</p>}
      <main>
        {tab === "verify" && <Verify />}
        {tab === "institution" && <Institution wallet={wallet} />}
        {tab === "student" && <Student wallet={wallet} />}
        {tab === "history" && <History />}
      </main>
      <footer>Projet Technologie Blockchain – ENSA Fès – Siham TALBI & Ferdaws MASROUR</footer>
    </div>
  );
}
