// independent checks of the maths. Every expected number is worked out by hand in the comment beside it.
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = ['00_base.js', '05_const.js', '08_state.js', '10_core.js', '11_calc.js', '12_roles.js'].map(f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')).join('\n');
const FIX = process.env.FIXDATE || '2026-12-24';
const code = src.replace("const TODAY = () => ymd(new Date());", `const TODAY = () => '${FIX}';`) + `
return { S, ui, ME, touch, setMode: m => { MODE = m; }, N, sum, r2, gstRateFor, unitEcon, solvePrice, betterPrice, cardFor, cardAt, PL, orderMath, orderTotal, orderDue, orderPaid, orderLines, returnRows, lineFin, returnFin, flow, flowSum, flowIn, pnl, brandBook, costAt, costNow, costBook, stockOf, stockBook, freeIn, kitCan, stockState, buyPlan, adsCost, overheads, stockLoss, depIn, bookValue, accDep, dueDates, monthlyEquiv, vendorLedger, billDue, acctBalances, platformDues, expectedNet, settledNet, actualFees, gstRows, gstSummary, gstinOK, normState, monthRegister, salaryCalc, ptFor, pfCeilingFor, leaveLeft, minsBetween, workedMins, isLate, attStatus, fullFinal, offerImpact, campShare, campStats, periodRange, prevRange, fyStart, qLabel, access, allow, realRole, inBrand, brandAll, billQty, useQty, monthsIn, closingFee, commissionPct, shipFee, payrollCost, velocity, openOrders, ordersPlaced, pricing, minMarginOf, minFrom, chanArgs, soldOn, marginAt, chanMargins, worstMargin, belowMin, endUp, niceFor, priceFor, calcPrice, basket, calcDiscount, calcMargin, calcGst, calcCombo, calcTrade, calcExport, calcWeight, calcImport, calcMake, calcCut, calcAds, calcEven, calcReturns, calcStock, calcEmi, emiOf, calcSalary, calcUnit, calcPercent, calcLtv, splitVals, combosOf, optsOf, groupDefs, variantSort, variantSku, optCode, kindsWord };
})()`;
const E = vm.runInNewContext(code.replace("(() => {\n'use strict';", "(() => {\n'use strict';"), { window: {}, document: { documentElement: { dataset: {} } }, console, localStorage: { getItem: () => null, setItem() { } }, Intl, Date, Math, JSON, Object, Array, Set, Map, WeakMap, Number, String });
let pass = 0, fail = 0; const near = (a, b, t = 0.011) => Math.abs(a - b) <= t;
const ok = (name, c, info) => { if (c) pass++; else { fail++; console.log('  FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const eq = (name, a, b, t) => ok(name, typeof b === 'number' ? near(a, b, t) : JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });
const { S, ui } = E; E.setMode('preview');
const reset = () => { for (const k in S) if (Array.isArray(S[k])) S[k] = []; for (const k in S.settings) S.settings[k] = null; ui.brand = 'all'; ui.period = 'all'; E.touch(); };
module.exports = { E, S, ui, ok, eq, near, reset, done: () => { console.log(`core: ${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0; } };
if (require.main === module) require('./core_cases.js');
