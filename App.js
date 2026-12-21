
const cats = [
  "Logement",
  "Courses",
  "Voiture",
  "Santé",
  "Téléphone & abonnements",
  "Loisirs",
  "Vêtements",
  "Épargne",
  "Autres"
];

const defaults = {
  Logement: 250,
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

  return {
    income,
    spent,
    fixed,
    remaining: income - fixed - spent
  };
}

function render() {
  charts();
  const t = totals();

  $("incomeTotal").textContent = money(t.income);
  $("fixedTotal").textContent = money(t.fixed);
  $("spentTotal").textContent = money(t.spent);
  $("remaining").textContent = money(t.remaining);

  $("envelopes").innerHTML = cats.map(category => {
    const used = data.transactions
      .filter(x =>
        inMonth(x) &&
        x.type === "expense" &&
        x.category === category
      )
      .reduce((sum, x) => sum + Number(x.amount), 0);

    const budget = Number(data.budgets[category] || 0);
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
          ${money(used)} dépensés · ${used > budget ? "⚠️ dépassé de " + money(used - budget) : money(budget - used) + " restants"}
        </div>
        <div class="bar">
          <i style="width:${percent}%"></i>
        </div>
      </div>
    `;
  }).join("");

  $("fixedList").innerHTML = data.fixed.length
    ? data.fixed.map((f, index) => `
      <div class="fixed-row">
        <span>${escapeHTML(f.name)}</span>
        <strong>
          ${money(f.amount)}
          <button data-del-fixed="${index}">×</button>
        </strong>
      </div>
    `).join("")
    : "<p class='hint'>Aucune charge fixe ajoutée.</p>";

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

/* GRAPHIQUES */

function charts() {
  const [year, mon] = (month() || new Date().toISOString().slice(0, 7)).split("-").map(Number);
  const months = Array.from({ length: Number($("range").value) }, (_, i) =>
    new Date(Date.UTC(year, mon - 1 - i, 1)).toISOString().slice(0, 7)).reverse();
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
  data.fixed = fixed.map(f => ({ id: f.id, name: f.label, amount: Number(f.monthly_amount) }));
  data.transactions = transactions.map(t => ({
    id: t.id, label: t.label, amount: Number(t.amount),
    type: t.transaction_type, category: t.category, date: t.transaction_date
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
  id: f.id, user_id: currentUser.id, label: f.name, monthly_amount: Number(f.amount)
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
    const row = fixedRow({ id: newId(), name: $("fixedName").value, amount: $("fixedAmount").value });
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
  Courses: "carrefour|leclerc|lidl|intermarche|auchan|aldi|super u|hyper u|monoprix|casino|boulangerie",
  Voiture: "totalenergies|total access|shell|esso|essence|gazole|carburant|peage|parking|garage|controle technique",
  Logement: "edf|engie|loyer|veolia|saur|electricite|credit immobilier",
  "Téléphone & abonnements": "orange|sfr|bouygues|sosh|free mobile|netflix|spotify|deezer|canal",
  Santé: "pharmacie|medecin|docteur|dentiste|opticien|mutuelle|laboratoire",
  Loisirs: "restaurant|cinema|mcdonald|mcdo|burger king|kfc|pizza|fnac|cultura",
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
    .filter(t => t.type === "expense" && clean(t.label).trim().length >= 3)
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

// Correction d'une catégorie dans l'historique.
document.addEventListener("change", async event => {
  const id = event.target.dataset.cat;
  if (!id) return;
  const category = event.target.value;
  if (!await save(() => db.from("transactions").update({ category })
    .eq("id", id).eq("user_id", currentUser.id))) render();
});

(async function init() {
  render();
  const { data: result, error } = await db.auth.getSession();
  if (error) { status(error.message, true); return; }
  if (result.session) await startApp(result.session);
  else status("Connecte-toi ou crée le compte du foyer.");
})();
