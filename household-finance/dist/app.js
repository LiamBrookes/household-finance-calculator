const $ = id => document.getElementById(id);
const key = 'household-finance.v1';
let state = {
  people: [{id:'alex',name:'Alex',amount:'3000',mode:'Round'}, {id:'sam',name:'Sam',amount:'2000',mode:'Round'}],
  expenses: [{id:'rent',name:'Rent',amount:'800',owner:'joint'}, {id:'food',name:'Groceries',amount:'150',owner:'alex'}, {id:'net',name:'Internet',amount:'50',owner:'sam'}]
};
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(saved?.people) && Array.isArray(saved?.expenses)) state = saved;
} catch {}
migrateSavingsAccounts(state.savings);
migratePercentagePlan(state.savings);
const expandedExpenses = new Set(state.expenses.filter(e => e.amountMode === 'limit' && expensePennies(e) === null).map(e => e.id));
let fixedPence = false;
try { fixedPence = localStorage.getItem('household-finance.amountFormat')==='fixed'; } catch {}
$('amountFormat').value = fixedPence ? 'fixed' : 'compact';
$('amountFormat').addEventListener('change', e=>{
  fixedPence = e.target.value==='fixed';
  try { localStorage.setItem('household-finance.amountFormat',e.target.value); } catch {}
  update();
});
const money = n => (n < 0 ? '−' : '') + '£' + (Math.abs(n)/100).toLocaleString('en-GB',{minimumFractionDigits:fixedPence || n%100 ? 2 : 0});
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const modes = ['Round','Floor','Ceil'];
const personName = p => p.name.trim() || 'Unnamed person';
function save() {
  try {localStorage.setItem(key, JSON.stringify(state)); $('save').textContent='Saved in this browser';}
  catch { $('save').textContent='Browser storage unavailable. Changes last for this session.'; }
}
function options(e) {
  const opts = [['joint','Joint'], ...state.people.filter(p => p.name.trim() || p.id===e.owner).map(p => [p.id,personName(p)])];
  if (!opts.some(([id]) => id === e.owner)) opts.push([e.owner,'Invalid']);
  return opts.map(([id,name]) => '<option value="'+esc(id)+'" '+(id===e.owner?'selected':'')+'>'+esc(name)+'</option>').join('');
}
function field(row,field,label) {
  const amount = field !== 'name';
  return '<label><span class="mobileLabel">'+label+'</span><input aria-label="'+label+'" data-field="'+field+'" '+(amount?'inputmode="decimal" placeholder="0.00"':'placeholder="Name"')+' value="'+esc(row[field] ?? '')+'"></label>';
}
function expenseAmountFields(expense, index) {
  const calculated = expense.amountMode === 'limit';
  const mode = '<label><span class="mobileLabel">Amount mode</span><select aria-label="Amount mode" data-field="amountMode"><option value="manual">Enter amount</option><option value="limit"'+(calculated?' selected':'')+'>Calculate the difference</option></select></label>';
  const amount = calculated ? '<span><span class="mobileLabel">Amount (£)</span><button type="button" class="amountToggle" aria-expanded="'+expandedExpenses.has(expense.id)+'" aria-controls="expense-details-'+index+'"><span class="srOnly">Calculation details for '+esc(expense.name || 'expense')+', </span><span class="amountValue"></span></button></span>' : field(expense,'amount','Amount (£)');
  return mode + amount;
}
const trash = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 9v9m4-9v9"/></svg>';
const profileDialog = $('personProfile');
const tradeFields = {basis:'tradeBasis',profit:'tradeProfit',dayRate:'tradeDayRate',days:'tradeDays',
  daysBasis:'tradeDaysBasis',daysPerMonth:'tradeDaysPerMonth',workingMonths:'tradeWorkingMonths',
  expenses:'tradeExpenses',pension:'tradePension',monthlyBudget:'tradeBudget'};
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
    incomeRounding:{rounding:$('profileRounding').value,increment:$('profileIncrement').value}
  };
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
    ? '<p><strong>Estimated annual '+(e.profit<0?'loss':'profit')+'</strong> '+money(Math.abs(e.profit))+'</p>'+
      '<p><strong>HMRC reserve</strong> '+money(e.reserve)+' per year · '+money(Math.round(e.reserve/12))+' per month</p>'+
      '<p>Annual breakdown · Income Tax '+money(e.tax)+' · Class 4 National Insurance '+money(e.ni)+
      ' · Student loan '+money(e.studentLoan)+' · Postgraduate loan '+money(e.postgraduateLoan)+'</p>'+
      '<p><strong>Personal pension per month</strong> '+money(Math.round(e.cashPension/12))+' paid · '+money(Math.round(e.pensionTotal/12))+' into pension with relief</p>'+
      '<p><strong>Estimated monthly income after reserve and pension</strong> '+money(e.net)+'</p>'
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
  const estimate = salaryEstimate(details);
  const pension = $('profilePensionRate');
  pension.disabled = !salary;
  const rate = pennies(details.pensionRate);
  const pensionError = rate===null || rate>10000 ? 'Enter a percentage from 0 to 100 with up to two decimal places.'
    : estimate?.net<0 ? 'The deductions exceed monthly pay. Enter a lower pension percentage.' : '';
  pension.setCustomValidity(salary ? pensionError : '');
  $('profileEstimate').textContent = estimate
    && !pensionError
    ? 'Estimated monthly take-home pay '+money(estimate.net)+' · Income Tax '+money(estimate.tax)+' · National Insurance '+money(estimate.ni)+
      ' · Pension '+money(estimate.pension)+' · Student loan '+money(estimate.studentLoan)+' · Postgraduate loan '+money(estimate.postgraduateLoan)
    : pensionError || 'Enter a gross annual salary to estimate take-home pay.';
  const roundingEnabled = details.incomeRounding.rounding!=='exact';
  $('profileIncrementField').hidden = !roundingEnabled;
  const budgetIncome = monthlyIncome(details);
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
  previewProfile();
}

function openProfile(index) {
  profileIndex = index;
  const person = state.people[index];
  $('profileTitle').textContent = person ? 'Edit profile' : 'Add person';
  writeProfile(person);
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
  profileRevision = next;
  writeProfile(JSON.parse(profileRevisions[profileRevision]));
  const active = document.activeElement;
  if (active.closest('#profileSalaryFields[hidden], #profileManualFields[hidden], #profileTradeFields[hidden], #profileTaxFields[hidden]')) $('profileIncomeSource').focus();
  else if (active.closest('#tradeProfitField[hidden], #tradeDayFields[hidden]')) $('tradeBasis').focus();
  else if (active.closest('#tradeAnnualDaysField[hidden], #tradeMonthlyDaysFields[hidden]')) $('tradeDaysBasis').focus();
  else if (active.closest('#profileIncrementField[hidden]')) $('profileRounding').focus();
}

$('profileForm').addEventListener('input',previewProfile);
$('profileForm').addEventListener('change',commitProfileEdit);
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

function drawRows(kind) {
  const person = kind === 'people', type = person ? 'person' : 'expense';
  const labels = person ? ['Name','Monthly income (£)','Share','Share rounding'] : ['Expense','Amount mode','Amount (£)','Assigned to'];
  $(kind).innerHTML = '<div class="labels '+type+'">'+labels.map(l=>'<span>'+l+'</span>').join('')+'</div>'+state[kind].map((r,i) => {
    const other = person ? '<span class="percent"></span><div class="seg" role="group" aria-label="Rounding">'+modes.map(m=>'<button data-mode="'+m+'">'+m+'</button>').join('')+'</div>' :
      '<label><span class="mobileLabel">Assigned to</span><select aria-label="Assigned to" data-field="owner">'+options(r)+'</select></label>';
    const name = person ? '<strong class="personName">'+esc(personName(r))+'</strong>' : field(r,'name',labels[0]);
    const amount = person ? '<span><span class="mobileLabel">Monthly income (£)</span><span class="profileIncome"></span></span>' : expenseAmountFields(r,i);
    const details = !person && r.amountMode === 'limit'
      ? '<div id="expense-details-'+i+'" class="limitInputs"'+(expandedExpenses.has(r.id)?'':' hidden')+'>'+field(r,'limit','Limit or target (£)')+field(r,'left','Current balance or available credit (£)')+'<small class="limitError"></small></div>' : '';
    const remove = '<button class="del" aria-label="Remove '+type+' '+(i+1)+'">'+trash+'</button>';
    const actions = person ? '<div class="personActions"><button type="button" data-edit-profile aria-label="Edit profile for '+esc(personName(r))+'">Edit profile</button>'+remove+'</div>' : remove;
    return '<div class="row '+type+'" data-kind="'+kind+'" data-index="'+i+'">'+name+amount+other+actions+details+'</div>';
  }).join('');
}
function update() {
  const {people,expenses} = state;
  const c = calculate(people,expenses);
  $('income').textContent=c.incomes.includes(null)?'—':money(c.income);
  $('total').textContent=c.validExpenses?money(c.total):'—';
  $('shareWarning').textContent=!c.validIncome?'Enter valid incomes with a positive group total.':c.gap?'Shares total '+(100-c.gap)+'%. Adjust a rounding choice to reach 100%.':'';
  $('transferWarning').textContent=[!c.validExpenses?'Enter expense amounts in pounds, with up to two decimal places.':'',c.invalid?'Reassign each Invalid expense to calculate joint transfers.':''].filter(Boolean).join(' ');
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
      row.querySelector('[data-field=owner]').classList.toggle('invalid',r.owner!=='joint'&&!people.some(p=>p.id===r.owner));
      if (r.amountMode === 'limit') {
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
  const contributions = updateSavings(c);
  const transfersReady = c.ready && !c.invalid;
  $('remainingNote').hidden = !transfersReady || contributions!==null;
  let net=0;
  $('transfers').innerHTML=people.map((p,i)=>{
    const paid=c.direct.get(p.id), due=c.targets[i]-paid;
    net+=due;
    const remaining = transfersReady && contributions!==null ? money(c.incomes[i]-c.targets[i]-contributions[i]) : '—';
    return '<tr><td>'+esc(personName(p))+'</td><td>'+(c.ready?money(c.targets[i]):'—')+'</td><td>'+(c.validExpenses?money(paid):'—')+'</td><td class="jointTransfer">'+(transfersReady?money(due):'—')+'</td><td>'+remaining+'</td></tr>';
  }).join('');
  $('joint').textContent=c.ready&&!c.invalid?money(net):'—';
}
function render(){drawRows('people');drawRows('expenses');update();}
const revisions = [JSON.stringify(state)];
let revision = 0;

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
  if(button.closest('#savingsPlan, #personProfile'))return;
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
  let pinned = button.dataset.section !== 'savings';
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
