const cats=["Logement","Courses","Voiture","Santé","Téléphone & abonnements","Loisirs","Vêtements","Épargne","Autres"];
const defaults={Logement:250,Courses:500,Voiture:180,Santé:60,"Téléphone & abonnements":60,Loisirs:120,Vêtements:50,Épargne:150,Autres:100};
const money=n=>new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"}).format(n||0);
const key="budgetDeuxV1";
let data=JSON.parse(localStorage.getItem(key)||"null")||{budgets:defaults,fixed:[],transactions:[]};
const $=id=>document.getElementById(id);
function save(){localStorage.setItem(key,JSON.stringify(data));render()}
function month(){return $("month").value}
function inMonth(t){return t.date.startsWith(month())}
function totals(){let ts=data.transactions.filter(inMonth),income=ts.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0),spent=ts.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0),fixed=data.fixed.reduce((s,f)=>s+f.amount,0);return {income,spent,fixed,remaining:income-fixed-spent}}
function render(){
 const t=totals();$("incomeTotal").textContent=money(t.income);$("fixedTotal").textContent=money(t.fixed);$("spentTotal").textContent=money(t.spent);$("remaining").textContent=money(t.remaining);
 $("envelopes").innerHTML=cats.map(c=>{let used=data.transactions.filter(x=>inMonth(x)&&x.type==="expense"&&x.category===c).reduce((s,x)=>s+x.amount,0),b=data.budgets[c]||0,p=b?Math.min(100,used/b*100):0;return `<div class="envelope"><div class="env-head"><span>${c}</span><span>${money(b)}</span></div><div class="env-meta">${money(used)} dépensés · ${money(b-used)} restants</div><div class="bar"><i style="width:${p}%"></i></div></div>`}).join("");
 $("fixedList").innerHTML=data.fixed.length?data.fixed.map((f,i)=>`<div class="fixed-row"><span>${esc(f.name)}</span><strong>${money(f.amount)} <button data-del-fixed="${i}" aria-label="Supprimer">×</button></strong></div>`).join(""):"<p class='hint'>Aucune charge fixe ajoutée.</p>";
 let rows=data.transactions.filter(inMonth).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30);
 $("transactions").innerHTML=rows.length?rows.map(x=>`<tr><td>${x.date}</td><td>${esc(x.label)}</td><td>${x.category}</td><td class="${x.type==="income"?"positive":"negative"}">${x.type==="income"?"+":"−"}${money(x.amount)}</td><td><button data-del-tx="${x.id}">×</button></td></tr>`).join(""):"<tr><td colspan='5'>Aucune opération pour cette période.</td></tr>";
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("month").value=new Date().toISOString().slice(0,7);$("date").value=new Date().toISOString().slice(0,10);
$("category").innerHTML=cats.map(c=>`<option>${c}</option>`).join("");
$("month").addEventListener("change",render);
$("transactionForm").addEventListener("submit",e=>{e.preventDefault();data.transactions.push({id:Date.now(),label:$("label").value,amount:Number($("amount").value),type:$("type").value,category:$("category").value,date:$("date").value});e.target.reset();$("date").value=new Date().toISOString().slice(0,10);save()});
$("editBudget").onclick=()=>{$("budgetFields").innerHTML=cats.map(c=>`<label>${c}<input type="number" min="0" step="1" data-budget="${c}" value="${data.budgets[c]||0}"></label>`).join("");$("budgetDialog").showModal()};
$("saveBudgets").onclick=e=>{e.preventDefault();document.querySelectorAll("[data-budget]").forEach(i=>data.budgets[i.dataset.budget]=Number(i.value));$("budgetDialog").close();save()};
$("addFixed").onclick=()=>$("fixedDialog").showModal();
$("saveFixed").onclick=e=>{e.preventDefault();data.fixed.push({name:$("fixedName").value,amount:Number($("fixedAmount").value)});$("fixedDialog").close();$("fixedForm").reset();save()};
document.addEventListener("click",e=>{if(e.target.dataset.delFixed!==undefined){data.fixed.splice(Number(e.target.dataset.delFixed),1);save()}if(e.target.dataset.delTx){data.transactions=data.transactions.filter(t=>String(t.id)!==e.target.dataset.delTx);save()}});
$("export").onclick=()=>{let lines=["date;libelle;type;categorie;montant",...data.transactions.map(t=>[t.date,t.label,t.type,t.category,t.amount].map(v=>String(v).replaceAll("; ",",")).join(";"))];let blob=new Blob(["\ufeff"+lines.join("\n")],{type:"text/csv;charset=utf-8"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="mon-budget.csv";a.click();URL.revokeObjectURL(a.href)};
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
render();