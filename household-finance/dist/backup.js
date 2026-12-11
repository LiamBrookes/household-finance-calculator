const backupFormat = 'household-finance-calculator';
let restoreCandidate = null;

function parseBackup(text) {
  const file = JSON.parse(text);
  const household = file?.household;
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const strings = (row, fields) => record(row) && fields.every(field=>typeof row[field]==='string');
  const id = value => typeof value==='string' && value.length>0 && !(value in Object.prototype);
  const month = value => value==='' || (typeof value==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
  const requireValid = condition => { if (!condition) throw new Error('Invalid household backup'); };
  requireValid(file?.format===backupFormat && file.version===1 && record(household));
  requireValid((file.budget ?? 'household')===budgetMode);
  requireValid(household.currency===undefined || [...$('budgetCurrency').options].some(option=>option.value===household.currency));
  for (const rows of [household.people,household.expenses]) {
    requireValid(Array.isArray(rows) && rows.every(row=>strings(row,['id','name','amount']) && id(row.id)));
    requireValid(new Set(rows.map(row=>row.id)).size===rows.length);
  }
  if (isPersonalBudget()) requireValid(household.people.length<=1 && household.expenses.length===0);
  requireValid(household.people.every(p=>p.id!=='joint' && modes.includes(p.mode) &&
    [undefined,'manual','salary','soleTrader'].includes(p.incomeSource) &&
    [undefined,'restOfUk','scotland'].includes(p.taxRegion) &&
    (p.annualSalary===undefined || typeof p.annualSalary==='string') &&
    (p.pensionRate===undefined || typeof p.pensionRate==='string') &&
    [undefined,'none','1','2','4','5'].includes(p.studentLoanPlan) &&
    (p.postgraduateLoan===undefined || typeof p.postgraduateLoan==='boolean') &&
    (p.payeTransition===undefined || (
      strings(p.payeTransition,['basis','profit','rate','days','expenses','pension']) &&
      ['profit','dayRate'].includes(p.payeTransition.basis) && typeof p.payeTransition.enabled==='boolean' &&
      Array.isArray(p.payeTransition.jobs) &&
      p.payeTransition.jobs.every(job=>strings(job,['date','pay','tax','student','postgraduate'])))) &&
    (p.trade===undefined || (strings(p.trade,['basis','profit','dayRate','days','expenses','pension','monthlyBudget']) &&
      ['profit','dayRate'].includes(p.trade.basis) &&
      [undefined,'annual','monthly'].includes(p.trade.daysBasis) &&
      [p.trade.daysPerMonth,p.trade.workingMonths].every(value=>value===undefined || typeof value==='string'))) &&
    [p.incomeRounding,p.personalExpenseRounding].every(setting=>setting===undefined || (record(setting) &&
      ['exact','nearest','floor','ceil'].includes(setting.rounding) &&
      ['1','10','100'].includes(setting.increment)))));
  requireValid(household.expenses.every(e=>id(e.owner) && [e.limit,e.left].every(v=>v===undefined || typeof v==='string')));
  household.personalExpenses ??= [];
  requireValid(Array.isArray(household.personalExpenses) && household.personalExpenses.every(e=>
    strings(e,['id','name','amount','owner']) && id(e.id) && (e.owner==='' || id(e.owner)) &&
    (e.account===undefined || typeof e.account==='string') &&
    (e.paymentDay===undefined || (typeof e.paymentDay==='string' && (e.paymentDay==='' ||
      (Number.isInteger(Number(e.paymentDay)) && Number(e.paymentDay)>=1 && Number(e.paymentDay)<=31))))));
  requireValid(new Set(household.personalExpenses.map(e=>e.id)).size===household.personalExpenses.length);
  const plan = household.savings;
  if (plan!==undefined) {
    requireValid(record(plan) && ['flat','target','percent'].includes(plan.mode) && month(plan.end) && typeof plan.target==='string');
    requireValid(Array.isArray(plan.accounts) && plan.accounts.every(a=>strings(a,['name','owner','value']) && id(a.owner)));
    requireValid(record(plan.contributions) && Object.entries(plan.contributions).every(([owner,c])=>
      id(owner) && record(c) && Object.values(c).every(v=>typeof v==='string') &&
      (c.increment===undefined || ['1','10','100'].includes(c.increment))));
    requireValid(plan.projectionEnds===undefined || (record(plan.projectionEnds) && Object.values(plan.projectionEnds).every(month)));
    requireValid(plan.aerRate===undefined || typeof plan.aerRate==='string');
    requireValid(plan.accounts.every(a=>a.ownerName===undefined || typeof a.ownerName==='string'));
  }
  return household;
}

$('exportBackup').addEventListener('click', () => {
  const backup = JSON.stringify({format:backupFormat,version:1,budget:budgetMode,household:state},null,2);
  const url = URL.createObjectURL(new Blob([backup],{type:'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = budgetMode+'-finance-'+new Date().toISOString().slice(0,10)+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
});

function clearRestore(message) {
  restoreCandidate = null;
  $('restoreActions').hidden = true;
  $('backupPreview').textContent = message;
}

$('backupFile').addEventListener('change', async e=>{
  const picker = e.currentTarget;
  const file = picker.files[0];
  clearRestore('');
  if (!file) return;
  try {
    const candidate = parseBackup(await file.text());
    if (picker.files[0]!==file) return;
    const names = candidate.people.map(personName).join(', ');
    $('backupPreview').textContent = file.name+' contains '+candidate.people.length+' people'+(names?' ('+names+')':'')+
      ', '+candidate.expenses.length+' shared expenses, '+candidate.personalExpenses.length+' personal expenses and '+(candidate.savings?.accounts.length ?? 0)+' savings accounts. Budget currency is '+(candidate.currency ?? 'GBP')+'. Restoring replaces the current '+budgetMode+' budget.';
    restoreCandidate = candidate;
    $('restoreActions').hidden = false;
  } catch {
    if (picker.files[0]===file) clearRestore('Choose a valid backup for the '+budgetMode+' budget.');
  }
});

$('cancelRestore').addEventListener('click', () => {
  $('backupFile').value = '';
  clearRestore('');
});
$('restoreBackup').addEventListener('click', () => {
  if (!restoreCandidate) return;
  try { localStorage.setItem(budgetKeys[budgetMode],JSON.stringify(restoreCandidate)); }
  catch { $('backupPreview').textContent = 'Browser storage could not save this backup. Your current budget is still active.'; return; }
  commitEdit();
  state = restoreCandidate;
  expandedExpenses.clear();
  state.expenses.filter(e=>e.amountMode==='limit' && expensePennies(e)===null).forEach(e=>expandedExpenses.add(e.id));
  commitEdit();
  drawSavings();
  render();
  $('backupFile').value = '';
  clearRestore('Budget restored. Use Ctrl+Z to undo.');
});
