const KEY = "gestao_salao_v2";
const LANDLORD_SIGNATURE_KEY = "gestao_salao_landlord_signature";
const AUTH_KEY = "gestao_salao_auth";
const SESSION_KEY = "gestao_salao_session";
const AUTO_BACKUP_ENABLED_KEY = "gestao_salao_auto_backup_enabled";
const AUTO_BACKUP_DATA_KEY = "gestao_salao_auto_backup_data";
const CHECKOUT_ITEMS = [
  "Salão entregue limpo",
  "Cozinha conferida",
  "Banheiros conferidos",
  "Mesas e cadeiras conferidas",
  "Freezer/geladeira conferidos",
  "Churrasqueira conferida",
  "Brinquedos conferidos",
  "Luzes desligadas",
  "Portões/portas fechados",
  "Chave devolvida",
  "Houve ocorrência?",
  "Observações gerais"
];
let storageLoadError = false;
const data = safeNormalize(load());
let cursor = new Date();
cursor.setDate(1);
let drawing = false;
let signatureDirty = false;
let currentSignature = "";
let landlordDrawing = false;
let landlordSignatureDirty = false;
let currentLandlordSignature = localStorage.getItem(LANDLORD_SIGNATURE_KEY) || "";
let currentPreviewContractId = "";
let currentFinanceDetailId = "";
let currentBudgetId = "";
let currentBudgetWhatsAppMessage = "";
let currentBudgetPreviewId = "";
let currentBudgetApprovalId = "";
let currentCheckoutOccurrences = [];

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);
const els = {
  title: $("#title"),
  loginForm: $("#loginForm"),
  loginUser: $("#loginUser"),
  loginPassword: $("#loginPassword"),
  loginHelp: $("#loginHelp"),
  loginMessage: $("#loginMessage"),
  contractList: $("#contractList"),
  contractFilter: $("#contractFilter"),
  supplierList: $("#supplierList"),
  supplierSearch: $("#supplierSearch"),
  supplierDialog: $("#supplierDialog"),
  supplierForm: $("#supplierForm"),
  toyList: $("#toyList"),
  toySearch: $("#toySearch"),
  toyDialog: $("#toyDialog"),
  toyForm: $("#toyForm"),
  budgetApprovalDialog: $("#budgetApprovalDialog"),
  budgetApprovalForm: $("#budgetApprovalForm"),
  budgetItems: $("#budgetItems"),
  savedBudgetsList: $("#savedBudgetsList"),
  contractDialog: $("#contractDialog"),
  contractForm: $("#contractForm"),
  liveContractPreview: $("#liveContractPreview"),
  landlordSignaturePreview: $("#landlordSignaturePreview"),
  landlordSignatureDialog: $("#landlordSignatureDialog"),
  landlordSignatureCanvas: $("#landlordSignatureCanvas"),
  previewDialog: $("#previewDialog"),
  savedContractPreview: $("#savedContractPreview"),
  clearDataDialog: $("#clearDataDialog"),
  canvas: $("#signatureCanvas"),
  calendarGrid: $("#calendarGrid"),
  monthLabel: $("#monthLabel"),
  calendarDialog: $("#calendarDialog"),
  calendarForm: $("#calendarForm"),
  checkoutPendingList: $("#checkoutPendingList"),
  checkoutFutureList: $("#checkoutFutureList"),
  checkoutHistoryList: $("#checkoutHistoryList"),
  checkoutDialog: $("#checkoutDialog"),
  checkoutForm: $("#checkoutForm"),
  financeRows: $("#financeRows"),
  financeDialog: $("#financeDialog"),
  financeForm: $("#financeForm"),
  fixedCostList: $("#fixedCostList"),
  fixedCostDialog: $("#fixedCostDialog"),
  fixedCostForm: $("#fixedCostForm"),
  financeDetailDialog: $("#financeDetailDialog"),
  financeDetailContent: $("#financeDetailContent"),
  budgetWhatsAppDialog: $("#budgetWhatsAppDialog"),
  budgetPreviewDialog: $("#budgetPreviewDialog"),
  backupFile: $("#backupFile"),
  autoBackupToggle: $("#autoBackupToggle"),
  toast: $("#toast")
};
const ctx = els.canvas.getContext("2d");
const landlordCtx = els.landlordSignatureCanvas.getContext("2d");

function emptyData() {
  return { contracts: [], calendar: {}, finance: [], fixedCosts: [], suppliers: [], toys: [], budgetDraft: {}, budgets: [], clients: [], checkouts: [] };
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || emptyData();
  } catch (error) {
    storageLoadError = true;
    console.error("Não foi possível ler os dados salvos. O sistema não irá sobrescrever o localStorage automaticamente.", error);
    return emptyData();
  }
}

function safeNormalize(saved) {
  try {
    return normalize(saved);
  } catch (error) {
    storageLoadError = true;
    console.error("Não foi possível normalizar os dados salvos. O sistema não irá sobrescrever o localStorage automaticamente.", error);
    return normalize(emptyData());
  }
}

async function hashText(value) {
  if (window.crypto?.subtle) {
    const bytes = new TextEncoder().encode(value);
    const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hashBuffer)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return btoa(unescape(encodeURIComponent(value)));
}

function getAuthConfig() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY)) || null;
  } catch {
    return null;
  }
}

function isAuthenticated() {
  return sessionStorage.getItem(SESSION_KEY) === "active";
}

function setAuthUi() {
  const hasAuth = Boolean(getAuthConfig());
  els.loginHelp.textContent = hasAuth
    ? "Entre com seu usuário e senha para acessar o sistema."
    : "Crie o usuário e senha do administrador para proteger este sistema neste navegador.";
  $("#loginSubmit").textContent = hasAuth ? "Entrar" : "Criar acesso";
  document.body.classList.toggle("locked", !isAuthenticated());
}

async function handleLogin(event) {
  event.preventDefault();
  const username = els.loginUser.value.trim();
  const password = els.loginPassword.value;
  els.loginMessage.textContent = "";
  if (!username || !password) return;

  const existing = getAuthConfig();
  const passwordHash = await hashText(`${username}:${password}`);
  if (!existing) {
    localStorage.setItem(AUTH_KEY, JSON.stringify({ username, passwordHash, createdAt: new Date().toISOString() }));
    sessionStorage.setItem(SESSION_KEY, "active");
    els.loginForm.reset();
    setAuthUi();
    toast("Acesso criado com segurança.");
    return;
  }

  if (existing.username === username && existing.passwordHash === passwordHash) {
    sessionStorage.setItem(SESSION_KEY, "active");
    els.loginForm.reset();
    setAuthUi();
    toast("Login realizado.");
    return;
  }

  els.loginMessage.textContent = "Usuário ou senha incorretos.";
}

function logout() {
  sessionStorage.removeItem(SESSION_KEY);
  setAuthUi();
}

function normalize(saved) {
  const safe = saved && typeof saved === "object" ? saved : {};
  const suppliers = Array.isArray(safe.suppliers) ? safe.suppliers.map(normalizeSupplier) : [];
  return {
    contracts: Array.isArray(safe.contracts) ? safe.contracts.map(normalizeContract) : [],
    calendar: normalizeCalendar(safe.calendar),
    finance: Array.isArray(safe.finance) ? safe.finance.map(normalizeFinance) : [],
    fixedCosts: Array.isArray(safe.fixedCosts) ? safe.fixedCosts.map(normalizeFixedCost) : [],
    suppliers,
    toys: Array.isArray(safe.toys) ? safe.toys.map(normalizeToy) : [],
    budgetDraft: normalizeBudgetDraft(safe.budgetDraft, suppliers),
    budgets: Array.isArray(safe.budgets) ? safe.budgets.map((budget) => normalizeSavedBudget(budget, suppliers)) : [],
    clients: Array.isArray(safe.clients) ? safe.clients.map(normalizeClientHistory) : [],
    checkouts: Array.isArray(safe.checkouts) ? safe.checkouts.map(normalizeCheckout) : []
  };
}

function normalizeContract(contract) {
  return {
    id: contract.id || uid("contract"),
    landlordName: contract.landlordName || "",
    landlordDocument: contract.landlordDocument || "",
    landlordAddress: contract.landlordAddress || "",
    clientName: contract.clientName || contract.client || "",
    clientCpf: contract.clientCpf || contract.cpf || "",
    clientPhone: contract.clientPhone || contract.phone || "",
    startDate: contract.startDate || contract.date || "",
    endDate: contract.endDate || contract.date || contract.startDate || "",
    totalValue: Number(contract.totalValue ?? contract.value ?? 0),
    depositValue: Number(contract.depositValue ?? 0),
    landlordSignature: contract.landlordSignature || "",
    signature: contract.signature || ""
  };
}

function normalizeCalendar(calendar) {
  if (!calendar || typeof calendar !== "object") return {};
  return Object.fromEntries(Object.entries(calendar).map(([date, item]) => [date, {
    date: item.date || date,
    status: item.status || "available",
    payment: item.payment || "unpaid",
    client: item.client || "",
    notes: item.notes || "",
    contractId: item.contractId || "",
    budgetId: item.budgetId || "",
    clientPhone: item.clientPhone || "",
    partyType: item.partyType || "",
    toyUsage: item.toyUsage || "",
    toyAdjustments: normalizeToyAdjustments(item.toyAdjustments),
    depositValue: Number(item.depositValue || 0),
    totalValue: Number(item.totalValue || 0)
  }]));
}

function normalizeFinance(item) {
  return {
    id: item.id || uid("finance"),
    date: item.date || new Date().toISOString().slice(0, 10),
    type: item.type || "income",
    description: item.description || "",
    value: Number(item.value || 0),
    client: item.client || "",
    phone: item.phone || "",
    contractId: item.contractId || "",
    budgetId: item.budgetId || "",
    calendarId: item.calendarId || "",
    source: item.source || "manual",
    autoKind: item.autoKind || "",
    paymentStatus: item.paymentStatus || "received",
    paymentMethod: item.paymentMethod || "",
    paymentNotes: item.paymentNotes || "",
    budgetCostTotal: Number(item.budgetCostTotal || 0),
    budgetProfit: Number(item.budgetProfit || 0),
    budgetMargin: Number(item.budgetMargin || 0)
  };
}

function normalizeSupplier(item) {
  const cost = Number(item.cost || item.unitCost || 0);
  const margin = Number(item.margin || 0);
  return {
    id: item.id || uid("supplier"),
    supplierName: item.supplierName || item.name || "",
    phone: item.phone || "",
    productName: item.productName || item.product || "",
    category: item.category || "alimentação",
    unit: item.unit || "unidade",
    cost,
    margin,
    finalPrice: Number(item.finalPrice || cost + (cost * margin / 100))
  };
}

function normalizeFixedCost(item) {
  return {
    id: item.id || uid("fixedcost"),
    name: item.name || "",
    category: item.category || "outro",
    value: Number(item.value || 0),
    dueDay: Number(item.dueDay || 1),
    recurrence: item.recurrence || "monthly",
    status: item.status || "pending",
    notes: item.notes || "",
    createdAt: item.createdAt || new Date().toISOString()
  };
}

function normalizeToy(item) {
  return {
    id: item.id || uid("toy"),
    name: item.name || "",
    description: item.description || "",
    defaultAdjustment: Number(item.defaultAdjustment || 0),
    status: item.status || "Disponível",
    notes: item.notes || ""
  };
}

function normalizeBudgetDraft(draft, suppliers = data.suppliers) {
  const safe = draft && typeof draft === "object" ? draft : {};
  return {
    clientName: safe.clientName || "",
    clientPhone: safe.clientPhone || "",
    eventDate: safe.eventDate || "",
    partyType: safe.partyType || "Aniversário infantil",
    toyUsage: safe.toyUsage || "Com todos os brinquedos",
    notes: safe.notes || "",
    adjustments: normalizeBudgetAdjustments(safe.adjustments),
    toyAdjustments: normalizeToyAdjustments(safe.toyAdjustments),
    items: Array.isArray(safe.items) ? safe.items.map((item) => normalizeBudgetItem(item, suppliers)) : []
  };
}

function normalizeBudgetAdjustments(adjustments) {
  const safe = adjustments && typeof adjustments === "object" ? adjustments : {};
  return {
    globalDiscountPercent: Number(safe.globalDiscountPercent || 0),
    globalDiscountValue: Number(safe.globalDiscountValue || 0),
    globalMarginPercent: Number(safe.globalMarginPercent || 0)
  };
}

function normalizeBudgetItem(item, suppliers = data.suppliers) {
  const supplier = item?.supplierId ? suppliers.find((entry) => entry.id === item.supplierId) : null;
  const quantity = Number(item?.quantity || 0);
  const costUnitPrice = Number(item?.costUnitPrice ?? supplier?.cost ?? 0);
  const saleUnitPrice = Number(item?.saleUnitPrice ?? item?.unitPrice ?? supplier?.finalPrice ?? 0);
  const marginPercent = Number(item?.marginPercent ?? supplier?.margin ?? 0);
  const saleSubtotal = Number(item?.saleSubtotal ?? saleUnitPrice * quantity);
  const discountValue = Number(item?.discountValue || 0);
  const discountPercent = Number(item?.discountPercent ?? (saleSubtotal > 0 ? (discountValue / saleSubtotal) * 100 : 0));
  const totalFinal = Number(item?.totalFinal ?? Math.max(0, saleSubtotal - discountValue));
  const costTotal = Number(item?.costTotal ?? costUnitPrice * quantity);
  const lucroItem = Number(item?.lucroItem ?? totalFinal - costTotal);
  const margemRealItem = Number(item?.margemRealItem ?? (totalFinal > 0 ? (lucroItem / totalFinal) * 100 : 0));
  return {
    supplierId: item?.supplierId || "",
    productName: item?.productName || "",
    quantity,
    unit: item?.unit || supplier?.unit || "",
    costUnitPrice,
    saleUnitPrice,
    unitPrice: saleUnitPrice,
    marginPercent,
    discountValue,
    discountPercent,
    saleSubtotal,
    subtotal: totalFinal,
    totalFinal,
    costTotal,
    lucroItem,
    margemRealItem
  };
}

function normalizeToyAdjustments(items) {
  const source = Array.isArray(items) ? items : [];
  return source.map((item) => ({
    toyId: item.toyId || "",
    name: item.name || "",
    selected: Boolean(item.selected),
    value: Number(item.value || 0)
  }));
}

function budgetItemUnit(item) {
  if (item.unit) return item.unit;
  const byId = item.supplierId ? data.suppliers.find((supplier) => supplier.id === item.supplierId) : null;
  if (byId?.unit) return byId.unit;
  const byName = data.suppliers.find((supplier) => supplier.productName.trim().toLowerCase() === String(item.productName || "").trim().toLowerCase());
  return byName?.unit || "";
}

function formatBudgetQuantity(item) {
  const unit = budgetItemUnit(item);
  return unit ? `${item.quantity} ${unit}` : String(item.quantity);
}

function normalizeSavedBudget(budget, suppliers = data.suppliers) {
  const safe = budget && typeof budget === "object" ? budget : {};
  const normalizedDraft = normalizeBudgetDraft(safe, suppliers);
  const totals = budgetDraftTotals(normalizedDraft, suppliers);
  return {
    id: safe.id || uid("budget"),
    codigoOrcamento: safe.codigoOrcamento || "",
    clientName: normalizedDraft.clientName,
    clientPhone: normalizedDraft.clientPhone,
    eventDate: normalizedDraft.eventDate,
    partyType: normalizedDraft.partyType,
    toyUsage: normalizedDraft.toyUsage,
    notes: normalizedDraft.notes,
    adjustments: normalizedDraft.adjustments,
    toyAdjustments: normalizedDraft.toyAdjustments,
    items: normalizedDraft.items,
    costTotal: Number(safe.costTotal ?? totals.costTotal),
    totalBruto: Number(safe.totalBruto ?? totals.totalBruto),
    descontoTotal: Number(safe.descontoTotal ?? totals.descontoTotal),
    total: Number(safe.total ?? safe.totalFinal ?? totals.totalFinal),
    totalFinal: Number(safe.totalFinal ?? safe.total ?? totals.totalFinal),
    lucroPrevisto: Number(safe.lucroPrevisto ?? totals.lucroPrevisto),
    margemReal: Number(safe.margemReal ?? totals.margemReal),
    createdAt: safe.createdAt || new Date().toISOString(),
    status: safe.status || "Pendente",
    eventDateKey: safe.eventDateKey || "",
    financeIds: Array.isArray(safe.financeIds) ? safe.financeIds : [],
    paymentMethod: safe.paymentMethod || "",
    paymentNotes: safe.paymentNotes || "",
    entryAmount: Number(safe.entryAmount || 0),
    remainingAmount: Number(safe.remainingAmount ?? Number(safe.total || 0))
  };
}

function nextBudgetCode() {
  const highest = data.budgets.reduce((max, item) => {
    const match = String(item.codigoOrcamento || "").match(/^ORÇ-(\d{4,})$/);
    if (!match) return max;
    return Math.max(max, Number(match[1]));
  }, 0);
  return `ORÇ-${String(highest + 1).padStart(4, "0")}`;
}

function budgetDisplayCode(budget) {
  if (budget?.codigoOrcamento) return budget.codigoOrcamento;
  return "Orçamento sem código";
}

function ensureBudgetCodes() {
  let highest = data.budgets.reduce((max, item) => {
    const match = String(item.codigoOrcamento || "").match(/^ORÇ-(\d{4,})$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  [...data.budgets]
    .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")))
    .forEach((budget) => {
      if (budget.codigoOrcamento) return;
      highest += 1;
      budget.codigoOrcamento = `ORÇ-${String(highest).padStart(4, "0")}`;
    });
}

function normalizeClientHistory(client) {
  return {
    phone: client.phone || "",
    name: client.name || "",
    budgets: Array.isArray(client.budgets) ? client.budgets : [],
    approvedBudgets: Array.isArray(client.approvedBudgets) ? client.approvedBudgets : [],
    events: Array.isArray(client.events) ? client.events : [],
    totalContracted: Number(client.totalContracted || 0)
  };
}

function normalizeCheckout(item = {}) {
  const checklist = CHECKOUT_ITEMS.map((label) => {
    const saved = Array.isArray(item.checklist) ? item.checklist.find((entry) => entry.label === label) : null;
    return { label, value: saved?.value || "ok" };
  });
  return {
    id: item.id || uid("checkout"),
    reservationId: item.reservationId || item.calendarId || "",
    clientName: item.clientName || "",
    clientPhone: item.clientPhone || "",
    eventDate: item.eventDate || "",
    status: item.status || "draft",
    checklist,
    occurrences: Array.isArray(item.occurrences) ? item.occurrences.map(normalizeOccurrence) : [],
    notes: item.notes || "",
    responsible: item.responsible || "",
    createdAt: item.createdAt || new Date().toISOString(),
    updatedAt: item.updatedAt || new Date().toISOString(),
    finishedAt: item.finishedAt || ""
  };
}

function normalizeOccurrence(item = {}) {
  return {
    id: item.id || uid("occurrence"),
    type: item.type || "",
    description: item.description || "",
    value: Number(item.value || 0),
    status: item.status || "Aberta"
  };
}

function isAutoBackupEnabled() {
  return localStorage.getItem(AUTO_BACKUP_ENABLED_KEY) === "true";
}

function setAutoBackupEnabled(enabled) {
  localStorage.setItem(AUTO_BACKUP_ENABLED_KEY, String(Boolean(enabled)));
  if (els.autoBackupToggle) els.autoBackupToggle.checked = Boolean(enabled);
}

function backupSnapshotPayload() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
    landlordSignature: getSavedLandlordSignature()
  };
}

function saveAutomaticBackupSnapshot() {
  if (!isAutoBackupEnabled()) return;
  localStorage.setItem(AUTO_BACKUP_DATA_KEY, JSON.stringify(backupSnapshotPayload()));
}

function save() {
  if (storageLoadError) {
    toast("Dados salvos não foram carregados com segurança. Exporte/importe um backup antes de salvar alterações.");
    return;
  }
  localStorage.setItem(KEY, JSON.stringify(data));
  saveAutomaticBackupSnapshot();
  render();
}

function persistOnly() {
  if (storageLoadError) return;
  localStorage.setItem(KEY, JSON.stringify(data));
}

function uid(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function money(value) {
  return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function dateLabel(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
}

function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function localDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function contractDates(contract) {
  if (!contract.startDate || !contract.endDate) return [];
  const start = localDate(contract.startDate);
  const end = localDate(contract.endDate);
  if (end < start) return [contract.startDate];
  const dates = [];
  const current = new Date(start);
  while (current <= end) {
    dates.push(dateKey(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

function html(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function valueOrPlaceholder(value, placeholder) {
  const text = String(value ?? "").trim();
  return text || placeholder;
}

function dateOrPlaceholder(value, placeholder) {
  return value ? dateLabel(value) : placeholder;
}

function moneyOrPlaceholder(value, placeholder) {
  return Number.isFinite(Number(value)) && String(value) !== "" ? money(value) : placeholder;
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => els.toast.classList.remove("show"), 2400);
}

function getSavedLandlordSignature() {
  return localStorage.getItem(LANDLORD_SIGNATURE_KEY) || "";
}

function saveLandlordSignature(signature) {
  currentLandlordSignature = signature;
  localStorage.setItem(LANDLORD_SIGNATURE_KEY, signature);
  renderLandlordSignaturePreview();
}

function deleteSavedLandlordSignature() {
  currentLandlordSignature = "";
  localStorage.removeItem(LANDLORD_SIGNATURE_KEY);
  renderLandlordSignaturePreview();
}

function renderLandlordSignaturePreview() {
  const signature = getSavedLandlordSignature();
  els.landlordSignaturePreview.classList.toggle("empty-signature", !signature);
  els.landlordSignaturePreview.innerHTML = signature
    ? `<img src="${signature}" alt="Assinatura do locador salva" />`
    : "Nenhuma assinatura salva";
}

function findContract(id) {
  return data.contracts.find((item) => item.id === id);
}

function paymentFromContract(contract) {
  if (contract.depositValue >= contract.totalValue && contract.totalValue > 0) return "paid";
  if (contract.depositValue > 0) return "partial";
  return "unpaid";
}

function receivedFinanceItems(items) {
  return items.filter((item) => item.paymentStatus !== "pending");
}

function pendingFinanceItems(items = data.finance) {
  return items.filter((item) => item.paymentStatus === "pending");
}

function monthStartDate(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber - 1, 1);
}

function fixedCostAppliesToMonth(item, month) {
  const target = monthStartDate(month);
  const created = new Date(item.createdAt || new Date().toISOString());
  const createdMonth = `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, "0")}`;
  if (month < createdMonth) return false;
  if (item.recurrence === "single") return month === createdMonth;
  if (item.recurrence === "annual") return target.getMonth() === created.getMonth();
  return true;
}

function fixedCostsForMonth(month = monthKey()) {
  return data.fixedCosts.filter((item) => fixedCostAppliesToMonth(item, month));
}

function fixedCostTotals(month = monthKey()) {
  const items = fixedCostsForMonth(month);
  const paid = items.filter((item) => item.status === "paid");
  const pending = items.filter((item) => item.status === "pending");
  return {
    items,
    paid,
    pending,
    total: totalValue(items),
    paidTotal: totalValue(paid),
    pendingTotal: totalValue(pending)
  };
}

function totalValue(items) {
  return items.reduce((sum, item) => sum + Number(item.value || 0), 0);
}

function receivablesByClient(items = pendingFinanceItems()) {
  const grouped = new Map();
  items.forEach((item) => {
    const client = financeClientName(item) || "Cliente não informado";
    grouped.set(client, (grouped.get(client) || 0) + Number(item.value || 0));
  });
  return [...grouped.entries()].sort((a, b) => b[1] - a[1]);
}

function financeStatusText(item) {
  return { paid: "Pago", partial: "Parcial", pending: "Pendente" }[financeStatusValue(item)] || "Pago";
}

function financeStatusValue(item) {
  if (item.paymentStatus === "pending") return "pending";
  const calendar = item.calendarId ? data.calendar[item.calendarId] : null;
  if (calendar?.payment === "partial") return "partial";
  return "paid";
}

function financeOriginText(item) {
  if (item.source?.startsWith("contract")) return "Contrato";
  if (item.source?.startsWith("calendar")) return "Calendário";
  if (item.source?.startsWith("budget")) return "Orçamento";
  return "Manual";
}

function financeClientName(item) {
  if (item.contractId) return findContract(item.contractId)?.clientName || "";
  if (item.calendarId) return data.calendar[item.calendarId]?.client || "";
  return item.client || "";
}

function financeDetailRows(item) {
  const rows = [
    ["Data", dateLabel(item.date)],
    ["Tipo", item.type === "income" ? "Entrada" : "Saída"],
    ["Valor", money(item.value)],
    ["Descrição", item.description],
    ["Cliente", financeClientName(item) || "Não informado"],
    ["Telefone", item.phone || "-"],
    ["Origem", financeOriginText(item)],
    ["Status", financeStatusText(item)]
  ];
  if (item.contractId) rows.push(["Contrato vinculado", findContract(item.contractId)?.clientName || item.contractId]);
  if (item.calendarId) rows.push(["Agendamento vinculado", dateLabel(item.calendarId)]);
  if (item.budgetId) rows.push(["Orçamento vinculado", budgetDisplayCode(findBudget(item.budgetId) || { codigoOrcamento: item.budgetId })]);
  if (item.budgetCostTotal) rows.push(["Custo total do orçamento", money(item.budgetCostTotal)]);
  if (item.budgetProfit || item.budgetProfit === 0) rows.push(["Lucro previsto", money(item.budgetProfit)]);
  if (item.budgetMargin || item.budgetMargin === 0) rows.push(["Margem real", `${Number(item.budgetMargin).toFixed(2)}%`]);
  if (item.paymentMethod) rows.push(["Forma de pagamento", item.paymentMethod]);
  if (item.paymentNotes) rows.push(["Observações do pagamento", item.paymentNotes]);
  return rows;
}

function openFinanceDetail(id) {
  const item = data.finance.find((entry) => entry.id === id);
  if (!item) return;
  currentFinanceDetailId = id;
  els.financeDetailContent.innerHTML = `
    <div class="detail-grid">
      ${financeDetailRows(item).map(([label, value]) => `
        <div class="detail-row"><span>${html(label)}</span><strong>${html(value)}</strong></div>
      `).join("")}
    </div>
  `;
  const originBtn = $("#financeDetailOriginBtn");
  originBtn.style.display = item.contractId || item.calendarId || item.budgetId ? "inline-flex" : "none";
  originBtn.dataset.openContract = item.contractId || "";
  originBtn.dataset.openCalendar = item.calendarId || "";
  originBtn.dataset.previewBudget = item.budgetId || "";
  $("#registerPartialPayment").style.display = item.paymentStatus === "pending" ? "inline-flex" : "none";
  els.financeDetailDialog.showModal();
}

function registerPaymentForPending() {
  const item = data.finance.find((entry) => entry.id === currentFinanceDetailId);
  if (!item || item.paymentStatus !== "pending") return;
  const raw = prompt(`Valor recebido de ${financeClientName(item) || "cliente"}:`, String(item.value));
  if (raw === null) return;
  const amount = Number(String(raw).replace(",", "."));
  if (!Number.isFinite(amount) || amount <= 0) {
    toast("Informe um valor válido.");
    return;
  }
  const paid = Math.min(amount, Number(item.value));
  if (paid >= Number(item.value)) {
    item.paymentStatus = "received";
    item.description = item.description.replace("Valor restante", "Valor recebido");
    if (item.calendarId && data.calendar[item.calendarId]) data.calendar[item.calendarId].payment = "paid";
  } else if (item.calendarId && data.calendar[item.calendarId]) {
    data.finance.push(normalizeFinance({
      id: uid("finance"),
      date: new Date().toISOString().slice(0, 10),
      type: "income",
      description: `Pagamento parcial - ${item.description}`,
      value: paid,
      client: financeClientName(item),
      contractId: item.contractId,
      calendarId: item.calendarId,
      source: item.source?.startsWith("calendar") ? "calendar_payment" : item.source?.startsWith("contract") ? "contract_payment" : "manual",
      autoKind: "partial_payment",
      paymentStatus: "received"
    }));
    item.value = Number(item.value) - paid;
    data.calendar[item.calendarId].payment = "partial";
  } else {
    data.finance.push(normalizeFinance({
      id: uid("finance"),
      date: new Date().toISOString().slice(0, 10),
      type: "income",
      description: `Pagamento parcial - ${item.description}`,
      value: paid,
      client: financeClientName(item),
      contractId: item.contractId,
      calendarId: item.calendarId,
      source: item.source?.startsWith("calendar") ? "calendar_payment" : item.source?.startsWith("contract") ? "contract_payment" : "manual",
      autoKind: "partial_payment",
      paymentStatus: "received"
    }));
    item.value = Number(item.value) - paid;
  }
  if (item.budgetId) syncApprovedBudgetPaymentState(item.budgetId);
  save();
  openFinanceDetail(item.id);
  toast("Pagamento registrado.");
}

function syncCalendarDay(date, item) {
  removeCalendarSync(date);
  if (item.contractId || item.status !== "rented") return;

  const total = Number(item.totalValue || 0);
  const deposit = Math.max(0, Number(item.depositValue || 0));
  const remaining = Math.max(0, total - deposit);
  const depositStatus = item.payment === "unpaid" ? "pending" : "received";
  const remainingStatus = item.payment === "paid" ? "received" : "pending";
  const client = item.client || "Cliente sem nome";

  if (deposit > 0) {
    data.finance.push(normalizeFinance({
      id: `auto_calendar_deposit_${date}`,
      date,
      type: "income",
      description: `Sinal do agendamento - ${client}`,
      value: deposit,
      calendarId: date,
      source: "calendar",
      autoKind: "deposit",
      paymentStatus: depositStatus
    }));
  }

  if (remaining > 0) {
    data.finance.push(normalizeFinance({
      id: `auto_calendar_remaining_${date}`,
      date,
      type: "income",
      description: `Valor restante do agendamento - ${client}`,
      value: remaining,
      calendarId: date,
      source: "calendar",
      autoKind: "remaining",
      paymentStatus: remainingStatus
    }));
  }
}

function removeCalendarSync(date, removePayments = false) {
  data.finance = data.finance.filter((item) => {
    if (item.calendarId !== date) return true;
    return removePayments ? !item.source?.startsWith("calendar") : item.source !== "calendar";
  });
}

function syncContract(contract) {
  removeContractSync(contract.id);
  const payment = paymentFromContract(contract);
  contractDates(contract).forEach((date) => {
    data.calendar[date] = {
      date,
      status: "rented",
      payment,
      client: contract.clientName,
      notes: `Contrato automático de ${contract.clientName}. Valor: ${money(contract.totalValue)}. Sinal: ${money(contract.depositValue)}.`,
      contractId: contract.id,
      depositValue: contract.depositValue,
      totalValue: contract.totalValue
    };
  });
  const deposit = Math.max(0, Number(contract.depositValue || 0));
  const remaining = Math.max(0, Number(contract.totalValue || 0) - deposit);
  const entries = [];
  if (deposit > 0) {
    entries.push(normalizeFinance({
      id: `auto_deposit_${contract.id}`,
      date: contract.startDate,
      type: "income",
      description: `Sinal do contrato - ${contract.clientName}`,
      value: deposit,
      contractId: contract.id,
      source: "contract",
      autoKind: "deposit",
      paymentStatus: "received"
    }));
  }
  if (remaining > 0) {
    entries.push(normalizeFinance({
      id: `auto_remaining_${contract.id}`,
      date: contract.startDate,
      type: "income",
      description: `Valor restante do contrato - ${contract.clientName}`,
      value: remaining,
      contractId: contract.id,
      source: "contract",
      autoKind: "remaining",
      paymentStatus: payment === "paid" ? "received" : "pending"
    }));
  }
  data.finance.push(...entries);
}

function removeContractSync(contractId, removePayments = false) {
  Object.keys(data.calendar).forEach((date) => {
    if (data.calendar[date].contractId === contractId) delete data.calendar[date];
  });
  data.finance = data.finance.filter((item) => {
    if (item.contractId !== contractId) return true;
    return removePayments ? !item.source?.startsWith("contract") : item.source !== "contract";
  });
}

function openLinkedContract(contractId) {
  const contract = findContract(contractId);
  if (!contract) {
    toast("Contrato relacionado não encontrado.");
    return;
  }
  if (els.calendarDialog.open) els.calendarDialog.close();
  if (els.financeDialog.open) els.financeDialog.close();
  if (els.financeDetailDialog.open) els.financeDetailDialog.close();
  previewContract(contractId);
}

function render() {
  renderLandlordSignaturePreview();
  renderDashboard();
  renderContracts();
  renderCalendar();
  renderCheckout();
  renderFinance();
  renderFixedCosts();
  renderSuppliers();
  renderToys();
  renderBudget();
  renderReports();
}

function switchView(view) {
  $$(".nav").forEach((btn) => btn.classList.toggle("active", btn.dataset.view === view));
  $$(".view").forEach((section) => {
    const active = section.id === view;
    section.classList.toggle("active", active);
    if (active) els.title.textContent = section.dataset.title;
  });
  syncNavGroups(view);
}

function toggleNavGroup(button) {
  const group = button.closest(".nav-group");
  if (!group) return;
  const isOpen = group.dataset.open !== "false";
  group.dataset.open = String(!isOpen);
  button.setAttribute("aria-expanded", String(!isOpen));
}

function syncNavGroups(view) {
  $$(".nav-group").forEach((group) => {
    const hasActive = Boolean(group.querySelector(`.nav[data-view="${view}"]`));
    group.classList.toggle("has-active", hasActive);
    if (hasActive) {
      group.dataset.open = "true";
      group.querySelector("[data-nav-group]")?.setAttribute("aria-expanded", "true");
    }
  });
}

function renderDashboard() {
  const current = monthKey();
  const monthFinance = data.finance.filter((item) => item.date.startsWith(current));
  const receivedMonthFinance = receivedFinanceItems(monthFinance);
  const income = receivedMonthFinance.filter((item) => item.type === "income").reduce((sum, item) => sum + Number(item.value), 0);
  const pendingMonth = totalValue(pendingFinanceItems(monthFinance));
  const fixed = fixedCostTotals(current);
  $("#dashIncome").textContent = money(income);
  $("#dashReceivable").textContent = money(pendingMonth);
  $("#dashFixedCosts").textContent = money(fixed.total);
  $("#dashRealProfit").textContent = money(income - fixed.paidTotal);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcoming = Object.values(data.calendar)
    .filter((item) => item.status === "rented" && new Date(`${item.date}T00:00:00`) >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);
  $("#upcoming").innerHTML = upcoming.length ? upcoming.map((item) => `
    <div class="row"><div><strong>${html(item.client || "Cliente sem nome")}</strong><span>${dateLabel(item.date)} - ${payText(item.payment)}</span></div>${item.contractId ? `<button class="ghost small" data-open-contract="${item.contractId}">Ver contrato</button>` : `<span class="status rented">Alugado</span>`}</div>
  `).join("") : `<div class="empty">Nenhum aluguel futuro cadastrado.</div>`;

  const recent = [...data.finance].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  $("#recentFinance").innerHTML = recent.length ? recent.map((item) => `
    <div class="row"><div><strong>${html(item.description)}</strong><span>${dateLabel(item.date)} - ${money(item.value)}</span></div>${item.contractId ? `<button class="ghost small" data-open-contract="${item.contractId}">Ver contrato</button>` : `<strong class="${item.type}">${money(item.value)}</strong>`}</div>
  `).join("") : `<div class="empty">Nenhuma movimentação registrada.</div>`;

  const alerts = pendingFinanceItems()
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);
  $("#paymentAlerts").innerHTML = alerts.length ? alerts.map((item) => `
    <div class="row"><div><strong>${html(financeClientName(item) || "Cliente não informado")}</strong><span>${dateLabel(item.date)} - ${html(item.description)}</span></div><strong class="pending-amount">${money(item.value)}</strong></div>
  `).join("") : `<div class="empty">Nenhum pagamento pendente.</div>`;
}

function renderFixedCosts() {
  const selected = $("#fixedCostMonth").value || monthKey();
  if (!$("#fixedCostMonth").value) $("#fixedCostMonth").value = selected;
  const statusFilter = $("#fixedCostStatusFilter").value || "all";
  const monthItems = fixedCostsForMonth(selected)
    .filter((item) => statusFilter === "all" || item.status === statusFilter)
    .sort((a, b) => Number(a.dueDay) - Number(b.dueDay));
  const totals = fixedCostTotals(selected);
  $("#fixedCostMonthTotal").textContent = money(totals.total);
  $("#fixedCostMonthPaid").textContent = money(totals.paidTotal);
  $("#fixedCostMonthPending").textContent = money(totals.pendingTotal);
  els.fixedCostList.innerHTML = monthItems.length ? monthItems.map((item) => `
    <article class="card">
      <div>
        <h2>${html(item.name)}</h2>
        <p>${html(item.category)} | vencimento dia ${item.dueDay} | ${item.recurrence === "monthly" ? "mensal" : item.recurrence === "weekly" ? "semanal" : item.recurrence === "annual" ? "anual" : "único"}</p>
      </div>
      <div>
        <span class="pill ${item.status === "paid" ? "paid" : "pending"}">${item.status === "paid" ? "Pago" : "Pendente"}</span>
        <span class="pill">${money(item.value)}</span>
      </div>
      <div class="actions">
        <button class="ghost" data-edit-fixed-cost="${item.id}">Editar</button>
        <button class="danger ghost" data-delete-fixed-cost="${item.id}">Excluir</button>
      </div>
    </article>
  `).join("") : `<div class="empty">Nenhum custo fixo encontrado para os filtros atuais.</div>`;
}

function renderContracts() {
  const term = els.contractFilter.value.trim().toLowerCase();
  const contracts = data.contracts
    .filter((item) => (item.clientName || "").toLowerCase().includes(term))
    .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));
  els.contractList.innerHTML = contracts.length ? contracts.map((item) => `
    <article class="card">
      <div>
        <h2>${html(item.clientName)}</h2>
        <p>${html(item.clientCpf)} | ${html(item.clientPhone)}</p>
      </div>
      <div>
        <span class="pill">${dateOrPlaceholder(item.startDate, "Sem data")} até ${dateOrPlaceholder(item.endDate, "Sem data")}</span>
        <span class="pill">${money(item.totalValue)}</span>
        <span class="pill">${item.signature ? "Assinado" : "Sem assinatura"}</span>
      </div>
      <div class="actions">
        <button class="ghost" data-preview-contract="${item.id}">Visualizar</button>
        <button class="ghost" data-edit-contract="${item.id}">Editar</button>
        <button class="danger ghost" data-delete-contract="${item.id}">Excluir</button>
      </div>
    </article>
  `).join("") : `<div class="empty">Nenhum contrato encontrado.</div>`;
}

function calculateSupplierFinalPrice(cost, margin) {
  const numericCost = Number(cost || 0);
  const numericMargin = Number(margin || 0);
  return numericCost + (numericCost * numericMargin / 100);
}

function updateSupplierPricePreview() {
  const finalPrice = calculateSupplierFinalPrice($("#supplierCost").value, $("#supplierMargin").value);
  $("#supplierFinalPrice").value = money(finalPrice);
}

function renderSuppliers() {
  const term = els.supplierSearch.value.trim().toLowerCase();
  const items = data.suppliers
    .filter((item) => [item.supplierName, item.productName, item.category].some((value) => String(value).toLowerCase().includes(term)))
    .sort((a, b) => a.supplierName.localeCompare(b.supplierName));

  els.supplierList.innerHTML = items.length ? items.map((item) => `
    <article class="card">
      <div>
        <h2>${html(item.productName)}</h2>
        <p>${html(item.supplierName)}${item.phone ? ` | ${html(item.phone)}` : ""}</p>
      </div>
      <div>
        <span class="pill">${html(item.category)}</span>
        <span class="pill">${html(item.unit)}</span>
        <span class="pill">Custo: ${money(item.cost)}</span>
        <span class="pill">Margem: ${item.margin}%</span>
        <span class="pill">Final: ${money(item.finalPrice)}</span>
      </div>
      <div class="actions">
        <button class="ghost" data-edit-supplier="${item.id}">Editar</button>
        <button class="danger ghost" data-delete-supplier="${item.id}">Excluir</button>
      </div>
    </article>
  `).join("") : `<div class="empty">Nenhum fornecedor cadastrado.</div>`;
}

function openSupplier(item = null) {
  $("#supplierTitle").textContent = item ? "Editar fornecedor" : "Novo fornecedor";
  $("#supplierId").value = item?.id || "";
  $("#supplierName").value = item?.supplierName || "";
  $("#supplierPhone").value = item?.phone || "";
  $("#supplierProduct").value = item?.productName || "";
  $("#supplierCategory").value = item?.category || "alimentação";
  $("#supplierUnit").value = item?.unit || "unidade";
  $("#supplierCost").value = item?.cost || "";
  $("#supplierMargin").value = item?.margin || "";
  updateSupplierPricePreview();
  els.supplierDialog.showModal();
}

function renderToys() {
  const term = els.toySearch.value.trim().toLowerCase();
  const status = $("#toyStatusFilter").value;
  const items = data.toys
    .filter((item) => !term || item.name.toLowerCase().includes(term))
    .filter((item) => status === "all" || item.status === status)
    .sort((a, b) => a.name.localeCompare(b.name));

  els.toyList.innerHTML = items.length ? items.map((item) => `
    <article class="card">
      <div>
        <h2>${html(item.name)}</h2>
        <p>${html(item.description || "Sem descrição")}</p>
      </div>
      <div>
        <span class="pill">${html(item.status)}</span>
        <span class="pill">Ajuste padrão: ${money(item.defaultAdjustment)}</span>
      </div>
      ${item.notes ? `<p>${html(item.notes)}</p>` : ""}
      <div class="actions">
        <button class="ghost" data-edit-toy="${item.id}">Editar</button>
        <button class="danger ghost" data-delete-toy="${item.id}">Excluir</button>
      </div>
    </article>
  `).join("") : `<div class="empty">Nenhum brinquedo cadastrado.</div>`;
}

function openToy(item = null) {
  $("#toyTitle").textContent = item ? "Editar brinquedo" : "Novo brinquedo";
  $("#toyId").value = item?.id || "";
  $("#toyName").value = item?.name || "";
  $("#toyDescription").value = item?.description || "";
  $("#toyDefaultAdjustment").value = item?.defaultAdjustment || "";
  $("#toyStatus").value = item?.status || "Disponível";
  $("#toyNotes").value = item?.notes || "";
  els.toyDialog.showModal();
}

function budgetDraftTotals(draft = null, suppliers = data.suppliers) {
  const source = draft || data.budgetDraft;
  const items = Array.isArray(source.items) ? source.items.map((item) => normalizeBudgetItem(item, suppliers)) : [];
  const toyTotal = draft
    ? selectedToyAdjustmentsFromBudget(source).reduce((sum, item) => sum + Number(item.value || 0), 0)
    : toyAdjustmentTotal();
  const costTotal = items.reduce((sum, item) => sum + Number(item.costTotal || 0), 0);
  const totalBruto = items.reduce((sum, item) => sum + Number(item.saleSubtotal || 0), 0) + toyTotal;
  const descontoTotal = items.reduce((sum, item) => sum + Number(item.discountValue || 0), 0);
  const totalFinal = items.reduce((sum, item) => sum + Number(item.totalFinal || 0), 0) + toyTotal;
  const lucroPrevisto = totalFinal - costTotal;
  const margemReal = totalFinal > 0 ? (lucroPrevisto / totalFinal) * 100 : 0;
  return { costTotal, totalBruto, descontoTotal, totalFinal, lucroPrevisto, margemReal, toyTotal };
}

function budgetTotal() {
  return budgetDraftTotals().totalFinal;
}

function recalculateBudgetDraft() {
  data.budgetDraft.items = data.budgetDraft.items.map(normalizeBudgetItem);
}

function populateBudgetProducts() {
  const select = $("#budgetProductSelect");
  const current = select.value;
  if (!data.suppliers.length) {
    select.innerHTML = `<option value="">Cadastre produtos em Fornecedores</option>`;
    return;
  }
  select.innerHTML = data.suppliers
    .sort((a, b) => a.productName.localeCompare(b.productName))
    .map((item) => `<option value="${item.id}">${html(item.productName)} - ${html(item.supplierName)} (${money(item.finalPrice)}/${html(item.unit)})</option>`)
    .join("");
  if (current && data.suppliers.some((item) => item.id === current)) select.value = current;
}

function renderBudget() {
  recalculateBudgetDraft();
  const totals = budgetDraftTotals();
  populateBudgetProducts();
  $("#budgetClientName").value = data.budgetDraft.clientName;
  $("#budgetClientPhone").value = data.budgetDraft.clientPhone;
  $("#budgetEventDate").value = data.budgetDraft.eventDate;
  $("#budgetPartyType").value = data.budgetDraft.partyType;
  $("#budgetToyUsage").value = data.budgetDraft.toyUsage;
  $("#budgetNotes").value = data.budgetDraft.notes;
  $("#budgetGlobalDiscountPercent").value = data.budgetDraft.adjustments.globalDiscountPercent || "";
  $("#budgetGlobalDiscountValue").value = data.budgetDraft.adjustments.globalDiscountValue || "";
  $("#budgetGlobalMarginPercent").value = data.budgetDraft.adjustments.globalMarginPercent || "";
  $("#budgetGrandTotal").textContent = money(totals.totalFinal);
  $("#saveBudget").textContent = currentBudgetId ? "Atualizar orçamento" : "Salvar orçamento";
  els.budgetItems.innerHTML = data.budgetDraft.items.length ? data.budgetDraft.items.map((item, index) => `
    <tr>
      <td>${html(item.productName)}</td>
      <td>${html(formatBudgetQuantity(item))}</td>
      <td>${money(item.costUnitPrice)}</td>
      <td><input type="number" min="0" step="0.01" value="${item.saleUnitPrice}" data-budget-item-field="saleUnitPrice" data-budget-item-index="${index}" /></td>
      <td><input type="number" min="0" step="0.01" value="${item.marginPercent}" data-budget-item-field="marginPercent" data-budget-item-index="${index}" /></td>
      <td><input type="number" min="0" step="0.01" value="${item.discountValue}" data-budget-item-field="discountValue" data-budget-item-index="${index}" /></td>
      <td><input type="number" min="0" step="0.01" value="${item.discountPercent}" data-budget-item-field="discountPercent" data-budget-item-index="${index}" /></td>
      <td>${money(item.totalFinal)}</td>
      <td>${money(item.lucroItem)}</td>
      <td><button class="danger ghost small" data-remove-budget-item="${index}">Remover</button></td>
    </tr>
  `).join("") : `<tr><td colspan="10"><div class="empty">Nenhum item adicionado ao orçamento.</div></td></tr>`;
  $("#budgetCommercialSummary").innerHTML = `
    <div class="row"><div><strong>Custo total</strong><span>Base interna</span></div><strong>${money(totals.costTotal)}</strong></div>
    <div class="row"><div><strong>Total bruto</strong><span>Antes dos descontos</span></div><strong>${money(totals.totalBruto)}</strong></div>
    <div class="row"><div><strong>Desconto total</strong><span>Itens com desconto</span></div><strong>${money(totals.descontoTotal)}</strong></div>
    <div class="row"><div><strong>Total final</strong><span>Valor para o cliente</span></div><strong>${money(totals.totalFinal)}</strong></div>
    <div class="row"><div><strong>Lucro previsto</strong><span>Resultado interno</span></div><strong>${money(totals.lucroPrevisto)}</strong></div>
    <div class="row"><div><strong>Margem real</strong><span>Baseada no total final</span></div><strong>${totals.margemReal.toFixed(2)}%</strong></div>
  `;
  const alerts = [];
  if (totals.lucroPrevisto < 0) alerts.push(`<div class="warning-box strong-danger"><strong>Atenção: orçamento com prejuízo</strong></div>`);
  else if (totals.margemReal < 20 && totals.totalFinal > 0) alerts.push(`<div class="warning-box warning-low-margin"><strong>Atenção: margem baixa</strong></div>`);
  $("#budgetInternalAlerts").innerHTML = alerts.join("");
  renderToyAdjustments();
  renderToySummary();
  renderSavedBudgets();
}

function renderSavedBudgets() {
  const budgets = [...data.budgets].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  els.savedBudgetsList.innerHTML = budgets.length ? budgets.map((budget) => `
    <div class="row">
      <div>
        <strong>${html(budget.clientName || "Cliente sem nome")}</strong>
        <span>${html(budgetDisplayCode(budget))} - ${budget.eventDate ? dateLabel(budget.eventDate) : "Sem data"} - ${money(budget.total)}</span>
        <span class="pill ${budget.status === "Aprovado" ? "paid" : budget.status === "Recusado" ? "unpaid" : "pending"}">${budget.status}</span>
      </div>
      <div class="actions">
        <button class="ghost small" data-preview-budget="${budget.id}">Visualizar</button>
        ${budget.status === "Aprovado" ? `<button class="ghost small" data-budget-event="${budget.id}">Ver evento</button><button class="ghost small" data-budget-finance="${budget.id}">Ver financeiro</button><button class="ghost small" data-edit-budget="${budget.id}">Editar bloqueado</button>` : `<button class="ghost small" data-edit-budget="${budget.id}">Editar</button>`}
        ${budget.status === "Pendente" ? `<button class="primary small" data-approve-budget="${budget.id}">Aprovar</button><button class="ghost small" data-reject-budget="${budget.id}">Recusar</button>` : ""}
        <button class="danger ghost small" data-delete-budget="${budget.id}">Excluir</button>
      </div>
    </div>
  `).join("") : `<div class="empty">Nenhum orçamento salvo.</div>`;
}

function findBudget(id) {
  return data.budgets.find((item) => item.id === id);
}

function budgetFinanceEntries(budgetId) {
  return data.finance.filter((item) => item.budgetId === budgetId);
}

function budgetCalendarEntry(budgetId) {
  return Object.values(data.calendar).find((item) => item.budgetId === budgetId) || null;
}

function budgetPaymentStatus(entryAmount, total) {
  if (entryAmount <= 0) return "pending";
  if (entryAmount >= total) return "paid";
  return "partial";
}

function budgetCalendarPayment(entryAmount, total) {
  if (entryAmount <= 0) return "unpaid";
  if (entryAmount >= total) return "paid";
  return "partial";
}

function budgetItemsSummaryLines(budget) {
  return (budget.items || []).map((item) => {
    const discountLabel = Number(item.discountValue || 0) > 0 ? ` (desconto ${money(item.discountValue)})` : "";
    return `- ${item.productName}: ${formatBudgetQuantity(item)} x ${money(item.unitPrice)} = ${money(item.subtotal)}${discountLabel}`;
  });
}

function budgetToyLines(budget) {
  return selectedToyAdjustmentsFromBudget(budget).map((item) => `- ${item.name}: ${money(item.value)}`);
}

function budgetEventNotes(budget) {
  const sections = [
    "Orçamento aprovado ✔",
    `Código: ${budgetDisplayCode(budget)}`,
    `Tipo de festa: ${budget.partyType || "-"}`,
    `Uso dos brinquedos: ${budget.toyUsage || "-"}`,
    `Custo total: ${money(budget.costTotal || 0)}`,
    `Lucro previsto: ${money(budget.lucroPrevisto || 0)}`,
    `Margem real: ${Number(budget.margemReal || 0).toFixed(2)}%`,
    "",
    "Itens:",
    ...budgetItemsSummaryLines(budget)
  ];
  const toyLines = budgetToyLines(budget);
  if (toyLines.length) sections.push("", "Brinquedos removidos/remanejados:", ...toyLines);
  if (budget.notes) sections.push("", `Observações: ${budget.notes}`);
  return sections.join("\n");
}

function upsertClientHistory(budget, eventDateKey) {
  const phone = (budget.clientPhone || "").trim();
  if (!phone) return;
  const index = data.clients.findIndex((item) => item.phone === phone);
  const current = index >= 0 ? normalizeClientHistory(data.clients[index]) : normalizeClientHistory({ phone, name: budget.clientName });
  const wasApproved = current.approvedBudgets.includes(budget.id);
  current.name = budget.clientName || current.name;
  if (!current.budgets.includes(budget.id)) current.budgets.push(budget.id);
  if (!current.approvedBudgets.includes(budget.id)) current.approvedBudgets.push(budget.id);
  if (eventDateKey && !current.events.includes(eventDateKey)) current.events.push(eventDateKey);
  if (!wasApproved) current.totalContracted += Number(budget.total || 0);
  if (index >= 0) data.clients[index] = current;
  else data.clients.push(current);
}

function removeBudgetFromClientHistory(budget) {
  const phone = (budget.clientPhone || "").trim();
  if (!phone) return;
  const client = data.clients.find((item) => item.phone === phone);
  if (!client) return;
  client.budgets = client.budgets.filter((id) => id !== budget.id);
  client.approvedBudgets = client.approvedBudgets.filter((id) => id !== budget.id);
  client.events = client.events.filter((date) => date !== budget.eventDateKey);
  if (budget.status === "Aprovado") client.totalContracted = Math.max(0, Number(client.totalContracted || 0) - Number(budget.total || 0));
}

function syncApprovedBudgetPaymentState(budgetId) {
  const budget = findBudget(budgetId);
  if (!budget) return;
  const related = budgetFinanceEntries(budgetId);
  const received = related.filter((item) => item.type === "income" && item.paymentStatus !== "pending").reduce((sum, item) => sum + Number(item.value || 0), 0);
  const pending = related.filter((item) => item.type === "income" && item.paymentStatus === "pending").reduce((sum, item) => sum + Number(item.value || 0), 0);
  budget.entryAmount = received;
  budget.remainingAmount = pending;
  if (budget.eventDateKey && data.calendar[budget.eventDateKey]) {
    data.calendar[budget.eventDateKey].depositValue = received;
    data.calendar[budget.eventDateKey].totalValue = Number(budget.total || 0);
    data.calendar[budget.eventDateKey].payment = budgetCalendarPayment(received, Number(budget.total || 0));
  }
}

function openBudgetApproval(id) {
  const budget = findBudget(id);
  if (!budget) return;
  if (budget.status === "Aprovado" || budgetCalendarEntry(id) || budgetFinanceEntries(id).length) {
    toast("Este orçamento já foi aprovado anteriormente.");
    return;
  }
  currentBudgetApprovalId = id;
  $("#approvalBudgetId").value = id;
  $("#approvalEntryAmount").value = budget.entryAmount ? String(budget.entryAmount) : "";
  $("#approvalPaymentMethod").value = budget.paymentMethod || "";
  $("#approvalPaymentNotes").value = budget.paymentNotes || "";
  els.budgetApprovalDialog.showModal();
}

function approveBudget(id, entryAmount, paymentMethod, paymentNotes) {
  const index = data.budgets.findIndex((item) => item.id === id);
  if (index < 0) return false;
  const budget = data.budgets[index];
  if (budget.status === "Aprovado" || budgetCalendarEntry(id) || budgetFinanceEntries(id).length) {
    toast("Este orçamento já foi aprovado anteriormente.");
    return false;
  }
  const total = Number(budget.total || 0);
  const paidEntry = Math.max(0, Math.min(Number(entryAmount || 0), total));
  const remaining = Math.max(0, total - paidEntry);
  const dateKeyValue = budget.eventDate || new Date().toISOString().slice(0, 10);
  const existingCalendar = data.calendar[dateKeyValue];
  if (existingCalendar && existingCalendar.budgetId !== budget.id && (existingCalendar.contractId || existingCalendar.status === "rented")) {
    toast("Já existe um evento ocupado nessa data. Revise a agenda antes de aprovar.");
    return false;
  }
  const createdFinanceIds = [];
  data.calendar[dateKeyValue] = normalizeCalendar({
    [dateKeyValue]: {
      ...(data.calendar[dateKeyValue] || {}),
      date: dateKeyValue,
      status: "rented",
      payment: budgetCalendarPayment(paidEntry, total),
      client: budget.clientName,
      clientPhone: budget.clientPhone,
      notes: budgetEventNotes(budget),
      contractId: data.calendar[dateKeyValue]?.contractId || "",
      budgetId: budget.id,
      partyType: budget.partyType || "",
      toyUsage: budget.toyUsage || "",
      toyAdjustments: budget.toyAdjustments || [],
      depositValue: paidEntry,
      totalValue: total,
      budgetCostTotal: Number(budget.costTotal || 0),
      budgetProfit: Number(budget.lucroPrevisto || 0),
      budgetMargin: Number(budget.margemReal || 0)
    }
  })[dateKeyValue];
  if (paidEntry > 0) {
    const entry = normalizeFinance({
      id: uid("finance"),
      date: dateKeyValue,
      type: "income",
      description: `Entrada recebida - ${budgetDisplayCode(budget)} - ${budget.clientName || "cliente"}`,
      value: paidEntry,
      client: budget.clientName,
      phone: budget.clientPhone,
      budgetId: budget.id,
      calendarId: dateKeyValue,
      source: "budget_approved",
      autoKind: "approved_entry",
      paymentStatus: "received",
      budgetCostTotal: Number(budget.costTotal || 0),
      budgetProfit: Number(budget.lucroPrevisto || 0),
      budgetMargin: Number(budget.margemReal || 0),
      paymentMethod,
      paymentNotes
    });
    data.finance.push(entry);
    createdFinanceIds.push(entry.id);
  }
  if (remaining > 0) {
    const pending = normalizeFinance({
      id: uid("finance"),
      date: dateKeyValue,
      type: "income",
      description: `Valor restante - ${budgetDisplayCode(budget)} - ${budget.clientName || "cliente"}`,
      value: remaining,
      client: budget.clientName,
      phone: budget.clientPhone,
      budgetId: budget.id,
      calendarId: dateKeyValue,
      source: "budget_approved",
      autoKind: "approved_remaining",
      paymentStatus: "pending",
      budgetCostTotal: Number(budget.costTotal || 0),
      budgetProfit: Number(budget.lucroPrevisto || 0),
      budgetMargin: Number(budget.margemReal || 0),
      paymentMethod,
      paymentNotes
    });
    data.finance.push(pending);
    createdFinanceIds.push(pending.id);
  }
  data.budgets[index] = normalizeSavedBudget({
    ...budget,
    status: "Aprovado",
    eventDateKey: dateKeyValue,
    financeIds: createdFinanceIds,
    paymentMethod,
    paymentNotes,
    entryAmount: paidEntry,
    remainingAmount: remaining
  });
  upsertClientHistory(data.budgets[index], dateKeyValue);
  save();
  toast("Orçamento aprovado com agenda, financeiro e histórico sincronizados.");
  return true;
}

function rejectBudget(id) {
  const budget = findBudget(id);
  if (!budget || budget.status !== "Pendente") return;
  budget.status = "Recusado";
  save();
  toast("Orçamento marcado como recusado.");
}

function deleteBudget(id) {
  const budget = findBudget(id);
  if (!budget) return;
  const message = budget.status === "Aprovado"
    ? "Este orçamento já foi aprovado e possui vínculos com agenda e financeiro. Deseja excluir mesmo assim?"
    : "Deseja excluir este orçamento salvo?";
  if (!confirm(message)) return;
  if (budget.eventDateKey && data.calendar[budget.eventDateKey]?.budgetId === budget.id) {
    delete data.calendar[budget.eventDateKey];
  }
  data.finance = data.finance.filter((item) => item.budgetId !== budget.id);
  removeBudgetFromClientHistory(budget);
  data.budgets = data.budgets.filter((item) => item.id !== id);
  if (currentBudgetId === id) resetBudgetDraft();
  else save();
  toast("Orçamento excluído.");
}

function syncBudgetDraftFields() {
  data.budgetDraft.clientName = $("#budgetClientName").value;
  data.budgetDraft.clientPhone = $("#budgetClientPhone").value;
  data.budgetDraft.eventDate = $("#budgetEventDate").value;
  data.budgetDraft.partyType = $("#budgetPartyType").value;
  data.budgetDraft.toyUsage = $("#budgetToyUsage").value;
  data.budgetDraft.notes = $("#budgetNotes").value;
  persistOnly();
}

function clearBudgetToyAdjustments() {
  data.budgetDraft.toyAdjustments = data.budgetDraft.toyAdjustments.map((item) => ({
    ...item,
    selected: false,
    value: 0
  }));
}

function handleBudgetToyUsageChange() {
  const usage = $("#budgetToyUsage").value;
  data.budgetDraft.toyUsage = usage;
  if (usage !== "Remover alguns brinquedos") {
    clearBudgetToyAdjustments();
  } else {
    syncBudgetToyAdjustmentsFromCatalog();
  }
  save();
}

function availableToys() {
  return data.toys.filter((item) => item.status === "Disponível");
}

function syncBudgetToyAdjustmentsFromCatalog() {
  const existing = Array.isArray(data.budgetDraft.toyAdjustments) ? data.budgetDraft.toyAdjustments : [];
  const existingMap = new Map(existing.map((item) => [item.toyId || item.name, item]));
  const available = availableToys().map((toy) => {
    const found = existingMap.get(toy.id) || existingMap.get(toy.name) || {};
    return {
      toyId: toy.id,
      name: toy.name,
      selected: Boolean(found.selected),
      value: Number(found.value ?? toy.defaultAdjustment ?? 0)
    };
  });
  const preservedSelected = existing.filter((item) => item.selected && !available.some((toy) => (toy.toyId || toy.name) === (item.toyId || item.name)));
  data.budgetDraft.toyAdjustments = [...available, ...preservedSelected];
}

function selectedToyAdjustments() {
  if (data.budgetDraft.toyUsage !== "Remover alguns brinquedos") return [];
  return data.budgetDraft.toyAdjustments.filter((item) => item.selected && Number(item.value) > 0);
}

function toyAdjustmentTotal() {
  return selectedToyAdjustments().reduce((sum, item) => sum + Number(item.value || 0), 0);
}

function renderToyAdjustments() {
  const container = $("#budgetToyAdjustments");
  const visible = $("#budgetToyUsage").value === "Remover alguns brinquedos";
  container.hidden = !visible;
  if (!visible) {
    container.innerHTML = "";
    return;
  }
  syncBudgetToyAdjustmentsFromCatalog();
  container.innerHTML = `
    <div class="budget-section-head">
      <p class="eyebrow">Ajustes</p>
      <h2>Brinquedos removidos e remanejamento</h2>
    </div>
    ${data.budgetDraft.toyAdjustments.map((item, index) => `
      <div class="budget-toy-row">
        <label class="budget-toy-check">
          <input type="checkbox" data-budget-toy-check="${index}" ${item.selected ? "checked" : ""} />
          <span>${html(item.name)}</span>
        </label>
        <label>
          Valor de ajuste
          <input type="number" min="0" step="0.01" value="${item.value || ""}" data-budget-toy-value="${index}" placeholder="0,00" />
        </label>
      </div>
    `).join("")}
  `;
}

function renderToySummary() {
  const container = $("#budgetToySummary");
  const selected = selectedToyAdjustments();
  container.hidden = !selected.length;
  if (!selected.length) {
    container.innerHTML = "";
    $("#budgetGrandTotal").textContent = money(budgetTotal());
    return;
  }
  container.innerHTML = `
    <div class="budget-section-head">
      <p class="eyebrow">Ajustes de brinquedos</p>
      <h2>Valores adicionais</h2>
    </div>
    ${selected.map((item) => `
      <div class="budget-toy-summary-row">
        <div>
          <strong>${html(item.name)}</strong>
          <span>Removido do salão</span>
        </div>
        <strong>${money(item.value)}</strong>
      </div>
    `).join("")}
  `;
  $("#budgetGrandTotal").textContent = money(budgetTotal());
}

function updateBudgetItemField(index, field, rawValue) {
  const item = data.budgetDraft.items[index];
  if (!item) return;
  const numericValue = Number(rawValue || 0);
  if (field === "saleUnitPrice") item.saleUnitPrice = Math.max(0, numericValue);
  if (field === "marginPercent") {
    item.marginPercent = Math.max(0, numericValue);
    item.saleUnitPrice = item.costUnitPrice * (1 + item.marginPercent / 100);
  }
  if (field === "discountValue") item.discountValue = Math.max(0, numericValue);
  if (field === "discountPercent") {
    item.discountPercent = Math.max(0, numericValue);
    item.discountValue = (item.saleUnitPrice * item.quantity) * (item.discountPercent / 100);
  }
  data.budgetDraft.items[index] = normalizeBudgetItem(item);
  save();
}

function applyCommercialAdjustments() {
  const adjustments = data.budgetDraft.adjustments;
  data.budgetDraft.items = data.budgetDraft.items.map((item) => {
    const next = { ...item };
    if (adjustments.globalMarginPercent > 0) {
      next.marginPercent = adjustments.globalMarginPercent;
      next.saleUnitPrice = next.costUnitPrice * (1 + adjustments.globalMarginPercent / 100);
    }
    if (adjustments.globalDiscountPercent > 0) {
      next.discountPercent = adjustments.globalDiscountPercent;
      next.discountValue = (next.saleUnitPrice * next.quantity) * (adjustments.globalDiscountPercent / 100);
    } else if (adjustments.globalDiscountValue > 0 && data.budgetDraft.items.length) {
      const perItem = adjustments.globalDiscountValue / data.budgetDraft.items.length;
      next.discountValue = perItem;
      next.discountPercent = (next.saleUnitPrice * next.quantity) > 0 ? (perItem / (next.saleUnitPrice * next.quantity)) * 100 : 0;
    }
    return normalizeBudgetItem(next);
  });
}

function addBudgetItem() {
  const supplier = data.suppliers.find((item) => item.id === $("#budgetProductSelect").value);
  const quantity = Number($("#budgetQuantity").value);
  if (!supplier) {
    toast("Selecione um produto cadastrado.");
    return;
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    toast("Informe uma quantidade válida.");
    return;
  }
  data.budgetDraft.items.push(normalizeBudgetItem({
    supplierId: supplier.id,
    productName: supplier.productName,
    quantity,
    unit: supplier.unit || "",
    costUnitPrice: supplier.cost || 0,
    saleUnitPrice: supplier.finalPrice,
    marginPercent: supplier.margin || 0,
    discountValue: 0,
    discountPercent: 0
  }));
  $("#budgetQuantity").value = "1";
  save();
  toast("Item adicionado ao orçamento.");
}

function resetBudgetDraft() {
  currentBudgetId = "";
  data.budgetDraft = normalizeBudgetDraft({});
  save();
}

function saveBudget() {
  if (!data.budgetDraft.items.length) {
    toast("Adicione itens antes de salvar o orçamento.");
    return;
  }
  recalculateBudgetDraft();
  const totals = budgetDraftTotals();
  const isEditing = Boolean(currentBudgetId);
  const existingBudget = currentBudgetId ? data.budgets.find((item) => item.id === currentBudgetId) : null;
  const payload = normalizeSavedBudget({
    id: currentBudgetId || uid("budget"),
    codigoOrcamento: existingBudget?.codigoOrcamento || nextBudgetCode(),
    clientName: $("#budgetClientName").value.trim(),
    clientPhone: $("#budgetClientPhone").value.trim(),
    eventDate: $("#budgetEventDate").value,
    partyType: $("#budgetPartyType").value,
    toyUsage: $("#budgetToyUsage").value,
    notes: $("#budgetNotes").value,
    adjustments: data.budgetDraft.adjustments,
    toyAdjustments: data.budgetDraft.toyAdjustments,
    items: data.budgetDraft.items,
    costTotal: totals.costTotal,
    totalBruto: totals.totalBruto,
    descontoTotal: totals.descontoTotal,
    total: totals.totalFinal,
    totalFinal: totals.totalFinal,
    lucroPrevisto: totals.lucroPrevisto,
    margemReal: totals.margemReal,
    createdAt: existingBudget?.createdAt || new Date().toISOString(),
    status: existingBudget?.status || "Pendente",
    eventDateKey: existingBudget?.eventDateKey || "",
    financeIds: existingBudget?.financeIds || [],
    paymentMethod: existingBudget?.paymentMethod || "",
    paymentNotes: existingBudget?.paymentNotes || "",
    entryAmount: existingBudget?.entryAmount || 0,
    remainingAmount: existingBudget?.remainingAmount ?? totals.totalFinal
  });
  const index = data.budgets.findIndex((item) => item.id === payload.id);
  if (index >= 0) data.budgets[index] = payload;
  else data.budgets.push(payload);
  if (isEditing) {
    currentBudgetId = payload.id;
    data.budgetDraft = normalizeBudgetDraft(payload);
    save();
    toast("Orçamento atualizado com sucesso.");
    return;
  }
  resetBudgetDraft();
  toast("Orçamento salvo com sucesso.");
}

function loadBudgetForEdit(id) {
  const budget = data.budgets.find((item) => item.id === id);
  if (!budget) return;
  if (budget.status === "Aprovado") {
    toast("Orçamentos aprovados não podem ser editados.");
    return;
  }
  currentBudgetId = id;
  data.budgetDraft = normalizeBudgetDraft(budget);
  save();
  switchView("budget");
  toast("Orçamento carregado para edição.");
}

function budgetWhatsappMessage() {
  const items = data.budgetDraft.items.map((item) => `- ${item.productName}: ${formatBudgetQuantity(item)} x ${money(item.unitPrice)} = ${money(item.subtotal)}${Number(item.discountValue || 0) > 0 ? ` (desconto ${money(item.discountValue)})` : ""}`);
  const toyLines = selectedToyAdjustments().map((item) => `- ${item.name}: ${money(item.value)}`);
  const currentBudgetCode = currentBudgetId ? budgetDisplayCode(findBudget(currentBudgetId) || {}) : "A definir";
  return [
    `Olá, ${data.budgetDraft.clientName || "cliente"}! 😊`,
    "",
    "Segue o seu orçamento para o evento:",
    "",
    `Código do orçamento: ${currentBudgetCode}`,
    `📅 Data: ${data.budgetDraft.eventDate ? dateLabel(data.budgetDraft.eventDate) : "-"}`,
    `🎉 Tipo de festa: ${data.budgetDraft.partyType}`,
    `🧸 Uso dos brinquedos: ${data.budgetDraft.toyUsage}`,
    "",
    "📦 Itens:",
    ...items,
    ...(toyLines.length ? ["", "🧩 Ajustes de brinquedos:", ...toyLines] : []),
    "",
    `💰 Total: ${money(budgetTotal())}`,
    "",
    data.budgetDraft.notes ? `Observações: ${data.budgetDraft.notes}` : "",
    data.budgetDraft.notes ? "" : "",
    "Qualquer ajuste que precisar é só me avisar, tá bom? 😉",
    "",
    "Atenciosamente,",
    "Salão Encantare 🎉"
  ].filter(Boolean).join("\n");
}

function selectedToyAdjustmentsFromBudget(budget) {
  if (budget.toyUsage !== "Remover alguns brinquedos") return [];
  return (budget.toyAdjustments || []).filter((item) => item.selected && Number(item.value) > 0);
}

function buildBudgetWhatsappMessage(budget) {
  const items = budget.items.map((item) => `- ${item.productName}: ${formatBudgetQuantity(item)} x ${money(item.unitPrice)} = ${money(item.subtotal)}${Number(item.discountValue || 0) > 0 ? ` (desconto ${money(item.discountValue)})` : ""}`);
  const toyLines = selectedToyAdjustmentsFromBudget(budget).map((item) => `- ${item.name}: ${money(item.value)}`);
  const total = Number(budget.total || budget.items.reduce((sum, item) => sum + Number(item.subtotal || 0), 0));
  return [
    `Olá, ${budget.clientName || "cliente"}! 😊`,
    "",
    "Segue o seu orçamento para o evento:",
    "",
    `Código do orçamento: ${budgetDisplayCode(budget)}`,
    `📅 Data: ${budget.eventDate ? dateLabel(budget.eventDate) : "-"}`,
    `🎉 Tipo de festa: ${budget.partyType || "-"}`,
    `🧸 Uso dos brinquedos: ${budget.toyUsage || "-"}`,
    "",
    "📦 Itens:",
    ...items,
    ...(toyLines.length ? ["", "🧩 Ajustes de brinquedos:", ...toyLines] : []),
    "",
    `💰 Total: ${money(total)}`,
    "",
    budget.notes ? `Observações: ${budget.notes}` : "",
    budget.notes ? "" : "",
    "Qualquer ajuste que precisar é só me avisar, tá bom? 😉",
    "",
    "Atenciosamente,",
    "Salão Encantare 🎉"
  ].filter(Boolean).join("\n");
}

function budgetPhoneDigits() {
  const digits = (data.budgetDraft.clientPhone || "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

function budgetPhoneDigitsFrom(budget) {
  const digits = (budget.clientPhone || "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

function openBudgetWhatsApp() {
  if (!data.budgetDraft.items.length) {
    toast("Adicione itens ao orçamento antes de gerar a mensagem.");
    return;
  }
  if (!budgetPhoneDigits()) {
    toast("Informe o telefone do cliente no orçamento.");
    return;
  }
  currentBudgetWhatsAppMessage = budgetWhatsappMessage();
  $("#budgetWhatsAppMessage").value = currentBudgetWhatsAppMessage;
  els.budgetWhatsAppDialog.showModal();
}

function exportBudgetPdf() {
  if (!data.budgetDraft.items.length) {
    toast("Adicione itens ao orçamento antes de exportar.");
    return;
  }
  const reportWindow = window.open("", "_blank", "width=900,height=700");
  if (!reportWindow) {
    toast("Não foi possível abrir a janela de impressão.");
    return;
  }
  const rows = data.budgetDraft.items.map((item) => `
    <tr>
      <td>${html(item.productName)}</td>
      <td>${html(formatBudgetQuantity(item))}</td>
      <td>${money(item.unitPrice)}</td>
      <td>${money(item.subtotal)}</td>
    </tr>
  `).join("");
  const toyRows = selectedToyAdjustments().map((item) => `
    <tr>
      <td>${html(item.name)}</td>
      <td>Ajuste</td>
      <td>-</td>
      <td>${money(item.value)}</td>
    </tr>
  `).join("");
  reportWindow.document.write(`
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <title>Orçamento</title>
        <style>
          body { font-family: Arial, sans-serif; color: #172033; padding: 24px; }
          h1 { margin: 0 0 16px; }
          .meta { margin-bottom: 20px; line-height: 1.6; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th, td { padding: 10px; border-bottom: 1px solid #d9e2ec; text-align: left; }
          th { text-transform: uppercase; font-size: 12px; color: #667085; }
          .total { margin-top: 18px; font-size: 20px; font-weight: 700; text-align: right; }
          .notes { margin-top: 18px; white-space: pre-wrap; }
        </style>
      </head>
      <body>
        <h1>Orçamento</h1>
        <div class="meta">
          <div><strong>Código do orçamento:</strong> ${html(currentBudgetId ? budgetDisplayCode(findBudget(currentBudgetId) || {}) : "Pré-visualização")}</div>
          <div><strong>Cliente:</strong> ${html(data.budgetDraft.clientName || "-")}</div>
          <div><strong>Telefone:</strong> ${html(data.budgetDraft.clientPhone || "-")}</div>
          <div><strong>Data do evento:</strong> ${html(data.budgetDraft.eventDate ? dateLabel(data.budgetDraft.eventDate) : "-")}</div>
          <div><strong>Tipo de festa:</strong> ${html(data.budgetDraft.partyType || "-")}</div>
          <div><strong>Uso dos brinquedos:</strong> ${html(data.budgetDraft.toyUsage || "-")}</div>
        </div>
        <table>
          <thead>
            <tr><th>Produto</th><th>Quantidade</th><th>Preço unitário</th><th>Subtotal</th></tr>
          </thead>
          <tbody>${rows}${toyRows}</tbody>
        </table>
        <div class="total">Total geral: ${money(budgetTotal())}</div>
        ${data.budgetDraft.notes ? `<div class="notes"><strong>Observações:</strong><br>${html(data.budgetDraft.notes)}</div>` : ""}
      </body>
    </html>
  `);
  reportWindow.document.close();
  reportWindow.focus();
  reportWindow.print();
}

function budgetPreviewHtml(budget) {
  const rows = budget.items.map((item) => `
    <tr>
      <td>${html(item.productName)}</td>
      <td>${html(formatBudgetQuantity(item))}</td>
      <td>${money(item.unitPrice)}</td>
      <td>${money(item.subtotal)}</td>
    </tr>
  `).join("");
  const toyRows = (budget.toyAdjustments || []).filter((item) => item.selected && Number(item.value) > 0).map((item) => `
    <div class="budget-toy-summary-row">
      <div>
        <strong>${html(item.name)}</strong>
        <span>Removido do salão</span>
      </div>
      <strong>${money(item.value)}</strong>
    </div>
  `).join("");
  return `
    <article class="contract-paper">
      <h2>Orçamento</h2>
      <p><strong>Código do orçamento:</strong> ${html(budgetDisplayCode(budget))}</p>
      <p><strong>Cliente:</strong> ${html(budget.clientName || "-")}</p>
      <p><strong>Telefone:</strong> ${html(budget.clientPhone || "-")}</p>
      <p><strong>Data do evento:</strong> ${html(budget.eventDate ? dateLabel(budget.eventDate) : "-")}</p>
      <p><strong>Tipo de festa:</strong> ${html(budget.partyType || "-")}</p>
      <p><strong>Uso dos brinquedos:</strong> ${html(budget.toyUsage || "-")}</p>
      <h3>Itens do orçamento</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Produto</th><th>Quantidade</th><th>Preço unitário</th><th>Subtotal</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${toyRows ? `<h3>Ajustes de brinquedos</h3><div class="budget-toy-summary">${toyRows}</div>` : ""}
      <p><strong>Total geral:</strong> ${money(budget.total)}</p>
      <p><strong>Observações:</strong></p>
      <p>${html(budget.notes || "-").replaceAll("\n", "<br>")}</p>
    </article>
  `;
}

function openBudgetPreview(id) {
  const budget = findBudget(id);
  if (!budget) return;
  currentBudgetPreviewId = id;
  $("#budgetPreviewContent").innerHTML = budgetPreviewHtml(budget);
  els.budgetPreviewDialog.showModal();
}

function exportSpecificBudgetPdf(budget) {
  const reportWindow = window.open("", "_blank", "width=900,height=700");
  if (!reportWindow) {
    toast("Não foi possível abrir a janela de impressão.");
    return;
  }
  const rows = budget.items.map((item) => `
    <tr>
      <td>${html(item.productName)}</td>
      <td>${html(formatBudgetQuantity(item))}</td>
      <td>${money(item.unitPrice)}</td>
      <td>${money(item.subtotal)}</td>
    </tr>
  `).join("");
  const toyRows = (budget.toyAdjustments || []).filter((item) => item.selected && Number(item.value) > 0).map((item) => `
    <tr>
      <td>${html(item.name)}</td>
      <td>Ajuste</td>
      <td>-</td>
      <td>${money(item.value)}</td>
    </tr>
  `).join("");
  reportWindow.document.write(`
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <title>Orçamento</title>
        <style>
          body { font-family: Arial, sans-serif; color: #172033; padding: 24px; }
          h1 { margin: 0 0 16px; }
          .meta { margin-bottom: 20px; line-height: 1.6; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th, td { padding: 10px; border-bottom: 1px solid #d9e2ec; text-align: left; }
          th { text-transform: uppercase; font-size: 12px; color: #667085; }
          .total { margin-top: 18px; font-size: 20px; font-weight: 700; text-align: right; }
          .notes { margin-top: 18px; white-space: pre-wrap; }
        </style>
      </head>
      <body>
        <h1>Orçamento</h1>
        <div class="meta">
          <div><strong>Código do orçamento:</strong> ${html(budgetDisplayCode(budget))}</div>
          <div><strong>Cliente:</strong> ${html(budget.clientName || "-")}</div>
          <div><strong>Telefone:</strong> ${html(budget.clientPhone || "-")}</div>
          <div><strong>Data do evento:</strong> ${html(budget.eventDate ? dateLabel(budget.eventDate) : "-")}</div>
          <div><strong>Tipo de festa:</strong> ${html(budget.partyType || "-")}</div>
          <div><strong>Uso dos brinquedos:</strong> ${html(budget.toyUsage || "-")}</div>
        </div>
        <table>
          <thead><tr><th>Produto</th><th>Quantidade</th><th>Preço unitário</th><th>Subtotal</th></tr></thead>
          <tbody>${rows}${toyRows}</tbody>
        </table>
        <div class="total">Total geral: ${money(budget.total)}</div>
        ${budget.notes ? `<div class="notes"><strong>Observações:</strong><br>${html(budget.notes)}</div>` : ""}
      </body>
    </html>
  `);
  reportWindow.document.close();
  reportWindow.focus();
  reportWindow.print();
}

function contractFromForm() {
  return {
    id: $("#contractId").value || uid("contract"),
    landlordName: $("#landlordName").value.trim(),
    landlordDocument: $("#landlordDocument").value.trim(),
    landlordAddress: $("#landlordAddress").value.trim(),
    clientName: $("#clientName").value.trim(),
    clientCpf: $("#clientCpf").value.trim(),
    clientPhone: $("#clientPhone").value.trim(),
    startDate: $("#startDate").value,
    endDate: $("#endDate").value,
    totalValue: Number($("#totalValue").value || 0),
    depositValue: Number($("#depositValue").value || 0),
    landlordSignature: getSavedLandlordSignature() || findContract($("#contractId").value)?.landlordSignature || "",
    signature: captureSignature()
  };
}

function renderContractPaper(contract) {
  const sig = contract.signature ? `<img class="signature-img" src="${contract.signature}" alt="Assinatura do locatário" />` : "";
  const landlordSig = contract.landlordSignature ? `<img class="signature-img" src="${contract.landlordSignature}" alt="Assinatura do locador" />` : "";
  const landlordName = valueOrPlaceholder(contract.landlordName, "SEU NOME OU EMPRESA");
  const landlordDocument = valueOrPlaceholder(contract.landlordDocument, "SEU DOCUMENTO");
  const landlordAddress = valueOrPlaceholder(contract.landlordAddress, "SEU ENDEREÇO");
  const clientName = valueOrPlaceholder(contract.clientName, "{{nome_cliente}}");
  const clientCpf = valueOrPlaceholder(contract.clientCpf, "{{cpf_cliente}}");
  const clientPhone = valueOrPlaceholder(contract.clientPhone, "{{telefone}}");
  const startDate = dateOrPlaceholder(contract.startDate, "{{data_inicio}}");
  const endDate = dateOrPlaceholder(contract.endDate, "{{data_fim}}");
  const totalValue = moneyOrPlaceholder(contract.totalValue, "R$ {{valor_total}}");
  const depositValue = moneyOrPlaceholder(contract.depositValue, "R$ {{valor_sinal}}");
  return `
    <article class="contract-paper">
      <h2>CONTRATO DE LOCAÇÃO DE SALÃO PARA EVENTOS</h2>
      <p><strong>LOCADOR:</strong></p>
      <p>Nome: ${html(landlordName)}</p>
      <p>CPF/CNPJ: ${html(landlordDocument)}</p>
      <p>Endereço: ${html(landlordAddress)}</p>
      <p><strong>LOCATÁRIO:</strong></p>
      <p>Nome: ${html(clientName)}</p>
      <p>CPF: ${html(clientCpf)}</p>
      <p>Telefone: ${html(clientPhone)}</p>
      <h3>CLÁUSULA 1 - DO OBJETO</h3>
      <p>Locação do salão para evento na data de ${startDate} até ${endDate}</p>
      <h3>CLÁUSULA 2 - DO VALOR E PAGAMENTO</h3>
      <p>Valor total: ${totalValue}</p>
      <p>Sinal: ${depositValue}</p>
      <p>O valor do sinal não será devolvido em caso de cancelamento.</p>
      <h3>CLÁUSULA 3 - DA RESERVA</h3>
      <p>A data só será reservada após pagamento do sinal.</p>
      <h3>CLÁUSULA 4 - DO CANCELAMENTO</h3>
      <p>Cancelamento com antecedência poderá ter regras conforme combinado.</p>
      <h3>CLÁUSULA 5 - RESPONSABILIDADES</h3>
      <p>O locatário se responsabiliza por danos, uso correto do espaço e cumprimento das regras.</p>
      <h3>CLÁUSULA 6 - LIMPEZA</h3>
      <p>Caso haja sujeira excessiva ou danos, poderá ser cobrada taxa adicional.</p>
      <h3>CLÁUSULA 7 - HORÁRIO</h3>
      <p>O horário deve ser respeitado, podendo haver cobrança extra.</p>
      <h3>CLÁUSULA 8 - PROIBIÇÕES</h3>
      <p>Proibido uso ilegal, substâncias ilícitas e atividades não autorizadas.</p>
      <h3>CLÁUSULA 9 - DISPOSIÇÕES GERAIS</h3>
      <p>Contrato válido após assinatura.</p>
      <div class="signatures">
        <div class="signature-line">${landlordSig}ASSINATURA LOCADOR</div>
        <div class="signature-line">${sig}ASSINATURA LOCATÁRIO</div>
      </div>
      <p><strong>Data:</strong> ${startDate}</p>
    </article>`;
}

function contractSummary(contract) {
  return `Olá ${contract.clientName}, segue seu contrato para o evento na data ${dateLabel(contract.startDate)}. Valor: ${money(contract.totalValue)}. Qualquer dúvida estou à disposição.`;
}

function contractPlainText(contract) {
  return [
    "CONTRATO DE LOCAÇÃO DE SALÃO PARA EVENTOS",
    "",
    "LOCADOR:",
    `Nome: ${contract.landlordName || "SEU NOME OU EMPRESA"}`,
    `CPF/CNPJ: ${contract.landlordDocument || "SEU DOCUMENTO"}`,
    `Endereço: ${contract.landlordAddress || "SEU ENDEREÇO"}`,
    "",
    "LOCATÁRIO:",
    `Nome: ${contract.clientName}`,
    `CPF: ${contract.clientCpf}`,
    `Telefone: ${contract.clientPhone}`,
    "",
    "CLÁUSULA 1 - DO OBJETO",
    `Locação do salão para evento na data de ${dateLabel(contract.startDate)} até ${dateLabel(contract.endDate)}`,
    "",
    "CLÁUSULA 2 - DO VALOR E PAGAMENTO",
    `Valor total: ${money(contract.totalValue)}`,
    `Sinal: ${money(contract.depositValue)}`,
    "O valor do sinal não será devolvido em caso de cancelamento.",
    "",
    "CLÁUSULA 3 - DA RESERVA",
    "A data só será reservada após pagamento do sinal.",
    "",
    "CLÁUSULA 4 - DO CANCELAMENTO",
    "Cancelamento com antecedência poderá ter regras conforme combinado.",
    "",
    "CLÁUSULA 5 - RESPONSABILIDADES",
    "O locatário se responsabiliza por danos, uso correto do espaço e cumprimento das regras.",
    "",
    "CLÁUSULA 6 - LIMPEZA",
    "Caso haja sujeira excessiva ou danos, poderá ser cobrada taxa adicional.",
    "",
    "CLÁUSULA 7 - HORÁRIO",
    "O horário deve ser respeitado, podendo haver cobrança extra.",
    "",
    "CLÁUSULA 8 - PROIBIÇÕES",
    "Proibido uso ilegal, substâncias ilícitas e atividades não autorizadas.",
    "",
    "CLÁUSULA 9 - DISPOSIÇÕES GERAIS",
    "Contrato válido após assinatura.",
    "",
    "ASSINATURA LOCADOR",
    "ASSINATURA LOCATÁRIO",
    "",
    `Data: ${dateLabel(contract.startDate)}`
  ].join("\n");
}

function phoneDigits(value = "") {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

function whatsappUrl(contract) {
  const phone = phoneDigits(contract.clientPhone);
  const message = contractSummary(contract);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    document.execCommand("copy");
    field.remove();
  }
  toast(successMessage);
}

function syncAllAutomaticData() {
  data.contracts.forEach(syncContract);
  Object.values(data.calendar).forEach((item) => syncCalendarDay(item.date, item));
}

function exportBackup() {
  const payload = backupSnapshotPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `backup-gestao-salao-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast("Backup exportado.");
}

function validBackupShape(value) {
  if (!value || typeof value !== "object") return false;
  const importedData = value.data || value;
  return importedData
    && typeof importedData === "object"
    && Array.isArray(importedData.contracts ?? [])
    && typeof (importedData.calendar ?? {}) === "object"
    && Array.isArray(importedData.finance ?? [])
    && Array.isArray(importedData.budgets ?? []);
}

function importBackupFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!validBackupShape(parsed)) {
        toast("O arquivo selecionado não é um backup válido do sistema.");
        return;
      }
      const importedData = parsed.data || parsed;
      const normalized = normalize(importedData);
      data.contracts = normalized.contracts;
      data.calendar = normalized.calendar;
      data.finance = normalized.finance;
      data.fixedCosts = normalized.fixedCosts;
      data.suppliers = normalized.suppliers;
      data.toys = normalized.toys;
      data.budgetDraft = normalized.budgetDraft;
      data.budgets = normalized.budgets;
      data.clients = normalized.clients;
      data.checkouts = normalized.checkouts;
      if (parsed.landlordSignature) saveLandlordSignature(parsed.landlordSignature);
      else deleteSavedLandlordSignature();
      ensureBudgetCodes();
      syncAllAutomaticData();
      storageLoadError = false;
      save();
      switchView("home");
      toast("Backup importado com sucesso.");
    } catch {
      toast("Não foi possível importar este arquivo.");
    } finally {
      els.backupFile.value = "";
    }
  };
  reader.readAsText(file);
}

function paymentListRows() {
  return [...data.finance]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((item) => `
      <tr>
        <td>${dateLabel(item.date)}</td>
        <td>${html(financeClientName(item) || "-")}</td>
        <td>${html(financeOriginText(item))}</td>
        <td>${html(financeStatusText(item))}</td>
        <td>${money(item.value)}</td>
      </tr>
    `).join("");
}

function exportReportPdf() {
  const reportWindow = window.open("", "_blank", "width=960,height=760");
  if (!reportWindow) {
    toast("Não foi possível abrir a janela de impressão.");
    return;
  }
  const budgetsRows = [...data.budgets]
    .sort((a, b) => String(a.eventDate || "").localeCompare(String(b.eventDate || "")))
    .map((budget) => `
      <tr>
        <td>${html(budgetDisplayCode(budget))}</td>
        <td>${html(budget.clientName || "-")}</td>
        <td>${html(budget.eventDate ? dateLabel(budget.eventDate) : "-")}</td>
        <td>${money(budget.total)}</td>
        <td>${html(budget.status || "Pendente")}</td>
      </tr>
    `).join("");
  const eventsRows = Object.values(data.calendar)
    .filter((item) => item.status === "rented")
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")))
    .map((item) => `
      <tr>
        <td>${html(item.client || "-")}</td>
        <td>${html(item.date ? dateLabel(item.date) : "-")}</td>
        <td>${html(item.partyType || "-")}</td>
      </tr>
    `).join("");
  const received = receivedFinanceItems().filter((item) => item.type === "income");
  const pending = pendingFinanceItems().filter((item) => item.type === "income");
  const suppliersRows = [...data.suppliers]
    .sort((a, b) => String(a.supplierName || "").localeCompare(String(b.supplierName || "")))
    .map((item) => `
      <tr>
        <td>${html(item.supplierName || "-")}</td>
        <td>${html(item.productName || "-")}</td>
        <td>${money(item.finalPrice)}</td>
      </tr>
    `).join("");
  const toysRows = [...data.toys]
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
    .map((item) => `
      <tr>
        <td>${html(item.name || "-")}</td>
        <td>${html(item.status || "-")}</td>
      </tr>
    `).join("");
  const reportMonth = $("#reportMonth").value || monthKey();
  const fixedMonth = fixedCostTotals(reportMonth);
  const fixedRows = fixedMonth.items
    .sort((a, b) => Number(a.dueDay) - Number(b.dueDay))
    .map((item) => `
      <tr>
        <td>${html(item.name)}</td>
        <td>${html(item.category)}</td>
        <td>${html(item.status === "paid" ? "Pago" : "Pendente")}</td>
        <td>${money(item.value)}</td>
      </tr>
    `).join("");
  reportWindow.document.write(`
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <title>Relatório - Salão Encantare</title>
        <style>
          body { font-family: Arial, sans-serif; color: #172033; padding: 28px; }
          h1 { margin: 0 0 6px; }
          h2 { margin: 28px 0 10px; font-size: 18px; }
          p, li { line-height: 1.5; }
          .meta { color: #667085; margin-bottom: 18px; }
          .summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 16px 0 8px; }
          .summary div { padding: 12px; border: 1px solid #d9e2ec; border-radius: 10px; background: #f8fafc; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          th, td { padding: 10px; border-bottom: 1px solid #d9e2ec; text-align: left; }
          th { text-transform: uppercase; font-size: 12px; color: #667085; }
        </style>
      </head>
      <body>
        <h1>Relatório - Salão Encantare</h1>
        <p class="meta">Data de geração: ${new Date().toLocaleString("pt-BR")}</p>

        <h2>Orçamentos</h2>
        <table>
          <thead><tr><th>Código</th><th>Cliente</th><th>Data</th><th>Valor</th><th>Status</th></tr></thead>
          <tbody>${budgetsRows || `<tr><td colspan="5">Nenhum orçamento cadastrado.</td></tr>`}</tbody>
        </table>

        <h2>Eventos da agenda</h2>
        <table>
          <thead><tr><th>Cliente</th><th>Data</th><th>Tipo de festa</th></tr></thead>
          <tbody>${eventsRows || `<tr><td colspan="3">Nenhum evento cadastrado.</td></tr>`}</tbody>
        </table>

        <h2>Financeiro</h2>
        <div class="summary">
          <div><strong>Total recebido</strong><br>${money(totalValue(received))}</div>
          <div><strong>Total a receber</strong><br>${money(totalValue(pending))}</div>
          <div><strong>Custos fixos pagos do mês</strong><br>${money(fixedMonth.paidTotal)}</div>
          <div><strong>Lucro real do mês</strong><br>${money(totalValue(received) - fixedMonth.paidTotal)}</div>
        </div>
        <table>
          <thead><tr><th>Data</th><th>Cliente</th><th>Origem</th><th>Status</th><th>Valor</th></tr></thead>
          <tbody>${paymentListRows() || `<tr><td colspan="5">Nenhum pagamento registrado.</td></tr>`}</tbody>
        </table>

        <h2>Custos fixos do mês (${reportMonthName(reportMonth)})</h2>
        <div class="summary">
          <div><strong>Total pago</strong><br>${money(fixedMonth.paidTotal)}</div>
          <div><strong>Total pendente</strong><br>${money(fixedMonth.pendingTotal)}</div>
        </div>
        <table>
          <thead><tr><th>Nome</th><th>Categoria</th><th>Status</th><th>Valor</th></tr></thead>
          <tbody>${fixedRows || `<tr><td colspan="4">Nenhum custo fixo cadastrado para o mês.</td></tr>`}</tbody>
        </table>

        <h2>Fornecedores</h2>
        <table>
          <thead><tr><th>Nome</th><th>Produto</th><th>Valor</th></tr></thead>
          <tbody>${suppliersRows || `<tr><td colspan="3">Nenhum fornecedor cadastrado.</td></tr>`}</tbody>
        </table>

        <h2>Brinquedos</h2>
        <table>
          <thead><tr><th>Nome</th><th>Status</th></tr></thead>
          <tbody>${toysRows || `<tr><td colspan="2">Nenhum brinquedo cadastrado.</td></tr>`}</tbody>
        </table>
      </body>
    </html>
  `);
  reportWindow.document.close();
  reportWindow.focus();
  reportWindow.print();
}

function exportBudgetsPdf() {
  const reportWindow = window.open("", "_blank", "width=960,height=760");
  if (!reportWindow) {
    toast("Não foi possível abrir a janela de impressão.");
    return;
  }
  const cards = [...data.budgets]
    .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")))
    .map((budget) => {
      const items = budget.items.map((item) => `<li>${html(item.productName)} - ${html(formatBudgetQuantity(item))} - ${money(item.subtotal)}</li>`).join("");
      return `
        <section style="margin-bottom: 24px; padding: 18px; border: 1px solid #d9e2ec; border-radius: 12px;">
          <h2 style="margin: 0 0 10px;">${html(budgetDisplayCode(budget))}</h2>
          <p><strong>Cliente:</strong> ${html(budget.clientName || "-")}</p>
          <p><strong>Data:</strong> ${html(budget.eventDate ? dateLabel(budget.eventDate) : "-")}</p>
          <p><strong>Tipo de festa:</strong> ${html(budget.partyType || "-")}</p>
          <ul>${items || "<li>Nenhum item.</li>"}</ul>
          <p><strong>Total:</strong> ${money(budget.total)}</p>
        </section>
      `;
    }).join("");
  reportWindow.document.write(`
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <title>Orçamentos - Salão Encantare</title>
        <style>
          body { font-family: Arial, sans-serif; color: #172033; padding: 28px; }
          h1 { margin: 0 0 6px; }
          .meta { color: #667085; margin-bottom: 18px; }
        </style>
      </head>
      <body>
        <h1>Orçamentos - Salão Encantare</h1>
        <p class="meta">Data de geração: ${new Date().toLocaleString("pt-BR")}</p>
        ${cards || "<p>Nenhum orçamento cadastrado.</p>"}
      </body>
    </html>
  `);
  reportWindow.document.close();
  reportWindow.focus();
  reportWindow.print();
}

function updateLivePreview() {
  els.liveContractPreview.innerHTML = renderContractPaper(contractFromForm());
}

function openContract(contract = null) {
  $("#contractModalTitle").textContent = contract ? "Editar contrato automático" : "Novo contrato automático";
  $("#contractId").value = contract?.id || "";
  $("#landlordName").value = contract?.landlordName || "";
  $("#landlordDocument").value = contract?.landlordDocument || "";
  $("#landlordAddress").value = contract?.landlordAddress || "";
  $("#clientName").value = contract?.clientName || "";
  $("#clientCpf").value = contract?.clientCpf || "";
  $("#clientPhone").value = contract?.clientPhone || "";
  $("#startDate").value = contract?.startDate || new Date().toISOString().slice(0, 10);
  $("#endDate").value = contract?.endDate || contract?.startDate || new Date().toISOString().slice(0, 10);
  $("#totalValue").value = contract?.totalValue || "";
  $("#depositValue").value = contract?.depositValue || "";
  currentSignature = contract?.signature || "";
  signatureDirty = false;
  els.contractDialog.showModal();
  setTimeout(() => {
    resizeSignatureCanvas();
    loadSignature(currentSignature);
    updateLivePreview();
  }, 0);
}

function previewContract(id) {
  const contract = data.contracts.find((item) => item.id === id);
  if (!contract) return;
  currentPreviewContractId = id;
  els.savedContractPreview.innerHTML = renderContractPaper(contract);
  els.previewDialog.showModal();
}

function resizeSignatureCanvas() {
  const existing = captureSignature();
  const rect = els.canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  els.canvas.width = Math.max(1, Math.floor(rect.width * scale));
  els.canvas.height = Math.max(1, Math.floor(rect.height * scale));
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = "#172033";
  if (existing) loadSignature(existing);
}

function loadSignature(src) {
  clearCanvas(false);
  if (!src) return;
  const image = new Image();
  image.onload = () => ctx.drawImage(image, 0, 0, els.canvas.clientWidth, els.canvas.clientHeight);
  image.src = src;
}

function clearCanvas(markDirty = true) {
  ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
  if (markDirty) {
    currentSignature = "";
    signatureDirty = true;
    updateLivePreview();
  }
}

function canvasPoint(event) {
  const rect = els.canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function getSignatureData() {
  if (!signatureDirty) return currentSignature;
  return currentSignature || "";
}

function captureSignature() {
  if (!signatureDirty) return currentSignature;
  if (isCanvasBlank()) {
    currentSignature = "";
    return "";
  }
  currentSignature = els.canvas.toDataURL("image/png");
  return currentSignature;
}

function isCanvasBlank() {
  const pixels = ctx.getImageData(0, 0, els.canvas.width, els.canvas.height).data;
  for (let index = 3; index < pixels.length; index += 4) {
    if (pixels[index] !== 0) return false;
  }
  return true;
}

function resizeLandlordSignatureCanvas() {
  const existing = captureLandlordSignature();
  const rect = els.landlordSignatureCanvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  els.landlordSignatureCanvas.width = Math.max(1, Math.floor(rect.width * scale));
  els.landlordSignatureCanvas.height = Math.max(1, Math.floor(rect.height * scale));
  landlordCtx.setTransform(scale, 0, 0, scale, 0, 0);
  landlordCtx.lineCap = "round";
  landlordCtx.lineJoin = "round";
  landlordCtx.lineWidth = 2.4;
  landlordCtx.strokeStyle = "#172033";
  if (existing) loadLandlordSignature(existing);
}

function loadLandlordSignature(src) {
  clearLandlordCanvas(false);
  if (!src) return;
  const image = new Image();
  image.onload = () => landlordCtx.drawImage(image, 0, 0, els.landlordSignatureCanvas.clientWidth, els.landlordSignatureCanvas.clientHeight);
  image.src = src;
}

function clearLandlordCanvas(markDirty = true) {
  landlordCtx.clearRect(0, 0, els.landlordSignatureCanvas.width, els.landlordSignatureCanvas.height);
  if (markDirty) {
    currentLandlordSignature = "";
    landlordSignatureDirty = true;
  }
}

function landlordCanvasPoint(event) {
  const rect = els.landlordSignatureCanvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function captureLandlordSignature() {
  if (!landlordSignatureDirty) return currentLandlordSignature;
  if (isLandlordCanvasBlank()) {
    currentLandlordSignature = "";
    return "";
  }
  currentLandlordSignature = els.landlordSignatureCanvas.toDataURL("image/png");
  return currentLandlordSignature;
}

function isLandlordCanvasBlank() {
  const pixels = landlordCtx.getImageData(0, 0, els.landlordSignatureCanvas.width, els.landlordSignatureCanvas.height).data;
  for (let index = 3; index < pixels.length; index += 4) {
    if (pixels[index] !== 0) return false;
  }
  return true;
}

function renderCalendar() {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  const label = first.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  els.monthLabel.textContent = label[0].toUpperCase() + label.slice(1);
  const statusFilter = $("#calendarStatusFilter").value;
  const payFilter = $("#calendarPaymentFilter").value;
  const chosen = $("#calendarDateFilter").value;
  const cells = [];
  for (let i = 0; i < 42; i += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const key = dateKey(day);
    const item = data.calendar[key] || { date: key, status: "available", payment: "unpaid", client: "", notes: "", contractId: "", depositValue: 0, totalValue: 0 };
    const filtered = (statusFilter !== "all" && item.status !== statusFilter) || (payFilter !== "all" && item.payment !== payFilter);
    cells.push(`<button class="day ${day.getMonth() === month ? "" : "muted"} ${chosen === key ? "selected" : ""} ${filtered ? "filtered" : ""}" data-day="${key}">
      <span class="day-num">${day.getDate()}</span>
      <span class="status ${item.status}">${statusText(item.status)}</span>
      ${item.status === "rented" ? `<span class="pay ${item.payment}">${payText(item.payment)}</span>` : ""}
      ${item.client ? `<strong>${html(item.client)}</strong>` : ""}
      ${item.totalValue ? `<small>${money(item.depositValue)} / ${money(item.totalValue)}</small>` : ""}
      ${item.contractId ? `<span class="pill">Contrato vinculado</span>` : ""}
      ${item.budgetId ? `<span class="pill paid">Orçamento aprovado</span>` : ""}
    </button>`);
  }
  els.calendarGrid.innerHTML = cells.join("");
}

function openCalendar(date) {
  const item = data.calendar[date] || { date, status: "rented", payment: "unpaid", client: "", notes: "", contractId: "", budgetId: "", depositValue: 0, totalValue: 0 };
  $("#calendarTitle").textContent = `Dia ${dateLabel(date)}`;
  $("#calendarDate").value = date;
  $("#calendarStatus").value = item.status;
  $("#calendarPayment").value = item.payment;
  $("#calendarClient").value = item.client;
  $("#calendarDepositValue").value = item.depositValue || "";
  $("#calendarTotalValue").value = item.totalValue || "";
  $("#calendarNotes").value = item.notes;
  $("#calendarContractBtn").style.display = item.contractId ? "inline-flex" : "none";
  $("#calendarContractBtn").dataset.openContract = item.contractId || "";
  $("#deleteCalendar").style.visibility = data.calendar[date] && !item.contractId && !item.budgetId ? "visible" : "hidden";
  els.calendarDialog.showModal();
}

function todayKey() {
  return dateKey(new Date());
}

function checkoutStatusText(status) {
  return { draft: "Rascunho", attention: "Finalizado com atenção", problem: "Finalizado com ocorrência", finished: "Finalizado" }[status] || "Rascunho";
}

function checkoutStatusClass(status) {
  return status === "finished" ? "paid" : status === "problem" ? "unpaid" : status === "attention" ? "partial" : "pending";
}

function checkoutReservations() {
  return Object.values(data.calendar)
    .filter((item) => item.status === "rented")
    .sort((a, b) => b.date.localeCompare(a.date));
}

function findCheckout(id) {
  return data.checkouts.find((item) => item.id === id);
}

function checkoutForReservation(date) {
  return data.checkouts.find((item) => item.reservationId === date);
}

function checkoutFinishedForReservation(date) {
  return data.checkouts.find((item) => item.reservationId === date && item.finishedAt);
}

function isCheckoutEligibleReservation(item) {
  return item.status === "rented" && item.date <= todayKey() && !checkoutFinishedForReservation(item.date);
}

function checkoutEligibleReservations() {
  return checkoutReservations()
    .filter(isCheckoutEligibleReservation)
    .filter((item) => !checkoutForReservation(item.date))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function checkoutFutureReservations() {
  return checkoutReservations()
    .filter((item) => item.date > todayKey() && !checkoutFinishedForReservation(item.date))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function reservationByDate(date) {
  return data.calendar[date] || null;
}

function clientCheckouts(clientName, exceptId = "") {
  const key = String(clientName || "").trim().toLowerCase();
  if (!key) return [];
  return data.checkouts
    .filter((item) => item.id !== exceptId && item.clientName.trim().toLowerCase() === key && item.finishedAt)
    .sort((a, b) => (b.eventDate || "").localeCompare(a.eventDate || ""));
}

function checkoutCard(item, mode = "checkout") {
  const occurrences = item.occurrences.filter((occurrence) => occurrence.status !== "Resolvida").length;
  const checklistProblems = item.checklist.filter((entry) => entry.value !== "ok").length;
  const summary = occurrences || checklistProblems
    ? `${occurrences} ocorrência(s) aberta(s), ${checklistProblems} item(ns) para revisar`
    : "Conferência sem pendências registradas";
  const mainLabel = item.finishedAt ? "Visualizar checkout" : "Continuar checkout";
  return `
    <article class="checkout-card">
      <div class="checkout-card-head">
        <div>
          <h3>${html(item.clientName || "Cliente sem nome")}</h3>
          <p>${dateOrPlaceholder(item.eventDate, "Sem data de evento")}</p>
        </div>
        <span class="pill ${checkoutStatusClass(item.status)}">${checkoutStatusText(item.status)}</span>
      </div>
      <p>${html(summary)}</p>
      ${item.notes ? `<p>${html(item.notes)}</p>` : ""}
      <div class="actions">
        <button class="primary small" data-edit-checkout="${item.id}">${mainLabel}</button>
        <button class="ghost small" data-copy-checkout="${item.id}">Copiar WhatsApp</button>
        <button class="ghost small" data-print-checkout="${item.id}">Gerar resumo</button>
        <button class="danger ghost small" data-delete-checkout="${item.id}">Excluir</button>
      </div>
    </article>
  `;
}

function pendingReservationCard(item) {
  const history = clientCheckouts(item.client);
  return `
    <article class="checkout-card pending-reservation">
      <div class="checkout-card-head">
        <div>
          <h3>${html(item.client || "Cliente sem nome")}</h3>
          <p>${dateLabel(item.date)} - ${payText(item.payment)}</p>
        </div>
        <span class="pill partial">Pendente</span>
      </div>
      <p>${history.length ? `Cliente com ${history.length} conferência(s) anterior(es).` : "Sem histórico anterior de checkout."}</p>
      <div class="actions">
        <button class="primary small" data-new-checkout-reservation="${item.date}">Iniciar checkout</button>
        <button class="ghost small" data-open-calendar="${item.date}">Ver reserva</button>
      </div>
    </article>
  `;
}

function renderCheckout() {
  if (!els.checkoutPendingList || !els.checkoutHistoryList) return;
  const pendingDrafts = data.checkouts
    .filter((item) => !item.finishedAt)
    .sort((a, b) => (a.eventDate || "").localeCompare(b.eventDate || ""));
  const pendingReservations = checkoutEligibleReservations();
  const futureReservations = checkoutFutureReservations();
  els.checkoutPendingList.innerHTML = [
    ...pendingDrafts.map((item) => checkoutCard(item, "pending")),
    ...pendingReservations.map(pendingReservationCard)
  ].join("") || `<div class="empty">Nenhuma reserva liberada para checkout. As reservas aparecem aqui depois da data do evento.</div>`;

  if (els.checkoutFutureList) {
    els.checkoutFutureList.innerHTML = futureReservations.length ? `
      <div class="checkout-list-title">
        <strong>Reservas futuras — ainda não liberadas para checkout</strong>
        <span>Elas serão liberadas automaticamente na data do evento.</span>
      </div>
      ${futureReservations.map((item) => `
        <article class="checkout-card future-reservation">
          <div class="checkout-card-head">
            <div>
              <h3>${html(item.client || "Cliente sem nome")}</h3>
              <p>${dateLabel(item.date)} - ${payText(item.payment)}</p>
            </div>
            <span class="pill">Aguardando evento</span>
          </div>
          <p>Checkout disponível apenas após a data do evento.</p>
          <div class="actions"><button class="ghost small" data-open-calendar="${item.date}">Ver reserva</button></div>
        </article>
      `).join("")}
    ` : "";
  }

  const history = data.checkouts
    .filter((item) => item.finishedAt)
    .sort((a, b) => (b.finishedAt || b.updatedAt).localeCompare(a.finishedAt || a.updatedAt));
  els.checkoutHistoryList.innerHTML = history.length
    ? history.map((item) => checkoutCard(item, "history")).join("")
    : `<div class="empty">Nenhum checkout finalizado ainda.</div>`;
}

function populateCheckoutReservationSelect(selected = "") {
  const reservations = selected
    ? checkoutReservations().filter((item) => isCheckoutEligibleReservation(item) || item.date === selected)
    : checkoutEligibleReservations();
  $("#checkoutReservation").innerHTML = reservations.length
    ? reservations.map((item) => `<option value="${item.date}">${dateLabel(item.date)} - ${html(item.client || "Cliente sem nome")}</option>`).join("")
    : `<option value="">Nenhuma reserva liberada para checkout</option>`;
  if (selected && reservations.some((item) => item.date === selected)) $("#checkoutReservation").value = selected;
}

function renderCheckoutReservationSummary(checkoutId = "") {
  const date = $("#checkoutReservation").value;
  const reservation = reservationByDate(date);
  const client = reservation?.client || "";
  $("#checkoutReservationSummary").innerHTML = reservation ? `
    <div class="detail-grid">
      <div class="detail-row"><span>Cliente</span><strong>${html(reservation.client || "Cliente sem nome")}</strong></div>
      <div class="detail-row"><span>Data do evento</span><strong>${dateLabel(reservation.date)}</strong></div>
      <div class="detail-row"><span>Pagamento</span><strong>${payText(reservation.payment)}</strong></div>
      <div class="detail-row"><span>Valor total</span><strong>${money(reservation.totalValue)}</strong></div>
      <div class="detail-row"><span>Informações</span><strong>${html(reservation.notes || "Sem observações")}</strong></div>
    </div>
  ` : `<div class="empty">Selecione uma reserva para continuar.</div>`;
  const history = clientCheckouts(client, checkoutId);
  $("#checkoutClientHistory").innerHTML = history.length ? `
    <div class="warning-box">
      <strong>Histórico do cliente</strong>
      <p>${history.length} checkout(s) finalizado(s). ${history.some((item) => item.occurrences.length) ? "Há ocorrência anterior registrada." : "Sem ocorrências anteriores registradas."}</p>
    </div>
  ` : `<div class="empty">Sem histórico anterior de checkout para este cliente.</div>`;
}

function renderCheckoutChecklist(checkout) {
  const items = checkout?.checklist || normalizeCheckout({}).checklist;
  $("#checkoutChecklist").innerHTML = items.map((item, index) => `
    <div class="checkout-check-item">
      <strong>${html(item.label)}</strong>
      <div class="segmented">
        ${["ok", "attention", "problem"].map((value) => `
          <label class="${item.value === value ? "active" : ""}">
            <input type="radio" name="check_${index}" value="${value}" ${item.value === value ? "checked" : ""} />
            ${value === "ok" ? "OK" : value === "attention" ? "Atenção" : "Problema"}
          </label>
        `).join("")}
      </div>
    </div>
  `).join("");
}

function renderOccurrenceList() {
  $("#occurrenceList").innerHTML = currentCheckoutOccurrences.length ? currentCheckoutOccurrences.map((item) => `
    <div class="checkout-occurrence">
      <div>
        <strong>${html(item.type || "Ocorrência")}</strong>
        <span>${html(item.status)}${item.value ? ` - ${money(item.value)}` : ""}</span>
        <p>${html(item.description || "Sem descrição")}</p>
      </div>
      <div class="actions">
        <button type="button" class="ghost small" data-edit-occurrence="${item.id}">Editar</button>
        <button type="button" class="danger ghost small" data-delete-occurrence="${item.id}">Excluir</button>
      </div>
    </div>
  `).join("") : `<div class="empty">Nenhuma ocorrência registrada.</div>`;
}

function setCheckoutReadOnly(readOnly) {
  els.checkoutDialog.classList.toggle("readonly-checkout", readOnly);
  ["#checkoutReservation", "#checkoutStatus", "#checkoutResponsible", "#checkoutNotes", "#occurrenceType", "#occurrenceValue", "#occurrenceDescription", "#occurrenceStatus"].forEach((selector) => {
    const field = $(selector);
    if (field) field.disabled = readOnly;
  });
  $$("#checkoutChecklist input").forEach((field) => { field.disabled = readOnly; });
  $("#addOccurrence").style.display = readOnly ? "none" : "inline-flex";
  $$("#occurrenceList button").forEach((button) => { button.style.display = readOnly ? "none" : "inline-flex"; });
  $("#saveCheckoutDraft").style.display = readOnly ? "none" : "inline-flex";
  $("#finishCheckout").style.display = readOnly ? "none" : "inline-flex";
  $("#reopenCheckout").style.display = readOnly ? "inline-flex" : "none";
}

function openCheckout(checkout = null, reservationId = "") {
  const item = normalizeCheckout(checkout || { reservationId });
  const readOnly = Boolean(checkout?.finishedAt);
  $("#checkoutTitle").textContent = readOnly ? "Visualizar checkout finalizado" : checkout ? "Editar checkout" : "Novo checkout";
  $("#checkoutId").value = checkout?.id || "";
  populateCheckoutReservationSelect(item.reservationId);
  $("#checkoutStatus").value = item.status;
  $("#checkoutResponsible").value = item.responsible;
  $("#checkoutNotes").value = item.notes;
  currentCheckoutOccurrences = item.occurrences.map(normalizeOccurrence);
  renderCheckoutReservationSummary(item.id);
  renderCheckoutChecklist(item);
  renderOccurrenceList();
  setCheckoutReadOnly(readOnly);
  $("#deleteCheckout").style.visibility = checkout ? "visible" : "hidden";
  els.checkoutDialog.showModal();
}

function checkoutFromForm(statusOverride = "") {
  const reservation = reservationByDate($("#checkoutReservation").value);
  const id = $("#checkoutId").value || uid("checkout");
  const status = statusOverride || $("#checkoutStatus").value;
  const existing = findCheckout(id);
  const checklist = CHECKOUT_ITEMS.map((label, index) => ({
    label,
    value: $(`input[name="check_${index}"]:checked`)?.value || "ok"
  }));
  const hasProblem = checklist.some((item) => item.value === "problem") || currentCheckoutOccurrences.some((item) => item.status === "Cobrar cliente" || item.status === "Aberta");
  const hasAttention = checklist.some((item) => item.value === "attention") || currentCheckoutOccurrences.length > 0;
  const finalStatus = statusOverride === "finished"
    ? (hasProblem ? "problem" : hasAttention ? "attention" : "finished")
    : status;
  return normalizeCheckout({
    id,
    reservationId: reservation?.date || $("#checkoutReservation").value,
    clientName: reservation?.client || existing?.clientName || "",
    clientPhone: reservation?.clientPhone || existing?.clientPhone || "",
    eventDate: reservation?.date || existing?.eventDate || "",
    status: finalStatus,
    checklist,
    occurrences: currentCheckoutOccurrences,
    notes: $("#checkoutNotes").value.trim(),
    responsible: $("#checkoutResponsible").value.trim(),
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    finishedAt: statusOverride === "finished" ? new Date().toISOString() : existing?.finishedAt || ""
  });
}

function saveCheckout(statusOverride = "") {
  const item = checkoutFromForm(statusOverride);
  const existing = findCheckout(item.id);
  if (existing?.finishedAt && statusOverride !== "reopen") {
    toast("Checkout finalizado. Use Reabrir checkout para alterar.");
    return null;
  }
  if (statusOverride === "reopen") {
    item.status = "draft";
    item.finishedAt = "";
  }
  if (!item.reservationId) {
    toast("Selecione uma reserva para salvar o checkout.");
    return null;
  }
  const duplicate = data.checkouts.find((entry) => entry.id !== item.id && entry.reservationId === item.reservationId);
  if (duplicate) {
    toast("Esta reserva já possui checkout. Edite o registro existente.");
    return null;
  }
  const index = data.checkouts.findIndex((entry) => entry.id === item.id);
  if (index >= 0) data.checkouts[index] = item;
  else data.checkouts.push(item);
  save();
  return item;
}

function checkoutWhatsAppMessage(item) {
  const status = checkoutStatusText(item.status);
  const notes = item.notes || "Sem observações adicionais.";
  const charge = item.occurrences.find((occurrence) => occurrence.status === "Cobrar cliente");
  const occurrenceText = charge
    ? ` Identificamos a seguinte ocorrência: ${charge.type || "ocorrência"} - ${charge.description || "em análise"}${charge.value ? ` (valor estimado: ${money(charge.value)})` : ""}. Entraremos em contato para alinhar os próximos passos.`
    : item.occurrences.length ? " Houve uma ocorrência registrada para acompanhamento interno." : "";
  return `Olá, ${item.clientName || "cliente"}. Finalizamos a conferência do evento realizado em ${dateOrPlaceholder(item.eventDate, "data não informada")}. Status geral: ${status}. Observações: ${notes}.${occurrenceText} Obrigado pela preferência — Encantare Festas e Eventos.`;
}

function checkoutSummaryHtml(item) {
  return `
    <div class="contract-paper checkout-print">
      <h2>Resumo de checkout - Encantare</h2>
      <p><strong>Cliente:</strong> ${html(item.clientName || "Cliente sem nome")}</p>
      <p><strong>Data do evento:</strong> ${dateOrPlaceholder(item.eventDate, "Sem data")}</p>
      <p><strong>Status:</strong> ${checkoutStatusText(item.status)}</p>
      <p><strong>Responsável:</strong> ${html(item.responsible || "Não informado")}</p>
      <h3>Checklist</h3>
      ${item.checklist.map((entry) => `<p><strong>${html(entry.label)}:</strong> ${entry.value === "ok" ? "OK" : entry.value === "attention" ? "Atenção" : "Problema"}</p>`).join("")}
      <h3>Ocorrências</h3>
      ${item.occurrences.length ? item.occurrences.map((entry) => `<p><strong>${html(entry.type || "Ocorrência")}:</strong> ${html(entry.description || "")} - ${html(entry.status)} ${entry.value ? money(entry.value) : ""}</p>`).join("") : "<p>Nenhuma ocorrência registrada.</p>"}
      <h3>Observações</h3>
      <p>${html(item.notes || "Sem observações.")}</p>
    </div>
  `;
}

function printCheckoutSummary(item) {
  const win = window.open("", "_blank");
  if (!win) {
    toast("Permita pop-ups para gerar o resumo.");
    return;
  }
  win.document.write(`<!doctype html><html><head><title>Resumo de checkout</title><link rel="stylesheet" href="styles.css"></head><body>${checkoutSummaryHtml(item)}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

function renderFinance() {
  const selected = $("#financeMonth").value;
  const typeFilter = $("#financeTypeFilter").value;
  const clientFilter = $("#financeClientFilter").value.trim().toLowerCase();
  const statusFilter = $("#financeStatusFilter").value;
  const items = data.finance
    .filter((item) => !selected || item.date.startsWith(selected))
    .filter((item) => typeFilter === "all" || item.type === typeFilter)
    .filter((item) => !clientFilter || financeClientName(item).toLowerCase().includes(clientFilter))
    .filter((item) => statusFilter === "all" || financeStatusValue(item) === statusFilter)
    .sort((a, b) => a.date.localeCompare(b.date));
  const receivedItems = receivedFinanceItems(items);
  const income = receivedItems.filter((item) => item.type === "income").reduce((sum, item) => sum + Number(item.value), 0);
  const expense = receivedItems.filter((item) => item.type === "expense").reduce((sum, item) => sum + Number(item.value), 0);
  const month = selected || monthKey();
  const fixed = fixedCostTotals(month);
  $("#financeIncome").textContent = money(income);
  $("#financeReceivable").textContent = money(totalValue(pendingFinanceItems(items)));
  $("#financeFixedPaid").textContent = money(fixed.paidTotal);
  $("#financeFixedPending").textContent = money(fixed.pendingTotal);
  $("#financeExpense").textContent = money(expense);
  $("#financeRealProfit").textContent = money(income - fixed.paidTotal);
  const clientReceivables = receivablesByClient(pendingFinanceItems(items));
  $("#receivableByClient").innerHTML = clientReceivables.length ? clientReceivables.map(([client, value]) => `
    <div class="row"><div><strong>${html(client)}</strong><span>Valor pendente</span></div><strong class="pending-amount">${money(value)}</strong></div>
  `).join("") : `<div class="empty">Nenhum valor pendente nos filtros atuais.</div>`;
  els.financeRows.innerHTML = items.length ? items.map((item) => `
    <tr class="statement-row ${item.paymentStatus === "pending" ? "is-pending" : item.type}">
      <td>${dateLabel(item.date)}</td>
      <td><span class="pill ${item.type}">${item.type === "income" ? "Entrada" : "Saída"}</span></td>
      <td>${html(financeClientName(item) || "-")}</td>
      <td><span class="pill">${financeOriginText(item)}</span></td>
      <td><span class="pill ${financeStatusValue(item)}">${financeStatusText(item)}</span></td>
      <td>${html(item.description)}</td>
      <td class="${item.paymentStatus === "pending" ? "pending-amount" : item.type}">${money(item.value)}</td>
      <td><button class="ghost small" data-detail-finance="${item.id}">Detalhes</button></td>
    </tr>
  `).join("") : `<tr><td colspan="8"><div class="empty">Nenhuma movimentação encontrada.</div></td></tr>`;
}

function reportMonthName(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(year, monthNumber - 1, 1);
  return date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

function monthlyReportData() {
  const selected = $("#reportMonth").value || monthKey();
  if (!$("#reportMonth").value) $("#reportMonth").value = selected;
  const items = data.finance.filter((item) => item.date.startsWith(selected));
  const received = receivedFinanceItems(items);
  const income = totalValue(received.filter((item) => item.type === "income"));
  const expense = totalValue(received.filter((item) => item.type === "expense"));
  const pending = totalValue(pendingFinanceItems(items));
  const events = Object.values(data.calendar).filter((item) => item.status === "rented" && item.date.startsWith(selected)).length;
  const fixed = fixedCostTotals(selected);
  return { selected, items, income, expense, pending, events, fixedPaid: fixed.paidTotal, fixedPending: fixed.pendingTotal, profit: income - fixed.paidTotal };
}

function renderReports() {
  const report = monthlyReportData();
  $("#reportIncome").textContent = money(report.income);
  $("#reportExpense").textContent = money(report.expense);
  $("#reportFixedPaid").textContent = money(report.fixedPaid);
  $("#reportFixedPending").textContent = money(report.fixedPending);
  $("#reportProfit").textContent = money(report.profit);
  $("#reportEvents").textContent = report.events;
  $("#reportDetails").innerHTML = `
    <div class="row"><div><strong>${reportMonthName(report.selected)}</strong><span>Mês analisado</span></div><span class="pill">Relatório</span></div>
    <div class="row"><div><strong>${money(report.pending)}</strong><span>Valores pendentes no mês</span></div><span class="pill pending">A receber</span></div>
    <div class="row"><div><strong>${money(report.fixedPaid)}</strong><span>Custos fixos pagos no mês</span></div><span class="pill paid">Pago</span></div>
    <div class="row"><div><strong>${money(report.fixedPending)}</strong><span>Custos fixos pendentes no mês</span></div><span class="pill pending">Pendente</span></div>
    <div class="row"><div><strong>${report.items.length}</strong><span>Movimentações registradas</span></div><span class="pill">Extrato</span></div>
  `;
}

function reportPlainText() {
  const report = monthlyReportData();
  return [
    `RELATÓRIO MENSAL - ${reportMonthName(report.selected).toUpperCase()}`,
    `Total de entradas: ${money(report.income)}`,
    `Total de saídas: ${money(report.expense)}`,
    `Custos fixos pagos: ${money(report.fixedPaid)}`,
    `Custos fixos pendentes: ${money(report.fixedPending)}`,
    `Lucro real: ${money(report.profit)}`,
    `Número de eventos: ${report.events}`,
    `Valores pendentes: ${money(report.pending)}`,
    `Movimentações registradas: ${report.items.length}`
  ].join("\n");
}

function openFinance(item = null) {
  $("#financeTitle").textContent = item ? "Editar movimentação" : "Nova movimentação";
  $("#financeId").value = item?.id || "";
  $("#financeDate").value = item?.date || new Date().toISOString().slice(0, 10);
  $("#financeType").value = item?.type || "income";
  $("#financeDescription").value = item?.description || "";
  $("#financeClient").value = item?.client || "";
  $("#financeValue").value = item?.value || "";
  els.financeDialog.showModal();
}

function openFixedCost(item = null) {
  $("#fixedCostTitle").textContent = item ? "Editar custo fixo" : "Novo custo fixo";
  $("#fixedCostId").value = item?.id || "";
  $("#fixedCostName").value = item?.name || "";
  $("#fixedCostCategory").value = item?.category || "outro";
  $("#fixedCostValue").value = item?.value || "";
  $("#fixedCostDueDay").value = item?.dueDay || 1;
  $("#fixedCostRecurrence").value = item?.recurrence || "monthly";
  $("#fixedCostStatus").value = item?.status || "pending";
  $("#fixedCostNotes").value = item?.notes || "";
  els.fixedCostDialog.showModal();
}

function statusText(status) {
  return status === "rented" ? "Alugado" : "Disponível";
}

function payText(payment) {
  return { paid: "Pago", partial: "Pago parcial", unpaid: "Não pago" }[payment] || "Não pago";
}

document.addEventListener("click", (event) => {
  const btn = event.target.closest("button");
  if (!btn) return;
  if (btn.dataset.navGroup !== undefined) {
    toggleNavGroup(btn);
    return;
  }
  if (btn.dataset.view) switchView(btn.dataset.view);
  if (btn.dataset.jump) switchView(btn.dataset.jump);
  if (btn.dataset.close !== undefined) btn.closest("dialog").close();
  if (btn.id === "logoutBtn") logout();
  if (btn.id === "newContract") openContract();
  if (btn.id === "newCheckout") openCheckout();
  if (btn.dataset.newCheckoutReservation) openCheckout(null, btn.dataset.newCheckoutReservation);
  if (btn.dataset.editCheckout) {
    const item = findCheckout(btn.dataset.editCheckout);
    if (item) openCheckout(item);
  }
  if (btn.dataset.copyCheckout) {
    const item = findCheckout(btn.dataset.copyCheckout);
    if (item) copyText(checkoutWhatsAppMessage(item), "Mensagem de checkout copiada.");
  }
  if (btn.dataset.printCheckout) {
    const item = findCheckout(btn.dataset.printCheckout);
    if (item) printCheckoutSummary(item);
  }
  if (btn.dataset.deleteCheckout) {
    const item = findCheckout(btn.dataset.deleteCheckout);
    if (item && confirm(`Deseja excluir o checkout de ${item.clientName || "cliente sem nome"}? Essa ação não apaga a reserva nem outros dados.`)) {
      data.checkouts = data.checkouts.filter((entry) => entry.id !== item.id);
      save();
      toast("Checkout excluído.");
    }
  }
  if (btn.id === "newFixedCost") openFixedCost();
  if (btn.id === "newSupplier") openSupplier();
  if (btn.id === "newToy") openToy();
  if (btn.id === "addBudgetItem") addBudgetItem();
  if (btn.id === "simulateBudgetDiscount") {
    recalculateBudgetDraft();
    save();
    toast("Simulação atualizada.");
  }
  if (btn.id === "applyBudgetDiscount") {
    applyCommercialAdjustments();
    save();
    toast("Ajustes comerciais aplicados.");
  }
  if (btn.id === "recalculateBudget") {
    recalculateBudgetDraft();
    save();
    toast("Orçamento recalculado.");
  }
  if (btn.id === "saveBudget") saveBudget();
  if (btn.id === "generateBudgetWhatsApp") openBudgetWhatsApp();
  if (btn.id === "previewBudgetWhatsApp") {
    const budget = findBudget(currentBudgetPreviewId);
    if (!budget) return;
    const phone = budgetPhoneDigitsFrom(budget);
    if (!phone) {
      toast("Este orçamento não tem telefone válido para WhatsApp.");
      return;
    }
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(buildBudgetWhatsappMessage(budget))}`;
    window.open(url, "_blank");
  }
  if (btn.id === "previewBudgetPdf") {
    const budget = findBudget(currentBudgetPreviewId);
    if (budget) exportSpecificBudgetPdf(budget);
  }
  if (btn.id === "copyBudgetWhatsAppMessage") copyText($("#budgetWhatsAppMessage").value, "Mensagem copiada.");
  if (btn.id === "sendBudgetWhatsAppMessage") {
    if (!budgetPhoneDigits()) {
      toast("Informe o telefone do cliente no orçamento.");
      return;
    }
    const url = `https://wa.me/${budgetPhoneDigits()}?text=${encodeURIComponent($("#budgetWhatsAppMessage").value)}`;
    window.open(url, "_blank");
  }
  if (btn.id === "exportBudgetPdf") exportBudgetPdf();
  if (btn.dataset.previewContract) previewContract(btn.dataset.previewContract);
  if (btn.dataset.openContract) openLinkedContract(btn.dataset.openContract);
  if (btn.dataset.previewBudget) openBudgetPreview(btn.dataset.previewBudget);
  if (btn.dataset.editToy) openToy(data.toys.find((item) => item.id === btn.dataset.editToy));
  if (btn.dataset.removeBudgetItem !== undefined) {
    data.budgetDraft.items.splice(Number(btn.dataset.removeBudgetItem), 1);
    save();
    toast("Item removido do orçamento.");
  }
  if (btn.dataset.editBudget) loadBudgetForEdit(btn.dataset.editBudget);
  if (btn.dataset.approveBudget) openBudgetApproval(btn.dataset.approveBudget);
  if (btn.dataset.rejectBudget) {
    if (!confirm("Deseja marcar este orçamento como recusado?")) return;
    rejectBudget(btn.dataset.rejectBudget);
  }
  if (btn.dataset.budgetEvent) {
    const budget = findBudget(btn.dataset.budgetEvent);
    if (!budget?.eventDateKey) {
      toast("Este orçamento ainda não tem evento vinculado.");
      return;
    }
    switchView("calendar");
    openCalendar(budget.eventDateKey);
  }
  if (btn.dataset.budgetFinance) {
    const budget = findBudget(btn.dataset.budgetFinance);
    const financeId = budget?.financeIds?.[0] || budgetFinanceEntries(btn.dataset.budgetFinance)[0]?.id;
    if (!financeId) {
      toast("Este orçamento ainda não tem registro financeiro vinculado.");
      return;
    }
    switchView("finance");
    openFinanceDetail(financeId);
  }
  if (btn.dataset.deleteBudget) deleteBudget(btn.dataset.deleteBudget);
  if (btn.dataset.deleteToy && confirm("Deseja excluir este brinquedo?")) {
    data.toys = data.toys.filter((item) => item.id !== btn.dataset.deleteToy);
    syncBudgetToyAdjustmentsFromCatalog();
    save();
    toast("Brinquedo excluído.");
  }
  if (btn.dataset.editSupplier) openSupplier(data.suppliers.find((item) => item.id === btn.dataset.editSupplier));
  if (btn.dataset.deleteSupplier && confirm("Deseja excluir este fornecedor/produto?")) {
    data.suppliers = data.suppliers.filter((item) => item.id !== btn.dataset.deleteSupplier);
    save();
    toast("Fornecedor excluído.");
  }
  if (btn.dataset.editContract) openContract(data.contracts.find((item) => item.id === btn.dataset.editContract));
  if (btn.dataset.deleteContract && confirm("Deseja excluir este contrato?")) {
    removeContractSync(btn.dataset.deleteContract, true);
    data.contracts = data.contracts.filter((item) => item.id !== btn.dataset.deleteContract);
    save();
    toast("Contrato excluído e sincronização removida.");
  }
  if (btn.id === "printContract") window.print();
  if (btn.id === "sendWhatsAppContract") {
    const contract = findContract(currentPreviewContractId);
    if (!contract) return;
    if (!phoneDigits(contract.clientPhone)) {
      toast("Informe o telefone do cliente no contrato antes de enviar.");
      return;
    }
    window.open(whatsappUrl(contract), "_blank");
  }
  if (btn.id === "copyContractSummary") {
    const contract = findContract(currentPreviewContractId);
    if (contract) copyText(contractSummary(contract), "Resumo copiado.");
  }
  if (btn.id === "copyFullContract") {
    const contract = findContract(currentPreviewContractId);
    if (contract) copyText(contractPlainText(contract), "Contrato copiado.");
  }
  if (btn.id === "editLandlordSignature") {
    currentLandlordSignature = getSavedLandlordSignature();
    landlordSignatureDirty = false;
    els.landlordSignatureDialog.showModal();
    setTimeout(() => {
      resizeLandlordSignatureCanvas();
      loadLandlordSignature(currentLandlordSignature);
    }, 0);
  }
  if (btn.id === "deleteLandlordSignature" && confirm("Deseja apagar a assinatura salva do locador?")) {
    deleteSavedLandlordSignature();
    updateLivePreview();
    toast("Assinatura do locador apagada.");
  }
  if (btn.id === "clearLandlordSignature") clearLandlordCanvas();
  if (btn.id === "saveLandlordSignature") {
    const signature = captureLandlordSignature();
    if (!signature) {
      toast("Desenhe a assinatura antes de salvar.");
      return;
    }
    saveLandlordSignature(signature);
    els.landlordSignatureDialog.close();
    updateLivePreview();
    toast("Assinatura do locador salva.");
  }
  if (btn.id === "clearSignature") clearCanvas();
  if (btn.id === "prevMonth") { cursor.setMonth(cursor.getMonth() - 1); renderCalendar(); }
  if (btn.id === "nextMonth") { cursor.setMonth(cursor.getMonth() + 1); renderCalendar(); }
  if (btn.dataset.day) openCalendar(btn.dataset.day);
  if (btn.dataset.openCalendar) {
    if (els.financeDetailDialog.open) els.financeDetailDialog.close();
    openCalendar(btn.dataset.openCalendar);
  }
  if (btn.dataset.detailFinance) openFinanceDetail(btn.dataset.detailFinance);
  if (btn.id === "deleteCalendar") {
    const date = $("#calendarDate").value;
    if (confirm(`Deseja excluir o agendamento de ${dateLabel(date)}? Essa ação também remove os lançamentos financeiros vinculados a esse agendamento.`)) {
      removeCalendarSync(date, true);
      delete data.calendar[date];
      els.calendarDialog.close();
      save();
      toast("Agendamento excluído e financeiro atualizado.");
    }
  }
  if (btn.id === "newFinance") openFinance();
  if (btn.dataset.editFixedCost) openFixedCost(data.fixedCosts.find((item) => item.id === btn.dataset.editFixedCost));
  if (btn.dataset.deleteFixedCost && confirm("Deseja excluir este custo fixo?")) {
    data.fixedCosts = data.fixedCosts.filter((item) => item.id !== btn.dataset.deleteFixedCost);
    save();
    toast("Custo fixo excluído.");
  }
  if (btn.dataset.editFinance) openFinance(data.finance.find((item) => item.id === btn.dataset.editFinance));
  if (btn.dataset.deleteFinance && confirm("Deseja excluir esta movimentação?")) {
    data.finance = data.finance.filter((item) => item.id !== btn.dataset.deleteFinance);
    save();
    toast("Movimentação excluída.");
  }
  if (btn.id === "openClearDataDialog") {
    $("#clearDataConfirmText").value = "";
    $("#confirmClearAll").disabled = true;
    els.clearDataDialog.showModal();
  }
  if (btn.id === "confirmClearAll") {
    if ($("#clearDataConfirmText").value !== "EXCLUIR") {
      toast("Digite EXCLUIR para confirmar.");
      return;
    }
    data.contracts = [];
    data.calendar = {};
    data.finance = [];
    data.fixedCosts = [];
    data.suppliers = [];
    data.toys = [];
    data.budgetDraft = normalizeBudgetDraft({});
    data.budgets = [];
    data.clients = [];
    data.checkouts = [];
    deleteSavedLandlordSignature();
    localStorage.removeItem(AUTO_BACKUP_DATA_KEY);
    localStorage.removeItem(KEY);
    storageLoadError = false;
    save();
    els.clearDataDialog.close();
    switchView("home");
    toast("Todos os dados foram excluídos permanentemente.");
  }
  if (btn.id === "exportBackup") exportBackup();
  if (btn.id === "exportReportPdf") exportReportPdf();
  if (btn.id === "exportBudgetsPdf") exportBudgetsPdf();
  if (btn.id === "importBackup") els.backupFile.click();
  if (btn.id === "copyReport") copyText(reportPlainText(), "Relatório copiado.");
  if (btn.id === "registerPartialPayment") registerPaymentForPending();
  if (btn.id === "addOccurrence") {
    const type = $("#occurrenceType").value.trim();
    const description = $("#occurrenceDescription").value.trim();
    if (!type && !description) {
      toast("Informe o tipo ou descrição da ocorrência.");
      return;
    }
    const editingId = btn.dataset.editingOccurrence;
    const item = normalizeOccurrence({
      id: editingId || uid("occurrence"),
      type,
      description,
      value: Number($("#occurrenceValue").value || 0),
      status: $("#occurrenceStatus").value
    });
    const index = currentCheckoutOccurrences.findIndex((entry) => entry.id === item.id);
    if (index >= 0) currentCheckoutOccurrences[index] = item;
    else currentCheckoutOccurrences.push(item);
    delete btn.dataset.editingOccurrence;
    btn.textContent = "Registrar ocorrência";
    $("#occurrenceType").value = "";
    $("#occurrenceDescription").value = "";
    $("#occurrenceValue").value = "";
    $("#occurrenceStatus").value = "Aberta";
    renderOccurrenceList();
  }
  if (btn.dataset.editOccurrence) {
    const item = currentCheckoutOccurrences.find((entry) => entry.id === btn.dataset.editOccurrence);
    if (!item) return;
    $("#occurrenceType").value = item.type;
    $("#occurrenceDescription").value = item.description;
    $("#occurrenceValue").value = item.value || "";
    $("#occurrenceStatus").value = item.status;
    $("#addOccurrence").dataset.editingOccurrence = item.id;
    $("#addOccurrence").textContent = "Salvar ocorrência";
  }
  if (btn.dataset.deleteOccurrence) {
    if (!confirm("Deseja excluir esta ocorrência do checkout?")) return;
    currentCheckoutOccurrences = currentCheckoutOccurrences.filter((entry) => entry.id !== btn.dataset.deleteOccurrence);
    renderOccurrenceList();
  }
  if (btn.id === "saveCheckoutDraft") {
    const item = saveCheckout("draft");
    if (item) {
      els.checkoutDialog.close();
      toast("Rascunho de checkout salvo.");
    }
  }
  if (btn.id === "finishCheckout") {
    if (!confirm("Deseja finalizar este checkout e gravar no histórico do cliente/reserva?")) return;
    const item = saveCheckout("finished");
    if (item) {
      els.checkoutDialog.close();
      toast("Checkout finalizado.");
    }
  }
  if (btn.id === "copyCheckoutWhatsApp") {
    const item = checkoutFromForm();
    copyText(checkoutWhatsAppMessage(item), "Mensagem de checkout copiada.");
  }
  if (btn.id === "printCheckoutSummary") printCheckoutSummary(checkoutFromForm());
  if (btn.id === "reopenCheckout") {
    if (!confirm("Deseja reabrir este checkout finalizado para edição? Ele voltará para a lista de pendentes até ser finalizado novamente.")) return;
    const item = saveCheckout("reopen");
    if (item) {
      els.checkoutDialog.close();
      toast("Checkout reaberto para edição.");
    }
  }
  if (btn.id === "deleteCheckout") {
    const id = $("#checkoutId").value;
    const item = findCheckout(id);
    if (!item) return;
    if (!confirm(`Deseja excluir o checkout de ${item.clientName || "cliente sem nome"}? Essa ação não apaga a reserva nem outros dados.`)) return;
    data.checkouts = data.checkouts.filter((entry) => entry.id !== id);
    els.checkoutDialog.close();
    save();
    toast("Checkout excluído.");
  }
});

document.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.id === "checkoutReservation") renderCheckoutReservationSummary($("#checkoutId").value);
  if (target.matches("[data-budget-toy-check]")) {
    const index = Number(target.dataset.budgetToyCheck);
    data.budgetDraft.toyAdjustments[index].selected = target.checked;
    save();
  }
});

document.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.matches("[data-budget-toy-value]")) {
    const index = Number(target.dataset.budgetToyValue);
    data.budgetDraft.toyAdjustments[index].value = Number(target.value || 0);
    save();
  }
  if (target.matches("[data-budget-item-field]")) {
    updateBudgetItemField(Number(target.dataset.budgetItemIndex), target.dataset.budgetItemField, target.value);
  }
});

els.loginForm.addEventListener("submit", handleLogin);
els.checkoutForm.addEventListener("submit", (event) => event.preventDefault());
els.contractForm.addEventListener("input", updateLivePreview);
["#budgetClientName", "#budgetClientPhone", "#budgetEventDate", "#budgetPartyType", "#budgetNotes"].forEach((selector) => {
  $(selector).addEventListener("input", syncBudgetDraftFields);
  $(selector).addEventListener("change", syncBudgetDraftFields);
});
$("#budgetToyUsage").addEventListener("change", handleBudgetToyUsageChange);
["#budgetGlobalDiscountPercent", "#budgetGlobalDiscountValue", "#budgetGlobalMarginPercent"].forEach((selector) => {
  $(selector).addEventListener("input", () => {
    data.budgetDraft.adjustments.globalDiscountPercent = Number($("#budgetGlobalDiscountPercent").value || 0);
    data.budgetDraft.adjustments.globalDiscountValue = Number($("#budgetGlobalDiscountValue").value || 0);
    data.budgetDraft.adjustments.globalMarginPercent = Number($("#budgetGlobalMarginPercent").value || 0);
    persistOnly();
  });
});
els.budgetApprovalForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const budgetId = $("#approvalBudgetId").value || currentBudgetApprovalId;
  if (!budgetId) return;
  const confirmed = confirm("Deseja aprovar este orçamento e gerar automaticamente o evento, financeiro e histórico do cliente?");
  if (!confirmed) return;
  const success = approveBudget(
    budgetId,
    Number($("#approvalEntryAmount").value || 0),
    $("#approvalPaymentMethod").value.trim(),
    $("#approvalPaymentNotes").value.trim()
  );
  if (!success) return;
  currentBudgetApprovalId = "";
  els.budgetApprovalDialog.close();
});
els.supplierForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("#supplierId").value || uid("supplier");
  const item = normalizeSupplier({
    id,
    supplierName: $("#supplierName").value.trim(),
    phone: $("#supplierPhone").value.trim(),
    productName: $("#supplierProduct").value.trim(),
    category: $("#supplierCategory").value,
    unit: $("#supplierUnit").value,
    cost: Number($("#supplierCost").value),
    margin: Number($("#supplierMargin").value),
    finalPrice: calculateSupplierFinalPrice($("#supplierCost").value, $("#supplierMargin").value)
  });
  const index = data.suppliers.findIndex((entry) => entry.id === id);
  if (index >= 0) data.suppliers[index] = item;
  else data.suppliers.push(item);
  els.supplierDialog.close();
  save();
  toast("Fornecedor salvo.");
});
els.toyForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("#toyId").value || uid("toy");
  const item = normalizeToy({
    id,
    name: $("#toyName").value.trim(),
    description: $("#toyDescription").value.trim(),
    defaultAdjustment: Number($("#toyDefaultAdjustment").value || 0),
    status: $("#toyStatus").value,
    notes: $("#toyNotes").value.trim()
  });
  const index = data.toys.findIndex((entry) => entry.id === id);
  if (index >= 0) data.toys[index] = item;
  else data.toys.push(item);
  syncBudgetToyAdjustmentsFromCatalog();
  els.toyDialog.close();
  save();
  toast("Brinquedo salvo.");
});
els.contractForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const contract = contractFromForm();
  if (!contract.signature) {
    const proceed = confirm("O contrato está sem assinatura digital. Deseja salvar mesmo assim?");
    if (!proceed) return;
  }
  const index = data.contracts.findIndex((item) => item.id === contract.id);
  if (index >= 0) data.contracts[index] = contract;
  else data.contracts.push(contract);
  syncContract(contract);
  els.contractDialog.close();
  save();
  toast("Contrato salvo, calendário e financeiro sincronizados.");
});

els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  drawing = true;
  signatureDirty = true;
  currentSignature = "";
  els.canvas.setPointerCapture(event.pointerId);
  const point = canvasPoint(event);
  ctx.beginPath();
  ctx.moveTo(point.x, point.y);
  ctx.lineTo(point.x + 0.01, point.y + 0.01);
  ctx.stroke();
});
els.canvas.addEventListener("pointermove", (event) => {
  if (!drawing) return;
  event.preventDefault();
  const point = canvasPoint(event);
  ctx.lineTo(point.x, point.y);
  ctx.stroke();
});
["pointerup", "pointerleave", "pointercancel"].forEach((type) => els.canvas.addEventListener(type, (event) => {
  if (!drawing) return;
  event.preventDefault();
  drawing = false;
  currentSignature = captureSignature();
  updateLivePreview();
}));

els.landlordSignatureCanvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  landlordDrawing = true;
  landlordSignatureDirty = true;
  currentLandlordSignature = "";
  els.landlordSignatureCanvas.setPointerCapture(event.pointerId);
  const point = landlordCanvasPoint(event);
  landlordCtx.beginPath();
  landlordCtx.moveTo(point.x, point.y);
  landlordCtx.lineTo(point.x + 0.01, point.y + 0.01);
  landlordCtx.stroke();
});

els.landlordSignatureCanvas.addEventListener("pointermove", (event) => {
  if (!landlordDrawing) return;
  event.preventDefault();
  const point = landlordCanvasPoint(event);
  landlordCtx.lineTo(point.x, point.y);
  landlordCtx.stroke();
});

["pointerup", "pointerleave", "pointercancel"].forEach((type) => els.landlordSignatureCanvas.addEventListener(type, (event) => {
  if (!landlordDrawing) return;
  event.preventDefault();
  landlordDrawing = false;
  currentLandlordSignature = captureLandlordSignature();
}));

els.calendarForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const date = $("#calendarDate").value;
  const previousCalendarItem = data.calendar[date] || {};
  data.calendar[date] = {
    date,
    status: $("#calendarStatus").value,
    payment: $("#calendarPayment").value,
    client: $("#calendarClient").value.trim(),
    depositValue: Number($("#calendarDepositValue").value || 0),
    totalValue: Number($("#calendarTotalValue").value || 0),
    notes: $("#calendarNotes").value.trim(),
    contractId: previousCalendarItem.contractId || "",
    budgetId: previousCalendarItem.budgetId || "",
    clientPhone: previousCalendarItem.clientPhone || "",
    partyType: previousCalendarItem.partyType || "",
    toyUsage: previousCalendarItem.toyUsage || "",
    toyAdjustments: previousCalendarItem.toyAdjustments || []
  };
  syncCalendarDay(date, data.calendar[date]);
  els.calendarDialog.close();
  save();
  toast("Agendamento salvo e financeiro atualizado.");
});

els.financeForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("#financeId").value || uid("finance");
  const item = {
    id,
    date: $("#financeDate").value,
    type: $("#financeType").value,
    description: $("#financeDescription").value.trim(),
    client: $("#financeClient").value.trim(),
    value: Number($("#financeValue").value),
    source: "manual",
    paymentStatus: "received"
  };
  const index = data.finance.findIndex((entry) => entry.id === id);
  if (index >= 0) data.finance[index] = item;
  else data.finance.push(item);
  els.financeDialog.close();
  save();
  toast("Movimentação salva.");
});

els.fixedCostForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("#fixedCostId").value || uid("fixedcost");
  const item = normalizeFixedCost({
    id,
    name: $("#fixedCostName").value.trim(),
    category: $("#fixedCostCategory").value,
    value: Number($("#fixedCostValue").value),
    dueDay: Number($("#fixedCostDueDay").value),
    recurrence: $("#fixedCostRecurrence").value,
    status: $("#fixedCostStatus").value,
    notes: $("#fixedCostNotes").value.trim(),
    createdAt: data.fixedCosts.find((entry) => entry.id === id)?.createdAt || new Date().toISOString()
  });
  const index = data.fixedCosts.findIndex((entry) => entry.id === id);
  if (index >= 0) data.fixedCosts[index] = item;
  else data.fixedCosts.push(item);
  els.fixedCostDialog.close();
  save();
  toast("Custo fixo salvo.");
});

els.contractFilter.addEventListener("input", renderContracts);
$("#calendarStatusFilter").addEventListener("change", renderCalendar);
$("#calendarPaymentFilter").addEventListener("change", renderCalendar);
$("#calendarDateFilter").addEventListener("change", () => {
  const value = $("#calendarDateFilter").value;
  if (value) {
    const [year, month] = value.split("-").map(Number);
    cursor = new Date(year, month - 1, 1);
  }
  renderCalendar();
});
$("#financeMonth").addEventListener("change", renderFinance);
$("#financeTypeFilter").addEventListener("change", renderFinance);
$("#financeClientFilter").addEventListener("input", renderFinance);
$("#financeStatusFilter").addEventListener("change", renderFinance);
$("#fixedCostMonth").addEventListener("change", renderFixedCosts);
$("#fixedCostStatusFilter").addEventListener("change", renderFixedCosts);
els.supplierSearch.addEventListener("input", renderSuppliers);
$("#supplierCost").addEventListener("input", updateSupplierPricePreview);
$("#supplierMargin").addEventListener("input", updateSupplierPricePreview);
els.toySearch.addEventListener("input", renderToys);
$("#toyStatusFilter").addEventListener("change", renderToys);
$("#reportMonth").addEventListener("change", renderReports);
els.backupFile.addEventListener("change", () => {
  const file = els.backupFile.files?.[0];
  if (!file) return;
  if (!confirm("Importar este backup irá substituir todos os dados atuais. Deseja continuar?")) {
    els.backupFile.value = "";
    return;
  }
  importBackupFile(file);
});
$("#clearDataConfirmText").addEventListener("input", () => {
  $("#confirmClearAll").disabled = $("#clearDataConfirmText").value !== "EXCLUIR";
});
els.autoBackupToggle.checked = isAutoBackupEnabled();
els.autoBackupToggle.addEventListener("change", () => {
  setAutoBackupEnabled(els.autoBackupToggle.checked);
  if (els.autoBackupToggle.checked) {
    saveAutomaticBackupSnapshot();
    toast("Backup automático ativado.");
    return;
  }
  toast("Backup automático desativado.");
});
window.addEventListener("resize", () => {
  if (els.contractDialog.open) {
    const signature = getSignatureData();
    resizeSignatureCanvas();
    loadSignature(signature);
  }
  if (els.landlordSignatureDialog.open) {
    const signature = captureLandlordSignature();
    resizeLandlordSignatureCanvas();
    loadLandlordSignature(signature);
  }
});

ensureBudgetCodes();
setAuthUi();
render();
syncNavGroups($(".nav.active")?.dataset.view || "home");




