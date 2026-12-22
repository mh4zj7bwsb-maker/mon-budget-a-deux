
const cats = [
  "Logement",
  "Eau & électricité",
  "Impôts",
  "Courses",
  "Voiture",
  "Santé",
  "Téléphone & abonnements",
  "Loisirs",
  "Vêtements",
  "Épargne",
  "Autres",
  "À vérifier"
];

const defaults = {
  Logement: 250,
  "Eau & électricité": 0,
  Impôts: 0,
  Courses: 500,
  Voiture: 180,
  Santé: 60,
  "Téléphone & abonnements": 60,
  Loisirs: 120,
  Vêtements: 50,
  Épargne: 150,
  Autres: 100
};

const SUPABASE_URL = "https://jnzgwzxghxbgtsugsatc.supabase.co";
const SUPABASE_KEY = "sb_publishable_6kGr7RTjDiB1i4SEUIdLsA_EhvWbZwT";

if (!window.supabase) {
  alert("ERREUR : Supabase ne s'est pas chargé. Vérifie ta connexion internet.");
  throw new Error("Supabase non chargé");
}

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);


const money = n =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR"
  }).format(Number(n) || 0);

const storageKey = "budgetDeuxV1"; // anciennes données restées sur l'appareil
const empty = () => ({ budgets: { ...defaults }, fixed: [], transactions: [] });
let data = empty();
let currentUser = null;

const $ = id => document.getElementById(id);

function status(message, error = false) {
  ["syncStatus", "authSyncStatus"].forEach(id => {
    const el = $(id);
    if (el) { el.textContent = message; el.classList.toggle("error", error); }
  });
}

function newId() {
  return crypto.randomUUID();
}

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]
  );
}

function month() {
  return $("month").value;
}

function inMonth(transaction) {
  return String(transaction.date).startsWith(month());
}

// Une charge fixe est "prélevée" si une dépense du mois, dans la même enveloppe,
// a un montant proche (20 %) ou un mot en commun avec son nom : on ne la compte alors qu'une fois.
function fixedStatus() {
  const current = month() >= new Date().toISOString().slice(0, 7);
  const free = data.transactions.filter(t => inMonth(t) && t.type === "expense")
    .map(t => ({ t, words: clean(t.label).split(" ").filter(w => w.length >= 4) }));
  return data.fixed.map(f => {
    if (!current) return { f, paid: true };
    const words = clean(f.name).split(" ").filter(w => w.length >= 4);
    const near = free.filter(x => x.t.category === f.category &&
      (Math.abs(x.t.amount - f.amount) <= f.amount * 0.2 || words.some(w => x.words.includes(w))))
      .sort((p, q) => Math.abs(p.t.amount - f.amount) - Math.abs(q.t.amount - f.amount));
    if (!near.length) return { f, paid: false };
    free.splice(free.indexOf(near[0]), 1);
    return { f, paid: true };
  });
}

function totals() {
  const transactions = data.transactions.filter(inMonth);

  const income = transactions
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const spent = transactions
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const fixed = data.fixed.reduce(
    (sum, f) => sum + Number(f.amount), 0
  );

  const pending = fixedStatus().filter(s => !s.paid);
  const toPay = pending.reduce((sum, s) => sum + s.f.amount, 0);

  return {
    income,
    spent,
    fixed,
    toPay,
    pending,
    remaining: income - spent - toPay
  };
}

function render() {
  charts();
  insights();
  const t = totals();
  const status = fixedStatus();

  $("incomeTotal").textContent = money(t.income);
  $("fixedTotal").textContent = money(t.fixed);
  $("spentTotal").textContent = money(t.spent);
  $("remaining").textContent = money(t.remaining);

  $("envelopes").innerHTML = cats.map(category => {
    const real = data.transactions
      .filter(x =>
        inMonth(x) &&
        x.type === "expense" &&
        x.category === category
      )
      .reduce((sum, x) => sum + Number(x.amount), 0);

    const budget = Number(data.budgets[category] || 0);
    const planned = t.pending.filter(s => s.f.category === category)
      .reduce((sum, s) => sum + s.f.amount, 0);
    const used = real + planned;
    const percent = budget
      ? Math.min(100, used / budget * 100)
      : 0;

    return `
      <div class="envelope ${used > budget ? "over" : ""}">
        <div class="env-head">
          <span>${escapeHTML(category)}</span>
          <span>${money(budget)}</span>
        </div>
        <div class="env-meta">
          ${money(used)} dépensés · ${used > budget ? "⚠️ dépassé de " + money(used - budget) : money(budget - used) + " restants"}${planned ? "<br>dont charges fixes à prélever : " + money(planned) : ""}
        </div>
        <div class="bar">
          <i style="width:${percent}%"></i>
        </div>
      </div>
    `;
  }).join("");

  const options = chosen => cats.map(c => `<option ${c === chosen ? "selected" : ""}>${escapeHTML(c)}</option>`).join("");
  $("fixedList").innerHTML = cats.map(category => {
    const list = data.fixed.map((f, index) => ({ ...f, index })).filter(f => f.category === category);
    if (!list.length) return "";
    return `<h3>${escapeHTML(category)} · ${money(list.reduce((s, f) => s + f.amount, 0))}</h3>` +
      list.map(f => `
      <div class="fixed-row">
        <span>${status[f.index].paid ? "✓" : "⏳"} ${escapeHTML(f.name)}</span>
        <select data-fixed-cat="${escapeHTML(f.id)}">${options(f.category)}</select>
        <strong>${money(f.amount)} <button data-del-fixed="${f.index}">×</button></strong>
      </div>`).join("");
  }).join("") || "<p class='hint'>Aucune charge fixe ajoutée.</p>";

  const rows = data.transactions
    .filter(inMonth)
    .sort((a, b) => b.date.localeCompare(a.date));

  $("transactions").innerHTML = rows.length
    ? rows.map(x => `
      <tr>
        <td>${escapeHTML(x.date)}</td>
        <td>${escapeHTML(x.label)}</td>
        <td><select data-cat="${escapeHTML(x.id)}">${cats.map(c => `<option ${c === x.category ? "selected" : ""}>${escapeHTML(c)}</option>`).join("")}</select></td>
        <td class="${x.type === "income" ? "positive" : "negative"}">
          ${x.type === "income" ? "+" : "−"}${money(x.amount)}
        </td>
        <td><button data-del-tx="${escapeHTML(x.id)}">×</button></td>
      </tr>
    `).join("")
    : "<tr><td colspan='5'>Aucune opération pour cette période.</td></tr>";
}

/* ASSISTANT D'ANALYSE */

const shiftMonth = (m, n) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
};
const noise = "paiement par carte prelevement virement instantane emis recu retrait distributeur sepa".split(" ");

function insights() {
  const m = month();
  if (!m) return;
  const spent = (list, cat) => list.filter(t => t.type === "expense" && (!cat || t.category === cat))
    .reduce((s, t) => s + Number(t.amount), 0);
  const inM = x => data.transactions.filter(t => t.date.startsWith(x));
  const before = [1, 2, 3].map(i => shiftMonth(m, -i)).filter(x => inM(x).length);
  const notes = [];

  if (before.length >= 2) {
    cats.filter(c => c !== "Épargne" && c !== "À vérifier").forEach(c => {
      const now = spent(inM(m), c);
      const avg = before.reduce((s, x) => s + spent(inM(x), c), 0) / before.length;
      if (avg > 0 && now - avg >= 20 && now > avg * 1.2) {
        notes.push(`📈 ${c} : ${money(now)} ce mois-ci, soit ${Math.round((now / avg - 1) * 100)} % de plus que la moyenne des ${before.length} mois précédents (${money(avg)}).`);
      }
    });
  }

  const six = [0, 1, 2, 3, 4, 5].map(i => shiftMonth(m, -i)).filter(x => inM(x).length);
  cats.forEach(c => {
    const budget = Number(data.budgets[c] || 0);
    const over = six.filter(x => budget && spent(inM(x), c) > budget).length;
    if (over >= 3) notes.push(`⚠️ ${c} : budget dépassé ${over} mois sur les ${six.length} derniers.`);
  });

  const groups = {};
  six.forEach(x => inM(x).filter(t => t.type === "expense").forEach(t => {
    const words = clean(t.label).split(" ").filter(w => w.length >= 3 && !noise.includes(w));
    if (words.length < 1) return;
    const key = words.slice(0, 3).join(" ");
    (groups[key] = groups[key] || []).push({ month: x, amount: Number(t.amount), label: t.label });
  }));
  const recurring = Object.values(groups).filter(g => {
    const months = new Set(g.map(i => i.month));
    const amounts = g.map(i => i.amount);
    return months.size >= 3 && Math.max(...amounts) <= Math.min(...amounts) * 1.15;
  });
  if (recurring.length) {
    notes.push(`🔁 ${recurring.length} dépense(s) récurrente(s) détectée(s) : ` + recurring.map(g =>
      `${g[0].label.replace(/\s+/g, " ").slice(0, 40)} (~${money(g[g.length - 1].amount)}/mois)`).join(" ; ") + ".");
  }

  const today = new Date();
  if (m === today.toISOString().slice(0, 7) && today.getDate() >= 7) {
    const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const now = spent(inM(m));
    const forecast = now / today.getDate() * days;
    const budgets = cats.reduce((s, c) => s + Number(data.budgets[c] || 0), 0);
    notes.push(`🔮 À ce rythme (${money(now)} en ${today.getDate()} jours), vos dépenses du mois pourraient atteindre environ ${money(forecast)}` +
      (budgets ? `, pour ${money(budgets)} de budgets (${forecast > budgets ? "dépassement d'environ " + money(forecast - budgets) : "dans les limites"})` : "") +
      ". Estimation approximative : elle ne tient pas compte des prélèvements à venir.");
  }

  $("insights").innerHTML = notes.length ? notes.map(n => `<p>${escapeHTML(n)}</p>`).join("")
    : "<p class='hint'>Rien à signaler. Les analyses utilisent vos opérations : il faut plusieurs mois importés pour repérer les hausses et les abonnements.</p>";
}

/* GRAPHIQUES */

function charts() {
  const [year, mon] = (month() || new Date().toISOString().slice(0, 7)).split("-").map(Number);
  const months = Array.from({ length: Number($("range").value) }, (_, i) =>
    new Date(Date.UTC(year, mon - 1 - i, 1)).toISOString().slice(0, 7)).reverse();
  curve(months);
  const chosen = $("chartCat").value;
  const sum = list => list.reduce((s, t) => s + Number(t.amount), 0);
  const period = data.transactions.filter(t => months.includes(t.date.slice(0, 7)));
  const rows = months.map(m => {
    const list = period.filter(t => t.date.startsWith(m));
    return {
      m,
      out: sum(list.filter(t => t.type === "expense" && (!chosen || t.category === chosen))),
      inc: chosen ? 0 : sum(list.filter(t => t.type === "income"))
    };
  });
  const max = Math.max(1, ...rows.map(r => Math.max(r.out, r.inc)));
  const bar = (value, top, cls) => `<div class="g-bar ${cls}" style="width:${value / top * 100}%"></div>`;

  $("evolution").innerHTML = rows.map(r => `
    <div class="g-row"><span>${r.m.slice(5)}/${r.m.slice(0, 4)}</span><div>
      ${bar(r.out, max, "out")}${chosen ? "" : bar(r.inc, max, "inc")}
      <small>Dépenses ${money(r.out)}${chosen ? "" : ` · Revenus ${money(r.inc)} · Solde ${money(r.inc - r.out)}`}</small>
    </div></div>`).join("");

  const expenses = period.filter(t => t.type === "expense");
  const total = sum(expenses);
  const parts = cats.map(c => [c, sum(expenses.filter(t => t.category === c))])
    .filter(p => p[1]).sort((a, b) => b[1] - a[1]);
  $("breakdown").innerHTML = parts.map(([c, v]) => `
    <div class="g-row"><span>${escapeHTML(c)}</span><div>${bar(v, total, "out")}
      <small>${money(v)} · ${Math.round(v / total * 100)} %</small></div></div>`).join("")
    || "<p class='hint'>Aucune dépense sur la période.</p>";

  $("compare").innerHTML = cats.map(c => {
    const budget = Number(data.budgets[c] || 0);
    const used = sum(data.transactions.filter(t => inMonth(t) && t.type === "expense" && t.category === c));
    const gap = used - budget;
    return `<tr><td>${escapeHTML(c)}</td><td>${money(budget)}</td><td>${money(used)}</td>
      <td class="${gap > 0 ? "negative" : "positive"}">${gap > 0 ? "+" : ""}${money(gap)}${budget ? ` (${gap > 0 ? "+" : ""}${Math.round(gap / budget * 100)} %)` : ""}</td></tr>`;
  }).join("");
}

// INSEE, Budget de famille 2017, couples sans enfant (tableau TF105), en euros par an.
const INSEE = { total: 30756, Courses: 5337 };

// Indice des prix en France (Eurostat, IPCH). Aucune donnée personnelle envoyée.
const COICOP = { total: "TOTAL", Courses: "CP01" };
let prices = null;

async function loadPrices() {
  try {
    const answer = await fetch("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?lang=EN&freq=M&geo=FR&coicop18=TOTAL&coicop18=CP01&sinceTimePeriod=2017-01");
    if (!answer.ok) throw new Error(answer.status);
    const json = await answer.json();
    const at = (codes) => {
      let n = 0;
      json.id.forEach((d, i) => n = n * json.size[i] + (json.dimension[d].category.index[codes[d]] ?? 0));
      return json.value[n];
    };
    const unit = Object.keys(json.dimension.unit.category.index).find(u => /^I.*25/.test(u));
    const times = Object.keys(json.dimension.time.category.index).sort();
    const result = {};
    for (const [key, code] of Object.entries(COICOP)) {
      const series = times.map(t => [t, at({ unit, coicop18: code, time: t })]).filter(p => p[1]);
      const base = series.filter(p => p[0].startsWith("2017"));
      if (!unit || base.length !== 12) throw new Error("indice incomplet");
      result[key] = { series, base: base.reduce((s, p) => s + p[1], 0) / 12 };
    }
    prices = result;
  } catch (error) {
    console.error(error);
  }
  charts();
}

// Moyenne 2017 ajustée aux prix du mois (ou du dernier mois publié).
function referenceFor(key, m) {
  const amount = INSEE[key] / 12;
  if (!prices) return amount;
  const known = prices[key].series.filter(p => p[0] <= m).pop();
  return known ? amount * known[1] / prices[key].base : amount;
}

function curve(months) {
  const key = $("refCat").value;
  const refs = months.map(m => referenceFor(key, m));
  const reference = refs[refs.length - 1];
  const mine = months.map(m => {
    const list = data.transactions.filter(t => t.type === "expense" && t.date.startsWith(m) &&
      (key === "total" ? t.category !== "Épargne" : t.category === key));
    return list.length ? list.reduce((s, t) => s + Number(t.amount), 0) : null;
  });
  const top = Math.max(...refs, ...mine.map(v => v || 0)) * 1.15;
  const x = i => 60 + i * (520 / (months.length - 1));
  const y = v => 210 - v / top * 190;
  let path = "";
  mine.forEach((v, i) => {
    if (v !== null) path += (i && mine[i - 1] !== null ? "L" : "M") + x(i) + " " + y(v);
  });
  $("curve").innerHTML = `<svg viewBox="0 0 600 240" width="100%" role="img" aria-label="Courbe des dépenses">
    ${[0, .5, 1].map(p => `<line x1="55" x2="590" y1="${y(top * p)}" y2="${y(top * p)}" stroke="#e4ebe6"/>
      <text x="50" y="${y(top * p) + 4}" font-size="12" text-anchor="end">${Math.round(top * p)} €</text>`).join("")}
    ${months.map((m, i) => `<text x="${x(i)}" y="232" font-size="12" text-anchor="middle">${m.slice(5)}/${m.slice(2, 4)}</text>`).join("")}
    <path d="${refs.map((v, i) => (i ? "L" : "M") + x(i) + " " + y(v)).join("")}" fill="none" stroke="#2f6db5" stroke-width="3" stroke-dasharray="8 6"/>
    <path d="${path}" fill="none" stroke="#a63d35" stroke-width="3"/>
    ${mine.map((v, i) => v === null ? "" : `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="#a63d35"><title>${money(v)}</title></circle>`).join("")}
  </svg>`;
  const last = mine[mine.length - 1];
  $("curveText").textContent = (prices ? "Estimation aux prix actuels (dernier indice : " + prices[key].series.at(-1)[0] + ") : " : "Prix non actualisés, moyenne 2017 : ") +
    money(reference) + " par mois. " +
    (last === null ? "Aucune dépense ce mois-ci." :
      "Vous, mois choisi : " + money(last) + " (écart " + (last > reference ? "+" : "") + money(last - reference) + ").");
}

/* BASE EN LIGNE : SEULE RÉFÉRENCE */

async function readAll(table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data: page, error } = await db.from(table).select("*")
      .eq("user_id", currentUser.id).order("id").range(from, from + 999);
    if (error) throw error;
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

async function loadFromCloud() {
  const user = currentUser;
  if (!user) return;
  const [budgets, fixed, transactions] = await Promise.all(
    ["budget_envelopes", "fixed_charges", "transactions"].map(readAll));
  if (currentUser?.id !== user.id) return;

  data = empty();
  budgets.forEach(b => data.budgets[b.category] = Number(b.monthly_limit));
  data.fixed = fixed.map(f => ({ id: f.id, name: f.label, amount: Number(f.monthly_amount), category: f.category || "Autres" }));
  data.transactions = transactions.map(t => ({
    id: t.id, label: t.label, amount: Number(t.amount),
    type: t.transaction_type, category: t.category, date: t.transaction_date, bankId: t.bank_transaction_id
  }));
  render();
  status("Données à jour ✓");
}

// Enregistre en ligne, puis relit la base. Rien n'est affiché comme enregistré avant.
async function save(request) {
  if (!currentUser) return false;
  status("Enregistrement…");
  try {
    const { error } = await request();
    if (error) throw error;
  } catch (error) {
    console.error(error);
    status("NON ENREGISTRÉ : " + error.message, true);
    alert("Non enregistré. Vérifiez la connexion internet puis réessayez.\n" + error.message);
    return false;
  }
  try {
    await loadFromCloud();
    status("Données synchronisées ✓");
  } catch (error) {
    status("Enregistré, mais affichage non actualisé. Rechargez la page.", true);
  }
  return true;
}

const txRow = t => ({
  id: t.id, user_id: currentUser.id, label: t.label, amount: Number(t.amount),
  transaction_type: t.type, category: t.category, transaction_date: t.date, source: "manual"
});
const fixedRow = f => ({
  id: f.id, user_id: currentUser.id, label: f.name, monthly_amount: Number(f.amount),
  category: f.category || "Autres"
});

function localLeftovers() {
  try {
    const old = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!old) return null;
    const missing = (list, cloud) => (list || []).filter(x => !cloud.some(c => c.id === x.id));
    return {
      transactions: missing(old.transactions, data.transactions),
      fixed: missing(old.fixed, data.fixed)
    };
  } catch { return null; }
}

// Lignes présentes seulement sur l'appareil : envoi uniquement avec accord.
async function offerLeftovers() {
  const left = localLeftovers();
  if (!left) return;
  const count = left.transactions.length + left.fixed.length;
  if (count) {
    const names = [...left.transactions.map(t => t.label), ...left.fixed.map(f => f.name)];
    if (!confirm(count + " ligne(s) présente(s) seulement sur cet appareil : " +
      names.slice(0, 8).join(", ") + "\n\nLes ajouter au compte " + currentUser.email +
      " ?\n(Annuler si elles ont été supprimées ou viennent d'un autre compte.)")) return;
    for (const [table, rows] of [["transactions", left.transactions.map(txRow)],
                                 ["fixed_charges", left.fixed.map(fixedRow)]]) {
      if (rows.length && !await save(() => db.from(table).upsert(rows))) return;
    }
  }
  localStorage.removeItem(storageKey);
}

/* CONNEXION */

async function login() {
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || !password) {
    status("Saisis ton e-mail et ton mot de passe.", true);
    return;
  }

  status("Connexion…");

  const { data: result, error } =
    await db.auth.signInWithPassword({
      email,
      password
    });

  if (error) {
    status(error.message, true);
    return;
  }

  await startApp(result.session);
}

/* CRÉATION DU COMPTE */

async function signup() {
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || password.length < 6) {
    status("Vérifie ton e-mail et utilise au moins 6 caractères.", true);
    return;
  }

  status("Création du compte…");

  const { data: result, error } =
    await db.auth.signUp({
      email,
      password
    });

  if (error) {
    status(error.message, true);
    return;
  }

  if (result.session) {
    await startApp(result.session);
  } else {
    status("Compte créé. Vérifie tes e-mails pour confirmer ton adresse.");
  }
}

/* DÉMARRAGE */

async function startApp(session) {
  currentUser = session.user;
  data = empty();
  render();
  $("authPanel").hidden = true;
  $("appContent").hidden = false;
  $("signedInAs").textContent = currentUser.email;
  status("Chargement des données…");
  try {
    await loadFromCloud();
    await offerLeftovers();
  } catch (error) {
    console.error(error);
    status("Erreur de chargement : " + error.message, true);
  }
}

/* FORMULAIRES */

$("month").value = new Date().toISOString().slice(0, 7);
$("date").value = new Date().toISOString().slice(0, 10);

$("category").innerHTML = cats
  .map(category => `<option>${escapeHTML(category)}</option>`)
  .join("");

$("month").addEventListener("change", render);
$("chartCat").innerHTML = '<option value="">Toutes les catégories</option>' +
  cats.map(c => `<option>${escapeHTML(c)}</option>`).join("");
$("range").addEventListener("change", charts);
$("refCat").addEventListener("change", charts);
$("chartCat").addEventListener("change", charts);

$("loginBtn").addEventListener("click", login);
$("signupBtn").addEventListener("click", signup);

$("logoutBtn").addEventListener("click", async () => {
  await db.auth.signOut();
  currentUser = null;
  data = empty();
  render();
  $("password").value = "";
  $("transactionForm").reset();
  $("appContent").hidden = true;
  $("authPanel").hidden = false;
  status("Déconnecté.");
});

// Empêche un double envoi pendant l'enregistrement.
async function once(button, action) {
  if (button.disabled) return;
  button.disabled = true;
  try { await action(); } finally { button.disabled = false; }
}

$("transactionForm").addEventListener("submit", event => {
  event.preventDefault();
  once(event.target.querySelector("[type=submit]"), async () => {
    const row = txRow({
      id: newId(), label: $("label").value, amount: $("amount").value,
      type: $("type").value, category: $("category").value, date: $("date").value
    });
    if (await save(() => db.from("transactions").insert(row))) {
      event.target.reset();
      $("date").value = new Date().toISOString().slice(0, 10);
    }
  });
});

$("editBudget").onclick = () => {
  $("budgetFields").innerHTML = cats.map(c => `
    <label>${escapeHTML(c)}
      <input type="number" min="0" step="1" data-budget="${escapeHTML(c)}"
        value="${Number(data.budgets[c] || 0)}">
    </label>`).join("");
  $("budgetDialog").showModal();
};

$("saveBudgets").onclick = event => {
  event.preventDefault();
  // Seuls les montants modifiés sont envoyés.
  const rows = [...document.querySelectorAll("[data-budget]")]
    .filter(i => Number(i.value) !== Number(i.defaultValue))
    .map(i => ({ user_id: currentUser.id, category: i.dataset.budget, monthly_limit: Number(i.value) }));
  once(event.target, async () => {
    if (!rows.length || await save(() => db.from("budget_envelopes")
      .upsert(rows, { onConflict: "user_id,category" }))) $("budgetDialog").close();
  });
};

$("addFixed").onclick = () => $("fixedDialog").showModal();

$("saveFixed").onclick = event => {
  event.preventDefault();
  if (!$("fixedForm").reportValidity()) return;
  once(event.target, async () => {
    const row = fixedRow({ id: newId(), name: $("fixedName").value, amount: $("fixedAmount").value, category: $("fixedCat").value });
    if (await save(() => db.from("fixed_charges").insert(row))) {
      $("fixedDialog").close();
      $("fixedForm").reset();
    }
  });
};

document.addEventListener("click", event => {
  const { delFixed, delTx } = event.target.dataset;
  const table = delTx ? "transactions" : "fixed_charges";
  const item = delTx ? data.transactions.find(t => t.id === delTx)
    : delFixed !== undefined ? data.fixed[Number(delFixed)] : null;
  if (!item || !confirm("Supprimer « " + (item.label || item.name) + " » ?")) return;
  once(event.target, () => save(() =>
    db.from(table).delete().eq("id", item.id).eq("user_id", currentUser.id)));
});

// Relit la base quand on revient sur l'application.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && currentUser) {
    loadFromCloud().catch(e => status("Actualisation impossible : " + e.message, true));
  }
});

/* EXPORT CSV */

$("export").onclick = () => {
  const lines = [
    "date;libelle;type;categorie;montant",

    ...data.transactions.map(item =>
      [
        item.date,
        item.label,
        item.type,
        item.category,
        item.amount
      ].map(value =>
        String(value).replaceAll(";", ",")
      ).join(";")
    )
  ];

  const blob = new Blob(
    ["\ufeff" + lines.join("\n")],
    { type: "text/csv;charset=utf-8" }
  );

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "mon-budget.csv";
  link.click();

  URL.revokeObjectURL(link.href);
};

/* INITIALISATION */

/* CLASSEMENT AUTOMATIQUE */

// Mots reconnus (sans accents). Modifiables ici.
const rules = {
  Courses: "carrefour|leclerc|intermar|biocoop|lidl|intermarche|auchan|aldi|super u|hyper u|monoprix|casino|boulangerie",
  Voiture: "totalenergies|total access|shell|esso|essence|gazole|carburant|peage|parking|garage|controle technique",
  Logement: "loyer|credit immobilier|assurance habitation",
  "Eau & électricité": "edf|engie|veolia|saur|electricite|eau|total energies gaz|gaz",
  Impôts: "ddfip|dgfip|direction generale|impot|taxe fonciere|taxe habitation|tresor public",
  "Téléphone & abonnements": "orange|sfr|bouygues|sosh|free mobile|netflix|spotify|deezer|canal",
  Santé: "pharmacie|medecin|docteur|dentiste|opticien|mutuelle|laboratoire",
  Loisirs: "steam|restaurant|cinema|mcdonald|mcdo|burger king|kfc|pizza|fnac|cultura",
  Vêtements: "kiabi|zara|h m|jules|celio|gemo|vetements|chaussures",
  Épargne: "livret|epargne"
};

const clean = text => " " + String(text).toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, " ").trim() + " ";

// Vos choix passés d'abord, les mots reconnus ensuite.
function guess(label) {
  const wanted = clean(label);
  if (wanted.trim().length < 3) return null;
  const past = data.transactions
    .filter(t => t.type === "expense" && t.category !== "À vérifier" && clean(t.label).trim().length >= 3)
    .sort((a, b) => b.date.localeCompare(a.date));
  const known = past.find(t => clean(t.label) === wanted)
    || past.find(t => wanted.includes(clean(t.label)));
  if (known) return known.category;
  return Object.keys(rules).find(c =>
    rules[c].split("|").some(word => wanted.includes(" " + word + " "))) || null;
}

let chosenByHand = false;

$("label").addEventListener("input", () => {
  if (!chosenByHand) $("category").value = guess($("label").value) || "Autres";
});
$("category").addEventListener("change", () => chosenByHand = true);
$("transactionForm").addEventListener("reset", () => chosenByHand = false);

document.addEventListener("change", async event => {
  const id = event.target.dataset.fixedCat;
  if (!id) return;
  const category = event.target.value;
  if (!await save(() => db.from("fixed_charges").update({ category })
    .eq("id", id).eq("user_id", currentUser.id))) render();
});

$("fixedCat").innerHTML = cats.map(c => `<option>${escapeHTML(c)}</option>`).join("");

// Correction d'une catégorie dans l'historique.
document.addEventListener("change", async event => {
  const id = event.target.dataset.cat;
  if (!id) return;
  const category = event.target.value;
  if (!await save(() => db.from("transactions").update({ category })
    .eq("id", id).eq("user_id", currentUser.id))) render();
});

/* IMPORT DU RELEVÉ CRÉDIT AGRICOLE (CSV) */

function parseCsv(text) {
  const sep = /Date d.op[^\n]*;/i.test(text) ? ";" : /Date d.op[^\n]*\t/i.test(text) ? "\t" : ",";
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  row.push(cell); rows.push(row);
  return rows;
}

const euros = value => Math.abs(Number(String(value || "").replace(/[\s€]/g, "").replace(",", ".")));

// Un identifiant stable par ligne évite les doublons d'un import à l'autre.
function entry(seen, source, date, type, amount, label, detail, transfer) {
  const key = `${source}|${date}|${type}|${amount.toFixed(2)}|${detail}`;
  seen[key] = (seen[key] || 0) + 1;
  label = label.slice(0, 90);
  return {
    id: newId(), date, type, amount, label, source, transfer, bankId: key + "|" + seen[key],
    category: type === "income" ? "Autres" : guess(label) || "À vérifier"
  };
}

function readN26(rows) {
  const names = rows[0].map(c => c.trim().toLowerCase());
  const [iDate, iName, iIban, iType, iRef, iAmount] = ["booking date", "partner name",
    "partner iban", "type", "payment reference", "amount (eur)"].map(n => names.indexOf(n));
  if (iDate < 0 || iAmount < 0) return [];
  const seen = {};
  return rows.slice(1).flatMap(r => {
    const date = (r[iDate] || "").trim(), value = Number(r[iAmount]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !value) return [];
    const name = (r[iName] || "").trim(), ref = (r[iRef] || "").trim();
    // Sans IBAN, un virement va vers ou vient d'un Espace N26 (arrondis compris).
    const transfer = /transfer/i.test(r[iType] || "")
      ? (String(r[iIban] || "").trim() ? name : "Espaces N26 (sans IBAN) : " + name) : "";
    return [entry(seen, "n26", date, value < 0 ? "expense" : "income", Math.abs(value),
      name || ref || "Opération N26", name + "|" + ref, transfer)];
  });
}

function readStatement(text) {
  const rows = parseCsv(text.replace(/^\uFEFF/, ""));
  if (/booking date/i.test(rows[0][0])) return readN26(rows);
  const head = rows.findIndex(r => /^date/i.test((r[0] || "").trim()) && r.some(c => /d[ée]bit/i.test(c)));
  if (head < 0) return [];
  const col = pattern => rows[head].findIndex(c => pattern.test(c));
  const iLabel = col(/libell/i), iDebit = col(/d[ée]bit/i), iCredit = col(/cr[ée]dit/i);
  const seen = {};
  return rows.slice(head + 1).flatMap(r => {
    const d = (r[0] || "").trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const debit = euros(r[iDebit]), amount = debit || euros(r[iCredit]);
    if (!d || !amount) return [];
    const full = String(r[iLabel] || "").replace(/\s+/g, " ").trim();
    const date = `${d[3]}-${d[2]}-${d[1]}`, type = debit ? "expense" : "income";
    const transfer = /^virement/i.test(full) ? full.replace(/\d+/g, "").slice(0, 70) : "";
    return [entry(seen, "ca", date, type, amount, full.slice(0, 90), full, transfer)];
  });
}

$("import").onclick = () => $("importFile").click();

$("importFile").addEventListener("change", async event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file || !currentUser) return;
  const bytes = await file.arrayBuffer();
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { text = new TextDecoder("windows-1252").decode(bytes); }

  try { await loadFromCloud(); }
  catch (error) { alert("Import impossible sans connexion : " + error.message); return; }
  const found = readStatement(text);
  if (!found.length) {
    alert("Aucune opération reconnue. Choisissez le fichier CSV (pas PDF ni Excel) de N26 ou du Crédit Agricole.");
    return;
  }
  const known = new Set(data.transactions.map(t => t.bankId).filter(Boolean));
  let fresh = found.filter(t => !known.has(t.bankId));
  // Virements : vous décidez s'il s'agit d'argent entre vos propres comptes.
  const groups = {};
  fresh.filter(t => t.transfer).forEach(t => {
    const group = t.transfer.startsWith("Espaces N26") ? "Espaces N26" : t.transfer;
    (groups[group] = groups[group] || []).push(t);
  });
  for (const [group, list] of Object.entries(groups)) {
    const names = [...new Set(list.map(t => t.label))].slice(0, 5).join(", ");
    if (confirm(list.length + " virement(s) : " + (group === "Espaces N26" ? "Espaces N26 (" + names + ")" : group) +
      "\n\nEst-ce de l'argent déplacé entre VOS comptes ?\nOK : oui, ne pas importer\nAnnuler : non, importer")) {
      fresh = fresh.filter(t => !list.includes(t));
    }
  }
  const manual = data.transactions.filter(t => !t.bankId);
  const alike = fresh.filter(t => {
    const i = manual.findIndex(m => m.date === t.date && m.type === t.type && m.amount === t.amount);
    if (i >= 0) manual.splice(i, 1);
    return i >= 0;
  });
  if (alike.length && confirm(alike.length + " opération(s) ont la même date et le même montant qu'une saisie manuelle.\n\nOK : ne pas les importer\nAnnuler : les importer aussi")) {
    fresh = fresh.filter(t => !alike.includes(t));
  }
  if (!fresh.length) { alert("Rien de nouveau à importer."); return; }
  const out = fresh.filter(t => t.type === "expense").length;
  if (!confirm("Importer " + fresh.length + " opération(s) : " + out + " dépense(s) et " +
    (fresh.length - out) + " revenu(s) ?\n" + (found.length - fresh.length) + " ignorée(s).")) return;
  const rows = fresh.map(t => ({ ...txRow(t), source: t.source === "ca" ? "credit_agricole" : "n26", bank_transaction_id: t.bankId }));
  if (await save(() => db.from("transactions").insert(rows))) {
    $("month").value = fresh.map(t => t.date).sort().pop().slice(0, 7);
    render();
  }
});

(async function init() {
  loadPrices();
  render();
  const { data: result, error } = await db.auth.getSession();
  if (error) { status(error.message, true); return; }
  if (result.session) await startApp(result.session);
  else status("Connecte-toi ou crée le compte du foyer.");
})();
