const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function toLocalISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

export function addDays(iso, delta) {
  const { y, m, d } = parseISO(iso);
  return toLocalISO(new Date(y, m - 1, d + delta));
}

export function diffDays(startISO, endISO) {
  const a = parseISO(startISO);
  const b = parseISO(endISO);
  const utcA = Date.UTC(a.y, a.m - 1, a.d);
  const utcB = Date.UTC(b.y, b.m - 1, b.d);
  return Math.round((utcB - utcA) / 86400000);
}

export function formatShortDate(iso) {
  const { m, d } = parseISO(iso);
  return `${d} ${MONTHS[m - 1]}`;
}

export function dayLetter(iso) {
  const { y, m, d } = parseISO(iso);
  return WEEKDAY_LETTERS[new Date(y, m - 1, d).getDay()];
}

export function formatTimeNow() {
  return new Date().toLocaleTimeString('en-MY', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function fmtRM(val, decimals = 2) {
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  return (n < 0 ? '-RM ' : 'RM ') + abs.toLocaleString('en-MY', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtShort(val) {
  const n = Number(val) || 0;
  const rounded = Math.round(n * 100) / 100;
  if (Number.isInteger(rounded)) {
    return (rounded < 0 ? '-RM ' : 'RM ') + Math.abs(rounded).toLocaleString('en-MY');
  }
  return fmtRM(rounded, 2);
}

export function splitAmount(val) {
  const safe = Math.max(0, Number(val) || 0);
  const [whole, dec] = safe.toFixed(2).split('.');
  return {
    whole: Number(whole).toLocaleString('en-MY'),
    dec,
  };
}

/**
 * Smart Auto-Split suggestion from Bank Balance + Runway Days.
 * Deducts Commitments & Buckets first, allocates a clean whole-ringgit daily TnG rate,
 * rounds ASB neatly to RM 50, and puts the exact odd remainder into Emergency Buffer.
 */
export function suggestAutoSavings({
  bankBalance,
  startDate,
  paydayDate,
  commitments,
  buckets,
}) {
  const balance = Math.max(0, Number(bankBalance) || 0);
  const totalDays = Math.max(1, diffDays(startDate, paydayDate));
  const billsTotal = commitments.reduce((s, b) => s + Math.max(0, Number(b.amount) || 0), 0);
  const bucketsTotal = buckets.reduce((s, b) => s + Math.max(0, Number(b.budget) || 0), 0);
  const freePool = Math.max(0, +(balance - billsTotal - bucketsTotal).toFixed(2));

  if (freePool <= 0) {
    return { asb: 0, emergency: 0 };
  }

  const rawDaily = (freePool * 0.56) / totalDays;
  const cleanDaily = Math.floor(rawDaily);
  if (cleanDaily < 1) {
    return { asb: 0, emergency: 0 };
  }

  const dailyTotal = Math.min(freePool, cleanDaily * totalDays);
  const savingsTotal = Math.max(0, +(freePool - dailyTotal).toFixed(2));
  const asb = savingsTotal >= 50 ? Math.floor((savingsTotal * 0.88) / 50) * 50 : 0;
  const emergency = Math.max(0, +(savingsTotal - asb).toFixed(2));

  return { asb, emergency };
}

/**
 * Savings-First Payday Planner
 * Locks Commitments + Savings (ASB & Emergency) + Sinking Buckets first,
 * then divides the remainder cleanly across the runway days.
 */
export function calculateSavingsFirstPlan({
  bankBalance,
  startDate,
  paydayDate,
  commitments,
  buckets,
  asbAmount,
  emergencyAmount,
}) {
  const balance = Math.max(0, Number(bankBalance) || 0);
  const asb = Math.max(0, Number(asbAmount) || 0);
  const emergency = Math.max(0, Number(emergencyAmount) || 0);
  const totalDays = Math.max(1, diffDays(startDate, paydayDate));

  const billsTotal = commitments.reduce((s, b) => s + Math.max(0, Number(b.amount) || 0), 0);
  const bucketsTotal = buckets.reduce((s, b) => s + Math.max(0, Number(b.budget) || 0), 0);
  const savingsTotal = asb + emergency;

  const dailyTotal = +(balance - billsTotal - savingsTotal - bucketsTotal).toFixed(2);
  const shortfall = dailyTotal <= 0;

  const baselineDaily = shortfall ? 0 : +(dailyTotal / totalDays).toFixed(2);
  const weeks = shortfall ? [] : buildCycleWeeks(startDate, totalDays, dailyTotal, baselineDaily);
  const weeklyAmount = weeks.length > 0 ? weeks[0].scheduledAmount : 0;

  return {
    balance,
    startDate,
    paydayDate,
    totalDays,
    billsTotal,
    bucketsTotal,
    asb,
    emergency,
    savingsTotal,
    dailyTotal: Math.max(0, dailyTotal),
    baselineDaily,
    weeklyAmount,
    weeks,
    shortfall,
    neededMinimum: billsTotal + savingsTotal + bucketsTotal,
  };
}

export function buildCycleWeeks(startDate, totalDays, dailyTotal, baselineDaily) {
  const weeks = [];
  const fullWeeks = Math.floor(totalDays / 7);
  const partialDays = totalDays % 7;

  if (fullWeeks === 0) {
    weeks.push({
      index: 0,
      label: `Week 1 (${totalDays}d)`,
      startDate,
      endDate: addDays(startDate, totalDays - 1),
      days: totalDays,
      scheduledAmount: +dailyTotal.toFixed(2),
      carriedOver: 0,
      budget: +dailyTotal.toFixed(2),
      funded: true,
    });
    return weeks;
  }

  const stdWeekly = Math.floor(baselineDaily * 7);
  let allocated = 0;

  for (let i = 0; i < fullWeeks; i++) {
    const wStart = addDays(startDate, i * 7);
    const wEnd = addDays(wStart, 6);
    const isLastOverall = partialDays === 0 && i === fullWeeks - 1;
    const amt = isLastOverall ? +(dailyTotal - allocated).toFixed(2) : stdWeekly;
    allocated += amt;

    weeks.push({
      index: i,
      label: `Week ${i + 1}`,
      startDate: wStart,
      endDate: wEnd,
      days: 7,
      scheduledAmount: Math.max(0, amt),
      carriedOver: 0,
      budget: Math.max(0, amt),
      funded: i === 0,
    });
  }

  if (partialDays > 0) {
    const wStart = addDays(startDate, fullWeeks * 7);
    const wEnd = addDays(startDate, totalDays - 1);
    const rem = Math.max(0, +(dailyTotal - allocated).toFixed(2));
    weeks.push({
      index: fullWeeks,
      label: `Final (${partialDays}d)`,
      startDate: wStart,
      endDate: wEnd,
      days: partialDays,
      scheduledAmount: rem,
      carriedOver: 0,
      budget: rem,
      funded: false,
    });
  }

  return weeks;
}

/**
 * Computes all live dashboard metrics for Today, Vault, and Cycle tabs.
 */
export function computeMetrics(state, today = toLocalISO()) {
  const { cycle, commitments, locks, buckets, transactions } = state;
  if (!cycle || !cycle.weeks || cycle.weeks.length === 0) {
    return null;
  }

  const activeIdx = Math.min(cycle.activeWeekIndex || 0, cycle.weeks.length - 1);
  const activeWeek = cycle.weeks[activeIdx];
  const nextWeek = cycle.weeks[activeIdx + 1] || null;

  // Cycle progress
  const elapsed = diffDays(cycle.startDate, today) + 1;
  const currentDay = Math.max(1, Math.min(cycle.totalDays, elapsed));
  const daysToPayday = Math.max(0, diffDays(today, cycle.paydayDate));
  const cycleEnded = today >= cycle.paydayDate;

  // Map wallet transactions belonging to activeWeek
  const weekTx = transactions.filter(
    (t) => t.target === 'wallet' && (t.weekIndex === activeIdx || (t.weekIndex == null && t.date >= activeWeek.startDate && t.date <= activeWeek.endDate))
  );

  // Build day-by-day array for the active week
  const weekDays = [];
  let spentEarlier = 0;
  let spentToday = 0;
  let totalSpentInWeek = 0;

  for (let i = 0; i < activeWeek.days; i++) {
    const dISO = addDays(activeWeek.startDate, i);
    const spent = weekTx
      .filter((t) => t.date === dISO)
      .reduce((s, t) => s + t.amount, 0);
    totalSpentInWeek += spent;
    if (dISO < today) spentEarlier += spent;
    if (dISO === today) spentToday += spent;

    weekDays.push({
      iso: dISO,
      letter: dayLetter(dISO),
      spent: +spent.toFixed(2),
      isPast: dISO < today,
      isToday: dISO === today,
      isFuture: dISO > today,
    });
  }

  // Include any wallet transactions in this weekIndex logged outside the nominal range (e.g., if user delayed top-up)
  const accounted = weekDays.reduce((s, d) => s + d.spent, 0);
  const extraSpend = +(weekTx.reduce((s, t) => s + t.amount, 0) - accounted).toFixed(2);
  if (Math.abs(extraSpend) > 0.001) {
    totalSpentInWeek += extraSpend;
    spentToday += extraSpend;
  }

  const weeklyAllowance = activeWeek.budget;
  const weeklyRemaining = +(weeklyAllowance - totalSpentInWeek).toFixed(2);

  // Days left in active week (including today)
  let daysLeftInclToday = diffDays(today, activeWeek.endDate) + 1;
  if (today < activeWeek.startDate) daysLeftInclToday = activeWeek.days;
  daysLeftInclToday = Math.max(1, Math.min(activeWeek.days, daysLeftInclToday));

  const remainingBeforeToday = weeklyRemaining + spentToday;
  const startingTodayAllowance = Math.max(0, +(remainingBeforeToday / daysLeftInclToday).toFixed(2));
  const safeToday = +(startingTodayAllowance - spentToday).toFixed(2);
  const rolloverDelta = +(startingTodayAllowance - cycle.baselineDaily).toFixed(2);

  const futureDailyEstimate =
    daysLeftInclToday > 1
      ? Math.max(0, +(weeklyRemaining / (daysLeftInclToday - 1)).toFixed(2))
      : Math.max(0, weeklyRemaining);

  const topUpDue = Boolean(nextWeek && today > activeWeek.endDate);

  // Vault calculations (Conservation of cash: real CIMB balance never increases when adding a bill)
  const unpaidBills = commitments
    .filter((b) => !b.paid)
    .reduce((s, b) => s + b.amount, 0);

  const paidBills = commitments
    .filter((b) => b.paid)
    .reduce((s, b) => s + b.amount, 0);

  const asbInBank = locks.asbTransferred ? 0 : locks.asbAmount;
  const asbOut = locks.asbTransferred ? locks.asbAmount : 0;

  const fundedTopUps = cycle.weeks
    .filter((w) => w.funded)
    .reduce((s, w) => s + w.scheduledAmount, 0);

  const reservedTopUps = cycle.weeks
    .filter((w) => !w.funded)
    .reduce((s, w) => s + w.scheduledAmount, 0);

  const bucketStats = buckets.map((b) => {
    const spent = transactions
      .filter((t) => t.target === 'vault' && t.category === b.id)
      .reduce((s, t) => s + t.amount, 0);
    const remaining = Math.max(0, +(b.budget - spent).toFixed(2));
    return {
      ...b,
      spent: +spent.toFixed(2),
      remaining,
    };
  });

  const vaultSpent = +transactions
    .filter((t) => t.target === 'vault')
    .reduce((s, t) => s + t.amount, 0)
    .toFixed(2);

  const bucketsRemaining = +bucketStats.reduce((s, b) => s + b.remaining, 0).toFixed(2);

  // Real CIMB cash = Starting Bank Balance + adjustments - real outflows
  const hasStarting = typeof cycle.startingBalance === 'number' && !Number.isNaN(cycle.startingBalance);
  const vaultExtra = Number(cycle.vaultExtra) || 0;
  const expectedCimb = hasStarting
    ? +(cycle.startingBalance + vaultExtra - fundedTopUps - paidBills - asbOut - vaultSpent).toFixed(2)
    : +(unpaidBills + asbInBank + (locks.emergencyAmount || 0) + reservedTopUps + bucketsRemaining).toFixed(2);

  // Buffer is the true remaining cash in CIMB after Bills, ASB, Future Top-Ups, and Buckets
  const bufferAmount = +(expectedCimb - (unpaidBills + asbInBank + reservedTopUps + bucketsRemaining)).toFixed(2);
  const lockedInBank = +(asbInBank + Math.max(0, bufferAmount)).toFixed(2);
  const minBalance = +(unpaidBills + asbInBank + Math.max(0, bufferAmount) + reservedTopUps).toFixed(2);

  return {
    today,
    activeIdx,
    activeWeek,
    nextWeek,
    topUpDue,
    currentDay,
    daysToPayday,
    cycleEnded,
    weekDays,
    weeklyAllowance,
    totalSpentInWeek: +totalSpentInWeek.toFixed(2),
    weeklyRemaining,
    spentToday: +spentToday.toFixed(2),
    daysLeftInclToday,
    startingTodayAllowance,
    safeToday,
    rolloverDelta,
    futureDailyEstimate,
    unpaidBills: +unpaidBills.toFixed(2),
    asbInBank: +asbInBank.toFixed(2),
    bufferAmount,
    lockedInBank,
    reservedTopUps: +reservedTopUps.toFixed(2),
    bucketStats,
    bucketsRemaining,
    expectedCimb,
    minBalance,
  };
}
