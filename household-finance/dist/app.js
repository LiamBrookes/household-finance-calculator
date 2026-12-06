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
const money = n => (n < 0 ? '−' : '') + '£' + (Math.abs(n)/100).toLocaleString('en-GB',{minimumFractionDigits:n%100 ? 2 : 0});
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
function drawRows(kind) {
  const person = kind === 'people', type = person ? 'person' : 'expense';
  const labels = person ? ['Name','Income (£)','Share','Rounding'] : ['Expense','Amount mode','Amount (£)','Assigned to'];
  $(kind).innerHTML = '<div class="labels '+type+'">'+labels.map(l=>'<span>'+l+'</span>').join('')+'</div>'+state[kind].map((r,i) => {
    const other = person ? '<span class="percent"></span><div class="seg" role="group" aria-label="Rounding">'+modes.map(m=>'<button data-mode="'+m+'">'+m+'</button>').join('')+'</div>' :
      '<label><span class="mobileLabel">Assigned to</span><select aria-label="Assigned to" data-field="owner">'+options(r)+'</select></label>';
    const amount = person ? field(r,'amount',labels[1]) : expenseAmountFields(r,i);
    const details = !person && r.amountMode === 'limit'
      ? '<div id="expense-details-'+i+'" class="limitInputs"'+(expandedExpenses.has(r.id)?'':' hidden')+'>'+field(r,'limit','Limit or target (£)')+field(r,'left','Current balance or available credit (£)')+'<small class="limitError"></small></div>' : '';
    return '<div class="row '+type+'" data-kind="'+kind+'" data-index="'+i+'">'+field(r,'name',labels[0])+amount+other+'<button class="del" aria-label="Remove '+type+' '+(i+1)+'">'+trash+'</button>'+details+'</div>';
  }).join('');
}
function update() {
  const {people,expenses} = state;
  const c = calculate(people,expenses);
  $('income').textContent=people.some(p=>pennies(p.amount)===null)?'—':money(c.income);
  $('total').textContent=c.validExpenses?money(c.total):'—';
  $('shareWarning').textContent=!c.validIncome?'Enter valid incomes with a positive group total.':c.gap?'Shares total '+(100-c.gap)+'%. Adjust a rounding choice to reach 100%.':'';
  $('transferWarning').textContent=[!c.validExpenses?'Enter expense amounts in pounds, with up to two decimal places.':'',c.invalid?'Reassign each Invalid expense to calculate joint transfers.':''].filter(Boolean).join(' ');
  document.querySelectorAll('.row').forEach(row=>{
    const r=state[row.dataset.kind][row.dataset.index];
    row.querySelectorAll('input[inputmode=decimal]').forEach(input => {
      input.setCustomValidity(pennies(input.value)===null?'Use a non-negative amount with up to two decimal places.':'');
    });
    if (row.dataset.kind==='people') {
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
  let net=0;
  $('transfers').innerHTML=people.map((p,i)=>{
    const paid=c.direct.get(p.id), due=c.targets[i]-paid;
    net+=due;
    return '<tr><td>'+esc(personName(p))+'</td><td>'+(c.ready?money(c.targets[i]):'—')+'</td><td>'+(c.validExpenses?money(paid):'—')+'</td><td>'+(c.ready&&!c.invalid?money(due):'—')+'</td></tr>';
  }).join('');
  $('joint').textContent=c.ready&&!c.invalid?money(net):'—';
  updateSavings(c);
}
function render(){drawRows('people');drawRows('expenses');update();}
const revisions = [JSON.stringify(state)];
let revision = 0;

function commitEdit() {
  const snapshot = JSON.stringify(state);
  if (snapshot === revisions[revision]) return;
  revisions.splice(revision + 1);
  revisions.push(snapshot);
  if (revisions.length > 101) revisions.shift();
  revision = revisions.length - 1;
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
  restoreEdit(key === 'y' || e.shiftKey ? 1 : -1);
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
  if (field === 'owner' || field === 'amountMode') commitEdit();
  if(row.dataset.kind==='people'&&field==='name')drawRows('expenses');
  if(row.dataset.kind==='people'&&field==='name')drawSavings();
  update();save();
});
document.addEventListener('click', e=>{
  const button=e.target.closest('button');
  if(!button)return;
  if(button.closest('#savingsPlan'))return;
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
  if(button.id==='addPerson'||button.id==='addExpense'){
    const person=button.id==='addPerson', kind=person?'people':'expenses';
    state[kind].push({id:crypto.randomUUID(),name:'',amount:'0',...(person?{mode:'Round'}:{owner:'joint'})});
    if(person)drawSavings();
    render();$(kind).querySelector('.row:last-child input').focus();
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
