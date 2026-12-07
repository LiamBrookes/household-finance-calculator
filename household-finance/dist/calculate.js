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

function loanDeduction(monthlyPay, annualThreshold, rate) {
  const excess = Math.max(0,monthlyPay-Math.floor(annualThreshold*100/12));
  return Math.floor(excess*rate/10000)*100;
}

function salaryEstimate(person) {
  const salary = pennies(person.annualSalary);
  const pensionRate = pennies(person.pensionRate ?? '0');
  if (salary===null || pensionRate===null || pensionRate>10000) return null;
  const pensionAnnual = Math.round(salary*pensionRate/10000);
  const payBeforeTax = salary-pensionAnnual;
  const allowance = Math.max(0,1257000 - Math.floor(Math.max(0,payBeforeTax-10000000)/200)*100);
  const taxable = Math.max(0,payBeforeTax-allowance);
  const bands = person.taxRegion==='scotland' ? salaryTaxBands.scotland : salaryTaxBands.restOfUk;
  let annualTax = 0, lower = 0;
  for (const [upper,rate] of bands) {
    annualTax += Math.max(0,Math.min(taxable,upper*100)-lower)*rate/100;
    lower = upper*100;
  }
  const gross = Math.round(salary/12);
  const tax = Math.round(annualTax/12);
  const ni = Math.round((Math.max(0,Math.min(gross,418900)-104800)*8 + Math.max(0,gross-418900)*2)/100);
  const pension = Math.round(pensionAnnual/12);
  const threshold = studentLoanThresholds[person.studentLoanPlan];
  const studentLoan = threshold ? loanDeduction(gross,threshold,9) : 0;
  const postgraduateLoan = person.postgraduateLoan ? loanDeduction(gross,21000,6) : 0;
  return {tax, ni, pension, studentLoan, postgraduateLoan, net:gross-tax-ni-pension-studentLoan-postgraduateLoan};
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

function monthlyIncome(person) {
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

function calculate(people, expenses) {
  const incomes = people.map(monthlyIncome);
  const amounts = expenses.map(expensePennies);
  const sum = list => list.reduce((a,b) => a+b, 0);
  const income = sum(incomes), total = sum(amounts);
  const validIncome = income > 0 && !incomes.includes(null);
  const validExpenses = !amounts.includes(null);
  const shares = people.map((p,i) => validIncome ? Math[p.mode.toLowerCase()](100 * incomes[i] / income) : 0);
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
