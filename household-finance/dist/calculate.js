function pennies(value) {
  if (!/^\d{1,10}(\.\d{0,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

function expensePennies(expense) {
  if (expense.amountMode !== 'limit') return pennies(expense.amount);
  const limit = pennies(expense.limit);
  const left = pennies(expense.left);
  if (limit === null || left === null || left > limit) return null;
  return limit - left;
}

function calculate(people, expenses) {
  const incomes = people.map(p => pennies(p.amount));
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
  return {income,total,shares,targets,direct,invalid,ready,gap,validIncome,validExpenses};
}
