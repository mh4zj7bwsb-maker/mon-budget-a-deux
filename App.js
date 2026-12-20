alert("TEST APP JS : le fichier est bien chargé !");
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

const supabase = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

alert("Application chargée correctement !");

const money = n =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR"
  }).format(Number(n) || 0);

const storageKey = "budgetDeuxV1";

let data = JSON.parse(
  localStorage.getItem(storageKey) || "null"
) || {
  budgets: defaults,
  fixed: [],
  transactions: []
};

let currentUser = null;
let syncQueue = Promise.resolve();

const $ = id => document.getElementById(id);

function status(message, error = false) {
  ["syncStatus", "authSyncStatus"].forEach(id => {
    const element = $(id);
    if (element) {
      element.textContent = message;
      element.classList.toggle("error", error);
    }
  });
}

function saveLocal() {
  localStorage.setItem(storageKey, JSON.stringify(data));
}

function newId() {
  return crypto.randomUUID();
}

function validId(id) {
  return typeof id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function normalizeData() {
  data.budgets = {
    ...defaults,
    ...(data.budgets || {})
  };

  data.fixed = (data.fixed || []).map(item => ({
    ...item,
    id: validId(item.id) ? item.id : newId()
  }));

  data.transactions = (data.transactions || []).map(item => ({
    ...item,
    id: validId(item.id) ? item.id : newId()
  }));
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
        <td><button data-del-tx="${escapeHTML(x.id)}">×</button></td>
      </tr>
    `).join("")
    : "<tr><td colspan='5'>Aucune opération pour cette période.</td></tr>";
}

/* SYNCHRONISATION SÉCURISÉE */

function syncToCloud() {
  if (!currentUser) return Promise.resolve();

  syncQueue = syncQueue.then(async () => {
    if (!currentUser) return;

    const userId = currentUser.id;

    status("Synchronisation en cours…");

    try {
      // Synchronisation des enveloppes
      for (const category of cats) {
        const { error } = await supabase
          .from("budget_envelopes")
          .upsert({
            user_id: userId,
            category,
            monthly_limit: Number(data.budgets[category] || 0)
          }, {
            onConflict: "user_id,category"
          });

        if (error) throw error;
      }

      // Synchronisation des charges fixes
      if (data.fixed.length) {
        const fixedRows = data.fixed.map(item => ({
          id: item.id,
          user_id: userId,
          label: item.name,
          monthly_amount: Number(item.amount)
        }));

        const { error } = await supabase
          .from("fixed_charges")
          .upsert(fixedRows);

        if (error) throw error;
      }

      // Synchronisation des transactions
      if (data.transactions.length) {
        const transactionRows = data.transactions.map(item => ({
          id: item.id,
          user_id: userId,
          label: item.label,
          amount: Number(item.amount),
          transaction_type: item.type,
          category: item.category,
          transaction_date: item.date,
          source: "manual"
        }));

        const { error } = await supabase
          .from("transactions")
          .upsert(transactionRows);

        if (error) throw error;
      }

      status("Données synchronisées ✓");

    } catch (error) {
      console.error(error);
      status("Erreur de synchronisation : " + error.message, true);
    }
  });

  return syncQueue;
}

/* SUPPRESSION INDIVIDUELLE DANS LE CLOUD */

async function deleteCloudRow(table, id) {
  if (!currentUser) return;

  const { error } = await supabase
    .from(table)
    .delete()
    .eq("id", id)
    .eq("user_id", currentUser.id);

  if (error) {
    console.error(error);
    status("Erreur de suppression : " + error.message, true);
  }
}

/* CHARGEMENT DES DONNÉES */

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
      data.budgets[item.category] = Number(item.monthly_limit);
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
    // Premier chargement : transfert des données locales
    normalizeData();
    saveLocal();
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
    status("Vérifie ton e-mail et utilise au moins 6 caractères.", true);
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

/* DÉMARRAGE */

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
    const index = Number(event.target.dataset.delFixed);
    const item = data.fixed[index];

    if (!item) return;

    data.fixed.splice(index, 1);

    saveLocal();
    render();

    await deleteCloudRow("fixed_charges", item.id);
  }

  if (event.target.dataset.delTx) {
    const id = event.target.dataset.delTx;

    data.transactions = data.transactions.filter(
      item => item.id !== id
    );

    saveLocal();
    render();

    await deleteCloudRow("transactions", id);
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
