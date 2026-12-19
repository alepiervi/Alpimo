import React, { useState, useEffect, useRef } from "react";
import { Badge, useLoad, useAction, Field, Empty, Ico } from "./ui.jsx";
import { get, post, del, fdt } from "./lib.js";

const ST = { aperto: ["Aperto", "warn"], in_lavorazione: ["In lavorazione", "info"], chiuso: ["Chiuso", "ok"] };
const PR = { bassa: "neutral", media: "info", alta: "bad" };

export default function Tickets({ role, initial, affId, user }) {
  const admin = role === "admin";
  const [filter, setFilter] = useState("aperti");
  const [sel, setSel] = useState(initial || null);
  const [L, reload] = useLoad(`/tickets${affId ? `?affId=${affId}` : ""}`);
  const [R] = useLoad("/reparti");
  const [rep, setRep] = useState("");
  const [nuovo, setNuovo] = useState(false);
  useEffect(() => { if (initial) setSel(initial); }, [initial]);
  if (!L || !R) return null;
  const rn = Object.fromEntries(R.map((r) => [r.id, r.nome]));
  const V = L.filter((t) => (!rep || t.reparto === rep) && (filter === "tutti" || (filter === "aperti" ? t.stato !== "chiuso" : t.stato === "chiuso")));
  const unread = (t) => (admin ? !t.lettoAdmin : !t.lettoAff);
  return (
    <div className="tk" data-testid="tickets-view">
      <div className="tk-list">
        {(!admin || !affId) && <button className="btn primary" onClick={() => { setNuovo(true); setSel(null); }} data-testid="ticket-new-btn">+ Nuovo ticket</button>}
        <div className="row chips">{["aperti", "chiusi", "tutti"].map((f) => <button key={f} className={`chip ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)} data-testid={`ticket-filter-${f}`}>{f[0].toUpperCase() + f.slice(1)}</button>)}</div>
        {admin && <select value={rep} onChange={(e) => setRep(e.target.value)} data-testid="ticket-reparto-filter"><option value="">Tutti i reparti</option>{R.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}</select>}
        {V.length ? V.map((t) => (
          <button key={t.id} className={`tk-item ${sel === t.id ? "on" : ""} ${unread(t) ? "unread" : ""}`} onClick={() => { setSel(t.id); setNuovo(false); }} data-testid="ticket-item">
            <div className="row between"><span><span className="tknum">#{t.num}</span><Badge k={ST[t.stato][1]}>{ST[t.stato][0]}</Badge></span><Badge k={PR[t.priorita]}>{t.priorita}</Badge></div>
            <div className="t" style={{ marginTop: 6 }}>{t.oggetto}</div>
            <div className="small muted">{t.tipo === "interno" && <span className="tkrep int" data-testid="ticket-item-internal">Interno</span>}{t.reparto && <span className="tkrep" data-testid="ticket-item-reparto">{rn[t.reparto] || "—"}</span>}{admin && t.tipo === "interno" ? `${t.creatoDa?.id === user?.id ? "a " + t.destinatario?.nome : "da " + t.creatoDa?.nome} · ` : admin && t.agenzia ? t.agenzia + " · " : ""}{fdt(t.createdAt)}</div>
            {admin && <div className={`tkown ${t.assegnato ? "" : "free"}`} data-testid="ticket-item-owner">{t.assegnato ? `In carico a ${t.assegnato.id === user?.id ? "te" : t.assegnato.nome}` : "Non assegnato"}</div>}
          </button>
        )) : <Empty>Nessun ticket.</Empty>}
      </div>
      <div>
        {nuovo && (admin ? <AdminNewTicket R={R} user={user} onDone={(t) => { setNuovo(false); reload(); setSel(t.id); }} /> : <NewTicket R={R} onDone={(t) => { setNuovo(false); reload(); setSel(t.id); }} />)}
        {sel && !nuovo && <TicketDetail id={sel} admin={admin} R={R} rn={rn} user={user} onChange={reload} />}
        {!sel && !nuovo && <Empty>Seleziona un ticket {admin ? "" : "o aprine uno nuovo"}.</Empty>}
      </div>
    </div>
  );
}

function NewTicket({ R, onDone }) {
  const [f, setF] = useState({ oggetto: "", priorita: "media", testo: "", reparto: "" });
  const act = useAction();
  const send = async () => { const r = await act(() => post("/tickets", f), "Ticket aperto"); if (r && r.id) onDone(r); };
  return (
    <div className="card" data-testid="ticket-new-form">
      <h3 style={{ marginBottom: 12 }}>Nuovo ticket</h3>
      <div style={{ display: "grid", gap: 12 }}>
        <Field label="A quale reparto ti rivolgi?"><div className="row" style={{ flexWrap: "wrap", gap: 6 }} data-testid="ticket-reparto">{R.map((r) => (
          <button type="button" key={r.id} className={`btn sm ${f.reparto === r.id ? "primary" : "ghost"}`} onClick={() => setF({ ...f, reparto: r.id })} data-testid={`ticket-reparto-${r.id}`}>{r.nome}</button>))}</div></Field>
        <Field label="Oggetto"><input type="text" value={f.oggetto} onChange={(e) => setF({ ...f, oggetto: e.target.value })} data-testid="ticket-subject" /></Field>
        <Field label="Priorità"><select value={f.priorita} onChange={(e) => setF({ ...f, priorita: e.target.value })} data-testid="ticket-priority"><option value="bassa">Bassa</option><option value="media">Media</option><option value="alta">Alta</option></select></Field>
        <Field label="Descrizione"><textarea value={f.testo} onChange={(e) => setF({ ...f, testo: e.target.value })} data-testid="ticket-text" /></Field>
        <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn primary" onClick={send} disabled={!f.reparto} title={f.reparto ? "" : "Scegli prima il reparto"} data-testid="ticket-submit">Invia ticket</button></div>
      </div>
    </div>
  );
}

function AdminNewTicket({ R, user, onDone }) {
  const [X] = useLoad("/admin/ticket-targets");
  const [f, setF] = useState({ verso: "affiliato", affId: "", destinatarioId: "", oggetto: "", priorita: "media", testo: "", reparto: user.reparti?.[0] || "" });
  const act = useAction();
  if (!X) return null;
  const aff = f.verso === "affiliato";
  const myR = user.reparti?.length ? R.filter((r) => user.reparti.includes(r.id)) : R;
  const ok = f.oggetto.trim() && f.testo.trim() && (aff ? f.affId && f.reparto : f.destinatarioId);
  const send = async () => { const r = await act(() => post("/admin/tickets", { ...f, affId: aff ? f.affId : "", destinatarioId: aff ? "" : f.destinatarioId }), "Ticket aperto"); if (r && r.id) onDone(r); };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="card" data-testid="admin-ticket-new-form">
      <h3 style={{ marginBottom: 12 }}>Nuovo ticket</h3>
      <div style={{ display: "grid", gap: 12 }}>
        <div className="seg" data-testid="admin-ticket-verso">{[["affiliato", "A un affiliato"], ["interno", "A un collega del team"]].map(([k, l]) => <button key={k} type="button" className={f.verso === k ? "on" : ""} onClick={() => setF({ ...f, verso: k })} data-testid={`admin-ticket-verso-${k}`}>{l}</button>)}</div>
        {aff ? <div className="grid2">
          <Field label="Affiliato"><select value={f.affId} onChange={set("affId")} data-testid="admin-ticket-aff"><option value="">Scegli…</option>{X.affiliati.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></Field>
          <Field label="Reparto"><select value={f.reparto} onChange={set("reparto")} data-testid="admin-ticket-reparto"><option value="">Scegli…</option>{myR.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}</select></Field>
        </div> : <Field label="Collega"><select value={f.destinatarioId} onChange={set("destinatarioId")} data-testid="admin-ticket-dest"><option value="">Scegli…</option>{X.team.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></Field>}
        <Field label="Oggetto"><input type="text" value={f.oggetto} onChange={set("oggetto")} data-testid="admin-ticket-subject" /></Field>
        <Field label="Priorità"><select value={f.priorita} onChange={set("priorita")} data-testid="admin-ticket-priority"><option value="bassa">Bassa</option><option value="media">Media</option><option value="alta">Alta</option></select></Field>
        <Field label="Messaggio"><textarea value={f.testo} onChange={set("testo")} data-testid="admin-ticket-text" /></Field>
        <p className="small muted">{aff ? "L'affiliato riceve email e notifica e risponde dalla sua area Ticket. Il ticket risulta in carico a te." : "Il collega riceve notifica ed email. I ticket interni li vedete solo voi due (e chi ha accesso completo); l'affiliato non li vede mai."}</p>
        <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn primary" onClick={send} disabled={!ok} data-testid="admin-ticket-submit">Apri ticket</button></div>
      </div>
    </div>
  );
}


function Owner({ t, user, reload }) {
  const act = useAction();
  const [T] = useLoad(user.is_super ? "/admin/team" : null);
  const a = t.assegnato;
  const set = (userId, msg) => act(() => post(`/tickets/${t.id}/assign`, { userId }), msg).then((x) => x && reload());
  return (
    <div className="tkowner" data-testid="ticket-owner">
      <span><span className="small muted">In carico a</span> <b data-testid="ticket-owner-name">{a ? (a.id === user.id ? "te" : a.nome) : "nessuno"}</b>{a && <span className="small muted"> · dal {fdt(a.at)}</span>}</span>
      <div className="row">
        {!a && <button className="btn sm primary" onClick={() => set(user.id, "Ticket preso in carico")} data-testid="ticket-take">Prendi in carico</button>}
        {a && a.id === user.id && <button className="btn sm" onClick={() => set("", "Ticket rilasciato")} data-testid="ticket-release">Lascia</button>}
        {user.is_super && T && <select value={a?.id || ""} onChange={(e) => set(e.target.value, e.target.value ? "Ticket assegnato" : "Ticket rilasciato")} style={{ width: 200 }} data-testid="ticket-assign-select">
          <option value="">— Non assegnato —</option>{T.filter((x) => x.active !== false && (x.is_super || (x.perms || []).includes("ticket"))).map((x) => <option key={x.id} value={x.id}>{x.nome || x.email}</option>)}</select>}
      </div>
    </div>
  );
}

function Notes({ t, user, reload }) {
  const [txt, setTxt] = useState("");
  const act = useAction();
  const add = async () => { if (await act(() => post(`/tickets/${t.id}/note`, { testo: txt }), "Nota salvata")) { setTxt(""); reload(); } };
  const rm = (n) => act(() => del(`/tickets/${t.id}/note/${n.id}`), "Nota eliminata").then((x) => x && reload());
  const N = t.note || [];
  return (
    <div className="tknotes" data-testid="ticket-notes">
      <div className="row between"><b><Ico n="lock" s={14} /> Note interne</b><span className="small muted">Visibili solo al team, mai all'affiliato</span></div>
      {N.map((n) => (
        <div className="tknote" key={n.id} data-testid="ticket-note"><div className="pre">{n.testo}</div>
          <div className="row between"><small className="muted">{n.da.id === user.id ? "Tu" : n.da.nome} · {fdt(n.at)}</small>{(n.da.id === user.id || user.is_super) && <button className="linkbtn" onClick={() => rm(n)} data-testid="ticket-note-delete">Elimina</button>}</div></div>
      ))}
      <textarea value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Scrivi una nota per i colleghi…" data-testid="ticket-note-input" />
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}><button className="btn sm" onClick={add} disabled={!txt.trim()} data-testid="ticket-note-save">Aggiungi nota</button></div>
    </div>
  );
}

function TicketDetail({ id, admin, R, rn, user, onChange }) {
  const [t, setT] = useState(null);
  const [txt, setTxt] = useState("");
  const act = useAction();
  const box = useRef();
  const load = () => get(`/tickets/${id}`).then((x) => { setT(x); onChange(); });
  useEffect(() => { load(); }, [id]); // eslint-disable-line
  useEffect(() => { if (box.current) box.current.scrollTop = 99999; }, [t]);
  if (!t) return null;
  const send = async () => { if (await act(() => post(`/tickets/${id}/msg`, { testo: txt }), "Messaggio inviato")) { setTxt(""); load(); } };
  const status = (s) => act(() => post(`/tickets/${id}/status`, { stato: s }), "Stato aggiornato").then(load);
  const move = (r) => act(() => post(`/tickets/${id}/reparto`, { reparto: r }), `Ticket spostato in ${rn[r]}`).then((x) => x && (get(`/tickets/${id}`).then(setT, () => setT(null)), onChange()));
  return (
    <div className="card" data-testid="ticket-detail">
      <div className="card-h">
        <div><span className="tknum">#{t.num}</span><h3 style={{ display: "inline" }}>{t.oggetto}</h3><div className="small muted">Aperto il {fdt(t.createdAt)} · priorità {t.priorita}{t.tipo === "interno" ? ` · ticket interno tra ${t.creatoDa?.nome} e ${t.destinatario?.nome}` : ""}{!admin && t.reparto ? ` · reparto ${rn[t.reparto] || ""}` : ""}</div></div>
        {admin ? (
          <div className="row">{t.tipo !== "interno" && <select value={t.reparto || ""} onChange={(e) => move(e.target.value)} style={{ width: 190 }} data-testid="ticket-reparto-select">
            {!t.reparto && <option value="">Senza reparto</option>}{R.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </select>}
          <select value={t.stato} onChange={(e) => status(e.target.value)} style={{ width: 170 }} data-testid="ticket-status-select">
            {Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
          </select></div>
        ) : <Badge k={ST[t.stato][1]} data-testid="ticket-status">{ST[t.stato][0]}</Badge>}
      </div>
      {admin && <Owner t={t} user={user} reload={load} />}
      <div className="msgs" ref={box}>
        {t.messaggi.map((m, i) => {
          const mine = t.tipo === "interno" ? m.autore?.id === user?.id : (m.da === "admin") === admin;
          const who = m.da === "admin" ? (admin && m.autore ? (m.autore.id === user?.id ? "Tu" : m.autore.nome) : "Supporto") : "Affiliato";
          return <div key={i} className={`msg ${mine ? "me" : "other"}`}>{m.testo}<small>{who} · {fdt(m.at)}</small></div>;
        })}
      </div>
      <textarea value={txt} onChange={(e) => setTxt(e.target.value)} placeholder={t.stato === "chiuso" && !admin ? "Rispondendo riaprirai il ticket…" : "Scrivi una risposta…"} data-testid="ticket-reply" />
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 10 }}>
        {!admin && t.stato !== "chiuso" && <button className="btn" onClick={() => status("chiuso")} data-testid="ticket-resolve">Segna come risolto</button>}
        <button className="btn primary" onClick={send} data-testid="ticket-send">Invia</button>
      </div>
      {admin && <Notes t={t} user={user} reload={load} />}
      {admin && (
        <details className="tkmails"><summary>Email inviate per questo ticket ({t.emails.length})</summary>
          {t.emails.map((e) => <div key={e.id} className="small" style={{ padding: "6px 0" }}><b>{e.subject}</b> → {e.to} · {fdt(e.at)} · <span className="muted">{e.status}</span></div>)}
        </details>
      )}
    </div>
  );
}
