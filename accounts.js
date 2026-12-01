import {t} from './i18n.js';
export const loanTypes = ['borrowed', 'lent'];
export const tradeTypes = ['purchase', 'sale'];
export const specialTypes = [...loanTypes, ...tradeTypes, 'plot', 'harvest'];
export const householdCategories = ['Household', 'Groceries', 'School', 'Health', 'Family function', 'Village contribution', 'Home travel'];
export const loanSources = ['Family or friend', 'Bank', 'Co-operative', 'Self-help group', 'Shopkeeper', 'Other'];
export const loanPurposes = ['Crop or seasonal','Tractor or equipment','Livestock','Gold loan','Home or personal','Other'];
export const units = ['kg', 'quintal', 'tonne', 'bag', 'litre', 'piece', 'box', 'bundle'];
export const isLoan = r => loanTypes.includes(r.type);
export const isTrade = r => tradeTypes.includes(r.type);
export const isHome = r => householdCategories.includes(r.category);
export const normalized = value => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN');
export const qtyText = (milli, unit) => new Intl.NumberFormat('en-IN', {maximumFractionDigits: 3}).format(milli / 1000) + ' ' + unit;
export const displayQty = (milli, unit) => qtyText(milli, t(unit));
const positive = n => Number.isSafeInteger(n) && n > 0 && n <= 999999999999;
const zeroOrPositive = n => n === 0 || positive(n);

export function dueSide(r) {
  if (['purchase','payable','borrowed'].includes(r.type) || (r.type === 'work' && r.amount)) return 'pay';
  if (['sale','receivable','lent'].includes(r.type)) return 'receive';
  return '';
}

export function account(r) {
  const state = {
    paid: 0, interestPaid: 0, credit: 0, refund: 0, returned: 0, returnedUnits: 0,
    delivered: r.delivered || 0, principalLeft: r.amount, interestLeft: r.interest || 0
  };
  for (const payment of r.payments || []) state.paid += payment.amount;
  for (const m of r.moves || []) {
    if (m.kind === 'payment' || m.kind === 'advance') {
      state.paid += m.amount;
      state.interestPaid += m.interest || 0;
    } else if (m.kind === 'delivery') {
      state.delivered += m.units;
    } else if (m.kind === 'return') {
      state.returned += m.value;
      state.refund += m.refund;
      state.credit += m.value - m.refund;
      state.returnedUnits += m.units;
    }
  }
  state.principalLeft -= state.paid + state.credit;
  state.interestLeft -= state.interestPaid;
  state.left = dueSide(r) ? state.principalLeft + state.interestLeft : 0;
  state.net = r.amount - state.returned;
  state.netPaid = state.paid - state.refund;
  state.undelivered = (r.units || 0) - state.delivered;
  state.returnable = state.delivered - state.returnedUnits;
  return state;
}

export function lastMoveDate(r) {
  const dates = [...(r.moves || []), ...(r.payments || [])].map(m => m.date);
  // A scheduled job can have wages paid before its work date.
  return dates.reduce((max, date) => date > max ? date : max, r.type === 'work' ? '' : r.date);
}

export function movementError(r, m, validDay, now) {
  if (!m || !validDay(m.date) || m.date > now || m.date < lastMoveDate(r))
    return 'Choose a date on or after the last entry and no later than today.';
  if (!Number.isFinite(m.created)) return 'The entry time is missing.';
  const a = account(r);
  if (m.kind === 'payment' || m.kind === 'advance') {
    if (!dueSide(r) || !zeroOrPositive(m.amount) || !zeroOrPositive(m.interest ?? 0) ||
        !(m.amount + (m.interest || 0) > 0)) return 'Enter an amount above zero.';
    if (m.amount > a.principalLeft) return 'The amount is more than the balance left.';
    if ((m.interest || 0) > a.interestLeft || (m.interest && !isLoan(r)))
      return 'Interest is more than the agreed interest left.';
    if (m.kind === 'advance' && !(isTrade(r) && a.undelivered > 0))
      return 'An advance is for goods still to be delivered.';
    return '';
  }
  if (!isTrade(r)) return 'Choose a purchase or sale first.';
  if (m.kind === 'delivery') {
    return positive(m.units) && m.units <= a.undelivered ? '' : 'Enter a quantity within the amount still to deliver.';
  }
  if (m.kind === 'return') {
    if (!positive(m.units) || m.units > a.returnable) return 'Enter a quantity within the goods already delivered and kept.';
    if (!positive(m.value) || m.value > a.net) return 'The return value must be within the remaining order value.';
    if (!zeroOrPositive(m.refund) || m.refund > m.value || m.refund > a.netPaid)
      return 'The cash refund cannot exceed the cash already paid or the value returned.';
    if (m.value - m.refund > a.left) return 'The credit is larger than the amount owed. Choose “Clear the balance, refund the rest”.';
    return '';
  }
  return 'Choose a valid activity.';
}

export function validateDiary(r, validDay, now) {
  if (r.moves !== undefined && !Array.isArray(r.moves)) return false;
  if (r.interest !== undefined && (!isLoan(r) || !zeroOrPositive(r.interest))) return false;
  if (r.loanKind !== undefined && (!isLoan(r) || !loanPurposes.includes(r.loanKind))) return false;
  if (r.type === 'plot' || r.type === 'harvest') {
    if (r.amount !== 0 || !r.field.trim()) return false;
  }
  if (r.type === 'harvest' || isTrade(r)) {
    if (!positive(r.units) || !units.includes(r.unit)) return false;
  }
  if (isTrade(r) && (!zeroOrPositive(r.delivered) || r.delivered > r.units)) return false;
  if (isLoan(r) && !loanSources.includes(r.source)) return false;
  if ((isTrade(r) || isLoan(r) || (r.type === 'work' && r.amount)) && !r.person.trim()) return false;
  if (r.type !== 'work' && r.date > now && specialTypes.includes(r.type)) return false;
  if (specialTypes.includes(r.type) && r.due && r.due < r.date) return false;
  const replay = {...r, moves: []};
  for (const m of r.moves || []) {
    if (movementError(replay, m, validDay, now)) return false;
    replay.moves.push(m);
  }
  return true;
}

export function activity(r) {
  const lines = [];
  const add = (date, created, label, amount=0, flow='', quantity='') =>
    lines.push({id:r.id, date, created, label, amount, flow, quantity, title:r.title, person:r.person, field:r.field});
  const cashSide = dueSide(r) === 'pay' ? 'expense' : 'income';
  const reverse = cashSide === 'income' ? 'expense' : 'income';
  if (isLoan(r)) {
    add(r.date, r.created, r.type === 'borrowed' ? 'I borrowed' : 'I lent', r.amount, reverse);
  } else if (isTrade(r)) {
    add(r.date, r.created, r.type === 'purchase' ? 'Purchase agreed' : 'Sale agreed', r.amount, '', displayQty(r.units,r.unit));
    if (r.delivered) add(r.date, r.created, r.type === 'purchase' ? 'Goods received' : 'Goods delivered', 0, '', displayQty(r.delivered,r.unit));
  } else if (r.type === 'income' || r.type === 'expense') {
    add(r.date,r.created,r.category,r.amount,r.type,r.quantity);
  } else if (r.type !== 'plot') {
    const label = {work:r.done?'Work completed':'Work planned', harvest:'Harvest recorded', payable:'Bill to pay', receivable:'Bill to collect'}[r.type];
    add(r.date,r.created,label,r.amount,'',r.quantity);
  }
  for (const m of r.payments || []) add(m.date,m.created,cashSide === 'expense'?'I paid':'I received',m.amount,cashSide);
  for (const m of r.moves || []) {
    if (m.kind === 'payment' || m.kind === 'advance') {
      let label = cashSide === 'expense' ? 'I paid' : 'I received';
      if (isLoan(r)) label = r.type === 'borrowed' ? 'I paid back principal' : 'Principal paid back to me';
      if (r.type === 'work') label = 'Wages paid';
      if (m.kind === 'advance') label = cashSide === 'expense' ? 'Advance paid' : 'Advance received';
      if (m.amount) add(m.date,m.created,label,m.amount,cashSide);
      if (m.interest) add(m.date,m.created,cashSide === 'expense'?'Interest paid':'Interest received',m.interest,cashSide);
    } else if (m.kind === 'delivery') {
      add(m.date,m.created,r.type==='purchase'?'Goods received':'Goods delivered',0,'',displayQty(m.units,r.unit));
    } else if (m.kind === 'return') {
      add(m.date,m.created,'Goods returned',m.value,'',displayQty(m.units,r.unit));
      if (m.value > m.refund) add(m.date,m.created,'Taken off the balance',m.value-m.refund);
      if (m.refund) add(m.date,m.created,r.type==='purchase'?'Refund received':'Refund paid',m.refund,reverse);
    }
  }
  return lines;
}

export function farmSummary(records) {
  const totals = {costs:0, sales:0, received:0, pay:0, receive:0, harvest:new Map()};
  for (const r of records) {
    if (isHome(r)) continue;
    const a = account(r);
    if (['expense','purchase','payable','work'].includes(r.type)) totals.costs += a.net;
    if (['income','sale','receivable'].includes(r.type)) {
      totals.sales += a.net;
      totals.received += r.type === 'income' ? r.amount : a.netPaid;
    }
    if (isLoan(r) && r.type === 'borrowed') totals.costs += a.interestPaid;
    if (dueSide(r) === 'pay') totals.pay += a.left;
    if (dueSide(r) === 'receive') totals.receive += a.left;
    if (r.type === 'harvest') totals.harvest.set(r.unit,(totals.harvest.get(r.unit)||0)+r.units);
  }
  return totals;
}
