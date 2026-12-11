function pennies(value) {
  if (!/^\d{1,10}(\.\d{0,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

// 2026–27 taxable pay bands and monthly Category A National Insurance.
// https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027
const salaryTaxBands = {
  restOfUk: [[37700,20],[125140,40],[Infinity,45]],
  scotland: [[3967,19],[16956,20],[31092,21],[62430,42],[125140,45],[Infinity,48]]
};

// HMRC 2026–27 annual repayment thresholds in pounds.
const studentLoanThresholds = {'1':26900,'2':29385,'4':33795,'5':25000};

function loanDeduction(pay, annualThreshold, rate, periods=12) {
  const excess = Math.max(0,pay-Math.floor(annualThreshold*100/periods));
  return Math.floor(excess*rate/10000)*100;
}

function incomeTax(pay, taxRegion, grossPension=0) {
  const adjustedIncome = pay-grossPension;
  const allowance = Math.max(0,1257000 - Math.floor(Math.max(0,adjustedIncome-10000000)/200)*100);
  const taxable = Math.max(0,pay-allowance);
  const bands = taxRegion==='scotland' ? salaryTaxBands.scotland : salaryTaxBands.restOfUk;
  let tax = 0, lower = 0;
  for (const [upper,rate] of bands) {
    const limit = upper*100 + (rate>=20 ? grossPension : 0);
    tax += Math.max(0,Math.min(taxable,limit)-lower)*rate/100;
    lower = limit;
  }
  return tax;
}

function salaryEstimate(person) {
  const salary = pennies(person.annualSalary);
  const pensionRate = pennies(person.pensionRate ?? '0');
  if (salary===null || pensionRate===null || pensionRate>10000) return null;
  const pensionAnnual = Math.round(salary*pensionRate/10000);
  const gross = Math.round(salary/12);
  const tax = Math.round(incomeTax(salary-pensionAnnual,person.taxRegion)/12);
  const ni = Math.round((Math.max(0,Math.min(gross,418900)-104800)*8 + Math.max(0,gross-418900)*2)/100);
  const pension = Math.round(pensionAnnual/12);
  const threshold = studentLoanThresholds[person.studentLoanPlan];
  const studentLoan = threshold ? loanDeduction(gross,threshold,9) : 0;
  const postgraduateLoan = person.postgraduateLoan ? loanDeduction(gross,21000,6) : 0;
  return {gross, tax, ni, pension, studentLoan, postgraduateLoan, net:gross-tax-ni-pension-studentLoan-postgraduateLoan};
}

function billableDays(value, maximum=366) {
  const days = typeof value==='string' && /^\d{1,3}$/.test(value) ? Number(value) : null;
  return days!==null && days<=maximum ? days : null;
}

function expectedBillableDays(trade) {
  if (trade.daysBasis!=='monthly') return billableDays(trade.days);
  const days = billableDays(trade.daysPerMonth,31);
  const months = billableDays(trade.workingMonths,12);
  if (days===null || months===null || days*months>366) return null;
  return days*months;
}

function signedPennies(value) {
  const magnitude = pennies(value.replace(/^-/,''));
  return magnitude===null ? null : value.startsWith('-') ? -magnitude : magnitude;
}

function class4Estimate(profit) {
  return Math.round((Math.max(0,Math.min(profit,5027000)-1257000)*6 + Math.max(0,profit-5027000)*2)/100);
}

function pensionEligibleGross(cashPension,earnings) {
  return Math.min(Math.round(cashPension*1.25),Math.max(earnings,360000));
}

function soleTraderEstimate(person) {
  const trade = person.trade;
  if (!trade) return null;
  let profit;
  if (trade.basis==='dayRate') {
    const rate = pennies(trade.dayRate), days = expectedBillableDays(trade), expenses = pennies(trade.expenses || '0');
    if (rate===null || days===null || expenses===null) return null;
    profit = rate*days-expenses;
  } else {
    profit = signedPennies(trade.profit ?? '');
    if (profit===null) return null;
  }
  const monthlyPension = pennies(trade.pension || '0');
  if (monthlyPension===null) return null;
  const cashPension = monthlyPension*12;
  // Relief at source is limited by relevant earnings, with the usual £3,600 gross minimum.
  const relievedPension = pensionEligibleGross(cashPension,profit);
  const pensionTotal = cashPension + Math.round(relievedPension/5);
  const tax = Math.round(incomeTax(profit,person.taxRegion,relievedPension));
  const ni = class4Estimate(profit);
  const threshold = studentLoanThresholds[person.studentLoanPlan];
  const repaymentIncome = profit-relievedPension;
  const studentLoan = threshold ? loanDeduction(repaymentIncome,threshold,9,1) : 0;
  const postgraduateLoan = person.postgraduateLoan ? loanDeduction(repaymentIncome,21000,6,1) : 0;
  const reserve = tax+ni+studentLoan+postgraduateLoan;
  const net = Math.max(0,Math.round((profit-reserve-cashPension)/12));
  return {profit,tax,ni,studentLoan,postgraduateLoan,reserve,cashPension,pensionTotal,net};
}

function transitionEstimate(person) {
  const transition = person.payeTransition;
  if (!transition?.enabled || !transition.jobs.length) return null;
  let pay = 0, payeTax = 0, paidStudent = 0, paidPostgraduate = 0;
  for (const job of transition.jobs) {
    const income = pennies(job.pay), tax = signedPennies(job.tax);
    const student = pennies(job.student || '0'), postgraduate = pennies(job.postgraduate || '0');
    if ([income,tax,student,postgraduate].includes(null)) return null;
    pay += income;
    payeTax += tax;
    paidStudent += student;
    paidPostgraduate += postgraduate;
  }
  let profit = signedPennies(transition.profit);
  if (transition.basis==='dayRate') {
    const rate = pennies(transition.rate), days = billableDays(transition.days,365), expenses = pennies(transition.expenses || '0');
    if ([rate,days,expenses].includes(null)) return null;
    profit = rate*days-expenses;
  }
  const pension = pennies(transition.pension || '0');
  if (profit===null || pension===null) return null;
  // Trade loss relief requires a separate claim, so a loss contributes zero here.
  const combined = pay+Math.max(0,profit);
  const grossPension = pensionEligibleGross(pension,combined);
  const tax = Math.round(incomeTax(combined,person.taxRegion,grossPension));
  const ni = class4Estimate(profit);
  const repaymentIncome = combined-grossPension;
  const threshold = studentLoanThresholds[person.studentLoanPlan];
  const student = threshold ? Math.max(0,loanDeduction(repaymentIncome,threshold,9,1)-paidStudent) : 0;
  const postgraduate = person.postgraduateLoan ? Math.max(0,loanDeduction(repaymentIncome,21000,6,1)-paidPostgraduate) : 0;
  return {profit,combined,tax,payeTax,ni,student,postgraduate,balance:tax-payeTax+ni+student+postgraduate};
}

function roundMoney(amount, options) {
  const step = Number(options?.increment ?? 1) * 100;
  switch (options?.rounding) {
    case 'floor': return Math.floor(amount / step) * step;
    case 'ceil': return Math.ceil(amount / step) * step;
    case 'nearest': return Math.round(amount / step) * step;
    default: return amount;
  }
}

function monthlyIncome(person, currency='GBP') {
  if (currency!=='GBP' && ['salary','soleTrader'].includes(person.incomeSource)) return null;
  if (person.incomeSource==='soleTrader') {
    const estimate = soleTraderEstimate(person);
    if (!estimate) return null;
    const amount = person.trade.monthlyBudget ? pennies(person.trade.monthlyBudget) : estimate.net;
    return amount===null ? null : roundMoney(amount,person.incomeRounding);
  }
  const amount = person.incomeSource==='salary' ? salaryEstimate(person)?.net : pennies(person.amount);
  return amount==null || amount<0 ? null : roundMoney(amount,person.incomeRounding);
}

function expensePennies(expense) {
  if (expense.amountMode !== 'limit') return pennies(expense.amount);
  const limit = pennies(expense.limit);
  const left = pennies(expense.left);
  if (limit === null || left === null || left > limit) return null;
  return limit - left;
}

function personalExpenseTotals(people, expenses) {
  const amounts = new Map(people.map(person=>[person.id,0]));
  let unassigned = false, invalidAmount = false;
  for (const expense of expenses) {
    const amount = pennies(expense.amount);
    if (amount===null) invalidAmount = true;
    if (!amounts.has(expense.owner)) {
      unassigned = true;
      continue;
    }
    const total = amounts.get(expense.owner);
    amounts.set(expense.owner,amount===null || total===null ? null : total+amount);
  }
  for (const person of people) {
    const exact = amounts.get(person.id);
    if (exact!==null) amounts.set(person.id,roundMoney(exact,person.personalExpenseRounding));
  }
  return {amounts,unassigned,invalidAmount};
}

function calculate(people, expenses, currency='GBP', personal=false) {
  const incomes = people.map(person=>monthlyIncome(person,currency));
  const amounts = expenses.map(expensePennies);
  const sum = list => list.reduce((a,b) => a+b, 0);
  const income = sum(incomes), total = sum(amounts);
  const validIncome = (income > 0 || (personal && people.length===1)) && !incomes.includes(null);
  const validExpenses = !amounts.includes(null);
  const shares = people.map((p,i) => validIncome ? (personal ? 100 : Math[p.mode.toLowerCase()](100 * incomes[i] / income)) : 0);
  let gap = 100 - sum(shares);
  const direction = Math.sign(gap);
  if (validIncome && gap) {
    const candidates = people.map((p,i) => ({
      i, flexible: p.mode === 'Round',
      distance: direction * (100 * incomes[i] - shares[i] * income)
    })).filter(c => c.flexible && c.distance > 0)
      .sort((a,b) => b.distance - a.distance || a.i-b.i);
    for (const {i} of candidates.slice(0, Math.abs(gap))) {
      shares[i] += direction;
      gap -= direction;
    }
  }
  const direct = new Map(people.map(p => [p.id, 0]));
  let invalid = false;
  expenses.forEach((e,i) => {
    if (e.owner === 'joint') return;
    if (direct.has(e.owner)) direct.set(e.owner, direct.get(e.owner) + amounts[i]);
    else invalid = true;
  });
  const ready = validIncome && validExpenses && gap === 0;
  const targets = shares.map(share => Math.floor(total * share / 100));
  if (ready) {
    // Distribute remaining pennies by fractional share, then by list order.
    shares.map((share,i) => ({i, remainder: total * share % 100}))
      .sort((a,b) => b.remainder-a.remainder || a.i-b.i)
      .slice(0, total-sum(targets)).forEach(({i}) => targets[i]++);
  }
  return {income,incomes,total,shares,targets,direct,invalid,ready,gap,validIncome,validExpenses};
}
