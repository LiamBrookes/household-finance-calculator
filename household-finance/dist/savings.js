function monthValue(date) {
  return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
}

function defaultProjectionEnd(now) {
  return monthValue(new Date(now.getFullYear(),now.getMonth()+11,1));
}

function defaultSavings() {
  return { mode:'target', target:'', end:defaultProjectionEnd(new Date()),
    contributions:state.people.length ? {[state.people[0].id]:{percent:'10',basis:'income'}} : {}, accounts:[] };
}

function migratePercentagePlan(plan) {
  if (!plan || plan.contributions) return;
  plan.contributions = plan.person ? {[plan.person]:{percent:plan.percent, basis:plan.basis}} : {};
  delete plan.person;
  delete plan.percent;
  delete plan.basis;
}

function contributionRow(person, plan) {
  const contribution = plan.contributions[person.id];
  const heading = '<fieldset class="savingFields contributionRow" data-contributor="'+esc(person.id)+'"><legend>'+esc(personName(person))+'</legend>';
  if (plan.mode==='flat') {
    return heading+'<label>Monthly amount ('+currencySymbol()+')<input data-rate-field="flatAmount" inputmode="decimal" placeholder="0.00" value="'+esc(contribution?.flatAmount ?? '')+'"></label></fieldset>';
  }
  const percentageFields = plan.mode==='percent' ?
    '<label>Income to save (%)<input data-rate-field="percent" inputmode="decimal" value="'+esc(contribution?.percent ?? '0')+'"></label>'+
    '<label>Calculate from<select data-rate-field="basis"><option value="income">Income</option>'+
    (isPersonalBudget() ? '' : '<option value="remaining"'+(contribution?.basis==='remaining'?' selected':'')+'>After shared expenses</option>')+
    '<option value="afterAll"'+(contribution?.basis==='afterAll'?' selected':'')+'>'+(isPersonalBudget()?'After expenses':'After shared and personal expenses')+'</option></select></label>' : '';
  const rounding = contribution?.rounding ?? 'exact';
  const modes = [['exact','Keep exact amount'],['nearest','Round to nearest'],['floor','Floor (down)'],['ceil','Ceil (up)']];
  const options = modes.map(([value,label])=>'<option value="'+value+'"'+(rounding===value?' selected':'')+'>'+label+'</option>').join('');
  const increments = ['1','10','100'].map(value=>'<option value="'+value+'"'+(contribution?.increment===value?' selected':'')+'>'+currencySymbol()+value+'</option>').join('');
  return heading+percentageFields+
    '<label>Monthly rounding<select data-rate-field="rounding">'+options+'</select></label>'+
    '<label>Increment<select data-rate-field="increment"'+(rounding==='exact'?' disabled':'')+'>'+increments+'</select></label></fieldset>';
}

function migrateSavingsAccounts(plan) {
  if (!plan || Array.isArray(plan.accounts)) return;
  plan.accounts = Object.entries(plan.balances ?? {}).filter(([,value])=>value !== '').map(([owner,value])=>({
    name:'Savings', owner, value, ownerName:plan.names?.[owner] || ''
  }));
  delete plan.balances;
  delete plan.names;
}

function accountRow(account, index, people) {
  const owners = [['joint','Joint'],...people];
  if (!owners.some(([id])=>id===account.owner)) owners.push([account.owner,(account.ownerName || 'Former member')+' (removed)']);
  const options = owners.map(([id,name])=>'<option value="'+esc(id)+'"'+(account.owner===id?' selected':'')+'>'+esc(name)+'</option>').join('');
  return '<div class="savingFields accountRow" data-account="'+index+'">'+
    '<label>Account name<input data-account-field="name" value="'+esc(account.name)+'" placeholder="e.g. Cash ISA"></label>'+
    (isPersonalBudget() ? '' : '<label>Owner<select data-account-field="owner">'+options+'</select></label>')+
    '<label>Balance ('+currencySymbol()+')<input data-account-field="value" inputmode="decimal" value="'+esc(account.value)+'" placeholder="0.00"></label>'+
    '<button type="button" class="del" data-remove-account aria-label="Remove savings account '+(index+1)+'">'+trash+'</button></div>';
}

function drawSavings() {
  const plan = state.savings ?? defaultSavings();
  const select = (key, label, choices) => '<label>'+label+'<select data-plan="'+key+'">'+
    choices.map(([id,name])=>'<option value="'+esc(id)+'"'+(plan[key]===id?' selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>';
  const input = (key,label,type) => '<label>'+label+'<input data-plan="'+key+'" '+(type==='month'?'type="month"':'inputmode="decimal"')+' value="'+esc(plan[key])+'"></label>';
  const people = state.people.map(p=>[p.id,personName(p)]);
  const needsProfile = isPersonalBudget() && !people.length;
  const accounts = plan.accounts.map((account,index)=>accountRow(account,index,people)).join('');
  const planFields = plan.mode==='target'
    ? input('target','Savings target ('+currencySymbol()+')')+input('end','Target month','month')
    : '';
  $('savingsPlan').innerHTML='<div class="heading"><h3>Already saved</h3><button type="button" id="addAccount"'+(needsProfile?' disabled':'')+'>+ Add account</button></div>'+accounts+'<div class="savedSummary"><p>Total saved <strong id="savedTotal"></strong></p><div id="savingDistribution"></div></div>'+
    '<h3>Contribution plan</h3><div class="savingFields">'+select('mode','Plan type',[['target','Reach a target'],['percent','Save a percentage'],['flat','Flat amount']])+planFields+'</div>'+
    state.people.map(person=>contributionRow(person,plan)).join('')+
    '<p class="foot">Planned this month <strong id="monthlySaving"></strong></p><p id="savingSplit"></p>';
}

function drawSavingDistribution(accounts, balances, saved) {
  const container = $('savingDistribution');
  if (!saved) {
    container.innerHTML = '';
    return;
  }
  const owners = new Map(state.people.map(p=>[p.id,{name:personName(p), amount:0}]));
  owners.set('joint',{name:'Joint', amount:0});
  accounts.forEach((account,i)=>{
    if (!owners.has(account.owner)) owners.set(account.owner,{name:(account.ownerName || 'Former member')+' (removed)', amount:0});
    owners.get(account.owner).amount += balances[i];
  });
  const segments = [], labels = [];
  Array.from(owners.values()).forEach(({name,amount},i)=>{
    if (!amount) return;
    const share = amount / saved;
    const color = 'hsl('+Math.round((154+i*137.5)%360)+' 42% 41%)';
    const percentage = share.toLocaleString('en-GB',{style:'percent',maximumFractionDigits:1});
    segments.push('<span style="width:'+share*100+'%;background:'+color+'"></span>');
    labels.push('<li><i aria-hidden="true" style="background:'+color+'"></i>'+esc(name)+' · '+money(amount)+' ('+percentage+')</li>');
  });
  container.innerHTML = '<div class="savingBar" aria-hidden="true">'+segments.join('')+'</div><ul aria-label="Savings by owner">'+labels.join('')+'</ul>';
}

function percentageContribution(contribution, income, expensesReady, shared, personal) {
  const rate = pennies(contribution.percent);
  if (rate===0) return 0;
  const afterExpenses = ['remaining','afterAll'].includes(contribution.basis);
  const personalShare = contribution.basis==='afterAll' ? personal : 0;
  if (rate===null || rate>10000 || income===null || (afterExpenses && (!expensesReady || personalShare===null))) return null;
  const base = afterExpenses ? Math.max(0,income-shared-personalShare) : income;
  return roundMoney(Math.round(base * rate / 10000),contribution);
}

function updateSavings(c,personal) {
  const plan = state.savings ?? defaultSavings();
  const balances = plan.accounts.map(account=>pennies(account.value || '0'));
  const saved = balances.includes(null) ? null : balances.reduce((sum,n)=>sum+n,0);
  $('savedTotal').textContent = saved===null ? 'Check balances' : money(saved);
  drawSavingDistribution(plan.accounts,balances,saved);
  let monthly = null, split = '', projection = '';
  let contributions = Array(state.people.length).fill(0);
  const now = new Date();
  const targetPlan = plan.mode==='target';
  const end = targetPlan ? plan.end : (plan.projectionEnds?.[plan.mode] ?? defaultProjectionEnd(now));
  const [year,month] = end.split('-').map(Number);
  const months = (year-now.getFullYear())*12 + month-now.getMonth();
  $('projectionMonthField').hidden = targetPlan;
  if (!targetPlan) {
    const picker = $('projectionMonth');
    picker.min = monthValue(now);
    if (picker.value!==end) picker.value = end;
  }
  if (plan.mode==='target') {
    const target = pennies(plan.target);
    if (target!==null && saved!==null && months>0) {
      monthly = Math.ceil(Math.max(0,target-saved)/months);
      if (c.validIncome && c.gap===0) {
        const allocation = calculate(state.people,[{amount:(monthly/100).toFixed(2),owner:'joint'}],budgetCurrency(),isPersonalBudget());
        const amounts = state.people.map((p,i)=>roundMoney(allocation.targets[i],plan.contributions[p.id]));
        contributions = amounts;
        monthly = amounts.reduce((sum,n)=>sum+n,0);
        split = state.people.map((p,i)=>personName(p)+' '+money(amounts[i])).join(' · ');
      } else {
        contributions = null;
        split = 'Check income shares to see the contribution per person.';
      }
    } else {
      if (plan.target.trim()!=='') contributions = null;
      split = 'Enter a target, valid balances and a target month from this month onward.';
    }
  } else {
    monthly = 0;
    const amounts = [];
    for (const [i,person] of state.people.entries()) {
      const contribution = plan.contributions[person.id];
      if (!contribution) continue;
      const ownExpenses = personal.unassigned ? null : personal.amounts.get(person.id);
      const amount = plan.mode==='flat' ? pennies(contribution.flatAmount || '0') : percentageContribution(contribution,c.incomes[i],c.ready,c.targets[i],ownExpenses);
      if (amount===null) {
        monthly = null;
        contributions = null;
        split = plan.mode==='flat' ? 'Enter a non-negative monthly amount with up to two decimal places for '+personName(person)+'.' : 'Check the percentage, income and expense figures for '+personName(person)+'.';
        break;
      }
      contributions[i] = amount;
      if (amount===0 && (plan.mode==='flat' || pennies(contribution.percent)===0)) continue;
      monthly += amount;
      amounts.push(personName(person)+' '+money(amount));
    }
    if (monthly!==null) split = amounts.join(' · ');
  }
  $('monthlySaving').textContent = monthly===null ? '—' : money(monthly);
  $('savingSplit').textContent = split;
  let schedule = '';
  const includeInterest = plan.includeAer === true;
  const rate = plan.aerRate ?? '3';
  const startOfMonth = plan.topUpTiming==='start';
  $('topUpTiming').value = startOfMonth ? 'start' : 'end';
  $('includeAer').checked = includeInterest;
  $('aerField').hidden = $('interestTiming').hidden = !includeInterest;
  if ($('aerRate').value!==rate) $('aerRate').value = rate;
  const validRate = /^\d+(\.\d*)?$/.test(rate) && Number.isFinite(Number(rate));
  if (includeInterest && !validRate) {
    projection = 'Enter a valid AER of 0% or more.';
  } else if (months>0 && monthly!==null && saved!==null && (!targetPlan || (c.validIncome && c.gap===0))) {
    const monthlyRate = includeInterest ? Math.expm1(Math.log1p(Number(rate)/100)/12) : 0;
    let balance = saved, totalInterest = 0;
    const formatter = new Intl.DateTimeFormat('en-GB',{month:'short',year:'numeric'});
    const rows = [];
    for (let i=0; i<months; i++) {
      const interest = Math.round((balance + (startOfMonth ? monthly : 0)) * monthlyRate);
      totalInterest += interest;
      balance += interest + monthly;
      if (!Number.isSafeInteger(balance)) break;
      const month = new Date(now.getFullYear(),now.getMonth()+i,1);
      const interestCell = includeInterest ? '<td>'+money(interest)+'</td>' : '';
      rows.push('<tr><th scope="row">'+formatter.format(month)+'</th><td>'+money(monthly*(i+1))+'</td>'+interestCell+'<td>'+money(balance)+'</td></tr>');
    }
    if (rows.length===months) {
      projection = 'Starting with '+money(saved)+' and saving '+money(monthly)+' each month, your projected balance after '+months+(months===1?' month':' months')+' is '+money(balance)+'.';
      if (includeInterest) projection += ' Total interest earned: '+money(totalInterest)+'.';
      if (targetPlan) {
        const difference = balance - pennies(plan.target);
        projection += difference===0 ? ' On target.' : ' '+money(Math.abs(difference))+(difference>0?' above target.':' below target.');
      }
      const interestHeading = includeInterest ? '<th>Interest this month</th>' : '';
      schedule = '<div class="scroll"><table aria-label="Monthly savings projection"><thead><tr><th>Month</th><th>Contributions to date</th>'+interestHeading+'<th>Projected balance</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
    } else projection = 'The projected balance is too large to calculate to the penny.';
  }
  $('savingProjection').textContent = !targetPlan && !(months>0) ? 'Choose this month or a later target month.' : projection || (saved===null ? 'Check the savings account balances.' : split || 'Complete your savings plan to see its projection.');
  $('projectionSchedule').innerHTML = schedule;
  return contributions;
}

function selectSavingsTab(tab) {
  for (const button of document.querySelectorAll('.savingTabs [role=tab]')) {
    const selected = button===tab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    $(button.getAttribute('aria-controls')).hidden = !selected;
  }
}
document.addEventListener('keydown', e=>{
  if (!e.target.closest('.savingTabs')) return;
  const keys = ['ArrowLeft','ArrowRight','Home','End'];
  if (!keys.includes(e.key)) return;
  e.preventDefault();
  const first = e.key==='Home' || (e.key!=='End' && e.target.id==='projectionTab');
  const tab = $(first?'planTab':'projectionTab');
  selectSavingsTab(tab);
  tab.focus();
});
document.addEventListener('click', e=>{
  const tab = e.target.closest('.savingTabs [role=tab]');
  if (tab) {
    selectSavingsTab(tab);
    return;
  }
  const button = e.target.closest('#addAccount, [data-remove-account]');
  if (!button) return;
  commitEdit();
  const plan = state.savings ??= defaultSavings();
  const adding = button.id==='addAccount';
  if (adding) plan.accounts.push({name:'',owner:isPersonalBudget()?state.people[0].id:'joint',value:''});
  else plan.accounts.splice(Number(button.closest('[data-account]').dataset.account),1);
  commitEdit();
  drawSavings();
  update();
  const focusTarget = adding ? '[data-account="'+(plan.accounts.length-1)+'"] input' : '#addAccount';
  $('savingsPlan').querySelector(focusTarget).focus();
  save();
});

document.addEventListener('input', e=>{
  if (e.target.id==='topUpTiming') {
    const plan = state.savings ??= defaultSavings();
    plan.topUpTiming = e.target.value;
    commitEdit();
    update();
    save();
    return;
  }
  if (e.target.id==='includeAer' || e.target.id==='aerRate') {
    const plan = state.savings ??= defaultSavings();
    if (e.target.id==='includeAer') {
      plan.includeAer = e.target.checked;
      commitEdit();
    } else plan.aerRate = e.target.value;
    update();
    save();
    return;
  }
  if (e.target.id==='projectionMonth') {
    const plan = state.savings ??= defaultSavings();
    plan.projectionEnds ??= {};
    plan.projectionEnds[plan.mode] = e.target.value;
    update();
    save();
    return;
  }
  if (!e.target.closest('#savingsPlan')) return;
  const plan = state.savings ??= defaultSavings();
  const {accountField,rateField,plan:key} = e.target.dataset;
  if (rateField) {
    const id = e.target.closest('[data-contributor]').dataset.contributor;
    const contribution = plan.contributions[id] ??= {percent:'0',basis:'income'};
    contribution[rateField] = e.target.value;
    if (rateField==='rounding') e.target.closest('fieldset').querySelector('[data-rate-field=increment]').disabled = e.target.value==='exact';
  } else if (accountField) {
    const account = plan.accounts[e.target.closest('[data-account]').dataset.account];
    account[accountField] = e.target.value;
    if (accountField==='owner') {
      const person = state.people.find(p=>p.id===account.owner);
      account.ownerName = person ? personName(person) : '';
    }
  } else if (key) {
    plan[key] = e.target.value;
  }
  if (key==='mode') {
    drawSavings();
    $('savingsPlan').querySelector('[data-plan=mode]').focus();
  }
  update();
  if (e.target.tagName==='SELECT') commitEdit();
  save();
});
document.addEventListener('focusout', e=>{
  if (e.target.matches('#savingsPlan input, #projectionMonth, #aerRate')) commitEdit();
});
