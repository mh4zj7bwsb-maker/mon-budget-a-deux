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

const SUPABASE_KEY =
  "sb_publishable_6kGr7RTjDiB1i4SEUIdLsA_EhvWbZwT";

const supabase = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const money = n =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR"
  }).format(n || 0);

const storageKey = "budgetDeuxV1";

let data = JSON.parse(
  localStorage.getItem(storageKey) || "null"
) || {
  budgets: defaults,
  fixed: [],
  transactions: []
};

let currentUser = null;
let saving = false;

const $ = id => document.getElementById(id);

function status(message, error = false) {
  const elements = [
    $("syncStatus"),
    $("authSyncStatus")
  ];

  elements.forEach(el => {
    if (el) {
      el.textContent = message;
      el.classList.toggle("error", error);
    }
  });
}

function saveLocal() {
  localStorage.setItem(storageKey, JSON.stringify(data));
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

function normalizeData() {
  data.budgets = {
    ...defaults,
    ...(data.budgets || {})
  };

  data.fixed = (data.fixed || []).map(item => ({
    ...item,
    id: item.id && typeof item.id === "string"
      ? item.id
      : newId()
  }));

  data.transactions = (data.transactions || []).map(item => ({
    ...item,
    id: item.id && typeof item.id === "string"
      ? item.id
      : newId()
  }));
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
    (sum, f) => sum + Number(f.amount),
    0
  );

  return {
    income,
    spent,
    fixed,
    remaining: income - fixed - spent
  };
}

function render() {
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
      <div class="envelope">
        <div class="env-head">
          <span>${escapeHTML(category)}</span>
          <span>${money(budget)}</span>
        </div>

        <div class="env-meta">
          ${money(used)} dépensés · ${money(budget - used)} restants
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
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 30);

  $("transactions").innerHTML = rows.length
    ? rows.map(x => `
      <tr>
        <td>${escapeHTML(x.date)}</td>
        <td>${escapeHTML(x.label)}</td>
        <td>${escapeHTML(x.category)}</td>
        <td class="${x.type === "income" ? "positive" : "negative"}">
          ${x.type === "income" ? "+" : "−"}${money(x.amount)}
        </td>
        <td>
          <button data-del-tx="${escapeHTML(x.id)}">×</button>
        </td>
      </tr>
    `).join("")
    : "<tr><td colspan='5'>Aucune opération pour cette période.</td></tr>";
}

/* ENVOI DES DONNÉES VERS SUPABASE */

async function syncToCloud() {
  if (!currentUser || saving) return;

  saving = true;
  status("Synchronisation en cours…");

  try {
    const userId = currentUser.id;

    // Enveloppes : remplacement des enveloppes de ce compte uniquement.
    const deleteBudgets = await supabase
      .from("budget_envelopes")
      .delete()
      .eq("user_id", userId);

    if (deleteBudgets.error) throw deleteBudgets.error;

    const budgets = cats.map(category => ({
      user_id: userId,
      category,
      monthly_limit: Number(data.budgets[category] || 0)
    }));

    const insertBudgets = await supabase
      .from("budget_envelopes")
      .insert(budgets);

    if (insertBudgets.error) throw insertBudgets.error;

    // Charges fixes.
    const deleteFixed = await supabase
      .from("fixed_charges")
      .delete()
      .eq("user_id", userId);

    if (deleteFixed.error) throw deleteFixed.error;

    const fixed = data.fixed.map(item => ({
      user_id: userId,
      label: item.name,
      monthly_amount: Number(item.amount)
    }));

    if (fixed.length) {
      const insertFixed = await supabase
        .from("fixed_charges")
        .insert(fixed);

      if (insertFixed.error) throw insertFixed.error;
    }

    // Transactions.
    const deleteTransactions = await supabase
      .from("transactions")
      .delete()
      .eq("user_id", userId);

    if (deleteTransactions.error) throw deleteTransactions.error;

    const transactions = data.transactions.map(item => ({
      user_id: userId,
      label: item.label,
      amount: Number(item.amount),
      transaction_type: item.type,
      category: item.category,
      transaction_date: item.date,
      source: "manual"
    }));

    if (transactions.length) {
      const insertTransactions = await supabase
        .from("transactions")
        .insert(transactions);

      if (insertTransactions.error) throw insertTransactions.error;
    }

    status("Données synchronisées ✓");

  } catch (error) {
    console.error(error);
    status("Erreur : " + error.message, true);
  }

  saving = false;
}

/* RÉCUPÉRATION DES DONNÉES */

async function loadFromCloud() {
  status("Chargement des données…");

  const userId = currentUser.id;

  const [budgets, fixed, transactions] = await Promise.all([

    supabase
      .from("budget_envelopes")
      .select("*")
      .eq("user_id", userId),

    supabase
      .from("fixed_charges")
      .select("*")
      .eq("user_id", userId),

    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", userId)

  ]);

  if (budgets.error) throw budgets.error;
  if (fixed.error) throw fixed.error;
  if (transactions.error) throw transactions.error;

  const cloudHasData =
    budgets.data.length ||
    fixed.data.length ||
    transactions.data.length;

  if (cloudHasData) {

    data.budgets = { ...defaults };

    budgets.data.forEach(item => {
      data.budgets[item.category] =
        Number(item.monthly_limit);
    });

    data.fixed = fixed.data.map(item => ({
      id: item.id,
      name: item.label,
      amount: Number(item.monthly_amount)
    }));

    data.transactions = transactions.data.map(item => ({
      id: item.id,
      label: item.label,
      amount: Number(item.amount),
      type: item.transaction_type,
      category: item.category,
      date: item.transaction_date
    }));

  } else {

    // Première connexion : on conserve les données locales
    // et on les envoie dans le compte du foyer.

    normalizeData();
    await syncToCloud();
  }

  saveLocal();
  render();

  status("Données chargées ✓");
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
    await supabase.auth.signInWithPassword({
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
    status("Vérifie ton e-mail et utilise au moins 6 caractères pour le mot de passe.", true);
    return;
  }

  status("Création du compte…");

  const { data: result, error } =
    await supabase.auth.signUp({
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

/* DÉMARRAGE DE L'APPLICATION */

async function startApp(session) {
  currentUser = session.user;

  $("authPanel").hidden = true;
  $("appContent").hidden = false;

  $("signedInAs").textContent = currentUser.email;

  try {
    await loadFromCloud();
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

$("loginBtn").addEventListener("click", login);
$("signupBtn").addEventListener("click", signup);

$("logoutBtn").addEventListener("click", async () => {
  await supabase.auth.signOut();

  currentUser = null;

  $("appContent").hidden = true;
  $("authPanel").hidden = false;

  status("Déconnecté.");
});

/* AJOUT D'UNE OPÉRATION */

$("transactionForm").addEventListener("submit", async event => {
  event.preventDefault();

  data.transactions.push({
    id: newId(),
    label: $("label").value,
    amount: Number($("amount").value),
    type: $("type").value,
    category: $("category").value,
    date: $("date").value
  });

  event.target.reset();

  $("date").value = new Date().toISOString().slice(0, 10);

  saveLocal();
  render();

  await syncToCloud();
});

/* MODIFICATION DES ENVELOPPES */

$("editBudget").onclick = () => {
  $("budgetFields").innerHTML = cats.map(category => `
    <label>
      ${escapeHTML(category)}
      <input
        type="number"
        min="0"
        step="1"
        data-budget="${escapeHTML(category)}"
        value="${Number(data.budgets[category] || 0)}"
      >
    </label>
  `).join("");

  $("budgetDialog").showModal();
};

$("saveBudgets").onclick = async event => {
  event.preventDefault();

  document.querySelectorAll("[data-budget]").forEach(input => {
    data.budgets[input.dataset.budget] = Number(input.value);
  });

  $("budgetDialog").close();

  saveLocal();
  render();

  await syncToCloud();
};

/* CHARGES FIXES */

$("addFixed").onclick = () => {
  $("fixedDialog").showModal();
};

$("saveFixed").onclick = async event => {
  event.preventDefault();

  data.fixed.push({
    id: newId(),
    name: $("fixedName").value,
    amount: Number($("fixedAmount").value)
  });

  $("fixedDialog").close();
  $("fixedForm").reset();

  saveLocal();
  render();

  await syncToCloud();
};

/* SUPPRESSION */

document.addEventListener("click", async event => {

  if (event.target.dataset.delFixed !== undefined) {
    data.fixed.splice(
      Number(event.target.dataset.delFixed),
      1
    );

    saveLocal();
    render();

    await syncToCloud();
  }

  if (event.target.dataset.delTx) {
    data.transactions = data.transactions.filter(
      item => String(item.id) !== event.target.dataset.delTx
    );

    saveLocal();
    render();

    await syncToCloud();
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

(async function init() {

  normalizeData();
  saveLocal();
  render();

  const { data: result, error } =
    await supabase.auth.getSession();

  if (error) {
    status(error.message, true);
    return;
  }

  if (result.session) {
    await startApp(result.session);
  } else {
    $("authPanel").hidden = false;
    $("appContent").hidden = true;

    status("Connecte-toi ou crée le compte du foyer.");
  }

})();