import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import ReactDOM from "react-dom/client";

// ─── Constants ───
const CATEGORIES = [
  "Origination Fees",
  "Extension Fees",
  "Property Management",
  "Broker Fees",
  "Realtor Fees",
  "Other Deals",
];

const DEAL_STAGES = [
  "Lead / Prospecto",
  "En Negociación",
  "Due Diligence",
  "Aprobado / Por Cerrar",
  "Cerrado / Funded",
  "Vencido / Lost",
];

const STAGE_COLORS = {
  "Lead / Prospecto": "#64748b",
  "En Negociación": "#f59e0b",
  "Due Diligence": "#3b82f6",
  "Aprobado / Por Cerrar": "#8b5cf6",
  "Cerrado / Funded": "#10b981",
  "Vencido / Lost": "#ef4444",
};

const STAGE_EMOJI = {
  "Lead / Prospecto": "🔍",
  "En Negociación": "🤝",
  "Due Diligence": "🔬",
  "Aprobado / Por Cerrar": "✅",
  "Cerrado / Funded": "💰",
  "Vencido / Lost": "❌",
};

const CAT_COLORS = {
  "Origination Fees": "#0ea5e9",
  "Extension Fees": "#8b5cf6",
  "Property Management": "#10b981",
  "Broker Fees": "#f59e0b",
  "Realtor Fees": "#ef4444",
  "Other Deals": "#64748b",
};

const MONTHS = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];

// ─── Utilities ───
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

function formatCurrency(n) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n || 0);
}

function formatDate(d) {
  if (!d) return "—";
  const date = new Date(d + "T12:00:00");
  return date.toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" });
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const diff = (new Date(dateStr + "T12:00:00") - new Date()) / (1000 * 60 * 60 * 24);
  return Math.ceil(diff);
}

function calcPartnerShare(totalRevenue) {
  let share = 0;
  if (totalRevenue <= 100000) {
    share = totalRevenue * 0.10;
  } else if (totalRevenue <= 200000) {
    share = 100000 * 0.10 + (totalRevenue - 100000) * 0.15;
  } else {
    share = 100000 * 0.10 + 100000 * 0.15 + (totalRevenue - 200000) * 0.20;
  }
  return share;
}

function getCurrentTier(totalRevenue) {
  if (totalRevenue <= 100000) return { pct: 10, label: "Hasta $100K", next: 100000 };
  if (totalRevenue <= 200000) return { pct: 15, label: "$100K–$200K", next: 200000 };
  return { pct: 20, label: "$200K+", next: null };
}

// ─── localStorage ───
function loadData(key) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : []; }
  catch (e) { return []; }
}
function saveData(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {}
}
const STORAGE_KEYS = { invoices: "dc-invoices", deals: "dc-deals" };

// ─── Toast System ───
const ToastContext = React.createContext(null);

function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const toast = useCallback((msg, type = "success") => {
    const id = generateId();
    setToasts(prev => [...prev, { id, msg, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3200);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div style={{ position: "fixed", top: 20, right: 20, zIndex: 9999, display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
        {toasts.map(t => (
          <div key={t.id} style={{
            padding: "12px 18px", borderRadius: 10, fontSize: 13, fontWeight: 600, maxWidth: 320,
            background: t.type === "error" ? "#ef4444" : t.type === "warning" ? "#f59e0b" : t.type === "info" ? "#3b82f6" : "#10b981",
            color: "#fff", boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
            animation: "slideIn 0.3s ease",
          }}>
            {t.type === "error" ? "✕ " : t.type === "warning" ? "⚠ " : t.type === "info" ? "ℹ " : "✓ "}{t.msg}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function useToast() { return React.useContext(ToastContext); }

// ─── Confirm Dialog ───
function ConfirmDialog({ open, message, onConfirm, onCancel, danger = true }) {
  if (!open) return null;
  return (
    <div onClick={onCancel} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div onClick={e => e.stopPropagation()} style={{ background: "var(--card)", borderRadius: 16, padding: "28px 32px", maxWidth: 360, width: "90%", boxShadow: "0 24px 64px rgba(0,0,0,0.5)", border: "1px solid var(--border)" }}>
        <p style={{ fontSize: 15, color: "var(--text)", marginBottom: 24, lineHeight: 1.5 }}>{message}</p>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={onCancel} style={btnSecondary}>Cancelar</button>
          <button onClick={onConfirm} style={{ ...btnPrimary, background: danger ? "var(--red)" : "var(--accent)" }}>Confirmar</button>
        </div>
      </div>
    </div>
  );
}

function useConfirm() {
  const [state, setState] = useState({ open: false, message: "", resolve: null });
  const confirm = useCallback((message) => new Promise(resolve => {
    setState({ open: true, message, resolve });
  }), []);
  const handleConfirm = () => { state.resolve(true); setState(s => ({ ...s, open: false })); };
  const handleCancel = () => { state.resolve(false); setState(s => ({ ...s, open: false })); };
  const dialog = <ConfirmDialog open={state.open} message={state.message} onConfirm={handleConfirm} onCancel={handleCancel} />;
  return { confirm, dialog };
}

// ─── Charts ───
function BarChart({ data, height = 200 }) {
  const [hovered, setHovered] = useState(null);
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height, padding: "0 4px", position: "relative" }}>
      {data.map((d, i) => (
        <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", height: "100%" }}
          onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", width: "100%", position: "relative" }}>
            {hovered === i && d.value > 0 && (
              <div style={{ position: "absolute", top: -28, left: "50%", transform: "translateX(-50%)", background: "var(--card-hover)", border: "1px solid var(--border)", borderRadius: 6, padding: "3px 7px", fontSize: 10, fontWeight: 700, whiteSpace: "nowrap", color: "var(--text)", fontFamily: "'Space Mono', monospace", zIndex: 10 }}>
                {formatCurrency(d.value)}
              </div>
            )}
            <div style={{
              width: "100%", height: `${Math.max((d.value / max) * 100, d.value > 0 ? 2 : 0)}%`,
              background: hovered === i ? (d.color || "var(--accent)") : `${d.color || "var(--accent)"}bb`,
              borderRadius: "4px 4px 0 0", transition: "all 0.2s ease",
            }} />
          </div>
          <span style={{ fontSize: 10, color: hovered === i ? "var(--text)" : "var(--text-dim)", marginTop: 4, whiteSpace: "nowrap", transition: "color 0.15s" }}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

function DonutChart({ segments, size = 160 }) {
  const [hovered, setHovered] = useState(null);
  const total = segments.reduce((s, sg) => s + sg.value, 0) || 1;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let cumDeg = -90;

  const slices = segments.filter(s => s.value > 0).map((seg, i) => {
    const pct = seg.value / total;
    const startDeg = cumDeg;
    cumDeg += pct * 360;
    return { ...seg, pct, startDeg, index: i };
  });

  return (
    <svg width={size} height={size} viewBox="0 0 160 160">
      {slices.map((seg, i) => {
        const pct = seg.value / total;
        const offset = circumference * (1 - pct);
        const prevPct = slices.slice(0, i).reduce((s, sl) => s + sl.pct, 0);
        return (
          <circle key={i} cx="80" cy="80" r={radius} fill="none"
            stroke={seg.color} strokeWidth={hovered === i ? 24 : 20}
            strokeDasharray={`${pct * circumference} ${circumference}`}
            strokeDashoffset={circumference * prevPct}
            transform="rotate(-90 80 80)"
            style={{ transition: "stroke-width 0.15s, opacity 0.15s", opacity: hovered !== null && hovered !== i ? 0.4 : 1, cursor: "pointer" }}
            onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}
          />
        );
      })}
      <text x="80" y="74" textAnchor="middle" fill="var(--text)" fontSize="17" fontWeight="700">
        {hovered !== null ? formatCurrency(slices[hovered]?.value) : formatCurrency(total)}
      </text>
      <text x="80" y="92" textAnchor="middle" fill="var(--text-dim)" fontSize="10">
        {hovered !== null ? `${(slices[hovered]?.pct * 100).toFixed(1)}%` : "Total"}
      </text>
    </svg>
  );
}

// ─── Modal ───
function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => {
    if (open) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  if (!open) return null;
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: "var(--card)", borderRadius: 16, padding: "28px 32px", maxWidth: wide ? 680 : 520, width: "100%", maxHeight: "88vh", overflowY: "auto", boxShadow: "0 24px 64px rgba(0,0,0,0.5)", border: "1px solid var(--border)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 22 }}>
          <h3 style={{ margin: 0, fontSize: 18, color: "var(--text)", fontWeight: 700 }}>{title}</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-dim)", fontSize: 22, cursor: "pointer", lineHeight: 1, padding: "2px 6px", borderRadius: 6, transition: "background 0.15s" }}
            onMouseEnter={e => e.currentTarget.style.background = "var(--card-hover)"}
            onMouseLeave={e => e.currentTarget.style.background = "none"}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ─── Form Field ───
function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: "block", fontSize: 12, color: "var(--text-dim)", marginBottom: 5, fontWeight: 600, letterSpacing: 0.5 }}>{label}</label>
      {children}
    </div>
  );
}

const inputStyle = {
  width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid var(--border)",
  background: "var(--input-bg)", color: "var(--text)", fontSize: 14, boxSizing: "border-box", outline: "none",
};
const btnPrimary = {
  padding: "10px 20px", borderRadius: 8, border: "none", background: "var(--accent)",
  color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer", letterSpacing: 0.3, transition: "opacity 0.15s",
};
const btnSecondary = {
  padding: "10px 20px", borderRadius: 8, border: "1px solid var(--border)",
  background: "transparent", color: "var(--text)", fontWeight: 600, fontSize: 14, cursor: "pointer",
};

// ─── Export / Import ───
function ExportImportBar({ invoices, deals, onImport }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const handleExport = () => {
    const data = JSON.stringify({ invoices, deals, exportedAt: new Date().toISOString() }, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `deal-command-${new Date().toISOString().split("T")[0]}.json`;
    a.click(); URL.revokeObjectURL(url);
    toast("Backup exportado correctamente");
  };

  const handleImport = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const ok = await confirm("Esto reemplazará todos los datos actuales. ¿Continuar?");
    if (!ok) { e.target.value = ""; return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (parsed.invoices && parsed.deals) {
          onImport(parsed.invoices, parsed.deals);
          toast("Datos importados correctamente");
        } else { toast("Archivo inválido", "error"); }
      } catch { toast("Error al leer el archivo", "error"); }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <>
      {dialog}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button onClick={handleExport} style={{ ...btnSecondary, padding: "6px 12px", fontSize: 12 }}>↓ Exportar</button>
        <label style={{ ...btnSecondary, padding: "6px 12px", fontSize: 12, display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
          ↑ Importar
          <input type="file" accept=".json" onChange={handleImport} style={{ display: "none" }} />
        </label>
      </div>
    </>
  );
}

// ─── Invoice Form ───
function InvoiceForm({ initial, onSave, onCancel }) {
  const [date, setDate] = useState(initial?.date || new Date().toISOString().split("T")[0]);
  const [description, setDescription] = useState(initial?.description || "");
  const [category, setCategory] = useState(initial?.category || CATEGORIES[0]);
  const [amount, setAmount] = useState(initial?.amount || "");
  const toast = useToast();

  const handleSave = () => {
    if (!amount || parseFloat(amount) <= 0) { toast("Ingresá un monto válido", "error"); return; }
    if (!date) { toast("Seleccioná una fecha", "error"); return; }
    onSave({ date, description, category, amount: parseFloat(amount) });
  };

  return (
    <div>
      <Field label="Fecha"><input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputStyle} /></Field>
      <Field label="Descripción"><input value={description} onChange={e => setDescription(e.target.value)} placeholder="Descripción de la factura" style={inputStyle} /></Field>
      <Field label="Categoría">
        <select value={category} onChange={e => setCategory(e.target.value)} style={inputStyle}>
          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="Monto (USD)"><input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" style={inputStyle} autoFocus={!initial} /></Field>
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button onClick={handleSave} style={btnPrimary}>Guardar</button>
        <button onClick={onCancel} style={btnSecondary}>Cancelar</button>
      </div>
    </div>
  );
}

// ─── Deal Form ───
function DealForm({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name || "");
  const [stage, setStage] = useState(initial?.stage || DEAL_STAGES[0]);
  const [amount, setAmount] = useState(initial?.amount || "");
  const [loanAmount, setLoanAmount] = useState(initial?.loanAmount || "");
  const [contact, setContact] = useState(initial?.contact || "");
  const [property, setProperty] = useState(initial?.property || "");
  const [closingDate, setClosingDate] = useState(initial?.closingDate || "");
  const [notes, setNotes] = useState(initial?.notes || "");
  const toast = useToast();

  const handleSave = () => {
    if (!name.trim()) { toast("Ingresá un nombre para el deal", "error"); return; }
    onSave({ name: name.trim(), stage, amount: parseFloat(amount) || 0, loanAmount: parseFloat(loanAmount) || 0, contact, property, closingDate, notes });
  };

  return (
    <div>
      <Field label="Nombre del Deal"><input value={name} onChange={e => setName(e.target.value)} placeholder="Ej: Préstamo 123 Main St" style={inputStyle} autoFocus /></Field>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label="Estado">
          <select value={stage} onChange={e => setStage(e.target.value)} style={inputStyle}>
            {DEAL_STAGES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Fee Esperado (USD)"><input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" style={inputStyle} /></Field>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Field label="Loan Amount (USD)"><input type="number" value={loanAmount} onChange={e => setLoanAmount(e.target.value)} placeholder="0" style={inputStyle} /></Field>
        <Field label="Fecha de Cierre"><input type="date" value={closingDate} onChange={e => setClosingDate(e.target.value)} style={inputStyle} /></Field>
      </div>
      <Field label="Contacto / Borrower"><input value={contact} onChange={e => setContact(e.target.value)} placeholder="Nombre del borrower o broker" style={inputStyle} /></Field>
      <Field label="Propiedad"><input value={property} onChange={e => setProperty(e.target.value)} placeholder="Dirección de la propiedad" style={inputStyle} /></Field>
      <Field label="Notas"><textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} placeholder="Notas adicionales..." style={{ ...inputStyle, resize: "vertical" }} /></Field>
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button onClick={handleSave} style={btnPrimary}>Guardar Deal</button>
        <button onClick={onCancel} style={btnSecondary}>Cancelar</button>
      </div>
    </div>
  );
}

// ─── Deal Card ───
function DealCard({ deal, onClick, onStageChange }) {
  const days = daysUntil(deal.closingDate);
  const isUrgent = days !== null && days <= 7 && days > 0;
  const isOverdue = days !== null && days < 0;
  const isClosed = deal.stage === "Cerrado / Funded" || deal.stage === "Vencido / Lost";

  return (
    <div
      draggable
      onDragStart={e => { e.dataTransfer.setData("dealId", deal.id); e.dataTransfer.effectAllowed = "move"; }}
      onClick={() => onClick(deal)}
      style={{
        background: "var(--card-hover)", borderRadius: 10, padding: "10px 11px", cursor: "pointer",
        border: `1px solid ${isUrgent || isOverdue ? "rgba(239,68,68,0.3)" : "var(--border)"}`,
        transition: "all 0.15s", userSelect: "none",
      }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = STAGE_COLORS[deal.stage]; e.currentTarget.style.transform = "translateY(-1px)"; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = isUrgent || isOverdue ? "rgba(239,68,68,0.3)" : "var(--border)"; e.currentTarget.style.transform = ""; }}
    >
      <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 5, lineHeight: 1.3, color: "var(--text)" }}>{deal.name}</div>

      {deal.amount > 0 && (
        <div style={{ fontSize: 11, color: "var(--green)", fontFamily: "'Space Mono', monospace", fontWeight: 600, marginBottom: 3 }}>
          {formatCurrency(deal.amount)}
        </div>
      )}

      {deal.loanAmount > 0 && (
        <div style={{ fontSize: 10, color: "var(--text-dim)", marginBottom: 3 }}>
          Loan: {formatCurrency(deal.loanAmount)}
        </div>
      )}

      {deal.contact && (
        <div style={{ fontSize: 10, color: "var(--text-dim)", marginBottom: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          👤 {deal.contact}
        </div>
      )}

      {deal.closingDate && !isClosed && (
        <div style={{ fontSize: 10, fontWeight: 700, marginTop: 5, color: isOverdue ? "var(--red)" : isUrgent ? "#f97316" : "var(--text-dim)" }}>
          {isOverdue ? `⚠ Venció hace ${Math.abs(days)}d` : isUrgent ? `⚡ Cierra en ${days}d` : `📅 ${formatDate(deal.closingDate)}`}
        </div>
      )}

      {/* Quick stage navigation */}
      <div style={{ display: "flex", gap: 4, marginTop: 8 }} onClick={e => e.stopPropagation()}>
        {DEAL_STAGES.filter(s => s !== deal.stage).slice(0, 2).map(s => (
          <button key={s} onClick={() => onStageChange(deal.id, s)} style={{
            fontSize: 9, padding: "2px 6px", borderRadius: 4, border: `1px solid ${STAGE_COLORS[s]}44`,
            background: `${STAGE_COLORS[s]}18`, color: STAGE_COLORS[s], cursor: "pointer", fontWeight: 600,
            transition: "all 0.15s", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 80,
          }}
          title={s}>→ {s.split(" / ")[0]}</button>
        ))}
      </div>
    </div>
  );
}

// ─── MAIN APP ───
export default function App() {
  const [tab, setTab] = useState("dashboard");
  const [invoices, setInvoices] = useState(() => loadData(STORAGE_KEYS.invoices));
  const [deals, setDeals] = useState(() => loadData(STORAGE_KEYS.deals));

  // Filters
  const [filterYear, setFilterYear] = useState(new Date().getFullYear());
  const [filterMonth, setFilterMonth] = useState("all");
  const [filterCat, setFilterCat] = useState("all");
  const [search, setSearch] = useState("");
  const [sortCol, setSortCol] = useState("date");
  const [sortDir, setSortDir] = useState("desc");

  // Modals
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showDealModal, setShowDealModal] = useState(false);
  const [editInvoice, setEditInvoice] = useState(null);
  const [editDeal, setEditDeal] = useState(null);
  const [showDealDetail, setShowDealDetail] = useState(null);

  // Drag state
  const [dragOverStage, setDragOverStage] = useState(null);

  // Alerts
  const [alerts, setAlerts] = useState([]);

  const toast = useToast();
  const { confirm, dialog: confirmDialog } = useConfirm();

  // Persist
  useEffect(() => { saveData(STORAGE_KEYS.invoices, invoices); }, [invoices]);
  useEffect(() => { saveData(STORAGE_KEYS.deals, deals); }, [deals]);

  // Alerts
  useEffect(() => {
    const now = new Date();
    const a = [];
    deals.forEach(d => {
      if (d.stage === "Aprobado / Por Cerrar") {
        a.push({ type: "warning", text: `"${d.name}" listo para cerrar`, dealId: d.id });
      }
      if (d.closingDate && !["Cerrado / Funded","Vencido / Lost"].includes(d.stage)) {
        const diff = daysUntil(d.closingDate);
        if (diff !== null && diff <= 7 && diff > 0) a.push({ type: "urgent", text: `"${d.name}" cierra en ${diff} días`, dealId: d.id });
        if (diff !== null && diff <= 0 && diff > -30) a.push({ type: "overdue", text: `"${d.name}" pasó la fecha de cierre`, dealId: d.id });
      }
      if (d.stage === "En Negociación" && d.createdAt) {
        const daysSince = (now - new Date(d.createdAt)) / (1000 * 60 * 60 * 24);
        if (daysSince > 30) a.push({ type: "stale", text: `"${d.name}" lleva ${Math.floor(daysSince)}d sin avanzar`, dealId: d.id });
      }
    });
    setAlerts(a);
  }, [deals]);

  // Computed: invoices
  const filtered = useMemo(() => {
    let list = invoices.filter(inv => {
      const d = new Date(inv.date);
      if (d.getFullYear() !== filterYear) return false;
      if (filterMonth !== "all" && d.getMonth() !== parseInt(filterMonth)) return false;
      if (filterCat !== "all" && inv.category !== filterCat) return false;
      if (search && !inv.description?.toLowerCase().includes(search.toLowerCase()) && !inv.category.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      let va = a[sortCol], vb = b[sortCol];
      if (sortCol === "date") { va = new Date(va); vb = new Date(vb); }
      if (sortCol === "amount") { va = parseFloat(va); vb = parseFloat(vb); }
      if (va < vb) return sortDir === "asc" ? -1 : 1;
      if (va > vb) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return list;
  }, [invoices, filterYear, filterMonth, filterCat, search, sortCol, sortDir]);

  const totalRevenue = useMemo(() => filtered.reduce((s, i) => s + i.amount, 0), [filtered]);
  const annualRevenue = useMemo(() => invoices.filter(i => new Date(i.date).getFullYear() === filterYear).reduce((s, i) => s + i.amount, 0), [invoices, filterYear]);
  const partnerShare = useMemo(() => calcPartnerShare(annualRevenue), [annualRevenue]);
  const tier = useMemo(() => getCurrentTier(annualRevenue), [annualRevenue]);

  const byCat = useMemo(() => {
    const map = {}; CATEGORIES.forEach(c => map[c] = 0);
    filtered.forEach(i => { map[i.category] = (map[i.category] || 0) + i.amount; });
    return map;
  }, [filtered]);

  const monthly = useMemo(() => {
    const m = Array(12).fill(0);
    invoices.filter(i => new Date(i.date).getFullYear() === filterYear).forEach(i => { m[new Date(i.date).getMonth()] += i.amount; });
    return m;
  }, [invoices, filterYear]);

  const years = useMemo(() => {
    const s = new Set(invoices.map(i => new Date(i.date).getFullYear()));
    s.add(new Date().getFullYear()); return [...s].sort();
  }, [invoices]);

  const pipeline = useMemo(() => {
    const map = {}; DEAL_STAGES.forEach(s => map[s] = []);
    deals.forEach(d => { if (map[d.stage]) map[d.stage].push(d); });
    return map;
  }, [deals]);

  const pipelineValue = useMemo(() => {
    return deals.filter(d => !["Cerrado / Funded","Vencido / Lost"].includes(d.stage)).reduce((s, d) => s + (d.amount || 0), 0);
  }, [deals]);

  const closedRevenue = useMemo(() => {
    return deals.filter(d => d.stage === "Cerrado / Funded").reduce((s, d) => s + (d.amount || 0), 0);
  }, [deals]);

  // Sort toggle
  const toggleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortCol(col); setSortDir("desc"); }
  };
  const SortIcon = ({ col }) => sortCol !== col ? <span style={{ opacity: 0.3 }}>↕</span> : sortDir === "asc" ? <span>↑</span> : <span>↓</span>;

  // Invoice CRUD
  const handleSaveInvoice = (data) => {
    if (editInvoice) {
      setInvoices(prev => prev.map(i => i.id === editInvoice.id ? { ...i, ...data } : i));
      toast("Factura actualizada");
    } else {
      setInvoices(prev => [...prev, { id: generateId(), ...data, createdAt: new Date().toISOString() }]);
      toast("Factura agregada");
    }
    setShowInvoiceModal(false); setEditInvoice(null);
  };

  const handleDeleteInvoice = async (id) => {
    const ok = await confirm("¿Eliminar esta factura? Esta acción no se puede deshacer.");
    if (ok) { setInvoices(prev => prev.filter(i => i.id !== id)); toast("Factura eliminada", "info"); }
  };

  // Deal CRUD
  const handleSaveDeal = (data) => {
    if (editDeal) {
      setDeals(prev => prev.map(d => d.id === editDeal.id ? { ...d, ...data, updatedAt: new Date().toISOString() } : d));
      toast("Deal actualizado");
    } else {
      setDeals(prev => [...prev, { id: generateId(), ...data, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]);
      toast("Deal creado");
    }
    setShowDealModal(false); setEditDeal(null);
  };

  const handleDeleteDeal = async (id) => {
    const ok = await confirm("¿Eliminar este deal? Esta acción no se puede deshacer.");
    if (ok) { setDeals(prev => prev.filter(d => d.id !== id)); setShowDealDetail(null); toast("Deal eliminado", "info"); }
  };

  const handleDealStageChange = (id, newStage) => {
    setDeals(prev => prev.map(d => d.id === id ? { ...d, stage: newStage, updatedAt: new Date().toISOString() } : d));
    toast(`Deal movido a "${newStage.split(" / ")[0]}"`, "info");
  };

  // Drag & Drop
  const handleDrop = (e, stage) => {
    e.preventDefault();
    const dealId = e.dataTransfer.getData("dealId");
    const deal = deals.find(d => d.id === dealId);
    if (deal && deal.stage !== stage) handleDealStageChange(dealId, stage);
    setDragOverStage(null);
  };

  const handleImport = (newInvoices, newDeals) => {
    setInvoices(newInvoices); setDeals(newDeals);
  };

  return (
    <div style={{
      "--bg": "#09101f",
      "--card": "#111827",
      "--card-hover": "#182032",
      "--border": "#1e2d42",
      "--text": "#e2e8f0",
      "--text-dim": "#64748b",
      "--accent": "#0ea5e9",
      "--accent-dim": "rgba(14,165,233,0.12)",
      "--green": "#10b981",
      "--red": "#ef4444",
      "--yellow": "#f59e0b",
      "--input-bg": "#0c1523",
      minHeight: "100vh", background: "var(--bg)", color: "var(--text)",
      fontFamily: "'DM Sans', 'Segoe UI', system-ui, sans-serif",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=Space+Mono:wght@400;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 5px; height: 5px; }
        ::-webkit-scrollbar-track { background: var(--bg); }
        ::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }
        input:focus, select:focus, textarea:focus { border-color: var(--accent) !important; box-shadow: 0 0 0 2px var(--accent-dim); }
        @keyframes slideIn { from { opacity:0; transform: translateX(20px); } to { opacity:1; transform: translateX(0); } }
        @keyframes fadeIn { from { opacity:0; transform: translateY(6px); } to { opacity:1; transform: translateY(0); } }
        .fade-in { animation: fadeIn 0.25s ease; }
        .sortable-th:hover { color: var(--text) !important; cursor: pointer; }
        @media (max-width: 768px) {
          .nav-label { display: none; }
          .grid-6 { grid-template-columns: repeat(3, 1fr) !important; }
          .grid-2 { grid-template-columns: 1fr !important; }
          .kpi-grid { grid-template-columns: repeat(2, 1fr) !important; }
          .kanban-grid { grid-template-columns: repeat(2, 1fr) !important; }
        }
      `}</style>

      {confirmDialog}

      {/* Header */}
      <header style={{ padding: "14px 24px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(17,24,39,0.85)", backdropFilter: "blur(14px)", position: "sticky", top: 0, zIndex: 100, flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: "linear-gradient(135deg, #0ea5e9, #8b5cf6)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Space Mono', monospace", fontWeight: 700, fontSize: 15, color: "#fff", flexShrink: 0 }}>D</div>
          <div>
            <h1 style={{ fontSize: 16, fontWeight: 700, letterSpacing: -0.3 }}>Deal Command</h1>
            <span style={{ fontSize: 10, color: "var(--text-dim)" }}>Facturación & CRM</span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <ExportImportBar invoices={invoices} deals={deals} onImport={handleImport} />
          <nav style={{ display: "flex", gap: 2 }}>
            {[
              { key: "dashboard", label: "Dashboard", icon: "◈" },
              { key: "invoices", label: "Facturación", icon: "$" },
              { key: "crm", label: "Pipeline", icon: "⬡" },
              { key: "partner", label: "Mi Parte", icon: "%" },
            ].map(t => (
              <button key={t.key} onClick={() => setTab(t.key)} style={{
                padding: "7px 13px", borderRadius: 8, border: "none", cursor: "pointer",
                background: tab === t.key ? "var(--accent-dim)" : "transparent",
                color: tab === t.key ? "var(--accent)" : "var(--text-dim)",
                fontWeight: tab === t.key ? 700 : 500, fontSize: 13, transition: "all 0.15s",
                display: "flex", alignItems: "center", gap: 5,
              }}>
                <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 11 }}>{t.icon}</span>
                <span className="nav-label">{t.label}</span>
                {t.key === "crm" && alerts.length > 0 && (
                  <span style={{ background: "var(--red)", color: "#fff", borderRadius: "999px", fontSize: 9, padding: "1px 5px", fontWeight: 700, minWidth: 16, textAlign: "center" }}>{alerts.length}</span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Alert Banner */}
      {alerts.length > 0 && tab !== "crm" && (
        <div style={{ padding: "7px 24px", background: "rgba(245,158,11,0.07)", borderBottom: "1px solid rgba(245,158,11,0.15)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, overflowX: "auto" }}>
            <span style={{ fontSize: 13 }}>⚠</span>
            <span style={{ fontSize: 12, color: "var(--yellow)", fontWeight: 700 }}>{alerts.length} alerta{alerts.length > 1 ? "s" : ""}:</span>
            {alerts.slice(0, 3).map((a, i) => (
              <span key={i} onClick={() => { setTab("crm"); setShowDealDetail(deals.find(d => d.id === a.dealId)); }}
                style={{ fontSize: 12, color: "var(--text-dim)", cursor: "pointer", whiteSpace: "nowrap" }}>
                {a.text}{i < Math.min(alerts.length, 3) - 1 ? " · " : ""}
              </span>
            ))}
            {alerts.length > 3 && <span style={{ fontSize: 12, color: "var(--text-dim)" }}>+{alerts.length - 3} más</span>}
          </div>
        </div>
      )}

      <main style={{ padding: "22px 24px", maxWidth: 1300, margin: "0 auto" }}>

        {/* ═══ DASHBOARD ═══ */}
        {tab === "dashboard" && (
          <div className="fade-in">
            <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
              <select value={filterYear} onChange={e => setFilterYear(parseInt(e.target.value))} style={{ ...inputStyle, width: "auto", minWidth: 90 }}>
                {years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
              <select value={filterMonth} onChange={e => setFilterMonth(e.target.value)} style={{ ...inputStyle, width: "auto", minWidth: 110 }}>
                <option value="all">Todo el año</option>
                {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
              </select>
              <select value={filterCat} onChange={e => setFilterCat(e.target.value)} style={{ ...inputStyle, width: "auto", minWidth: 150 }}>
                <option value="all">Todas las categorías</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            {/* KPI Cards */}
            <div className="kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10, marginBottom: 20 }}>
              {[
                { label: "Facturación Filtrada", value: formatCurrency(totalRevenue), color: "var(--accent)", sub: `${filtered.length} facturas` },
                { label: `Facturación Anual ${filterYear}`, value: formatCurrency(annualRevenue), color: "var(--green)" },
                { label: "Mi Participación", value: formatCurrency(partnerShare), color: "#8b5cf6", sub: `${tier.pct}% tier actual` },
                { label: "Pipeline Activo", value: formatCurrency(pipelineValue), color: "var(--yellow)", sub: `${deals.filter(d => !["Cerrado / Funded","Vencido / Lost"].includes(d.stage)).length} deals` },
                { label: "Deals Cerrados", value: formatCurrency(closedRevenue), color: "var(--green)", sub: `${pipeline["Cerrado / Funded"]?.length || 0} deals` },
                { label: "Por Cerrar", value: pipeline["Aprobado / Por Cerrar"]?.length || 0, color: "#8b5cf6", sub: `${formatCurrency(pipeline["Aprobado / Por Cerrar"]?.reduce((s,d)=>s+(d.amount||0),0)||0)} en fees` },
              ].map((kpi, i) => (
                <div key={i} style={{ background: "var(--card)", borderRadius: 12, padding: "16px 16px", border: "1px solid var(--border)", transition: "border-color 0.15s" }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = kpi.color}
                  onMouseLeave={e => e.currentTarget.style.borderColor = "var(--border)"}>
                  <div style={{ fontSize: 10, color: "var(--text-dim)", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 }}>{kpi.label}</div>
                  <div style={{ fontSize: 24, fontWeight: 700, color: kpi.color, fontFamily: "'Space Mono', monospace", lineHeight: 1.1 }}>{kpi.value}</div>
                  {kpi.sub && <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 4 }}>{kpi.sub}</div>}
                </div>
              ))}
            </div>

            {/* Charts */}
            <div className="grid-2" style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 14, marginBottom: 16 }}>
              <div style={{ background: "var(--card)", borderRadius: 12, padding: 20, border: "1px solid var(--border)" }}>
                <h3 style={{ fontSize: 11, fontWeight: 700, marginBottom: 16, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: 0.8 }}>Facturación Mensual {filterYear}</h3>
                <BarChart height={180} data={monthly.map((v, i) => ({ label: MONTHS[i], value: v, color: "var(--accent)" }))} />
              </div>
              <div style={{ background: "var(--card)", borderRadius: 12, padding: 20, border: "1px solid var(--border)", display: "flex", flexDirection: "column", alignItems: "center" }}>
                <h3 style={{ fontSize: 11, fontWeight: 700, marginBottom: 12, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: 0.8, alignSelf: "flex-start" }}>Por Categoría</h3>
                <DonutChart segments={CATEGORIES.map(c => ({ value: byCat[c] || 0, color: CAT_COLORS[c], label: c }))} />
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 5, width: "100%" }}>
                  {CATEGORIES.filter(c => byCat[c] > 0).map(c => (
                    <div key={c} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        <span style={{ width: 7, height: 7, borderRadius: 2, background: CAT_COLORS[c], display: "inline-block", flexShrink: 0 }} />
                        <span style={{ fontSize: 10, color: "var(--text-dim)" }}>{c}</span>
                      </div>
                      <span style={{ fontSize: 10, fontWeight: 700, fontFamily: "'Space Mono', monospace", color: "var(--text)" }}>{formatCurrency(byCat[c])}</span>
                    </div>
                  ))}
                  {CATEGORIES.every(c => !byCat[c]) && <p style={{ fontSize: 12, color: "var(--text-dim)", textAlign: "center", padding: 10 }}>Sin datos</p>}
                </div>
              </div>
            </div>

            {/* Pipeline mini */}
            <div style={{ background: "var(--card)", borderRadius: 12, padding: 20, border: "1px solid var(--border)" }}>
              <h3 style={{ fontSize: 11, fontWeight: 700, marginBottom: 16, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: 0.8 }}>Pipeline por Etapa</h3>
              <div className="grid-6" style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8 }}>
                {DEAL_STAGES.map(s => (
                  <div key={s} onClick={() => setTab("crm")} style={{ textAlign: "center", padding: "12px 6px", borderRadius: 10, border: "1px solid var(--border)", cursor: "pointer", transition: "all 0.15s" }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = STAGE_COLORS[s]; e.currentTarget.style.background = `${STAGE_COLORS[s]}10`; }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.background = ""; }}>
                    <div style={{ fontSize: 22, fontWeight: 700, color: STAGE_COLORS[s], fontFamily: "'Space Mono', monospace" }}>{pipeline[s]?.length || 0}</div>
                    <div style={{ fontSize: 9, color: "var(--text-dim)", marginTop: 4, lineHeight: 1.3, textTransform: "uppercase", letterSpacing: 0.3 }}>{s.split(" / ")[0]}</div>
                    {pipeline[s]?.length > 0 && (
                      <div style={{ fontSize: 9, color: STAGE_COLORS[s], marginTop: 3, fontFamily: "'Space Mono', monospace" }}>
                        {formatCurrency(pipeline[s].reduce((sum, d) => sum + (d.amount || 0), 0))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ═══ INVOICES ═══ */}
        {tab === "invoices" && (
          <div className="fade-in">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>Facturación</h2>
              <button onClick={() => { setEditInvoice(null); setShowInvoiceModal(true); }} style={btnPrimary}>+ Nueva Factura</button>
            </div>

            <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap", alignItems: "center" }}>
              <select value={filterYear} onChange={e => setFilterYear(parseInt(e.target.value))} style={{ ...inputStyle, width: "auto" }}>
                {years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
              <select value={filterMonth} onChange={e => setFilterMonth(e.target.value)} style={{ ...inputStyle, width: "auto" }}>
                <option value="all">Todos los meses</option>
                {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
              </select>
              <select value={filterCat} onChange={e => setFilterCat(e.target.value)} style={{ ...inputStyle, width: "auto" }}>
                <option value="all">Todas</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <input
                value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Buscar factura..."
                style={{ ...inputStyle, width: "auto", minWidth: 180 }}
              />
              {search && <button onClick={() => setSearch("")} style={{ ...btnSecondary, padding: "10px 12px", fontSize: 12 }}>✕ Limpiar</button>}
              <div style={{ marginLeft: "auto", fontSize: 15, color: "var(--green)", fontWeight: 700, fontFamily: "'Space Mono', monospace" }}>
                {formatCurrency(totalRevenue)}
                <span style={{ fontSize: 11, color: "var(--text-dim)", fontWeight: 400, marginLeft: 6 }}>({filtered.length} facturas)</span>
              </div>
            </div>

            <div style={{ background: "var(--card)", borderRadius: 12, border: "1px solid var(--border)", overflow: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 580 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border)" }}>
                    {[
                      { key: "date", label: "Fecha" },
                      { key: "description", label: "Descripción" },
                      { key: "category", label: "Categoría" },
                      { key: "amount", label: "Monto" },
                    ].map(h => (
                      <th key={h.key} className="sortable-th" onClick={() => toggleSort(h.key)} style={{ padding: "11px 14px", fontSize: 11, fontWeight: 700, color: sortCol === h.key ? "var(--accent)" : "var(--text-dim)", textAlign: "left", textTransform: "uppercase", letterSpacing: 0.8, userSelect: "none", transition: "color 0.15s" }}>
                        {h.label} <SortIcon col={h.key} />
                      </th>
                    ))}
                    <th style={{ padding: "11px 14px" }} />
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr><td colSpan={5} style={{ padding: 48, textAlign: "center", color: "var(--text-dim)", fontSize: 14 }}>
                      {search ? `Sin resultados para "${search}"` : "No hay facturas para este período."}
                    </td></tr>
                  ) : (
                    filtered.map(inv => (
                      <tr key={inv.id} style={{ borderBottom: "1px solid var(--border)", transition: "background 0.12s" }}
                        onMouseEnter={e => e.currentTarget.style.background = "var(--card-hover)"}
                        onMouseLeave={e => e.currentTarget.style.background = ""}>
                        <td style={{ padding: "10px 14px", fontSize: 13, color: "var(--text-dim)", whiteSpace: "nowrap" }}>{formatDate(inv.date)}</td>
                        <td style={{ padding: "10px 14px", fontSize: 13, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{inv.description || <span style={{ color: "var(--text-dim)" }}>—</span>}</td>
                        <td style={{ padding: "10px 14px" }}>
                          <span style={{ fontSize: 11, padding: "3px 8px", borderRadius: 6, background: `${CAT_COLORS[inv.category]}18`, color: CAT_COLORS[inv.category], fontWeight: 600 }}>{inv.category}</span>
                        </td>
                        <td style={{ padding: "10px 14px", fontSize: 14, fontWeight: 700, fontFamily: "'Space Mono', monospace", color: "var(--green)", whiteSpace: "nowrap" }}>{formatCurrency(inv.amount)}</td>
                        <td style={{ padding: "10px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                          <button onClick={() => { setEditInvoice(inv); setShowInvoiceModal(true); }} style={{ background: "none", border: "none", color: "var(--text-dim)", cursor: "pointer", fontSize: 13, marginRight: 4, padding: "2px 6px", borderRadius: 4, transition: "all 0.12s" }}
                            onMouseEnter={e => { e.currentTarget.style.background = "var(--card-hover)"; e.currentTarget.style.color = "var(--text)"; }}
                            onMouseLeave={e => { e.currentTarget.style.background = ""; e.currentTarget.style.color = "var(--text-dim)"; }}>✏</button>
                          <button onClick={() => handleDeleteInvoice(inv.id)} style={{ background: "none", border: "none", color: "var(--text-dim)", cursor: "pointer", fontSize: 13, padding: "2px 6px", borderRadius: 4, transition: "all 0.12s" }}
                            onMouseEnter={e => { e.currentTarget.style.background = "rgba(239,68,68,0.1)"; e.currentTarget.style.color = "var(--red)"; }}
                            onMouseLeave={e => { e.currentTarget.style.background = ""; e.currentTarget.style.color = "var(--text-dim)"; }}>✕</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Modal open={showInvoiceModal} onClose={() => { setShowInvoiceModal(false); setEditInvoice(null); }} title={editInvoice ? "Editar Factura" : "Nueva Factura"}>
              <InvoiceForm initial={editInvoice} onSave={handleSaveInvoice} onCancel={() => { setShowInvoiceModal(false); setEditInvoice(null); }} />
            </Modal>
          </div>
        )}

        {/* ═══ CRM ═══ */}
        {tab === "crm" && (
          <div className="fade-in">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 700 }}>Pipeline de Deals</h2>
                <p style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>Arrastrá las cards para mover deals entre etapas</p>
              </div>
              <button onClick={() => { setEditDeal(null); setShowDealModal(true); }} style={btnPrimary}>+ Nuevo Deal</button>
            </div>

            {/* Alerts */}
            {alerts.length > 0 && (
              <div style={{ marginBottom: 14, display: "flex", flexDirection: "column", gap: 5 }}>
                {alerts.map((a, i) => (
                  <div key={i} onClick={() => setShowDealDetail(deals.find(d => d.id === a.dealId))} style={{
                    padding: "9px 14px", borderRadius: 8, cursor: "pointer",
                    background: a.type === "urgent" || a.type === "overdue" ? "rgba(239,68,68,0.08)" : "rgba(245,158,11,0.07)",
                    border: `1px solid ${a.type === "urgent" || a.type === "overdue" ? "rgba(239,68,68,0.2)" : "rgba(245,158,11,0.15)"}`,
                    display: "flex", alignItems: "center", gap: 8, transition: "opacity 0.15s",
                  }}>
                    <span style={{ fontSize: 12 }}>{a.type === "urgent" || a.type === "overdue" ? "🔴" : "🟡"}</span>
                    <span style={{ fontSize: 12, color: "var(--text)" }}>{a.text}</span>
                    <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--text-dim)" }}>Ver →</span>
                  </div>
                ))}
              </div>
            )}

            {/* Kanban */}
            <div className="kanban-grid" style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8, overflowX: "auto", minWidth: 0 }}>
              {DEAL_STAGES.map(stage => (
                <div key={stage}
                  onDragOver={e => { e.preventDefault(); setDragOverStage(stage); }}
                  onDragLeave={() => setDragOverStage(null)}
                  onDrop={e => handleDrop(e, stage)}
                  style={{
                    background: dragOverStage === stage ? `${STAGE_COLORS[stage]}12` : "var(--card)",
                    borderRadius: 12, border: `1px solid ${dragOverStage === stage ? STAGE_COLORS[stage] : "var(--border)"}`,
                    minHeight: 300, minWidth: 155, transition: "all 0.15s",
                  }}>
                  <div style={{ padding: "11px 11px 8px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 5 }}>
                    <span style={{ width: 7, height: 7, borderRadius: "50%", background: STAGE_COLORS[stage], flexShrink: 0 }} />
                    <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: 0.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{stage.split(" / ")[0]}</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: STAGE_COLORS[stage], flexShrink: 0, background: `${STAGE_COLORS[stage]}18`, borderRadius: 999, padding: "1px 7px" }}>{pipeline[stage]?.length || 0}</span>
                  </div>
                  {pipeline[stage]?.length > 0 && (
                    <div style={{ padding: "4px 10px 6px", borderBottom: "1px solid var(--border)" }}>
                      <span style={{ fontSize: 10, color: STAGE_COLORS[stage], fontFamily: "'Space Mono', monospace", fontWeight: 600 }}>
                        {formatCurrency(pipeline[stage].reduce((s, d) => s + (d.amount || 0), 0))}
                      </span>
                    </div>
                  )}
                  <div style={{ padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                    {(pipeline[stage] || []).map(deal => (
                      <DealCard key={deal.id} deal={deal} onClick={setShowDealDetail} onStageChange={handleDealStageChange} />
                    ))}
                    {!pipeline[stage]?.length && (
                      <div style={{ padding: "20px 10px", textAlign: "center", color: "var(--text-dim)", fontSize: 11, opacity: 0.5 }}>
                        Arrastrá aquí
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Deal modal */}
            <Modal open={showDealModal} onClose={() => { setShowDealModal(false); setEditDeal(null); }} title={editDeal ? "Editar Deal" : "Nuevo Deal"}>
              <DealForm initial={editDeal} onSave={handleSaveDeal} onCancel={() => { setShowDealModal(false); setEditDeal(null); }} />
            </Modal>

            {/* Deal detail */}
            <Modal open={!!showDealDetail} onClose={() => setShowDealDetail(null)} title="Detalle del Deal" wide>
              {showDealDetail && (() => {
                const deal = showDealDetail;
                const days = daysUntil(deal.closingDate);
                return (
                  <div>
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20, gap: 10 }}>
                      <div>
                        <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>{deal.name}</h2>
                        <span style={{ fontSize: 12, padding: "3px 10px", borderRadius: 20, background: `${STAGE_COLORS[deal.stage]}20`, color: STAGE_COLORS[deal.stage], fontWeight: 600 }}>{deal.stage}</span>
                      </div>
                      {deal.amount > 0 && (
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: 10, color: "var(--text-dim)", marginBottom: 2 }}>Fee Esperado</div>
                          <div style={{ fontSize: 24, fontWeight: 700, color: "var(--green)", fontFamily: "'Space Mono', monospace" }}>{formatCurrency(deal.amount)}</div>
                        </div>
                      )}
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
                      {[
                        { label: "Cambiar Estado", content: (
                          <select value={deal.stage} onChange={e => { handleDealStageChange(deal.id, e.target.value); setShowDealDetail({ ...deal, stage: e.target.value }); }} style={inputStyle}>
                            {DEAL_STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        )},
                        deal.loanAmount > 0 && { label: "Loan Amount", content: <div style={{ fontSize: 20, fontWeight: 700, fontFamily: "'Space Mono', monospace", color: "var(--accent)" }}>{formatCurrency(deal.loanAmount)}</div> },
                        deal.contact && { label: "Contacto", content: <div style={{ fontSize: 14 }}>👤 {deal.contact}</div> },
                        deal.property && { label: "Propiedad", content: <div style={{ fontSize: 14 }}>📍 {deal.property}</div> },
                        deal.closingDate && { label: "Fecha de Cierre", content: (
                          <div style={{ fontSize: 14 }}>
                            📅 {formatDate(deal.closingDate)}
                            {days !== null && !["Cerrado / Funded","Vencido / Lost"].includes(deal.stage) && (
                              <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 700, color: days < 0 ? "var(--red)" : days <= 7 ? "#f97316" : "var(--text-dim)" }}>
                                ({days < 0 ? `venció hace ${Math.abs(days)}d` : `${days}d restantes`})
                              </span>
                            )}
                          </div>
                        )},
                        { label: "Creado", content: <div style={{ fontSize: 13, color: "var(--text-dim)" }}>{formatDate(deal.createdAt?.split("T")[0])}</div> },
                      ].filter(Boolean).map((item, i) => (
                        <div key={i} style={{ background: "var(--card-hover)", borderRadius: 10, padding: "12px 14px" }}>
                          <div style={{ fontSize: 10, color: "var(--text-dim)", marginBottom: 6, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 }}>{item.label}</div>
                          {item.content}
                        </div>
                      ))}
                    </div>

                    {deal.notes && (
                      <div style={{ background: "var(--card-hover)", borderRadius: 10, padding: "12px 14px", marginBottom: 16 }}>
                        <div style={{ fontSize: 10, color: "var(--text-dim)", marginBottom: 6, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 }}>Notas</div>
                        <p style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text)", whiteSpace: "pre-wrap" }}>{deal.notes}</p>
                      </div>
                    )}

                    <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={() => { setEditDeal(deal); setShowDealDetail(null); setShowDealModal(true); }} style={btnPrimary}>Editar Deal</button>
                      <button onClick={() => handleDeleteDeal(deal.id)} style={{ ...btnSecondary, color: "var(--red)", borderColor: "rgba(239,68,68,0.3)" }}>Eliminar</button>
                    </div>
                  </div>
                );
              })()}
            </Modal>
          </div>
        )}

        {/* ═══ PARTNER ═══ */}
        {tab === "partner" && (
          <div className="fade-in">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>Mi Participación — {filterYear}</h2>
              <select value={filterYear} onChange={e => setFilterYear(parseInt(e.target.value))} style={{ ...inputStyle, width: "auto" }}>
                {years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>

            {/* Tier Cards */}
            <div style={{ background: "var(--card)", borderRadius: 12, padding: 24, border: "1px solid var(--border)", marginBottom: 16 }}>
              <h3 style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 16 }}>Esquema Escalonado</h3>
              <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
                {[
                  { range: "$0 – $100K", pct: "10%", active: annualRevenue <= 100000 && annualRevenue > 0 },
                  { range: "$100K – $200K", pct: "15%", active: annualRevenue > 100000 && annualRevenue <= 200000 },
                  { range: "$200K+", pct: "20%", active: annualRevenue > 200000 },
                ].map((t, i) => (
                  <div key={i} style={{
                    flex: 1, minWidth: 130, padding: "16px 14px", borderRadius: 10,
                    background: t.active ? "var(--accent-dim)" : "var(--card-hover)",
                    border: `2px solid ${t.active ? "var(--accent)" : "var(--border)"}`,
                    textAlign: "center", transition: "all 0.2s",
                  }}>
                    <div style={{ fontSize: 30, fontWeight: 700, color: t.active ? "var(--accent)" : "var(--text-dim)", fontFamily: "'Space Mono', monospace" }}>{t.pct}</div>
                    <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 4 }}>{t.range}</div>
                    {t.active && <div style={{ fontSize: 10, color: "var(--accent)", marginTop: 6, fontWeight: 600 }}>← TIER ACTUAL</div>}
                  </div>
                ))}
              </div>

              {/* Progress bar */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Progreso anual</span>
                  <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "'Space Mono', monospace", color: "var(--accent)" }}>{formatCurrency(annualRevenue)}</span>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: "var(--card-hover)", overflow: "hidden" }}>
                  <div style={{ height: "100%", borderRadius: 4, width: `${Math.min((annualRevenue / 300000) * 100, 100)}%`, background: "linear-gradient(90deg, #0ea5e9, #8b5cf6)", transition: "width 0.5s ease" }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                  {["$0","$100K","$200K","$300K"].map(l => <span key={l} style={{ fontSize: 10, color: "var(--text-dim)" }}>{l}</span>)}
                </div>
              </div>
              {tier.next && (
                <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 10 }}>
                  Faltan <strong style={{ color: "var(--accent)" }}>{formatCurrency(tier.next - annualRevenue)}</strong> para pasar al {tier.pct + 5}%
                </div>
              )}
            </div>

            {/* Detalle */}
            <div className="grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <div style={{ background: "var(--card)", borderRadius: 12, padding: 24, border: "1px solid var(--border)" }}>
                <h3 style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 16 }}>Cálculo Detallado</h3>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <tbody>
                    {[
                      { label: "Primeros $100K × 10%", value: Math.min(annualRevenue, 100000) * 0.10 },
                      { label: "$100K–$200K × 15%", value: Math.max(0, Math.min(annualRevenue - 100000, 100000)) * 0.15 },
                      { label: "Excedente $200K × 20%", value: Math.max(0, annualRevenue - 200000) * 0.20 },
                    ].map((row, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid var(--border)" }}>
                        <td style={{ padding: "9px 0", fontSize: 13, color: "var(--text-dim)" }}>{row.label}</td>
                        <td style={{ padding: "9px 0", fontSize: 13, fontWeight: 700, textAlign: "right", fontFamily: "'Space Mono', monospace", color: row.value > 0 ? "var(--text)" : "var(--text-dim)" }}>{formatCurrency(row.value)}</td>
                      </tr>
                    ))}
                    <tr>
                      <td style={{ padding: "14px 0 0", fontSize: 15, fontWeight: 700 }}>Total a retirar</td>
                      <td style={{ padding: "14px 0 0", fontSize: 24, fontWeight: 700, textAlign: "right", fontFamily: "'Space Mono', monospace", color: "var(--green)" }}>{formatCurrency(partnerShare)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style={{ background: "var(--card)", borderRadius: 12, padding: 24, border: "1px solid var(--border)" }}>
                <h3 style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 16 }}>Mi Parte por Categoría</h3>
                {CATEGORIES.map(cat => {
                  const catTotal = invoices.filter(i => new Date(i.date).getFullYear() === filterYear && i.category === cat).reduce((s, i) => s + i.amount, 0);
                  if (catTotal === 0) return null;
                  const catShare = annualRevenue > 0 ? (catTotal / annualRevenue) * partnerShare : 0;
                  return (
                    <div key={cat} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 2, background: CAT_COLORS[cat], flexShrink: 0 }} />
                        <span style={{ fontSize: 12, color: "var(--text-dim)" }}>{cat}</span>
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "'Space Mono', monospace" }}>{formatCurrency(catShare)}</span>
                    </div>
                  );
                })}
                {CATEGORIES.every(cat => invoices.filter(i => new Date(i.date).getFullYear() === filterYear && i.category === cat).reduce((s, i) => s + i.amount, 0) === 0) && (
                  <p style={{ fontSize: 13, color: "var(--text-dim)", textAlign: "center", padding: 24 }}>Cargá facturas para ver el desglose</p>
                )}
              </div>
            </div>

            {/* Evolución mensual */}
            <div style={{ background: "var(--card)", borderRadius: 12, padding: 24, border: "1px solid var(--border)", marginTop: 14 }}>
              <h3 style={{ fontSize: 11, fontWeight: 700, color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 16 }}>Evolución Mensual — Mi Parte</h3>
              {(() => {
                let cumulative = 0;
                const monthlyPartner = monthly.map(m => {
                  const prev = cumulative; cumulative += m;
                  return calcPartnerShare(cumulative) - calcPartnerShare(prev);
                });
                return <BarChart height={150} data={monthlyPartner.map((v, i) => ({ label: MONTHS[i], value: v, color: "#8b5cf6" }))} />;
              })()}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </React.StrictMode>
);
