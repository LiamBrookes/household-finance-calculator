const $ = id => document.getElementById(id);
const budgetKeys = {household:'household-finance.v1',personal:'household-finance.personal.v1'};
let budgetMode = 'household';
const isPersonalBudget = () => budgetMode==='personal';
const defaultHousehold = {
  people: [{id:'alex',name:'Alex',amount:'3000',mode:'Round'}, {id:'sam',name:'Sam',amount:'2000',mode:'Round'}],
  expenses: [{id:'rent',name:'Rent',amount:'800',owner:'joint'}, {id:'food',name:'Groceries',amount:'150',owner:'alex'}, {id:'net',name:'Internet',amount:'50',owner:'sam'}]
};
function loadBudget(mode, fallback) {
  let data = fallback;
  try {
    const saved = JSON.parse(localStorage.getItem(budgetKeys[mode]));
    if (Array.isArray(saved?.people) && Array.isArray(saved?.expenses)) data = saved;
  } catch {}
  data.personalExpenses ??= [];
  migrateSavingsAccounts(data.savings);
  migratePercentagePlan(data.savings);
  return data;
}
let state = loadBudget('household',defaultHousehold);
const expandedExpenses = new Set(state.expenses.filter(e => e.amountMode === 'limit' && expensePennies(e) === null).map(e => e.id));
let fixedPence = false;
try { fixedPence = localStorage.getItem('household-finance.amountFormat')==='fixed'; } catch {}
$('amountFormat').value = fixedPence ? 'fixed' : 'compact';
$('amountFormat').addEventListener('change', e=>{
  fixedPence = e.target.value==='fixed';
  try { localStorage.setItem('household-finance.amountFormat',e.target.value); } catch {}
  update();
});
const budgetCurrency = () => state.currency ?? 'GBP';
const currencyFormatters = new Map();
function currencyFormatter(currency, digits=0) {
  const id = currency+digits;
  if (!currencyFormatters.has(id)) currencyFormatters.set(id,new Intl.NumberFormat('en-GB',{
    style:'currency', currency, minimumFractionDigits:digits, maximumFractionDigits:digits
  }));
  return currencyFormatters.get(id);
}
const currencySymbol = () => currencyFormatter(budgetCurrency()).formatToParts(0).find(part=>part.type==='currency').value;
const money = (n,currency=budgetCurrency()) => currencyFormatter(currency,fixedPence || n%100 ? 2 : 0).format(n/100).replace(/^-/,'−');
const ukMoney = n => money(n,'GBP');
$('budgetCurrency').addEventListener('change', e=>{
  commitEdit();
  state.currency = e.target.value;
  commitEdit();
  drawSavings();
  render();
  save();
});
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const modes = ['Round','Floor','Ceil'];
const personName = p => p.name.trim() || 'Unnamed person';
function save() {
  try {localStorage.setItem(budgetKeys[budgetMode], JSON.stringify(state)); $('save').textContent='Saved in this browser';}
  catch { $('save').textContent='Browser storage unavailable. Changes last for this session.'; }
}
function options(e, personal=false) {
  const people = state.people.filter(p=>personal || p.name.trim() || p.id===e.owner).map(p=>[p.id,personName(p)]);
  const opts = personal ? people : [['joint','Joint'],...people];
  if (!opts.some(([id]) => id === e.owner)) opts.unshift([e.owner,personal?'Assign a person':'Invalid']);
  return opts.map(([id,name]) => '<option value="'+esc(id)+'" '+(id===e.owner?'selected':'')+'>'+esc(name)+'</option>').join('');
}
function field(row,field,label) {
  const amount = field !== 'name';
  return '<label><span class="mobileLabel">'+label+'</span><input aria-label="'+label+'" data-field="'+field+'" '+(amount?'inputmode="decimal" placeholder="0.00"':'placeholder="Name"')+' value="'+esc(row[field] ?? '')+'"></label>';
}
function expenseAmountFields(expense, index) {
  const calculated = expense.amountMode === 'limit';
  const mode = '<label><span class="mobileLabel">Amount mode</span><select aria-label="Amount mode" data-field="amountMode"><option value="manual">Enter amount</option><option value="limit"'+(calculated?' selected':'')+'>Calculate the difference</option></select></label>';
  const label = 'Amount ('+currencySymbol()+')';
  const amount = calculated ? '<span><span class="mobileLabel">'+label+'</span><button type="button" class="amountToggle" aria-expanded="'+expandedExpenses.has(expense.id)+'" aria-controls="expense-details-'+index+'"><span class="srOnly">Calculation details for '+esc(expense.name || 'expense')+', </span><span class="amountValue"></span></button></span>' : field(expense,'amount',label);
  return mode + amount;
}
const trash = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 9v9m4-9v9"/></svg>';
const profileDialog = $('personProfile');
const tradeFields = {basis:'tradeBasis',profit:'tradeProfit',dayRate:'tradeDayRate',days:'tradeDays',
  daysBasis:'tradeDaysBasis',daysPerMonth:'tradeDaysPerMonth',workingMonths:'tradeWorkingMonths',
  expenses:'tradeExpenses',pension:'tradePension',monthlyBudget:'tradeBudget'};
const payeFields = {basis:'payeProfitBasis',profit:'payeTradeProfit',rate:'payeDayRate',days:'payeDays',expenses:'payeExpenses',pension:'payePension'};
let profileIndex;
let profileRevisions = [];
let profileRevision = 0;

function readProfile() {
  return {
    name:$('profileName').value,
    amount:$('profileManualPay').value,
    incomeSource:$('profileIncomeSource').value,
    annualSalary:$('profileSalary').value,
    taxRegion:$('profileTaxRegion').value,
    pensionRate:$('profilePensionRate').value,
    studentLoanPlan:$('profileStudentLoan').value,
    postgraduateLoan:$('profilePostgraduateLoan').checked,
    trade:Object.fromEntries(Object.entries(tradeFields).map(([key,id])=>[key,$(id).value])),
    payeTransition:{
      enabled:$('includePayeTransition').checked,
      jobs:[...$('payeJobs').querySelectorAll('[data-paye-job]')].map(row=>
        Object.fromEntries([...row.querySelectorAll('input')].map(input=>[input.dataset.payeField,input.value]))),
      ...Object.fromEntries(Object.entries(payeFields).map(([key,id])=>[key,$(id).value]))
    },
    incomeRounding:{rounding:$('profileRounding').value,increment:$('profileIncrement').value}
  };
}

function drawPayeJobs(jobs) {
  const amount = (job,key,label,required=false)=>'<label>'+label+'<input inputmode="decimal" data-paye-field="'+key+'" value="'+esc(job[key] ?? '')+'"'+(required?' required':' placeholder="0"')+'></label>';
  $('payeJobs').innerHTML = jobs.map((job,i)=>
    '<fieldset class="payeJob" data-paye-job="'+i+'"><legend>PAYE job '+(i+1)+'</legend>'+
    '<label>Leaving date (optional)<input type="date" min="2026-04-06" max="2027-04-05" data-paye-field="date" value="'+esc(job.date ?? '')+'"></label>'+
    amount(job,'pay','Total pay in this employment (£)',true)+amount(job,'tax','Total tax in this employment (£)',true)+
    amount(job,'student','Student loan already repaid (£)')+amount(job,'postgraduate','Postgraduate loan already repaid (£)')+
    (jobs.length>1 ? '<button type="button" class="del" data-remove-paye aria-label="Remove PAYE job '+(i+1)+'">'+trash+'</button>' : '')+'</fieldset>'
  ).join('');
}

function previewPayeTransition(details) {
  const soleTrader = details.incomeSource==='soleTrader';
  const {payeTransition:transition} = details;
  const enabled = soleTrader && transition.enabled;
  const dayRate = transition.basis==='dayRate';
  $('payeTransitionSection').hidden = !soleTrader;
  $('payeTransitionFields').hidden = $('payeTransitionFields').disabled = !enabled;
  $('payeProfitField').hidden = $('payeTradeProfit').disabled = dayRate;
  $('payeDayFields').hidden = $('payeDayFields').disabled = !dayRate;
  if (!enabled) return;
  for (const input of $('payeJobs').querySelectorAll('input[inputmode=decimal]')) {
    const value = input.required ? input.value : input.value || '0';
    const parsed = input.dataset.payeField==='tax' ? signedPennies(value) : pennies(value);
    input.setCustomValidity(parsed===null ? 'Enter a valid amount with up to two decimal places.' : '');
  }
  const values = {
    profit:signedPennies(transition.profit),rate:pennies(transition.rate),
    days:billableDays(transition.days,365),expenses:pennies(transition.expenses || '0'),pension:pennies(transition.pension || '0')
  };
  for (const [key,value] of Object.entries(values)) $(payeFields[key]).setCustomValidity(value===null ? 'Enter a valid '+(key==='days'?'whole number of days from 0 to 365.':'amount with up to two decimal places.') : '');
  const estimate = transitionEstimate(details);
  const valid = estimate && [...$('payeTransitionFields').querySelectorAll('input')].every(input=>!input.willValidate || input.validity.valid);
  $('payeEstimate').innerHTML = valid
    ? '<p>Combined taxable pay and profit before allowances '+ukMoney(estimate.combined)+'</p>'+
      '<p>Income Tax '+ukMoney(estimate.tax)+' · PAYE tax already deducted '+ukMoney(estimate.payeTax)+
      ' · Income Tax balance '+ukMoney(estimate.tax-estimate.payeTax)+'</p>'+
      '<p>Provisional Class 4 National Insurance '+ukMoney(estimate.ni)+
      ' · Student loan remaining '+ukMoney(estimate.student)+' · Postgraduate loan remaining '+ukMoney(estimate.postgraduate)+'</p>'+
      '<p><strong>'+(estimate.balance<0?'Estimated refund':'Estimated amount still to set aside')+'</strong> '+ukMoney(Math.abs(estimate.balance))+'</p>'
    : '<p>Enter the PAYE figures and your estimated profit for this tax year.</p>';
}

function previewTrade(details) {
  const enabled = details.incomeSource==='soleTrader';
  const {trade} = details;
  const dayRate = trade.basis==='dayRate';
  const monthlyDays = trade.daysBasis==='monthly';
  const daysPerMonth = billableDays(trade.daysPerMonth,31);
  const months = billableDays(trade.workingMonths,12);
  const days = expectedBillableDays(trade);
  $('profileTradeFields').hidden = $('tradeNote').hidden = $('tradeEstimate').hidden = !enabled;
  $('tradeProfitField').hidden = dayRate;
  $('tradeDayFields').hidden = !dayRate;
  $('tradeAnnualDaysField').hidden = monthlyDays;
  $('tradeMonthlyDaysFields').hidden = !monthlyDays;
  $('tradeDaysAverage').hidden = days===null;
  if (days!==null) $('tradeDaysAverage').textContent = days+' billable days per year · '+(days/12).toLocaleString('en-GB',{maximumFractionDigits:2})+' per month on average across the year';
  const fields = [
    ['profit',!dayRate,pennies(trade.profit.replace(/^-/,'')),'Enter a profit or loss in pounds.'],
    ['dayRate',dayRate,pennies(trade.dayRate),'Enter a non-negative day rate in pounds.'],
    ['days',dayRate&&!monthlyDays,days,'Enter a whole number from 0 to 366.'],
    ['daysPerMonth',dayRate&&monthlyDays,daysPerMonth,'Enter a whole number from 0 to 31.'],
    ['workingMonths',dayRate&&monthlyDays,months,'Enter a whole number from 0 to 12.'],
    ['expenses',dayRate,pennies(trade.expenses || '0'),'Enter non-negative expenses in pounds.'],
    ['pension',true,pennies(trade.pension || '0'),'Enter a non-negative pension contribution.'],
    ['monthlyBudget',true,pennies(trade.monthlyBudget || '0'),'Enter a non-negative monthly amount.']
  ];
  for (const [key,visible,value,message] of fields) {
    const input = $(tradeFields[key]);
    input.disabled = !enabled || !visible;
    input.setCustomValidity(!input.disabled && value===null ? message : '');
  }
  if (enabled && dayRate && monthlyDays && daysPerMonth!==null && months!==null && days===null) {
    $('tradeDaysPerMonth').setCustomValidity('The estimated annual total cannot exceed 366 days.');
  }
  if (!enabled) return;
  const e = soleTraderEstimate(details);
  $('tradeEstimate').innerHTML = e
    ? '<p><strong>Estimated annual '+(e.profit<0?'loss':'profit')+'</strong> '+ukMoney(Math.abs(e.profit))+'</p>'+
      '<p><strong>HMRC reserve</strong> '+ukMoney(e.reserve)+' per year · '+ukMoney(Math.round(e.reserve/12))+' per month</p>'+
      '<p>Annual breakdown · Income Tax '+ukMoney(e.tax)+' · Class 4 National Insurance '+ukMoney(e.ni)+
      ' · Student loan '+ukMoney(e.studentLoan)+' · Postgraduate loan '+ukMoney(e.postgraduateLoan)+'</p>'+
      '<p><strong>Personal pension per month</strong> '+ukMoney(Math.round(e.cashPension/12))+' paid · '+ukMoney(Math.round(e.pensionTotal/12))+' into pension with relief</p>'+
      '<p><strong>Estimated monthly income after reserve and pension</strong> '+ukMoney(e.net)+'</p>'
    : '<p>Enter valid profit or day-rate figures and a pension amount to see the estimate.</p>';
}

function previewProfile() {
  const details = readProfile();
  const salary = details.incomeSource==='salary';
  const manual = details.incomeSource==='manual';
  $('profileSalaryFields').hidden = !salary;
  $('profileEstimate').hidden = $('profileSalaryNote').hidden = !salary;
  $('profileManualFields').hidden = !manual;
  $('profileTaxFields').hidden = manual;
  for (const [input, enabled] of [[$('profileManualPay'),manual],[$('profileSalary'),salary]]) {
    input.disabled = !enabled;
    input.setCustomValidity(enabled && pennies(input.value)===null ? 'Enter a non-negative amount with up to two decimal places.' : '');
  }
  previewTrade(details);
  previewPayeTransition(details);
  const estimate = salaryEstimate(details);
  const pension = $('profilePensionRate');
  pension.disabled = !salary;
  const rate = pennies(details.pensionRate);
  const pensionError = rate===null || rate>10000 ? 'Enter a percentage from 0 to 100 with up to two decimal places.'
    : estimate?.net<0 ? 'The deductions exceed monthly pay. Enter a lower pension percentage.' : '';
  pension.setCustomValidity(salary ? pensionError : '');
  $('profileEstimate').textContent = estimate
    && !pensionError
    ? 'Estimated monthly take-home pay '+ukMoney(estimate.net)+' · Income Tax '+ukMoney(estimate.tax)+' · National Insurance '+ukMoney(estimate.ni)+
      ' · Pension '+ukMoney(estimate.pension)+' · Student loan '+ukMoney(estimate.studentLoan)+' · Postgraduate loan '+ukMoney(estimate.postgraduateLoan)
    : pensionError || 'Enter a gross annual salary to estimate take-home pay.';
  const roundingEnabled = details.incomeRounding.rounding!=='exact';
  $('profileIncrementField').hidden = !roundingEnabled;
  const budgetIncome = monthlyIncome(details,budgetCurrency());
  $('profileCurrencyWarning').hidden = manual || budgetCurrency()==='GBP';
  $('profileBudgetIncome').hidden = (!roundingEnabled && details.incomeSource!=='soleTrader') || budgetIncome===null;
  $('profileBudgetIncome').textContent = budgetIncome===null ? '' : 'Monthly income used for bills and savings: '+money(budgetIncome);
}

function writeProfile(person) {
  $('profileName').value = person?.name ?? '';
  $('profileIncomeSource').value = person?.incomeSource ?? 'manual';
  $('profileManualPay').value = person?.amount ?? '0';
  $('profileSalary').value = person?.annualSalary ?? '';
  $('profileTaxRegion').value = person?.taxRegion ?? 'restOfUk';
  $('profilePensionRate').value = person?.pensionRate ?? (person ? '0' : '5');
  $('profileStudentLoan').value = person?.studentLoanPlan ?? 'none';
  $('profilePostgraduateLoan').checked = person?.postgraduateLoan ?? false;
  $('profileRounding').value = person?.incomeRounding?.rounding ?? 'exact';
  $('profileIncrement').value = person?.incomeRounding?.increment ?? '1';
  const tradeDefaults = {basis:'profit',daysBasis:'annual',workingMonths:'12'};
  for (const [key,id] of Object.entries(tradeFields)) $(id).value = person?.trade?.[key] ?? tradeDefaults[key] ?? '';
  $('includePayeTransition').checked = person?.payeTransition?.enabled ?? false;
  for (const [key,id] of Object.entries(payeFields)) $(id).value = person?.payeTransition?.[key] ?? (key==='basis'?'profit':'');
  drawPayeJobs(person?.payeTransition?.jobs?.length ? person.payeTransition.jobs : [{}]);
  $('profileManualCurrency').textContent = '('+currencySymbol()+')';
  for (const option of $('profileIncrement').options) option.textContent = currencySymbol()+option.value;
  previewProfile();
}

function openProfile(index, copiedProfile) {
  profileIndex = index;
  const person = state.people[index];
  $('profileTitle').textContent = person ? 'Edit profile' : isPersonalBudget() ? 'Set up personal profile' : 'Add person';
  writeProfile(person ?? copiedProfile);
  profileRevisions = [JSON.stringify(readProfile())];
  profileRevision = 0;
  profileDialog.showModal();
}

function commitProfileEdit() {
  profileRevision = recordRevision(profileRevisions,profileRevision,JSON.stringify(readProfile()));
}

function restoreProfileEdit(direction) {
  commitProfileEdit();
  const next = profileRevision + direction;
  if (next < 0 || next >= profileRevisions.length) return;
  const payeInput = document.activeElement;
  const payeRow = payeInput.closest('[data-paye-job]');
  profileRevision = next;
  writeProfile(JSON.parse(profileRevisions[profileRevision]));
  const active = document.activeElement;
  if (active.closest('#profileSalaryFields[hidden], #profileManualFields[hidden], #profileTradeFields[hidden], #profileTaxFields[hidden]')) $('profileIncomeSource').focus();
  else if (active.closest('#tradeProfitField[hidden], #tradeDayFields[hidden]')) $('tradeBasis').focus();
  else if (active.closest('#tradeAnnualDaysField[hidden], #tradeMonthlyDaysFields[hidden]')) $('tradeDaysBasis').focus();
  else if (active.closest('#profileIncrementField[hidden]')) $('profileRounding').focus();
  else if (active.closest('#payeTransitionFields[hidden]')) $('includePayeTransition').focus();
  else if (payeRow) {
    const input = !$('payeTransitionFields').hidden && $('payeJobs').querySelector(`[data-paye-job="${payeRow.dataset.payeJob}"] [data-paye-field="${payeInput.dataset.payeField}"]`);
    (input || $('includePayeTransition')).focus();
  }
}

$('profileForm').addEventListener('input',previewProfile);
$('profileForm').addEventListener('change',commitProfileEdit);
$('profileForm').addEventListener('click',event=>{
  const button = event.target.closest('#addPayeJob, [data-remove-paye]');
  if (!button) return;
  commitProfileEdit();
  const jobs = readProfile().payeTransition.jobs;
  const adding = button.id==='addPayeJob';
  if (adding) jobs.push({});
  else jobs.splice(Number(button.closest('[data-paye-job]').dataset.payeJob),1);
  drawPayeJobs(jobs);
  previewProfile();
  commitProfileEdit();
  if (adding) $('payeJobs').querySelector('[data-paye-job]:last-child [data-paye-field=pay]').focus();
  else $('addPayeJob').focus();
});
$('cancelProfile').addEventListener('click',()=>profileDialog.close());
$('profileForm').addEventListener('submit',event=>{
  event.preventDefault();
  const person = state.people[profileIndex] ?? {id:crypto.randomUUID(),mode:'Round'};
  const updated = {...person,...readProfile()};
  commitEdit();
  state.people[profileIndex] = updated;
  commitEdit();
  profileDialog.close();
  drawSavings();
  render();
  save();
  $('people').querySelector(`[data-index="${profileIndex}"] [data-edit-profile]`).focus();
});

const expenseProfileDialog = $('personalExpenseDialog');
let expenseProfileOwner = '';
let expenseDraft = [];
let expenseRounding;
let expenseRevisions = [];
let expenseRevision = 0;

function expenseProfileRows(owner) {
  return state.personalExpenses.filter(expense=>owner
    ? expense.owner===owner : !state.people.some(person=>person.id===expense.owner));
}

function drawPersonalExpenses(personal) {
  const rows = state.people.map(person=>[person.id,personName(person),personal.amounts.get(person.id)]);
  if (personal.unassigned) {
    const values = expenseProfileRows('').map(expense=>pennies(expense.amount));
    rows.push(['','Unassigned',values.includes(null) ? null : values.reduce((sum,value)=>sum+value,0)]);
  }
  $('personalExpenses').innerHTML = rows.map(([owner,name,total])=>
    '<tr><th scope="row">'+esc(name)+'</th><td>'+(total===null?'—':money(total))+'</td><td>'+
    '<button type="button" class="editExpenses" data-edit-expenses="'+esc(owner)+'" aria-label="Edit expenses for '+esc(name)+'">Edit expenses</button></td></tr>'
  ).join('') || '<tr><td colspan="3">Add someone in People to enter personal expenses.</td></tr>';
}

function expenseAccountGroups(expenses) {
  const groups = new Map();
  for (const expense of expenses) {
    const amount = pennies(expense.amount);
    const account = expense.account?.trim() || '';
    const subtotal = groups.has(account) ? groups.get(account) : 0;
    groups.set(account,amount===null || subtotal===null ? null : subtotal+amount);
  }
  return groups;
}

function previewExpenseProfile() {
  const groups = expenseAccountGroups(expenseDraft);
  const amounts = [...groups.values()];
  const valid = !amounts.includes(null);
  const total = amounts.reduce((sum,amount)=>sum+(amount ?? 0),0);
  const rounded = roundMoney(total,expenseRounding);
  $('expenseProfileTotal').textContent = valid ? money(rounded) : '—';
  $('expenseExactTotal').hidden = !valid || total===rounded;
  $('expenseExactTotal').textContent = valid ? 'Before rounding '+money(total) : '';
  $('expenseIncrement').disabled = expenseRounding.rounding==='exact';
  const accounts = [...groups.keys()].filter(Boolean);
  $('personalPaymentAccounts').innerHTML = accounts.map(value=>'<option value="'+esc(value)+'"></option>').join('');
  $('expenseAccountTotals').innerHTML = accounts.length ? [...groups].map(([account,subtotal])=>
    '<li>'+esc(account || 'No payment account')+' <strong>'+(subtotal===null?'—':money(subtotal))+'</strong></li>'
  ).join('') : '';
}

function expenseOrder() {
  const entries = expenseDraft.map((expense,index)=>({expense,index}));
  switch ($('expenseSort').value) {
    case 'group': return entries.sort((a,b)=>{
      const first = a.expense.account?.trim() ?? '', second = b.expense.account?.trim() ?? '';
      return Number(!first)-Number(!second) || first.localeCompare(second,'en-GB',{sensitivity:'base'});
    });
    case 'day': return entries.sort((a,b)=>Number(a.expense.paymentDay || 32)-Number(b.expense.paymentDay || 32));
    case 'cost': return entries.sort((a,b)=>(pennies(b.expense.amount) ?? -1)-(pennies(a.expense.amount) ?? -1));
    default: return entries;
  }
}

function drawExpenseProfile() {
  $('expenseProfileRows').innerHTML = expenseOrder().map(({expense,index:i})=>
    '<div class="expenseDraftRow" data-draft-row="'+i+'">'+
    '<label>Expense name<input data-expense-field="name" required value="'+esc(expense.name)+'"></label>'+
    '<label>Monthly amount ('+currencySymbol()+')<input data-expense-field="amount" inputmode="decimal" required pattern="[0-9]{1,10}(\\.[0-9]{0,2})?" value="'+esc(expense.amount)+'"></label>'+
    '<label>Payment account <small>(optional)</small><input data-expense-field="account" list="personalPaymentAccounts" value="'+esc(expense.account ?? '')+'"></label>'+
    '<label>Payment day <small>(optional)</small><input type="number" min="1" max="31" step="1" data-expense-field="paymentDay" value="'+esc(expense.paymentDay ?? '')+'"></label>'+
    (expenseProfileOwner ? '' : '<label>Assign to<select data-expense-field="owner" required>'+options(expense,true)+'</select></label>')+
    '<button class="del" type="button" data-remove-draft aria-label="Remove expense '+(i+1)+'">'+trash+'</button></div>'
  ).join('');
  $('expenseRounding').value = expenseRounding.rounding;
  $('expenseIncrement').value = expenseRounding.increment;
  previewExpenseProfile();
}

function openExpenseProfile(owner) {
  const person = state.people.find(person=>person.id===owner);
  expenseProfileOwner = owner;
  expenseDraft = expenseProfileRows(owner).map(expense=>({...expense,owner:owner || ''}));
  expenseRounding = {...(person?.personalExpenseRounding ?? {rounding:'exact',increment:'1'})};
  expenseRevisions = [expenseSnapshot()];
  expenseRevision = 0;
  $('expenseProfileTitle').textContent = person ? personName(person)+'’s personal expenses' : 'Unassigned personal expenses';
  $('addPersonalExpense').hidden = !person;
  $('expenseTotalRounding').hidden = !person;
  for (const option of $('expenseIncrement').options) option.textContent = currencyFormatter(budgetCurrency()).format(Number(option.value));
  drawExpenseProfile();
  expenseProfileDialog.showModal();
}

function expenseSnapshot() {
  return JSON.stringify({expenses:expenseDraft,rounding:expenseRounding});
}

function commitExpenseEdit() {
  expenseRevision = recordRevision(expenseRevisions,expenseRevision,expenseSnapshot());
}

function restoreExpenseEdit(direction) {
  commitExpenseEdit();
  const next = expenseRevision + direction;
  if (next<0 || next>=expenseRevisions.length) return;
  const row = document.activeElement.closest('[data-draft-row]');
  const field = document.activeElement.dataset.expenseField;
  expenseRevision = next;
  const snapshot = JSON.parse(expenseRevisions[next]);
  expenseDraft = snapshot.expenses;
  expenseRounding = snapshot.rounding;
  drawExpenseProfile();
  if (row) ($('expenseProfileRows').querySelector(`[data-draft-row="${row.dataset.draftRow}"] [data-expense-field="${field}"]`) ?? $('expenseProfileTitle')).focus();
}

$('expenseProfileForm').addEventListener('input',event=>{
  if (event.target.id==='expenseRounding' || event.target.id==='expenseIncrement') {
    expenseRounding = {rounding:$('expenseRounding').value,increment:$('expenseIncrement').value};
    previewExpenseProfile();
    return;
  }
  const field = event.target.dataset.expenseField;
  if (!field) return;
  expenseDraft[event.target.closest('[data-draft-row]').dataset.draftRow][field] = event.target.value;
  previewExpenseProfile();
});
$('expenseProfileForm').addEventListener('change',commitExpenseEdit);
$('expenseSort').addEventListener('change',drawExpenseProfile);
$('expenseProfileForm').addEventListener('click',event=>{
  const button = event.target.closest('#addPersonalExpense, [data-remove-draft]');
  if (!button) return;
  commitExpenseEdit();
  const adding = button.id==='addPersonalExpense';
  if (adding) expenseDraft.push({id:crypto.randomUUID(),owner:expenseProfileOwner,name:'',amount:'0'});
  else expenseDraft.splice(Number(button.closest('[data-draft-row]').dataset.draftRow),1);
  commitExpenseEdit();
  drawExpenseProfile();
  if (adding) $('expenseProfileRows').querySelector(`[data-draft-row="${expenseDraft.length-1}"] input`).focus();
  else ($('addPersonalExpense').hidden ? $('cancelExpenseProfile') : $('addPersonalExpense')).focus();
});
$('cancelExpenseProfile').addEventListener('click',()=>expenseProfileDialog.close());
$('expenseProfileForm').addEventListener('submit',event=>{
  event.preventDefault();
  const oldIds = new Set(expenseProfileRows(expenseProfileOwner).map(expense=>expense.id));
  const edits = new Map(expenseDraft.map(expense=>[expense.id,expense]));
  commitEdit();
  state.personalExpenses = state.personalExpenses.flatMap(expense=>
    oldIds.has(expense.id) ? (edits.has(expense.id) ? [edits.get(expense.id)] : []) : [expense]
  ).concat(expenseDraft.filter(expense=>!oldIds.has(expense.id)));
  const person = state.people.find(person=>person.id===expenseProfileOwner);
  if (person) person.personalExpenseRounding = expenseRounding;
  commitEdit();
  expenseProfileDialog.close();
  update();
  save();
  ($('personalExpenses').querySelector(`[data-edit-expenses="${CSS.escape(expenseProfileOwner)}"]`) ?? $('personalExpenses').closest('details').querySelector('summary')).focus();
});

function drawRows(kind) {
  const person = kind === 'people', type = person ? 'person' : 'expense';
  const unit = ' ('+currencySymbol()+')';
  const labels = person ? ['Name','Monthly income'+unit,'Share','Share rounding'] : ['Expense','Amount mode','Amount'+unit,'Assigned to'];
  $(kind).innerHTML = '<div class="labels '+type+'">'+labels.map(l=>'<span>'+l+'</span>').join('')+'</div>'+state[kind].map((r,i) => {
    const other = person ? '<span class="percent"></span><div class="seg" role="group" aria-label="Rounding">'+modes.map(m=>'<button data-mode="'+m+'">'+m+'</button>').join('')+'</div>' :
      '<label><span class="mobileLabel">Assigned to</span><select aria-label="Assigned to" data-field="owner">'+options(r)+'</select></label>';
    const name = person ? '<strong class="personName">'+esc(personName(r))+'</strong>' : field(r,'name',labels[0]);
    const amount = person ? '<span><span class="mobileLabel">'+labels[1]+'</span><span class="profileIncome"></span></span>' : expenseAmountFields(r,i);
    const details = !person && r.amountMode === 'limit'
      ? '<div id="expense-details-'+i+'" class="limitInputs"'+(expandedExpenses.has(r.id)?'':' hidden')+'>'+field(r,'limit','Limit or target'+unit)+field(r,'left','Current balance or available credit'+unit)+'<small class="limitError"></small></div>' : '';
    const remove = '<button class="del" aria-label="Remove '+type+' '+(i+1)+'">'+trash+'</button>';
    const actions = person ? '<div class="personActions"><button type="button" data-edit-profile aria-label="Edit profile for '+esc(personName(r))+'">Edit profile</button>'+remove+'</div>' : remove;
    return '<div class="row '+type+'" data-kind="'+kind+'" data-index="'+i+'">'+name+amount+other+actions+details+'</div>';
  }).join('');
}
function update() {
  const {people,expenses} = state;
  const c = calculate(people,expenses,budgetCurrency(),isPersonalBudget());
  const personal = personalExpenseTotals(people,state.personalExpenses);
  drawPersonalExpenses(personal);
  const hasCurrencyMismatch = budgetCurrency()!=='GBP' && people.some(p=>['salary','soleTrader'].includes(p.incomeSource));
  $('income').textContent=c.incomes.includes(null)?'—':money(c.income);
  $('total').textContent=c.validExpenses?money(c.total):'—';
  $('shareWarning').textContent=hasCurrencyMismatch?'UK income profiles use GBP. Choose GBP in Settings or enter monthly income manually in '+budgetCurrency()+'.':!c.validIncome?(isPersonalBudget()?'Set up your profile with valid monthly income.':'Enter valid incomes with a positive group total.'):c.gap?'Shares total '+(100-c.gap)+'%. Adjust a rounding choice to reach 100%.':'';
  $('transferWarning').textContent=[!c.validExpenses?'Enter expense amounts with up to two decimal places.':'',c.invalid?'Reassign each Invalid expense to calculate joint transfers.':''].filter(Boolean).join(' ');
  $('personalExpenseWarning').textContent = [
    personal.invalidAmount ? 'Enter valid monthly amounts for personal expenses.' : '',
    personal.unassigned ? 'Assign each personal expense to a person.' : ''
  ].filter(Boolean).join(' ');
  document.querySelectorAll('.row').forEach(row=>{
    const r=state[row.dataset.kind][row.dataset.index];
    row.querySelectorAll('input[inputmode=decimal]').forEach(input => {
      input.setCustomValidity(pennies(input.value)===null?'Use a non-negative amount with up to two decimal places.':'');
    });
    if (row.dataset.kind==='people') {
      const income = c.incomes[row.dataset.index];
      row.querySelector('.profileIncome').textContent = income===null ? '—' : money(income);
      row.querySelector('.percent').textContent=c.validIncome?c.shares[row.dataset.index]+'%':'—';
      row.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===r.mode));
    } else {
      const assigned = (row.dataset.kind==='expenses' && r.owner==='joint') || people.some(p=>p.id===r.owner);
      row.querySelector('[data-field=owner]').classList.toggle('invalid',!assigned);
      if (row.dataset.kind==='expenses' && r.amountMode === 'limit') {
        const amount = expensePennies(r);
        row.querySelector('.amountValue').textContent = amount === null ? 'Enter values' : money(amount);
        const limit = pennies(r.limit), left = pennies(r.left);
        const error = limit !== null && left !== null && left > limit ? 'Current balance or available credit cannot exceed the limit or target.' : '';
        if (error) row.querySelector('[data-field=left]').setCustomValidity(error);
        row.querySelector('.limitError').textContent = error;
      }
    }
  });
  $('targets').innerHTML=people.map((p,i)=>'<span>'+esc(personName(p))+' <b>'+(c.ready?money(c.targets[i]):'—')+'</b></span>').join('');
  const contributions = updateSavings(c,personal);
  const transfersReady = c.ready && !c.invalid;
  let net=0;
  $('transfers').innerHTML=people.map((p,i)=>{
    const paid=c.direct.get(p.id), due=c.targets[i]-paid;
    net+=due;
    return '<tr><td>'+esc(personName(p))+'</td><td>'+(c.ready?money(c.targets[i]):'—')+'</td><td>'+(c.validExpenses?money(paid):'—')+'</td><td class="jointTransfer">'+(transfersReady?money(due):'—')+'</td></tr>';
  }).join('');
  $('joint').textContent=transfersReady?money(net):'—';
  drawBudgetBreakdown(c,personal,contributions);
}

function drawBudgetBreakdown(c, personal, contributions) {
  const issues = [
    !c.ready ? (isPersonalBudget()?'Check your profile income.':'Check incomes, shared expenses and share rounding.') : '',
    personal.unassigned || personal.invalidAmount ? 'Check personal expense amounts and assignments.' : '',
    contributions===null ? 'Complete the savings plan.' : ''
  ];
  $('remainingNote').textContent = state.people.length ? issues.filter(Boolean).join(' ') : 'Add a person to see the monthly breakdown.';
  const budgets = state.people.map((person,i)=>{
    const income = c.incomes[i];
    const shared = c.ready ? c.targets[i] : null;
    const own = personal.unassigned ? null : personal.amounts.get(person.id);
    const saving = contributions?.[i] ?? null;
    const remaining = [income,shared,own,saving].includes(null) ? null : income-shared-own-saving;
    return {person,id:person.id,name:personName(person),income,shared,own,saving,remaining};
  });
  $('budgetBreakdown').innerHTML = budgets.map(({name,income,shared,own,saving,remaining})=>{
    const amounts = isPersonalBudget() ? [income,own,saving,remaining] : [income,shared,own,saving,remaining];
    const cells = amounts.map(amount=>'<td>'+(amount===null?'—':money(amount))+'</td>').join('');
    return '<tr><th scope="row">'+esc(name)+'</th>'+cells+'</tr>';
  }).join('');
  const advanced = $('advancedBreakdownToggle').checked;
  $('simpleBreakdown').hidden = advanced;
  $('advancedBreakdown').hidden = !advanced;
  if (advanced) $('advancedBreakdown').innerHTML = budgets.map(drawAdvancedBudget).join('');
  drawBudgetChart(budgets);
}

function budgetLedger(budget) {
  const {person} = budget;
  let balance = 0;
  const rows = [];
  function add(label,change,chartLabel=label) {
    balance = balance===null || change===null ? null : balance+change;
    rows.push({label,change,balance,chartLabel});
  }
  function subtotal(label,amount,nextBalance) {
    balance = nextBalance;
    rows.push({label,change:amount,balance,chartLabel:null});
  }

  const trader = person.incomeSource==='soleTrader';
  const salary = person.incomeSource==='salary';
  const estimate = budget.income===null ? null : trader ? soleTraderEstimate(person) : salary ? salaryEstimate(person) : null;
  if (estimate) {
    const monthly = value=>trader ? Math.round(value/12) : value;
    add(trader?'Trading profit before tax (monthly average)':'Gross monthly salary',monthly(trader?estimate.profit:estimate.gross));
    const deductions = [
      [trader?'Income Tax reserve':'Income Tax',estimate.tax,'Income Tax'],
      [trader?'Class 4 National Insurance reserve':'Employee National Insurance',estimate.ni,'National Insurance'],
      [trader?'Student loan reserve':'Student loan',estimate.studentLoan,'Student loan'],
      [trader?'Postgraduate loan reserve':'Postgraduate loan',estimate.postgraduateLoan,'Postgraduate loan'],
      ['Pension contribution',trader?estimate.cashPension:estimate.pension,'Pension contributions']
    ];
    for (const [label,amount,category] of deductions) if (amount) add(label,-monthly(amount),category);
  } else {
    add('Monthly take-home income',budget.income===null ? null : pennies(person.amount));
  }
  if (balance!==null && balance!==budget.income) {
    subtotal('Monthly income for bills and savings',budget.income,budget.income);
  }
  if (!isPersonalBudget()) add('Share of joint expenses',budget.shared===null ? null : -budget.shared);
  const groups = expenseAccountGroups(expenseProfileRows(person.id));
  let expenseTotal = 0;
  for (const [account,amount] of groups) {
    const label = account ? 'Personal expenses · '+account : 'Personal expenses';
    add(label,amount===null ? null : -amount);
    expenseTotal += amount ?? 0;
  }
  if (!groups.size || (budget.own===null && ![...groups.values()].includes(null))) {
    add('Personal expenses',budget.own===null ? null : 0);
  }
  if (budget.own!==null && budget.own!==expenseTotal) {
    subtotal('Personal expenses total',-budget.own,balance===null ? null : balance+expenseTotal-budget.own);
  }
  add('Planned savings',budget.saving===null ? null : -budget.saving);
  return rows;
}

function drawAdvancedBudget(budget) {
  const display = amount=>amount===null ? '—' : money(amount);
  const rows = budgetLedger(budget).map(({label,change,balance,chartLabel})=>
    '<tr'+(chartLabel===null?' class="budgetSubtotal"':'')+'><th scope="row">'+esc(label)+'</th><td>'+display(change)+'</td><td>'+display(balance)+'</td></tr>');
  return '<div class="scroll advancedBudget"><table><caption>'+esc(budget.name)+'</caption>'+
    '<thead><tr><th scope="col">Monthly budget item</th><th scope="col">Amount</th><th scope="col">Running balance</th></tr></thead>'+
    '<tbody>'+rows.join('')+'</tbody><tfoot><tr><th scope="row" colspan="2">What’s left</th><td>'+display(budget.remaining)+'</td></tr></tfoot></table></div>';
}

$('advancedBreakdownToggle').addEventListener('change',update);

function advancedChartItems(budgets) {
  const categories = new Map();
  let startingIncome = 0;
  function count(label,amount) {
    categories.set(label,(categories.get(label) ?? 0)+amount);
  }
  for (const budget of budgets) {
    const [income,...entries] = budgetLedger(budget);
    if (income.change<0) count('Trading loss',-income.change);
    else startingIncome += income.change;
    for (const {chartLabel,change} of entries) {
      if (chartLabel!==null && change<0) count(chartLabel,-change);
    }
  }
  const items = [...categories].map(([label,amount],index)=>
    [label,amount,'hsl('+Math.round((154+index*137.5)%360)+' 46% 43%)']);
  const description = 'Starting monthly income '+money(startingIncome);
  return {items,description};
}

function drawBudgetChart(budgets) {
  const picker = $('budgetChartPerson');
  const selection = picker.value;
  const options = '<option value="">Household</option>'+budgets.map(budget=>
    '<option value="person:'+esc(budget.id)+'">'+esc(budget.name)+'</option>').join('');
  if (picker.innerHTML!==options) {
    picker.innerHTML = options;
    picker.value = budgets.some(budget=>'person:'+budget.id===selection) ? selection : '';
  }
  const selected = picker.value ? budgets.filter(budget=>'person:'+budget.id===picker.value) : budgets;
  const status = $('budgetChartStatus');
  const chart = $('budgetChart');
  const available = selected.length && selected.every(budget=>budget.remaining!==null);
  chart.hidden = !available;
  if (!available) {
    status.textContent = budgets.length ? 'Complete the monthly breakdown to see this chart.' : 'Add a person to see budget charts.';
    return;
  }
  const sum = key=>selected.reduce((total,budget)=>total+budget[key],0);
  const remaining = sum('remaining');
  const advanced = $('advancedChartToggle').checked;
  const view = advanced ? advancedChartItems(selected) : {description:'Monthly take-home income '+money(sum('income')),items:[
    ...(!isPersonalBudget() ? [['Shared bills',sum('shared'),'#24765d']] : []),
    ['Personal expenses',sum('own'),'#456fad'],
    ['Planned savings',sum('saving'),'#9961a8']
  ]};
  const items = [...view.items,['What’s left',remaining,'#b37613']];
  const total = items.reduce((amount,item)=>amount+Math.max(0,item[1]),0);
  const pie = $('budgetChartType').value==='pie';
  const pieElement = $('budgetPie');
  pieElement.hidden = !pie || !total;
  chart.classList.toggle('barChart',!pie || !total);
  status.textContent = view.description+(remaining<0 ? ' · Over budget by '+money(-remaining)+'.' : '');
  let offset = 0;
  const stops = [];
  $('budgetChartLegend').innerHTML = items.map(([name,amount,colour])=>{
    const percent = total ? Math.max(0,amount)/total*100 : 0;
    if (percent && pie) stops.push(colour+' '+offset+'% '+(offset+percent)+'%');
    offset += percent;
    return '<li><span class="chartSwatch" aria-hidden="true" style="background:'+colour+'"></span>'+
      '<span>'+esc(name)+'</span><strong>'+money(amount)+'</strong>'+
      (!pie ? '<span class="chartTrack" aria-hidden="true"><span style="width:'+percent+'%; background:'+colour+'"></span></span>' : '')+'</li>';
  }).join('');
  pieElement.style.background = stops.length ? 'conic-gradient('+stops.join(',')+')' : '';
}

$('budgetChartPerson').addEventListener('change',update);
$('budgetChartType').addEventListener('change',update);
$('advancedChartToggle').addEventListener('change',update);
function render(){
  const personal = isPersonalBudget();
  $('addPerson').hidden = personal && state.people.length>0;
  $('addPerson').textContent = personal ? '+ Set up profile' : '+ Add person';
  const picker = $('copyProfile');
  const sourcePeople = personal ? savedBudgets.get('household').state.people : [];
  picker.innerHTML = '<option value="">Copy a household profile…</option>'+sourcePeople.map(person=>
    '<option value="'+esc(person.id)+'">'+esc(personName(person))+'</option>').join('');
  $('copyProfileField').hidden = !sourcePeople.length || state.people.length>0;
  $('budgetCurrency').value = budgetCurrency();
  drawRows('people');drawRows('expenses');update();
}
let revisions = [JSON.stringify(state)];
let revision = 0;
const savedBudgets = new Map();

function switchBudget(mode) {
  if (mode===budgetMode) return;
  commitEdit();
  savedBudgets.set(budgetMode,{state,revisions,revision,expanded:[...expandedExpenses]});
  if (!savedBudgets.has(mode)) {
    const data = loadBudget(mode,{people:[],expenses:[],personalExpenses:[],currency:budgetCurrency()});
    savedBudgets.set(mode,{state:data,revisions:[JSON.stringify(data)],revision:0,expanded:[]});
  }
  const selected = savedBudgets.get(mode);
  budgetMode = mode;
  ({state,revisions,revision} = selected);
  expandedExpenses.clear();
  selected.expanded.forEach(id=>expandedExpenses.add(id));
  const personal = isPersonalBudget();
  document.documentElement.dataset.budgetMode = mode;
  $('householdMode').setAttribute('aria-pressed',String(!personal));
  $('personalMode').setAttribute('aria-pressed',String(personal));
  $('calculatorTitle').textContent = personal ? 'Personal finance calculator' : 'Household finance calculator';
  $('peopleTitle').textContent = personal ? 'Personal profile' : 'People';
  $('personalExpensesTitle').textContent = personal ? 'Expenses' : 'Personal expenses';
  $('backupTitle').textContent = personal ? 'Personal budget backup' : 'Household backup';
  $('restoreBackup').textContent = personal ? 'Replace personal budget' : 'Replace household';
  $('budgetChartPerson').value = '';
  $('backupFile').value = '';
  clearRestore('');
  $('save').textContent = '';
  drawSavings();
  render();
}

$('householdMode').addEventListener('click',()=>switchBudget('household'));
$('personalMode').addEventListener('click',()=>switchBudget('personal'));
$('copyProfile').addEventListener('change',event=>{
  const source = savedBudgets.get('household').state;
  const profile = source.people.find(person=>person.id===event.target.value);
  if (profile) {
    const amount = (source.currency ?? 'GBP')===budgetCurrency() ? profile.amount : '';
    openProfile(0,{...profile,amount});
  }
  event.target.value = '';
});

function recordRevision(history, current, snapshot) {
  if (snapshot === history[current]) return current;
  history.splice(current + 1);
  history.push(snapshot);
  if (history.length > 101) history.shift();
  return history.length - 1;
}

function commitEdit() {
  revision = recordRevision(revisions,revision,JSON.stringify(state));
}

function restoreEdit(direction) {
  commitEdit();
  const next = revision + direction;
  if (next < 0 || next >= revisions.length) return;

  const active = document.activeElement;
  const row = active.closest('.row');
  const field = active.dataset.field;
  const kind = row?.dataset.kind;
  const id = row && state[kind][row.dataset.index].id;
  revision = next;
  state = JSON.parse(revisions[revision]);
  drawSavings();
  render();
  if (field && kind) {
    const index = state[kind].findIndex(item => item.id === id);
    document.querySelector(`[data-kind="${kind}"][data-index="${index}"] [data-field="${field}"]`)?.focus();
  }
  save();
}

document.addEventListener('focusout', e => {
  if (e.target.matches('input[data-field]')) commitEdit();
});
document.addEventListener('keydown', e => {
  if (e.isComposing || e.altKey) return;
  const key = e.key.toLowerCase();
  if (!e.ctrlKey && !e.metaKey) {
    if (key === 'enter' && e.target.matches('input[data-field], #savingsPlan input')) commitEdit();
    return;
  }
  if (key !== 'z' && key !== 'y') return;
  e.preventDefault();
  const direction = key === 'y' || e.shiftKey ? 1 : -1;
  if (profileDialog.open) restoreProfileEdit(direction);
  else if (expenseProfileDialog.open) restoreExpenseEdit(direction);
  else restoreEdit(direction);
});
document.addEventListener('input', e=>{
  const row=e.target.closest('.row'), field=e.target.dataset.field;
  if(!row||!field)return;
  state[row.dataset.kind][row.dataset.index][field]=e.target.value;
  if (field === 'amountMode') {
    if (e.target.value === 'limit') expandedExpenses.add(state.expenses[row.dataset.index].id);
    drawRows('expenses');
    document.querySelector(`.expense[data-index="${row.dataset.index}"] [data-field=amountMode]`).focus();
  }
  if (e.target.tagName==='SELECT') commitEdit();
  update();save();
});
document.addEventListener('click', e=>{
  const button=e.target.closest('button');
  if(!button)return;
  if(button.closest('#savingsPlan, #personProfile, #personalExpenseDialog'))return;
  if (button.hasAttribute('data-edit-expenses')) {
    openExpenseProfile(button.dataset.editExpenses);
    return;
  }
  if (button.id==='addPerson' || button.hasAttribute('data-edit-profile')) {
    openProfile(button.id==='addPerson' ? state.people.length : Number(button.closest('.row').dataset.index));
    return;
  }
  if (button.classList.contains('amountToggle')) {
    const id = state.expenses[button.closest('.row').dataset.index].id;
    const opening = !expandedExpenses.has(id);
    if (opening) expandedExpenses.add(id);
    else expandedExpenses.delete(id);
    button.setAttribute('aria-expanded', String(opening));
    $(button.getAttribute('aria-controls')).hidden = !opening;
    return;
  }
  commitEdit();
  if(button.id==='addExpense'){
    state.expenses.push({id:crypto.randomUUID(),name:'',amount:'0',owner:'joint'});
    render();$('expenses').querySelector('.row:last-child input').focus();
  } else {
    const row=button.closest('.row');
    if(!row)return;
    const list=state[row.dataset.kind];
    if(button.dataset.mode){list[row.dataset.index].mode=button.dataset.mode;update();}
    else {list.splice(Number(row.dataset.index),1);drawSavings();render();}
  }
  commitEdit();
  save();
});
function setupSectionPin(button) {
  const panel = button.closest('details');
  const storageKey = 'household-finance.section.' + button.dataset.section;
  let pinned = !['savings','charts'].includes(button.dataset.section);
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'unpinned') pinned = false;
    if (saved === 'open' || saved === 'closed') {
      pinned = true;
      panel.open = saved === 'open';
    }
  } catch {}

  function storePreference() {
    const value = pinned ? (panel.open ? 'open' : 'closed') : 'unpinned';
    try { localStorage.setItem(storageKey, value); } catch {}
  }
  function showPin() {
    button.textContent = pinned ? 'Pinned' : 'Pin';
    button.setAttribute('aria-pressed', String(pinned));
    button.title = pinned ? 'Unpin to use the default view next time' : 'Pin to remember whether this section is open';
  }
  showPin();
  button.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    pinned = !pinned;
    showPin();
    storePreference();
  });
  panel.addEventListener('toggle', () => {
    if (pinned) storePreference();
  });
}
document.querySelectorAll('.sectionPin').forEach(setupSectionPin);
drawSavings();
render();
