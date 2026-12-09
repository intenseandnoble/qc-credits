/* qc-credits web page. The calculation is in engine.js. This file is the page:
 * the claim (inputs), the result, the worksheet, the checks and the limits.
 *
 * Text. The English text is in this file. The function T gives a text in the
 * language of the page, with {0}, {1} replaced by its other arguments. The
 * French text is in fr.js, with the English text as the key. The function N
 * marks a text that T reads later from a variable. `node web/check_i18n.js` finds a text that has no French. */
(function () {
  "use strict";
  var QC = window.QC;
  var STORE = "qc-credits.case", THEME = "qc-credits.theme", LANGKEY = "qc-credits.lang";
  var framed = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();

  // ------------------------------------------------------------------ language

  var LANG = "en";
  var missing = window.QC_I18N_MISSING = {};
  function T(s) {
    var out = s;
    if (LANG === "fr") {
      var d = window.QC_FR && window.QC_FR.text[s];
      if (d == null) missing[s] = 1; else out = d;
    }
    for (var i = 1; i < arguments.length; i++) out = out.split("{" + (i - 1) + "}").join(arguments[i]);
    return out;
  }
  function N(s) { return s; }
  function pickLang() {
    var m = /[?&]lang=(fr|en)\b/.exec(location.search || ""), saved = null;
    try { saved = localStorage.getItem(LANGKEY); } catch (e) { /* convenience */ }
    if (m) return m[1];
    if (saved === "fr" || saved === "en") return saved;
    return "fr";            // French is the default
  }

  // ------------------------------------------------------------------ helpers

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, LANG === "fr" ? " " : ","); }
  function money(c, always) {
    var neg = c < 0, a = Math.abs(c), d = Math.floor(a / 100), r = a % 100;
    var cents = r || always ? (LANG === "fr" ? "," : ".") + (r < 10 ? "0" : "") + r : "";
    return (neg ? "−" : "") + (LANG === "fr" ? group(d) + cents + " $" : "$" + group(d) + cents);
  }
  /** $1,234 or $1,234.50. In French: 1 234,50 $ */
  function fmt(c) { return money(c, false); }
  /** $1,234.00, for columns */
  function fmt2(c) { return money(c, true); }
  function dollars(n) { return money(n * 100, false); }
  function pct(x) {
    var s = (Math.round(x * 1000) / 10).toFixed(1);
    return LANG === "fr" ? s.replace(".", ",") + " %" : s + "%";
  }
  function plain(c) {
    var s = c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2);
    return LANG === "fr" ? s.replace(".", ",") : s;
  }
  /** For the Python script: always a point. */
  function pyPlain(c) { return c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2); }

  /** Text to cents. Accepts 100000, 100,000.50, 100 000,50, $100k, 1.2m, and 80% of `base`. */
  function parseMoney(text, base) {
    var s = String(text).replace(/[\s  $]/g, "").toLowerCase();
    if (s === "") return null;
    var m = /^(-?)([\d.,]*\d[\d.,]*|\d)(%|k|m)?$/.exec(s);
    if (!m) return NaN;
    var body = m[2], unit = m[3];
    var lastDot = body.lastIndexOf("."), lastComma = body.lastIndexOf(",");
    if (lastDot >= 0 && lastComma >= 0) {
      body = lastDot > lastComma ? body.replace(/,/g, "") : body.replace(/\./g, "").replace(",", ".");
    } else if (lastComma >= 0) {
      body = /^\d{1,3}(,\d{3})+$/.test(body) ? body.replace(/,/g, "") : body.replace(",", ".");
    }
    if (!/^\d*\.?\d*$/.test(body) || body === "." || body === "") return NaN;
    var v = Number(body);
    if (!isFinite(v)) return NaN;
    if (unit === "%") { if (base == null) return NaN; v = (base / 100) * v / 100; }
    else if (unit === "k") v *= 1e3;
    else if (unit === "m") v *= 1e6;
    var c = Math.round(v * 100);
    if (Math.abs(c) > 9e14) return NaN;
    return m[1] ? -c : c;
  }

  function isoToUtc(s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); }
  function validIso(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
    var d = new Date(s + "T00:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }
  function yearEnd(start) {
    var d = new Date(isoToUtc(start));
    d.setUTCFullYear(d.getUTCFullYear() + 1);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  function yearDays(s) {
    if (!validIso(s.start) || !validIso(s.end)) return 0;
    return Math.round((isoToUtc(s.end) - isoToUtc(s.start)) / 86400000) + 1;
  }

  // ------------------------------------------------------------------ the rule register (from RULES.md)
  // [text, source, status, tests]. The French text, source and status are in fr.js (rules).

  var RULES = {
    Q1: ["Applies to taxation years that begin after 25 March 2025.", "Form RD-1029.8.CR, page 1; Revenu Québec, CRIC page; S.Q. 2025, c. 35, s. 94, par. 2", "Form", "OldRegimeYear"],
    Q2: ["Eligible wages for one line: wages for the activity, less assistance, benefits, contract payments and wages that give another credit (column H).", "Form lines 20 to 26, notes 3 to 8; Taxation Act s. 1029.8.21.16.3 a), b), d), f), h), .4 a), b), d), f), h), .16, .22", "Example without reductions; Form with reductions", "BudgetTable5, BudgetTable6, Reductions"],
    Q3: ["Basic personal amount of the calendar year in which the taxation year begins: $18,571 (2025), $18,952 (2026).", "Form column I, note 9; Taxation Act s. 1029.8.21.16.11 al. 2 a), s. 752.0.0.1, 750.2; Budget 2025-2026, Renseignements additionnels, p. A.5; Finances Québec, parameters for 2026", "Example for 2025; official parameter table for 2026", "BudgetTable5, ContractsOnly, NoParameterYet"],
    Q4: ["Column L = basic personal amount × days employed ÷ 365. The divisor is 365 in all cases.", "Form columns I to L; Taxation Act s. 1029.8.21.16.11 al. 2 a), .12 al. 2 a)", "Form", "PartYearEmployee, ShortYearMinimum, Year356Days to Year371Days"],
    Q5: ["Column O = column L × wages for the activity ÷ total wages of the employee.", "Form columns M to O; Taxation Act s. 1029.8.21.16.11 b), .11 al. 2, .12 b), .12 al. 2", "Example", "BudgetTable5, BudgetTable6, TwoLinesOneEmployee"],
    Q6: ["Column O cannot be more than column H.", "Form column O; Taxation Act s. 1029.8.21.16.11 b), .12 b)", "Form; open point I-4", "Reductions"],
    Q7: ["Half of the consideration paid at arm's length, after its reductions.", "Form lines 110 to 121; Taxation Act s. 1029.8.21.16.3 c), e), g), i), j), .4 c), e), g), i), j)", "Form", "ContractsOnly, Reductions"],
    Q8: ["Equipment in full, after its reductions. Other current expenses do not count.", "Form lines 125 to 131, note 28; Taxation Act s. 1029.8.21.16.3 k), .4 k); Budget 2025-2026, Innover pour prospérer, tables 5 and 6", "Example without reductions; Form with reductions", "BudgetTable5, BudgetTable6, Reductions"],
    Q9: ["Minimum = $50,000 × days of the taxation year ÷ 365, with the real days in all cases.", "Form lines 145 to 149; Taxation Act s. 1029.8.21.16.11 a)", "Form", "ShortYearMinimum, Year356Days to Year371Days"],
    Q10: ["Exclusion threshold = the greater of the minimum and the total of the determined amounts.", "Form lines 150 and 151", "Example above the minimum; Form for the minimum", "BudgetTable5, BudgetTable6, ContractsOnly, ThreeDevelopers"],
    Q11: ["When the determined amounts are the threshold, each component takes its own amounts.", "Form line 153; Taxation Act s. 1029.8.21.16.11 b), .12 b)", "Example", "BudgetTable5, BudgetTable6"],
    Q12: ["When the minimum is the threshold, the corporation divides it between the components. A part cannot be more than line 152.", "Form line 153; Taxation Act s. 1029.8.21.16.11 a), .12 a)", "Form", "MinimumToRdFirst, MinimumToPrecommFirst, BelowTheMinimum"],
    Q13: ["Limit = $1,000,000, or the share of the corporation in an associated group.", "Form line 160; Taxation Act s. 1029.8.21.16.6 a), b), .7, .8", "Form", "ShareOfTheLimit, LimitAboveMaximum"],
    Q14: ["For a taxation year of less than 357 days (51 weeks), limit × days ÷ 365.", "Form lines 161 to 164, note 33; Taxation Act s. 1029.8.21.16.9 b)", "Form", "ShortYearLimit, Year356Days, Year357Days"],
    Q15: ["The corporation divides the limit between the components. A part cannot be more than line 156.", "Form lines 165 to 167; Taxation Act s. 1029.8.21.16.13 al. 2 e), .13 al. 2 f)", "Example for “R&D first”; Form for the other decision", "BudgetTable6, LimitToRdFirst, LimitToPrecommFirst"],
    Q16: ["For each component: 30% of the expenditures at the increased rate, 20% of the remainder. The limit is counted after the threshold.", "Form lines 170 to 178 and 190 to 198; Taxation Act s. 1029.8.21.16.13 a), .13 b); Innover pour prospérer, table 6", "Example", "BudgetTable5, BudgetTable6"],
    F1: ["Proxy amount = 55% of the salary base.", "Income Tax Act s. 127(9) “qualified expenditure” (b); CRA, Prescribed Proxy Amount Policy, s. 3.0; CRA, Assistance and Contract Payments Policy, appendix A.1", "Example", "CraAppendixA1, CraExample61"],
    F2: ["The salary base is a part of the salary expenditure: the two are separate inputs.", "CRA, Prescribed Proxy Amount Policy, s. 4.0, 4.1", "Policy", "SalaryBaseBelowSalaries, FederalBaseAboveSalaries"],
    F3: ["Salaries and materials count in full. 80% of an arm's-length contract counts.", "Income Tax Act s. 127(9) “qualified expenditure” (a)(i), (a)(ii); CRA, Contract Expenditures Policy", "Act", "ContractsAndMaterials"],
    F4: ["Assistance in respect of SR&ED reduces the qualified expenditures. A provincial R&D credit is assistance, the part for the proxy amount included.", "Income Tax Act s. 127(18); CRA, Assistance and Contract Payments Policy, s. 4.5, appendix A.1, example 6.1", "Example", "CraAppendixA1, CraExample61, AssistanceAboveExpenditures"],
    F5: ["Credit = 15% of the qualified expenditures.", "Income Tax Act s. 127(9) “investment tax credit” (a.1)", "Act", "LimitAt75Million, NotACcpc"],
    F6: ["20% more for a CCPC, up to the expenditure limit (35% in total).", "Income Tax Act s. 127(10.1); CRA, Assistance and Contract Payments Policy, appendix A.1", "Example for the rate", "CraAppendixA1, LimitAt45Million"],
    F7: ["Limit = $6,000,000 × ($60,000,000 − A) ÷ $60,000,000. A is the taxable capital of the previous year above $15,000,000, $60,000,000 at most.", "Income Tax Act s. 127(10.2)", "Act", "LimitNoCapital to LimitAt90Million"],
    F8: ["For a taxation year of less than 51 weeks, limit × days ÷ 365.", "Income Tax Act s. 127(10.5)(b)", "Act", "ShortYear200Days, Year356DaysFederal, Year357DaysFederal"],
    F9: ["For a CCPC, the 35% credit on current expenditures is refundable in full.", "Income Tax Act s. 127.1(2), (2.01)", "Act", "RefundBelowLimitHighIncome, RefundNotQualifying"],
    F10: ["A qualifying corporation also gets 40% of the 15% credit.", "Income Tax Act s. 127.1(2)", "Act", "RefundQualifying, RefundNoLimitNoIncome"],
    F11: ["Qualifying corporation: taxable income of the previous year not more than $500,000 × ($60,000,000 − A) ÷ $60,000,000.", "Income Tax Act s. 127.1(2)", "Act", "RefundQualifying, RefundNotQualifying, RefundNoLimitSomeIncome"],
    F12: ["The $6,000,000 limit applies to taxation years that begin after 15 December 2024.", "Raymond Chabot Grant Thornton, Planiguide", "Secondary", "FederalOldYear"],
    C1: ["The R&D component of the CRIC (amount V.1) is the provincial assistance of the federal calculation.", "Income Tax Act s. 127(18); CRA, Assistance and Contract Payments Policy, s. 4.5", "Policy", "ThreeDevelopers"],
    C2: ["The pre-commercialization component (amount V.2) is not assistance in respect of SR&ED.", "Form RD-1029.8.CR, note 1", "Choice I-3", "AllocationOfMinimum, AllocationOfLimit, BudgetTable6Both"],
    C3: ["All of amount V.1 reduces the federal qualified expenditures.", "No source", "Choice I-5", "BudgetTable6Both"],
    C4: ["The federal inputs are separate inputs.", "CRA, Prescribed Proxy Amount Policy, s. 4.0", "Policy", "AllocationOfLimit"]
  };
  function rule(id) {
    var r = RULES[id], f = LANG === "fr" && window.QC_FR && window.QC_FR.rules[id];
    return f ? [f[0], f[1], f[2], r[3], r[2]] : [r[0], r[1], r[2], r[3], r[2]];
  }

  var NOT_COVERED = [
    ["partnership", N("The corporation claims as a member of a partnership.")],
    ["repaid", N("Assistance was repaid in the year (form lines 179 and 199).")],
    ["shared_bpa", N("The basic personal amount of an employee is shared with another tax credit.")],
    ["excluded", N("The corporation is an excluded corporation, or does not meet the conditions for a qualified corporation.")],
    ["election", N("The corporation makes the federal revenue election for the expenditure limit.")],
    ["public", N("The corporation is an eligible Canadian public corporation.")],
    ["special_tax", N("A credit of a previous year must be repaid (special tax).")]
  ];
  var FINAL_AMOUNTS = [
    N("Wages and bonuses of specified employees: give the final wages, after the Québec limits."),
    N("Federal salary expenditure and salary base: give the final amounts, after the limits for specified employees and the overall cap on the proxy amount."),
    N("A previous taxation year of less than 51 weeks: adjust its taxable income to 365 days before you enter it."),
    N("A member of an associated group: the page refuses it. The Catala scope for the CRIC alone accepts a final share of the limit."),
    N("The effect of the credits on income tax is not computed. A credit that a corporation receives is in its income.")
  ];
  var REFUSED = [
    N("a taxation year that begins on or before 25 March 2025"),
    N("a year with no basic personal amount in the engine (2027 and later)"),
    N("a taxation year of more than 371 days"),
    N("an employee line with activity wages above the total wages, days employed above the days of the year, or a reduction above its amount"),
    N("capital expenditures in the federal credit"),
    N("a federal salary base above the salary expenditure"),
    N("an associated corporation")
  ];

  // ------------------------------------------------------------------ examples

  function emp(n, label, total, rd, pc, more) {
    var e = { n: n, label: label, total: total * 100, rd: (rd || 0) * 100, pc: (pc || 0) * 100, days: null, red_rd: 0, red_pc: 0, open: false };
    if (more) for (var k in more) e[k] = more[k];
    return e;
  }
  function blank(start) {
    return {
      start: start || "2026-01-01", end: yearEnd(start || "2026-01-01"), end_auto: true, associated: false,
      employees: [],
      contracts_rd: 0, contract_reductions_rd: 0, contracts_precomm: 0, contract_reductions_precomm: 0,
      capital_rd: 0, capital_reductions_rd: 0, capital_precomm: 0, capital_reductions_precomm: 0,
      fed_link: true, fed_salaries: 0, fed_base: null, fed_contracts: 0, fed_materials: 0, fed_capital: 0, fed_other: 0,
      prior_capital: 0, prior_income: 0,
      decision: "high", flags: {}, example: null
    };
  }
  var EXAMPLES = [
    { id: "three", name: N("Three developers at 80% R&D"), kind: N("Derived case, from the README. It is not an official example."),
      make: function () { var s = blank(); s.employees = [emp(3, T("Developer"), 100000, 80000)]; return s; } },
    { id: "twelve-six", name: N("Twelve on R&D, six on pre-commercialization"), kind: N("Derived case. The decision of the corporation changes the total."),
      make: function () { var s = blank(); s.employees = [emp(12, T("R&D employee"), 100000, 100000), emp(6, T("Pre-commercialization employee"), 100000, 0, 100000)]; return s; } },
    { id: "budget-5", name: N("Official: budget table 5 ($500,000 project)"), kind: N("Québec budget 2025-2026, Innover pour prospérer, table 5."),
      printed: { threshold: 72221, credit_total: 90834, credit_rd: 72667, credit_precomm: 18167 },
      make: function () {
        var s = blank("2025-04-01");
        s.employees = [emp(3, T("Full time on R&D"), 90000, 90000), emp(1, T("On the two activities"), 90000, 10000, 70000)];
        s.capital_rd = 2000000; s.capital_precomm = 500000; return s;
      } },
    { id: "budget-6", name: N("Official: budget table 6 ($5,000,000 project)"), kind: N("Québec budget 2025-2026, Innover pour prospérer, table 6."),
      printed: { threshold: 619033, credit_total: 646193, credit_rd: 536955, credit_precomm: 109239 },
      make: function () {
        var s = blank("2025-04-01");
        s.employees = [emp(26, T("Full time on R&D"), 90000, 90000), emp(1, T("Part of the wages on R&D"), 90000, 60000),
          emp(6, T("Full time on pre-commercialization"), 90000, 0, 90000), emp(1, T("Part of the wages on pre-commercialization"), 90000, 0, 60000)];
        s.capital_rd = 28000000; s.capital_precomm = 7000000; return s;
      } },
    { id: "first-year", name: N("A short first year, with contracts and a grant"), kind: N("Derived case: 184 days, part-year employees, reductions."),
      make: function () {
        var s = blank("2026-07-01"); s.end = "2026-12-31"; s.end_auto = false;
        s.employees = [emp(2, T("Founder"), 60000, 45000, 9000), emp(1, T("Developer, hired in October"), 28000, 28000, 0, { days: 92, red_rd: 800000, open: true })];
        s.contracts_rd = 8000000; s.contract_reductions_rd = 1000000; s.capital_rd = 1500000;
        s.fed_contracts = 8000000; s.fed_materials = 600000; return s;
      } },
    { id: "empty", name: N("Empty claim"), kind: "", make: function () { return blank(); } }
  ];

  // ------------------------------------------------------------------ state

  var state = null;
  var openRows = {};       // worksheet lines that show their rules
  var allOpen = false;
  var last = null;         // last engine result

  function loadExample(id) {
    var ex = EXAMPLES.filter(function (e) { return e.id === id; })[0] || EXAMPLES[0];
    state = ex.make();
    state.example = ex.id;
  }
  function sanitize(raw) {
    var s = blank(), k;
    if (!raw || typeof raw !== "object") return null;
    for (k in s) if (k in raw && k !== "employees" && k !== "flags") s[k] = raw[k];
    if (!validIso(s.start)) s.start = "2026-01-01";
    if (!validIso(s.end)) s.end = yearEnd(s.start);
    s.decision = s.decision === "low" ? "low" : "high";
    s.example = typeof s.example === "string" ? s.example : null;
    s.flags = {};
    if (raw.flags && typeof raw.flags === "object") NOT_COVERED.forEach(function (f) { if (raw.flags[f[0]]) s.flags[f[0]] = true; });
    var nums = ["contracts_rd", "contract_reductions_rd", "contracts_precomm", "contract_reductions_precomm", "capital_rd", "capital_reductions_rd",
      "capital_precomm", "capital_reductions_precomm", "fed_salaries", "fed_contracts", "fed_materials", "fed_capital", "fed_other", "prior_capital", "prior_income"];
    nums.forEach(function (n) { s[n] = Number.isSafeInteger(s[n]) ? s[n] : 0; });
    s.fed_base = Number.isSafeInteger(s.fed_base) ? s.fed_base : null;
    s.fed_link = !!s.fed_link; s.associated = !!s.associated; s.end_auto = !!s.end_auto;
    s.employees = (Array.isArray(raw.employees) ? raw.employees : []).slice(0, 400).map(function (e) {
      var o = emp(1, "", 0);
      ["total", "rd", "pc", "red_rd", "red_pc"].forEach(function (f) { if (Number.isSafeInteger(e[f])) o[f] = e[f]; });
      o.n = Number.isSafeInteger(e.n) ? Math.max(0, Math.min(5000, e.n)) : 1;
      o.days = Number.isSafeInteger(e.days) ? e.days : null;
      o.label = typeof e.label === "string" ? e.label.slice(0, 80) : "";
      o.open = !!e.open;
      return o;
    });
    return s;
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* storage is a convenience */ } }
  function b64(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64(s) { return decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))); }
  function boot() {
    var s = null;
    try { if (/^#c=/.test(location.hash)) s = sanitize(JSON.parse(unb64(location.hash.slice(3)))); } catch (e) { s = null; }
    if (!s) { try { s = sanitize(JSON.parse(localStorage.getItem(STORE))); } catch (e) { s = null; } }
    if (s) state = s; else loadExample("three");
  }

  // ------------------------------------------------------------------ state -> engine input

  var MAX_LINES = 20000;
  function build(s) {
    var days = yearDays(s), employees = [], groups = [], rdWages = 0, lines = 0;
    s.employees.forEach(function (e, g) {
      var n = Math.max(0, e.n | 0);
      rdWages += n * e.rd;
      for (var i = 0; i < n && lines < MAX_LINES; i++, lines++) {
        employees.push({ wages_total: e.total, days_employed: e.days == null ? days : e.days, wages_rd: e.rd, reductions_rd: e.red_rd,
          wages_precomm: e.pc, reductions_precomm: e.red_pc });
        groups.push(g);
      }
    });
    var salaries = s.fed_link ? rdWages : s.fed_salaries;
    return {
      groups: groups, days: days, rdWages: rdWages,
      input: {
        tax_year_start: s.start, days_in_tax_year: days, is_associated: s.associated, employees: employees,
        contracts_rd: s.contracts_rd, contract_reductions_rd: s.contract_reductions_rd,
        contracts_precomm: s.contracts_precomm, contract_reductions_precomm: s.contract_reductions_precomm,
        capital_rd: s.capital_rd, capital_reductions_rd: s.capital_reductions_rd,
        capital_precomm: s.capital_precomm, capital_reductions_precomm: s.capital_reductions_precomm,
        federal_salaries: salaries, federal_salary_base: s.fed_base == null ? salaries : s.fed_base,
        federal_contracts_arm_length: s.fed_contracts, federal_materials: s.fed_materials, federal_capital: s.fed_capital,
        federal_other_assistance: s.fed_other, prior_year_taxable_capital: s.prior_capital, prior_year_taxable_income: s.prior_income
      }
    };
  }

  var WHERE = { tax_year_start: "start", days_in_tax_year: "end", is_associated: "associated", federal_capital: "fed_capital",
    federal_salary_base: "fed_base", federal_contracts_arm_length: "fed_contracts", federal_materials: "fed_materials",
    federal_other_assistance: "fed_other", prior_year_taxable_capital: "prior_capital", prior_year_taxable_income: "prior_income" };
  var EMP_WHERE = { days_employed: "days", reductions_rd: "red_rd", reductions_precomm: "red_pc", wages_total: "total" };
  var PAIR_TEXT = {
    contracts_rd: N("R&D contracts: the amount cannot be negative, and its reductions cannot be more than the amount."),
    contracts_precomm: N("Pre-commercialization contracts: the amount cannot be negative, and its reductions cannot be more than the amount."),
    capital_rd: N("R&D equipment: the amount cannot be negative, and its reductions cannot be more than the amount."),
    capital_precomm: N("Pre-commercialization equipment: the amount cannot be negative, and its reductions cannot be more than the amount.")
  };
  var NEG_TEXT = {
    federal_contracts_arm_length: N("The federal arm's-length contracts cannot be negative."),
    federal_materials: N("The federal materials cannot be negative."),
    federal_other_assistance: N("The other assistance cannot be negative."),
    prior_year_taxable_capital: N("The taxable capital of the previous year cannot be negative."),
    prior_year_taxable_income: N("The taxable income of the previous year cannot be negative.")
  };
  // The sources that engine.js gives with a refusal.
  var SOURCES = [N("Rule Q1. Form RD-1029.8.CR, page 1; S.Q. 2025, c. 35, s. 94, par. 2"), N("cric.catala_en, section 4"), N("Rule Q13. Form line 160"),
    N("Rule Q3. Taxation Act s. 1029.8.21.16.11 al. 2 a)"), N("Form column J"), N("Form table 2.1, columns E to H"), N("Form table 2.2, columns E to H"),
    N("Form columns M and N"), N("Rule F12. Secondary source"), N("sred_federal.catala_en, section 2"), N("Income Tax Act s. 127(10.21) to (10.4)"),
    N("Income Tax Act s. 127(9), s. 127.1(2), (2.01)"), N("Rule F2. CRA, Prescribed Proxy Amount Policy, s. 4.0"),
    N("rd_credits.catala_en; Taxation Act s. 1029.8.21.16.7 to .10; Income Tax Act s. 127(10.21) to (10.4)")];

  /** The text of a refusal, in the language of the page. engine.js gives the code and the English text. */
  function refusalText(r, b) {
    switch (r.code) {
      case "old_regime": return T("The taxation year begins on or before 25 March 2025. The CRIC applies to taxation years that begin after that date.");
      case "days_year": return b.days < 1 ? T("The last day of the taxation year is before its first day.") : T("The taxation year has {0} days. It must have 371 days (53 weeks) at most.", b.days);
      case "no_parameter": return T("No basic personal amount is encoded for a taxation year that begins in {0}. The parameter must be added each year.", state.start.slice(0, 4));
      case "pair": return PAIR_TEXT[r.where] ? T(PAIR_TEXT[r.where]) : r.text;
      case "emp_days": return T("the days employed must be between 0 and the days of the taxation year ({0}).", b.days);
      case "emp_rd": return T("the R&D wages cannot be negative, and their reductions cannot be more than the wages.");
      case "emp_pc": return T("the pre-commercialization wages cannot be negative, and their reductions cannot be more than the wages.");
      case "emp_total": return T("the wages for the two activities are more than the total wages of the employee.");
      case "associated": return T("The corporation is associated with another corporation. The $1,000,000 and $6,000,000 limits are then divided by agreement, and this is not encoded.");
      case "fed_capital": return T("Federal capital expenditures are not covered. Their refund rule is different.");
      case "fed_base": return T("The federal salary base cannot be negative or more than the federal salary expenditure.");
      case "fed_negative": return NEG_TEXT[r.where] ? T(NEG_TEXT[r.where]) : r.text;
      default: return r.text;
    }
  }

  /** Refusals of the engine, with the input of the page that each one points to. One entry for each row of employees. */
  function pageRefusals(refusals, b) {
    var seen = {}, out = [];
    refusals.forEach(function (r) {
      var path = r.where, text = refusalText(r, b);
      if (b.days < 1 && r.code === "emp_days") return;          // the taxation year itself is the cause
      var m = /^employees\.(\d+)\.(\w+)$/.exec(r.where || "");
      if (m) {
        var g = b.groups[+m[1]], e = state.employees[g];
        path = "employees." + g + "." + (EMP_WHERE[m[2]] || m[2]);
        text = T("Employee row {0}", g + 1) + (e.label ? " (" + e.label + ")" : "") + T(": ") + text;
      } else if (path && WHERE[path]) path = WHERE[path];
      var key = r.code + "|" + path;
      if (seen[key]) return;
      seen[key] = 1;
      out.push({ code: r.code, text: text, path: path, source: r.source ? T(r.source) : null });
    });
    if (state.fed_salaries < 0 && !state.fed_link) out.push({ code: "x", text: T("The federal salary expenditure cannot be negative."), path: "fed_salaries" });
    return out;
  }

  // ------------------------------------------------------------------ the claim (inputs)

  function getPath(path) {
    var p = path.split("."), o = state;
    for (var i = 0; i < p.length; i++) { if (o == null) return undefined; o = o[isNaN(p[i]) ? p[i] : +p[i]]; }   // a row that was removed
    return o;
  }
  function setPath(path, v) {
    var p = path.split("."), o = state;
    for (var i = 0; i < p.length - 1; i++) o = o[isNaN(p[i]) ? p[i] : +p[i]];
    o[p[p.length - 1]] = v;
  }
  function moneyField(label, path, opt) {
    opt = opt || {};
    var v = getPath(path);
    return '<label class="f"><span class="f-l">' + esc(label) + '</span><input type="text" inputmode="decimal" autocomplete="off" class="money" id="in-' +
      path.replace(/\./g, "-") + '" data-path="' + path + '" data-kind="money"' + (opt.optional ? ' data-optional="1"' : "") +
      (opt.pctOf ? ' data-pct="' + opt.pctOf + '"' : "") + ' value="' + (v == null ? "" : esc(fmt(v))) + '" placeholder="' + esc(opt.placeholder || fmt(0)) +
      '" aria-label="' + esc(opt.aria || label) + '"' + (opt.disabled ? " disabled" : "") + "></label>";
  }
  function intField(label, path, opt) {
    opt = opt || {};
    var v = getPath(path);
    return '<label class="f"><span class="f-l">' + esc(label) + '</span><input type="text" inputmode="numeric" autocomplete="off" class="int" id="in-' +
      path.replace(/\./g, "-") + '" data-path="' + path + '" data-kind="int"' + (opt.optional ? ' data-optional="1"' : "") + ' value="' + (v == null ? "" : v) +
      '" placeholder="' + esc(opt.placeholder || "0") + '" aria-label="' + esc(opt.aria || label) + '"></label>';
  }
  var ICON_MORE = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 4h10M2 7h10M2 10h6" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>';
  var ICON_DEL = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>';

  function renderClaim() {
    var h = "", days = yearDays(state);
    // taxation year
    h += '<div class="part"><header><h3>' + T("Taxation year") + '</h3><span class="ref" id="year-chips"></span></header>' +
      '<div class="grid2">' +
      '<label class="f"><span class="f-l">' + T("First day") + '</span><input type="date" id="in-start" data-path="start" data-kind="date" value="' + esc(state.start) + '"></label>' +
      '<label class="f"><span class="f-l">' + T("Last day") + '</span><input type="date" id="in-end" data-path="end" data-kind="date" value="' + esc(state.end) + '"></label>' +
      "</div>" +
      '<label class="check"><input type="checkbox" id="in-associated" data-path="associated" data-kind="bool"' + (state.associated ? " checked" : "") +
      "><span>" + T("The corporation is associated with another corporation") + "</span></label></div>";

    // employees
    h += '<div class="part"><header><h3>' + T("Employees") + '</h3><span class="ref">' + T("Form RD-1029.8.CR, tables 2.1 and 2.2") + "</span></header>" +
      '<p class="hint">' + T("One row for employees with the same wages. In a wages box, type an amount, or a share of the total wages such as <b>80%</b>.") + "</p>" +
      '<div class="emp-head" aria-hidden="true"><span>' + T("Count") + "</span><span>" + T("Label") + '</span><span class="num">' + T("Total wages") + "</span>" +
      '<span class="num"><i class="sw qc"></i> ' + T("R&amp;D wages") + '</span><span class="num"><i class="sw pc"></i> ' + T("Pre-comm. wages") + "</span><span></span><span></span></div>";
    state.employees.forEach(function (e, i) {
      var p = "employees." + i + ".", hasMore = e.days != null || e.red_rd || e.red_pc, row = i + 1;
      h += '<div class="emp" data-row="' + i + '"><div class="emp-main">' +
        intField(T("Count"), p + "n", { aria: T("Number of employees in row {0}", row), placeholder: "1" }) +
        '<label class="f"><span class="f-l">' + T("Label") + '</span><input type="text" data-path="' + p + 'label" data-kind="text" id="in-employees-' + i + '-label" value="' + esc(e.label) +
        '" placeholder="' + esc(T("Role or name")) + '" aria-label="' + esc(T("Label of row {0}", row)) + '" maxlength="80"></label>' +
        moneyField(T("Total wages"), p + "total", { aria: T("Total wages of one employee, row {0}", row) }) +
        moneyField(T("R&D wages"), p + "rd", { pctOf: p + "total", aria: T("R&D wages of one employee, row {0}", row) }) +
        moneyField(T("Pre-comm. wages"), p + "pc", { pctOf: p + "total", aria: T("Pre-commercialization wages of one employee, row {0}", row) }) +
        '<button type="button" class="btn icon quiet" data-act="more" data-i="' + i + '" aria-expanded="' + (e.open ? "true" : "false") +
        '" title="' + esc(T("Days employed and reductions")) + '" aria-label="' + esc(T("Days employed and reductions, row {0}", row)) + '">' + (hasMore && !e.open ? '<i class="dot"></i>' : "") + ICON_MORE + "</button>" +
        '<button type="button" class="btn icon quiet" data-act="del" data-i="' + i + '" title="' + esc(T("Remove the row")) + '" aria-label="' + esc(T("Remove row {0}", row)) + '">' + ICON_DEL + "</button></div>";
      if (e.open) {
        h += '<div class="emp-more">' +
          intField(T("Days employed in the year (column J)"), p + "days", { optional: true, placeholder: T("All the year ({0})", days) }) +
          moneyField(T("Reductions of the R&D wages (columns F, G)"), p + "red_rd") +
          moneyField(T("Reductions of the pre-comm. wages (columns F, G)"), p + "red_pc") + "</div>";
      }
      h += "</div>";
    });
    h += '<div class="emp-foot"><button type="button" class="btn primary" data-act="add">' + T("Add a row") + "</button>" +
      '<button type="button" class="btn" data-act="add-hire">' + T("Add a full-time R&amp;D employee at {0}", dollars(100000)) + '</button><span class="sum" id="emp-sum"></span></div></div>';

    // contracts and equipment
    h += '<div class="part"><header><h3>' + T("Contracts and equipment") + '</h3><span class="ref">' + T("Form part 5, lines 110 to 131") + "</span></header>" +
      '<div class="two-col"><span class="spacer"></span><span class="colhead"><i class="sw qc"></i> ' + T("R&amp;D") + '</span><span class="colhead"><i class="sw pc"></i> ' + T("Pre-commercialization") + "</span>" +
      '<span class="rowlabel">' + T("Arm's-length contracts") + ' <span class="ref">' + T("half of the amount counts") + "</span></span>" +
      moneyField("", "contracts_rd", { aria: T("Arm's-length R&D contracts") }) + moneyField("", "contracts_precomm", { aria: T("Arm's-length pre-commercialization contracts") }) +
      '<span class="rowlabel muted">' + T("Their reductions") + "</span>" +
      moneyField("", "contract_reductions_rd", { aria: T("Reductions of the R&D contracts") }) + moneyField("", "contract_reductions_precomm", { aria: T("Reductions of the pre-commercialization contracts") }) +
      '<span class="rowlabel">' + T("New equipment") + ' <span class="ref">' + T("all of the amount counts") + "</span></span>" +
      moneyField("", "capital_rd", { aria: T("R&D equipment") }) + moneyField("", "capital_precomm", { aria: T("Pre-commercialization equipment") }) +
      '<span class="rowlabel muted">' + T("Its reductions") + "</span>" +
      moneyField("", "capital_reductions_rd", { aria: T("Reductions of the R&D equipment") }) + moneyField("", "capital_reductions_precomm", { aria: T("Reductions of the pre-commercialization equipment") }) +
      "</div></div>";

    // federal
    h += '<div class="part"><header><h3><i class="sw fed"></i> ' + T("Federal claim") + '</h3><span class="ref">' + T("SR&amp;ED, proxy method, current expenditures") + "</span></header>" +
      '<p class="hint">' + T("The federal and the Québec definitions of wages, contracts and assistance are not the same: these are separate amounts.") + "</p>" +
      '<label class="check"><input type="checkbox" id="in-fed_link" data-path="fed_link" data-kind="bool"' + (state.fed_link ? " checked" : "") +
      "><span>" + T("The federal salary expenditure is the total of the R&amp;D wages above") + ' <span class="ref" id="fed-link-amount"></span></span></label>' +
      '<div class="grid2">' +
      (state.fed_link ? '<label class="f"><span class="f-l">' + T("Salary expenditure") + '</span><input type="text" class="money" id="in-fed_salaries_linked" disabled value=""></label>'
        : moneyField(T("Salary expenditure"), "fed_salaries")) +
      moneyField(T("Salary base of the proxy amount"), "fed_base", { optional: true, placeholder: T("Same as the salaries") }) +
      moneyField(T("Arm's-length SR&ED contracts"), "fed_contracts") + moneyField(T("Materials"), "fed_materials") +
      moneyField(T("Other assistance"), "fed_other") + moneyField(T("Capital expenditures"), "fed_capital") +
      "</div></div>";

    // previous year
    h += '<div class="part"><header><h3>' + T("Previous taxation year") + '</h3><span class="ref">' + T("For the federal limit and the refundable part") + '</span></header><div class="grid2">' +
      moneyField(T("Taxable capital employed in Canada"), "prior_capital") + moneyField(T("Taxable income"), "prior_income") + "</div></div>";

    $("claim-body").innerHTML = '<div class="claim">' + h + "</div>";
  }

  function refreshClaimDerived(b) {
    var days = b.days, year = state.start.slice(0, 4), base = QC.BASE_AMOUNT[year];
    $("year-chips").innerHTML = '<span class="chip">' + (days > 0 ? (days === 1 ? T("1 day") : T("{0} days", days)) : T("The last day is before the first day")) + "</span> " +
      (base ? '<span class="chip">' + T("Basic personal amount {0} ({1})", fmt(base), year) + "</span>" : "");
    var lines = 0, total = 0, rd = 0, pc = 0;
    state.employees.forEach(function (e) { var n = Math.max(0, e.n | 0); lines += n; total += n * e.total; rd += n * e.rd; pc += n * e.pc; });
    $("emp-sum").textContent = (lines === 1 ? T("1 employee line.") : T("{0} employee lines.", lines)) + " " + T("Wages {0}: R&D {1}, pre-commercialization {2}.", fmt(total), fmt(rd), fmt(pc));
    var linked = $("in-fed_salaries_linked");
    if (linked) linked.value = fmt(b.rdWages);
    $("fed-link-amount").textContent = state.fed_link ? "" : "(" + fmt(b.rdWages) + ")";
    var baseIn = $("in-fed_base");
    if (baseIn) baseIn.placeholder = T("Same: {0}", fmt(b.input.federal_salaries));
    document.querySelectorAll('#claim-body input[data-path$=".days"]').forEach(function (el) { el.placeholder = T("All the year ({0})", days); });
  }

  function markBad(list) {
    var bad = {};
    (list || []).forEach(function (r) { if (r.path) bad[r.path] = 1; });
    document.querySelectorAll("#claim-body input[data-path]").forEach(function (el) {
      var isBad = !!bad[el.dataset.path] || el.dataset.invalid === "1";
      el.classList.toggle("bad", isBad);
      if (isBad) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
    });
  }

  function onInput(el, final) {
    var path = el.dataset.path, kind = el.dataset.kind, v;
    if (!path) return;
    if (kind === "bool") v = el.checked;
    else if (kind === "text") v = el.value;
    else if (kind === "date") {
      v = el.value;
      if (!validIso(v)) return;
      if (path === "start" && (state.end_auto || !(state.end >= v))) { state.end = yearEnd(v); state.end_auto = true; $("in-end").value = state.end; }
      if (path === "end") state.end_auto = false;
    } else if (kind === "int") {
      var t = el.value.trim();
      if (t === "") v = el.dataset.optional ? null : 0;
      else if (/^-?\d{1,6}$/.test(t)) v = parseInt(t, 10);
      else { el.dataset.invalid = "1"; el.classList.add("bad"); return; }
    } else {
      var base = el.dataset.pct ? getPath(el.dataset.pct) : null;
      v = parseMoney(el.value, base);
      if (v === null) v = el.dataset.optional ? null : 0;
      else if (isNaN(v)) { el.dataset.invalid = "1"; el.classList.add("bad"); return; }
    }
    delete el.dataset.invalid;
    setPath(path, v);
    state.example = null;
    if (kind === "bool" && path === "fed_link") { if (!v) state.fed_salaries = build(state).rdWages; renderClaim(); }
    if (final && kind === "money") el.value = v == null ? "" : fmt(v);
    update();
  }

  function wireClaim() {
    var body = $("claim-body");
    body.addEventListener("input", function (ev) { if (ev.target.dataset.kind !== "date") onInput(ev.target, false); });
    body.addEventListener("change", function (ev) { onInput(ev.target, true); });
    body.addEventListener("focusin", function (ev) {
      var el = ev.target;
      if (el.dataset.kind === "money" && !el.dataset.invalid) { var v = getPath(el.dataset.path); el.value = v == null || v === 0 ? "" : plain(v); el.select(); }
    });
    body.addEventListener("focusout", function (ev) {
      var el = ev.target;
      if (el.dataset.kind === "money" && !el.dataset.invalid) { var v = getPath(el.dataset.path); el.value = v == null ? "" : fmt(v); }
    });
    body.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-act]");
      if (!btn) return;
      var act = btn.dataset.act, i = +btn.dataset.i;
      if (act === "add") state.employees.push(emp(1, "", 0));
      else if (act === "add-hire") state.employees.push(emp(1, T("R&D employee"), 100000, 100000));
      else if (act === "del") state.employees.splice(i, 1);
      else if (act === "more") state.employees[i].open = !state.employees[i].open;
      if (act !== "more") state.example = null;
      renderClaim();
      update();
      if (act === "add") { var f = $("in-employees-" + (state.employees.length - 1) + "-label"); if (f) f.focus(); }
      if (act === "more" && state.employees[i].open) { var d = $("in-employees-" + i + "-days"); if (d) d.focus(); }
    });
  }

  function focusPath(path) {
    var m = /^employees\.(\d+)\.(days|red_rd|red_pc)$/.exec(path || "");
    if (m && !state.employees[+m[1]].open) { state.employees[+m[1]].open = true; renderClaim(); update(); }
    var el = $("in-" + String(path).replace(/\./g, "-"));
    if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus(); }
  }

  // ------------------------------------------------------------------ the result

  function whatIf(b, sel) {
    function total(change) {
      var x = JSON.parse(JSON.stringify(b.input));
      change(x);
      var r = QC.combined(x);
      return r.ok ? r["total_" + sel + "_rd"] : null;
    }
    var base = last["total_" + sel + "_rd"], full = b.days;
    var rows = [
      [T("One more employee for all the year at {0}, all on R&D", dollars(100000)), 10000000, function (x) {
        x.employees.push({ wages_total: 10000000, days_employed: full, wages_rd: 10000000, reductions_rd: 0, wages_precomm: 0, reductions_precomm: 0 });
        x.federal_salaries += 10000000; x.federal_salary_base += 10000000;
      }],
      [T("{0} more of arm's-length R&D contracts", dollars(10000)), 1000000, function (x) { x.contracts_rd += 1000000; x.federal_contracts_arm_length += 1000000; }],
      [T("{0} more of new R&D equipment", dollars(10000)), 1000000, function (x) { x.capital_rd += 1000000; }]
    ];
    return rows.map(function (r) { var t = total(r[2]); return t == null ? null : { label: r[0], add: t - base, rate: (t - base) / r[1] }; }).filter(Boolean);
  }

  var PRINTED_LABEL = { threshold: N("exclusion threshold"), credit_total: N("CRIC"), credit_rd: N("R&D component"), credit_precomm: N("pre-commercialization component") };

  function notices(b, c, f) {
    var out = [], ex = EXAMPLES.filter(function (e) { return e.id === state.example; })[0];
    var flagged = NOT_COVERED.filter(function (n) { return state.flags[n[0]]; });
    if (flagged.length) {
      out.push(["crit", T("Not covered"), "<p>" + T("You marked a case that the engine does not cover: {0}. <strong>The amounts on this page are not valid for this claim.</strong>",
        flagged.map(function (n) { return esc(T(n[1]).replace(/\.$/, "")); }).join("; ")) + "</p>"]);
    }
    if (ex && ex.printed) {
      var hi = last.cric_high_rd;
      var parts = Object.keys(ex.printed).map(function (k) {
        var ok = Math.round(hi[k] / 100) === ex.printed[k];
        return T(PRINTED_LABEL[k]) + " " + dollars(ex.printed[k]) + (ok ? ' <span class="okmark">✓</span>' : ' <span class="failmark">✗ ' + fmt(hi[k]) + "</span>");
      });
      out.push(["", T("Official example"), "<p>" + esc(T(ex.kind)) + " " + T("Printed amounts, compared with this page to the dollar: {0}.", parts.join(", ")) + "</p>" +
        '<p class="muted">' + T("The table prints the Québec credit only. The federal amounts here are derived.") + "</p>"]);
    } else if (ex && ex.kind) {
      out.push(["", T("Example"), "<p>" + esc(T(ex.kind)) + "</p>"]);
    }
    var capped = [];
    c.detail.employees.forEach(function (e, i) { if ((e.o_rd_capped || e.o_precomm_capped) && capped.indexOf(b.groups[i]) < 0) capped.push(b.groups[i]); });
    if (capped.length) {
      var rowsTxt = capped.map(function (g) { return g + 1; }).join(", ");
      out.push(["warn", T("Open point I-4"), "<p>" + (capped.length > 1
        ? T("Column O is limited by column H for employee rows {0}: the reductions are large. The form and the text of the Act can differ in this case. The page follows the form.", rowsTxt)
        : T("Column O is limited by column H for employee row {0}: the reductions are large. The form and the text of the Act can differ in this case. The page follows the form.", rowsTxt)) + "</p>"]);
    }
    var hasCap = c.detail.capital_counted_rd > 0, hasCon = c.detail.contracts_counted_rd > 0;
    if ((hasCap || hasCon) && c.credit_rd > 0) {
      var what = hasCap && hasCon ? T("equipment and contracts at 50%") : hasCap ? T("equipment") : T("contracts at 50%");
      out.push(["warn", T("Open point I-5"), "<p>" + T("Amount V.1 contains a credit for {0}. The federal calculation has no equipment and takes contracts at 80%. The page subtracts all of amount V.1 ({1}) from the federal expenditures. This can make the federal credit too small.", what, fmt(c.credit_rd)) + "</p>"]);
    }
    if (b.days > 365) {
      out.push(["", T("Year of {0} days", b.days), "<p>" + T("Line 149 gives a minimum of {0}, and an employee who is employed all the year gets {1}/365 of the basic personal amount. This is the literal result of the form: it has no note on these lines.", fmt2(c.minimum_amount), b.days) + "</p>"]);
    }
    if (b.days < 357) {
      out.push(["", T("Short year"), "<p>" + T("The taxation year has less than 357 days (51 weeks). The Québec limit is {0} and the federal limit is {1}: each is multiplied by {2} ÷ 365.", fmt(c.limit), fmt(f.expenditure_limit), b.days) + "</p>"]);
    }
    if (f.detail.gross_expenditures > 0 && f.qualified_expenditures === 0) {
      out.push(["", T("Federal base at zero"), "<p>" + T("The assistance is more than the federal expenditures. The qualified expenditures are {0}, not a negative amount.", fmt(0)) + "</p>"]);
    }
    return out;
  }

  function bar(segs, scale) {
    var sum = 0, h = '<div class="bar" role="img" aria-label="' + esc(segs.filter(function (s) { return s.v > 0; }).map(function (s) { return s.tip; }).join(". ")) + '">';
    segs.forEach(function (s) {
      if (s.v <= 0) return;
      sum += s.v;
      h += '<button type="button" class="seg ' + (s.cls || "") + '" style="flex:' + (s.v / scale * 1000).toFixed(3) + " 1 0;--c:var(--" + s.c + ')" data-tip="' + esc(s.tip) + '" aria-label="' + esc(s.tip) + '"></button>';
    });
    if (scale - sum > 0) h += '<span class="bar-room" style="flex:' + ((scale - sum) / scale * 1000).toFixed(3) + ' 1 0"></span>';
    return h + "</div>";
  }
  function legendRow(sw, label, base, rate, value) {
    return '<i class="sw ' + sw + '"></i><span class="l">' + label + '</span><span class="x b">' + fmt(base) + '</span><span class="x">' + rate + '</span><span class="x"><b>' + (value == null ? "" : fmt(value)) + "</b></span>";
  }

  function renderResult(b) {
    var el = $("result"), r = last;
    if (!r.ok) {
      var list = pageRefusals(r.refusals, b);
      el.innerHTML = '<div class="sheet refused"><div><p class="small muted" style="font-weight:600">' + T("No amount") + "</p><h3>" + T("The engine refuses this claim") + "</h3></div>" +
        "<p>" + (list.length > 1 ? T("A case outside the limits gives an error, not an amount. Correct the inputs below, or see the limits of the engine.")
          : T("A case outside the limits gives an error, not an amount. Correct the input below, or see the limits of the engine.")) + "</p><ol>" +
        list.map(function (x) {
          return "<li>" + (x.path ? '<button type="button" data-focus="' + esc(x.path) + '">' + esc(x.text) + "</button>" : esc(x.text)) +
            (x.source ? '<span class="src">' + esc(x.source) + "</span>" : "") + "</li>";
        }).join("") + '</ol><p class="disclaimer">' + T("The Catala engine refuses the same cases. The page shows all the reasons at one time.") + "</p></div>";
      return list;
    }
    var sel = state.decision, c = r["cric_" + sel + "_rd"], f = r["federal_" + sel + "_rd"], total = r["total_" + sel + "_rd"];
    var before = c.before_threshold_rd + c.before_threshold_precomm;
    var h = "";

    // total
    h += '<div class="sheet total"><div class="total-top"><div><div class="lab">' + T("Total of the two credits") + '</div><div class="big" id="big-total">' + fmt(total) + "</div></div>" +
      (before > 0 ? '<div class="side"><b>' + pct(total / before) + "</b><br>" + T("of the eligible expenditures ({0})", fmt(before)) + "</div>" : "") + "</div>" +
      '<div class="parts">' +
      '<div class="pt" style="--c:var(--qc)"><div class="n">' + T("CRIC, R&amp;D component") + '</div><div class="v">' + fmt(c.credit_rd) + '</div><div class="s">' + T("Québec, amount V.1, code 112") + "</div></div>" +
      '<div class="pt" style="--c:var(--pc)"><div class="n">' + T("CRIC, pre-commercialization") + '</div><div class="v">' + fmt(c.credit_precomm) + '</div><div class="s">' + T("Québec, amount V.2, code 113") + "</div></div>" +
      '<div class="pt" style="--c:var(--fed)"><div class="n">' + T("SR&amp;ED credit") + '</div><div class="v">' + fmt(f.itc_total) + '</div><div class="s">' + T("Federal. Refundable part: {0}", fmt(f.itc_refundable)) + "</div></div></div>" +
      '<p class="disclaimer">' + T("A calculation aid, not tax advice. No tax specialist has reviewed the rules yet. The effect of the credits on income tax is not computed.") + "</p></div>";

    // notices that change how to read the total
    var ns = notices(b, c, f);
    if (ns.length) {
      h += '<div class="notes">' + ns.map(function (n) { return '<div class="note ' + n[0] + '"><span class="tag">' + esc(n[1]) + "</span><div>" + n[2] + "</div></div>"; }).join("") + "</div>";
    }

    // how the two calculations link
    var gross = f.detail.gross_expenditures, removed = gross - f.qualified_expenditures;
    var scale = Math.max(before, gross, 1);
    var thr = c.threshold_rd + c.threshold_precomm;
    var rd20 = c.expenditures_rd - c.increased_rate_rd, pc20 = c.expenditures_precomm - c.increased_rate_precomm;
    var none = T("no credit");
    h += '<div class="sheet flow"><h3>' + T("How the two calculations link") + "</h3>";
    h += '<div class="lane"><div class="lane-h"><span>' + T("Québec: expenditures of the form") + "</span><span>" + fmt(before) + "</span></div>" +
      bar([
        { v: thr, c: "ink-3", cls: "out", tip: T("Below the exclusion threshold: {0}, no credit", fmt(thr)) },
        { v: c.increased_rate_rd, c: "qc", tip: T("R&D at 30%: {0}", fmt(c.increased_rate_rd)) },
        { v: rd20, c: "qc", cls: "low", tip: T("R&D at 20%: {0}", fmt(rd20)) },
        { v: c.increased_rate_precomm, c: "pc", tip: T("Pre-commercialization at 30%: {0}", fmt(c.increased_rate_precomm)) },
        { v: pc20, c: "pc", cls: "low", tip: T("Pre-commercialization at 20%: {0}", fmt(pc20)) }
      ], scale) + '<div class="legend">' +
      legendRow("none", T("Below the exclusion threshold"), thr, none, null) +
      (c.increased_rate_rd > 0 ? legendRow("qc", T("R&amp;D, up to the limit"), c.increased_rate_rd, T("× 30%"), c.detail.credit_30_rd) : "") +
      (rd20 > 0 ? legendRow("qc low", T("R&amp;D, above the limit"), rd20, T("× 20%"), c.detail.credit_20_rd) : "") +
      (c.increased_rate_precomm > 0 ? legendRow("pc", T("Pre-commercialization, up to the limit"), c.increased_rate_precomm, T("× 30%"), c.detail.credit_30_precomm) : "") +
      (pc20 > 0 ? legendRow("pc low", T("Pre-commercialization, above the limit"), pc20, T("× 20%"), c.detail.credit_20_precomm) : "") +
      '<span class="tot lab">' + T("CRIC") + '</span><span class="tot x">' + fmt(c.credit_total) + "</span></div></div>";
    h += '<div class="link-note"><svg width="18" height="26" viewBox="0 0 18 26" aria-hidden="true"><path d="M9 1v21M3 16l6 7 6-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      "<span>" + T("The R&amp;D component of the CRIC, {0}, is assistance for the federal credit: it is removed from the federal expenditures.", '<b style="color:var(--ink)">' + fmt(c.credit_rd) + "</b>") + "</span></div>";
    h += '<div class="lane"><div class="lane-h"><span>' + T("Federal: salaries, proxy amount, contracts, materials") + "</span><span>" + fmt(gross) + "</span></div>" +
      bar([
        { v: removed, c: "ink-3", cls: "out", tip: T("Removed, CRIC R&D component and other assistance: {0}", fmt(removed)) },
        { v: f.detail.enhanced_base, c: "fed", tip: T("Qualified expenditures at 35%: {0}", fmt(f.detail.enhanced_base)) },
        { v: f.detail.basic_base, c: "fed", cls: "low", tip: T("Qualified expenditures at 15%: {0}", fmt(f.detail.basic_base)) }
      ], scale) + '<div class="legend">' +
      legendRow("none", state.fed_other > 0 ? T("Removed: the CRIC R&amp;D component and other assistance") : T("Removed: the CRIC R&amp;D component"), removed, none, null) +
      (f.detail.enhanced_base > 0 ? legendRow("fed", T("Up to the expenditure limit"), f.detail.enhanced_base, T("× 35%"), f.itc_enhanced) : "") +
      (f.detail.basic_base > 0 ? legendRow("fed low", T("Above the expenditure limit"), f.detail.basic_base, T("× 15%"), f.itc_basic) : "") +
      '<span class="tot lab">' + T("SR&amp;ED credit") + '</span><span class="tot x">' + fmt(f.itc_total) + "</span></div></div>";
    h += '<p class="small muted">' + T("The two bars use one scale. The proxy amount is 55% of the federal salary base: it replaces overhead, so the federal bar can be longer than the Québec bar.") + "</p></div>";

    // the decision of the corporation
    h += '<div class="sheet card"><h3>' + T("A decision that the form gives to the corporation") + "</h3>";
    if (r.gain_from_allocation === 0) {
      h += '<p class="small muted">' + T("The corporation divides the $50,000 minimum (line 153) and the $1,000,000 limit (line 165) between R&amp;D and pre-commercialization. For this claim, the two extreme decisions give the same total.") + "</p>";
    } else {
      var opt = function (key, title, desc) {
        var cc = r["cric_" + key + "_rd"], ff = r["federal_" + key + "_rd"];
        return '<button type="button" class="opt" role="radio" aria-checked="' + (sel === key ? "true" : "false") + '" data-decision="' + key + '"><span class="t">' + title + '</span><span class="d">' + desc + "</span><dl>" +
          "<dt>" + T("CRIC, R&amp;D (V.1)") + "</dt><dd>" + fmt(cc.credit_rd) + "</dd><dt>" + T("CRIC, pre-comm. (V.2)") + "</dt><dd>" + fmt(cc.credit_precomm) + "</dd><dt>" + T("SR&amp;ED credit") + "</dt><dd>" + fmt(ff.itc_total) +
          '</dd><dt class="sum">' + T("Total") + '</dt><dd class="sum">' + fmt(r["total_" + key + "_rd"]) + "</dd></dl></button>";
      };
      h += '<p class="small muted">' + T("The corporation divides the $50,000 minimum (line 153) and the $1,000,000 limit (line 165) between the two components. The Québec credit is the same. In this encoding the federal credit is not.") + "</p>" +
        '<div class="opts" role="radiogroup" aria-label="' + esc(T("Decision shown on this page")) + '">' +
        opt("high", T("R&amp;D component as high as possible"), T("Minimum to pre-commercialization first, limit to R&amp;D first. The budget tables use this decision for the limit.")) +
        opt("low", T("R&amp;D component as low as possible"), T("Minimum to R&amp;D first, limit to pre-commercialization first.")) + "</div>" +
        '<div class="note warn"><span class="tag">' + T("Open point I-3") + "</span><div><p>" +
        T("The difference of <strong>{0}</strong> exists only if amount V.2 is not assistance in respect of SR&amp;ED. This is a reading of the texts, not a confirmed rule. A tax specialist must confirm it before any use.", fmt(r.gain_from_allocation)) + "</p></div></div>";
    }
    h += "</div>";

    // what one more adds
    var w = whatIf(b, sel);
    if (w.length) {
      h += '<div class="sheet card"><h3>' + T("What one more adds to the total") + '</h3><div class="whatif">' + w.map(function (x) {
        return "<span>" + esc(x.label) + '</span><span class="num"><b>' + (x.add >= 0 ? "+" : "") + fmt(x.add) + '</b></span><span class="r">' + pct(x.rate) + "</span>";
      }).join("") + '</div><p class="small muted">' + T("Each case runs the engine again with the decision shown. The wages and the contract are also added to the federal claim. Equipment is not in the federal calculation.") + "</p></div>";
    }
    el.innerHTML = h;
    return [];
  }

  // ------------------------------------------------------------------ the worksheet

  function badge(status, english) {
    var cls = /^Choice/.test(english) ? "choice" : /^Example/.test(english) ? "example" : /^Secondary/.test(english) ? "secondary" : "";
    return '<span class="badge ' + cls + '">' + esc(status) + "</span>";
  }
  function ruleBox(ids, extra) {
    return '<div class="why-box">' + (extra ? "<p>" + extra + "</p>" : "") + ids.map(function (id) {
      var r = rule(id);
      return '<div class="rule"><span class="id">' + id + "</span><span>" + esc(r[0]) + " " + badge(r[2], r[4]) + '</span><span class="src">' + T("Source: {0}. Tests: {1}.", esc(r[1]), esc(r[3])) + "</span></div>";
    }).join("") + "</div>";
  }
  function amt(v, cls, color) {
    if (v == null) return '<td class="amt"></td>';
    return '<td class="amt ' + (v === 0 ? "zero " : "") + (cls || "") + '">' + (color ? '<span style="--c:var(--' + color + ')">' + fmt2(v) + "</span>" : fmt2(v)) + "</td>";
  }
  function ledger(id, title, sub, heads, rows) {
    var cols = heads.length + 3;
    var h = '<div class="sheet ws"><table class="ledger"><caption><h3>' + title + '</h3><span class="ref">' + sub + "</span></caption><thead><tr><th>" + T("Line") + "</th><th>" + T("What") + "</th><th>" + T("How it is computed") + "</th>" +
      heads.map(function (x) { return '<th class="num">' + x + "</th>"; }).join("") + "</tr></thead><tbody>";
    rows.forEach(function (r, i) {
      if (r.part) { h += '<tr class="part-row"><td colspan="' + cols + '">' + r.part + "</td></tr>"; return; }
      var key = id + i, open = allOpen || !!openRows[key];
      h += '<tr class="row' + (r.result ? " result-row" : "") + (open ? " open" : "") + '" data-key="' + key + '"><td><span class="line">' + r.line + '</span></td><td class="what"><button type="button" class="tog" aria-expanded="' + open + '">' + r.what +
        '</button></td><td class="how">' + r.how + "</td>";
      if (heads.length === 2) {
        if (r.both != null) h += '<td class="amt' + (r.both === 0 ? " zero" : "") + '" colspan="2" style="text-align:center">' + fmt2(r.both) + "</td>";
        else h += amt(r.a, "", r.result ? "qc" : null) + amt(r.b, "", r.result ? "pc" : null);
      } else h += amt(r.v, "", r.result ? r.color : null);
      h += "</tr>";
      h += '<tr class="why"' + (open ? "" : " hidden") + '><td></td><td colspan="' + (cols - 1) + '">' + ruleBox(r.rules || [], r.extra) + "</td></tr>";
    });
    return h + "</tbody></table></div>";
  }

  function renderWorksheet(b) {
    var el = $("ws-body"), r = last;
    if (!r.ok) { el.innerHTML = '<div class="sheet card"><p class="muted">' + T("The engine refuses this claim: there is no worksheet. See the reasons beside the claim.") + "</p></div>"; return; }
    var sel = state.decision, other = sel === "high" ? "low" : "high";
    var c = r["cric_" + sel + "_rd"], f = r["federal_" + sel + "_rd"], d = c.detail, fd = f.detail, x = b.input;
    var days = b.days;
    var two = function (fa, fb) { return [fa, fb].filter(Boolean).join("<br>"); };
    var decisionNote = T("This is a decision of the corporation. The page computes the two extreme decisions: see the result.");
    var highName = T("R&amp;D component as high as possible"), lowName = T("R&amp;D component as low as possible");
    var rows = [
      { part: T("Parts 2 and 3. Wages and determined amounts, from the employee lines") },
      { line: "59 · 60", what: T("Eligible wages"), how: T("Total of column H: for each employee line, the wages for the activity less the reductions"), a: c.eligible_wages_rd, b: c.eligible_wages_precomm, rules: ["Q2"] },
      { line: "79 · 80", what: T("Determined amounts"), how: T("Total of column O: for each line, {0} × days employed ÷ 365 × wages for the activity ÷ total wages, and not more than column H", fmt(c.base_amount)),
        a: c.determined_rd, b: c.determined_precomm, rules: ["Q3", "Q4", "Q5", "Q6"], extra: T("The columns of each employee line are in the table below the worksheet.") },
      { part: T("Part 5. Expenditures before the threshold") },
      { line: "110–121", what: T("Contracts that count"), how: two(x.contracts_rd ? T("A: ({0} − {1}) × 50%", fmt(x.contracts_rd), fmt(x.contract_reductions_rd)) : "", x.contracts_precomm ? T("B: ({0} − {1}) × 50%", fmt(x.contracts_precomm), fmt(x.contract_reductions_precomm)) : "") || T("Half of the arm's-length contracts, after their reductions"),
        a: d.contracts_counted_rd, b: d.contracts_counted_precomm, rules: ["Q7"] },
      { line: "125–131", what: T("Equipment that counts"), how: two(x.capital_rd ? T("A: {0} − {1}", fmt(x.capital_rd), fmt(x.capital_reductions_rd)) : "", x.capital_precomm ? T("B: {0} − {1}", fmt(x.capital_precomm), fmt(x.capital_reductions_precomm)) : "") || T("The cost of new equipment, after its reductions"),
        a: d.capital_counted_rd, b: d.capital_counted_precomm, rules: ["Q8"] },
      { line: "138", what: T("Expenditures before the threshold"), how: T("Wages + contracts + equipment"), a: c.before_threshold_rd, b: c.before_threshold_precomm, rules: ["Q2", "Q7", "Q8"] },
      { part: T("Part 6. Exclusion threshold") },
      { line: "149", what: T("Minimum"), how: T("$50,000 × {0} days ÷ 365", days), both: c.minimum_amount, rules: ["Q9"] },
      { line: "150", what: T("Total of the determined amounts"), how: T("Line 79 + line 80"), both: c.determined_rd + c.determined_precomm, rules: ["Q10"] },
      { line: "151", what: T("Exclusion threshold"), how: d.determined_applies ? T("The greater of line 149 and line 150: the determined amounts apply") : T("The greater of line 149 and line 150: the minimum applies"), both: c.threshold, rules: ["Q10"] },
      { line: "153", what: T("Threshold of each component"), how: d.determined_applies ? T("Each component takes its own determined amounts (lines 79 and 80)")
          : d.minimum_to_rd_first ? T("The corporation divides the minimum: R&amp;D first, up to the expenditures of the component") : T("The corporation divides the minimum: pre-commercialization first, up to the expenditures of the component"),
        a: c.threshold_rd, b: c.threshold_precomm, rules: d.determined_applies ? ["Q11"] : ["Q12"], extra: d.determined_applies ? "" : decisionNote },
      { line: "156", what: T("Expenditures above the threshold"), how: T("Line 138 − line 153"), a: c.expenditures_rd, b: c.expenditures_precomm, rules: ["Q10"] },
      { part: T("Part 7. Expenditures at the increased rate") },
      { line: "164", what: T("Limit"), how: days >= 357 ? T("$1,000,000, for a taxation year of 357 days or more") : T("$1,000,000 × {0} days ÷ 365, for a taxation year of less than 357 days", days), both: c.limit, rules: ["Q13", "Q14"] },
      { line: "167", what: T("Expenditures at the increased rate"), how: d.limit_to_precomm_first ? T("The corporation divides the limit: pre-commercialization first, up to the expenditures of line 156") : T("The corporation divides the limit: R&amp;D first, up to the expenditures of line 156"),
        a: c.increased_rate_rd, b: c.increased_rate_precomm, rules: ["Q15"], extra: decisionNote },
      { part: T("Part 8. Credit") },
      { line: "172 · 192", what: T("Credit at 30%"), how: T("Line 167 × 30%"), a: d.credit_30_rd, b: d.credit_30_precomm, rules: ["Q16"] },
      { line: "177 · 197", what: T("Credit at 20%"), how: T("(Line 156 − line 167) × 20%"), a: d.credit_20_rd, b: d.credit_20_precomm, rules: ["Q16"] },
      { line: "180 · 200", what: T("CRIC of each component"), how: T("Amount V.1 (code 112) and amount V.2 (code 113), when lines 179 and 199 are nil"), a: c.credit_rd, b: c.credit_precomm, rules: ["Q16"], result: true },
      { line: "V.1 + V.2", what: T("CRIC"), how: T("The two components together"), both: c.credit_total, rules: ["Q16"], result: true }
    ];
    var h = ledger("q", T("Québec: CRIC"), T("Form RD-1029.8.CR (2026-09), for a corporation that claims for itself"), ['<i class="sw qc"></i> ' + T("A: R&amp;D"), '<i class="sw pc"></i> ' + T("B: Pre-commercialization")], rows);

    // each employee line
    var MAXROWS = 60, er = "", shown = {}, count = 0;
    d.employees.forEach(function (e, i) {
      var g = b.groups[i];
      if (shown[g] || count >= MAXROWS) return;
      shown[g] = 1; count++;
      var s = state.employees[g], dd = s.days == null ? days : s.days;
      er += "<tr><td>" + (g + 1) + ". " + esc(s.label || T("Employee")) + (s.n > 1 ? ' <span class="ref">' + T("× {0} lines, amounts for one line", s.n) + "</span>" : "") + "</td><td>" + dd + "</td><td>" + fmt2(e.column_l) +
        "</td><td>" + fmt2(s.total) + "</td><td>" + fmt2(s.rd) + "</td><td>" + fmt2(e.h_rd) + '</td><td class="' + (e.o_rd_capped ? "cap" : "") + '">' + fmt2(e.o_rd) + (e.o_rd_capped ? " *" : "") +
        "</td><td>" + fmt2(s.pc) + "</td><td>" + fmt2(e.h_precomm) + '</td><td class="' + (e.o_precomm_capped ? "cap" : "") + '">' + fmt2(e.o_precomm) + (e.o_precomm_capped ? " *" : "") + "</td></tr>";
    });
    h += '<details class="sheet"' + (state.employees.length <= 6 ? " open" : "") + "><summary>" + T("The columns of each employee line (tables 2.1 and 2.2)") + "</summary>" +
      (er ? '<div class="ws"><table class="emp-table"><thead><tr><th>' + T("Row") + "</th><th>" + T("J: days employed") + "</th><th>" + T("L: {0} × J ÷ 365", fmt(c.base_amount)) + "</th><th>" + T("N: total wages") + "</th>" +
        '<th><i class="sw qc"></i> ' + T("E: R&amp;D wages") + "</th><th>" + T("H: after reductions") + "</th><th>" + T("O: determined amount") + '</th><th><i class="sw pc"></i> ' + T("E: pre-comm. wages") + "</th><th>" + T("H: after reductions") + "</th><th>" + T("O: determined amount") + "</th></tr></thead><tbody>" +
        er + '</tbody></table></div><p class="small muted" style="padding:8px 18px 12px">' + T("Column O = column L × column E ÷ column N, and not more than column H. An asterisk shows a column O that column H limits (open point I-4).") +
        (state.employees.length > MAXROWS ? " " + T("The first {0} rows are shown.", MAXROWS) : "") + "</p>"
        : '<p class="small muted" style="padding:10px 18px 14px">' + T("The claim has no employee line.") + "</p>") + "</details>";

    // federal
    var A = fd.capital_excess;
    var limitHow = A > 0 ? T("$6,000,000 × ($60,000,000 − {0}) ÷ $60,000,000", fmt(A)) : T("$6,000,000");
    if (days < 357) limitHow += " " + T("× {0} days ÷ 365", days);
    if (A > 0) limitHow += ". " + T("The taxable capital of the previous year is above $15,000,000");
    var incomeHow = (A > 0 ? T("$500,000 × ($60,000,000 − {0}) ÷ $60,000,000", fmt(A)) : T("$500,000")) + ". " +
      T("Taxable income of the previous year: {0}.", fmt(x.prior_year_taxable_income)) + " " + (f.is_qualifying_corporation ? T("The corporation is a qualifying corporation") : T("The corporation is not a qualifying corporation"));
    var frows = [
      { part: T("Qualified expenditures") },
      { line: "F3", what: T("Salary expenditure"), how: state.fed_link ? T("The total of the R&amp;D wages of the claim (your choice in the claim)") : T("The amount that you entered"), v: x.federal_salaries, rules: ["F3", "C4"] },
      { line: "F1", what: T("Prescribed proxy amount"), how: T("{0} of salary base × 55%", fmt(x.federal_salary_base)), v: f.prescribed_proxy_amount, rules: ["F1", "F2"] },
      { line: "F3", what: T("Arm's-length contracts that count"), how: T("{0} × 80%", fmt(x.federal_contracts_arm_length)), v: fd.contracts_counted, rules: ["F3"] },
      { line: "F3", what: T("Materials"), how: T("In full"), v: x.federal_materials, rules: ["F3"] },
      { line: "C1", what: T("Less: the R&amp;D component of the CRIC"), how: T("Amount V.1 of the Québec worksheet (line 180). It is provincial assistance"), v: -fd.provincial_assistance, rules: ["C1", "C2", "C3", "F4"],
        extra: T("Open points I-3 and I-5 are about this line: which part of the CRIC is assistance in respect of SR&amp;ED.") },
      { line: "F4", what: T("Less: other assistance"), how: T("Assistance in respect of SR&amp;ED that you entered"), v: -x.federal_other_assistance, rules: ["F4"] },
      { line: "QE", what: T("Qualified expenditures"), how: T("The total of the lines above, and not less than $0"), v: f.qualified_expenditures, rules: ["F3", "F4"] },
      { part: T("Credit") },
      { line: "F7", what: T("Expenditure limit"), how: limitHow, v: f.expenditure_limit, rules: ["F7", "F8", "F12"] },
      { line: "F6", what: T("Credit at 35%"), how: T("{0} (expenditures up to the limit) × 35%", fmt(fd.enhanced_base)), v: f.itc_enhanced, rules: ["F5", "F6"] },
      { line: "F5", what: T("Credit at 15%"), how: T("{0} (expenditures above the limit) × 15%", fmt(fd.basic_base)), v: f.itc_basic, rules: ["F5"] },
      { line: "ITC", what: T("SR&amp;ED investment tax credit"), how: T("The credit at 35% + the credit at 15%"), v: f.itc_total, rules: ["F5", "F6"], result: true, color: "fed" },
      { part: T("Refundable part") },
      { line: "F11", what: T("Qualifying income limit"), how: incomeHow, v: f.qualifying_income_limit, rules: ["F11"] },
      { line: "F9", what: T("Refundable part of the credit"), how: f.is_qualifying_corporation ? T("All of the 35% credit, and 40% of the 15% credit ({0})", fmt(fd.refund_of_basic)) : T("The 35% credit only: the corporation is not a qualifying corporation"),
        v: f.itc_refundable, rules: ["F9", "F10"], extra: T("This is the maximum. The part that the corporation uses against its tax of the year is not computed.") }
    ];
    h += ledger("f", T("Federal: SR&amp;ED investment tax credit"), T("Income Tax Act, sections 127 and 127.1. Proxy method, CCPC that is not associated"), ['<i class="sw fed"></i> ' + T("Amount")], frows);

    var trows = [
      { line: "V.1 + V.2", what: T("CRIC"), how: T("Québec worksheet"), v: c.credit_total, rules: ["Q16"] },
      { line: "ITC", what: T("SR&amp;ED credit"), how: T("Federal worksheet"), v: f.itc_total, rules: ["F5", "F6"] },
      { line: T("Total"), what: T("Total of the two credits"), how: T("With the decision shown: {0}", sel === "high" ? highName : lowName), v: r["total_" + sel + "_rd"], rules: ["C1"], result: true, color: "ink" },
      { line: T("Other"), what: T("Total with the other decision"), how: other === "high" ? highName : lowName, v: r["total_" + other + "_rd"], rules: ["C2", "C3"] },
      { line: "I-3", what: T("Difference between the two decisions"), how: T("It exists only if amount V.2 is not assistance in respect of SR&amp;ED"), v: r.gain_from_allocation, rules: ["C2"] }
    ];
    h += ledger("t", T("The two credits together"), T("Scope QuebecCcpcRdCredits"), [T("Amount")], trows);
    el.innerHTML = h;
  }

  // ------------------------------------------------------------------ checks

  var checks = { state: "idle", summary: null };
  var FIELD = { threshold: N("Exclusion threshold"), credit_total: N("CRIC"), credit_rd: N("CRIC, R&D component"), credit_precomm: N("CRIC, pre-commercialization component"),
    prescribed_proxy_amount: N("Proxy amount"), qualified_expenditures: N("Qualified expenditures"), itc_total: N("Federal credit") };
  // The sources of the official examples in cases.js.
  var CASE_SOURCES = [N("Québec budget 2025-2026, Innover pour prospérer, table 5 (project of $500,000)"), N("Québec budget 2025-2026, Innover pour prospérer, table 6 (project of $5,000,000)"),
    N("CRA, Assistance and Contract Payments Policy, appendix A.1"), N("CRA, Assistance and Contract Payments Policy, example 6.1")];
  var GROUPS = [["official", N("Official examples")], ["derived", N("Derived examples of the README")], ["refusal", N("One input outside the limits, for each rule that refuses")],
    ["edge", N("Ties and half cents")], ["sweep", N("The 350 generated cases of the Catala tests (same seeds)")], ["extra", N("More random cases, valid and not valid")]];

  function renderChecks() {
    var el = $("sec-checks"), s = checks.summary, h = "";
    h += '<div class="sheet card"><h3>' + T("The port against the Catala package") + "</h3>";
    if (checks.state === "idle" || checks.state === "loading") {
      h += '<p class="muted">' + (checks.state === "loading" ? T("Loading the cases…") : T("The cases are not loaded yet.")) + '</p><div><button class="btn primary" id="btn-run" type="button">' + T("Run the cases") + "</button></div>";
    } else if (checks.state === "missing") {
      h += '<div class="note crit"><span class="tag">' + T("Not run") + "</span><div><p>" + T("The file cases.js is not beside this page. Write it with <code>python3 web/gen_cases.py</code>, or run <code>node web/verify.js</code>.") + "</p></div></div>";
    } else {
      var data = window.QC_CASES, fail = s.total - s.pass;
      h += '<p><strong class="' + (fail ? "failmark" : "okmark") + '">' + (fail ? T("{0} of {1} cases do not agree", fail, s.total) : T("{0} of {0} cases agree, to the cent", s.total)) + "</strong>" +
        '<span class="muted"> ' + T("in {0} ms, in this browser. {1} are cases that the two engines refuse.", s.ms, s.refused) + "</span></p>" +
        '<div class="wall" aria-hidden="true">' + s.results.map(function (x) { return '<i class="cell ' + (x.pass ? (x.refused ? "no" : "ok") : "fail") + '" title="' + esc(x.id) + '"></i>'; }).join("") + "</div>" +
        '<p class="small muted"><i class="cell ok" style="display:inline-block"></i> ' + T("same amounts") + ' &nbsp; <i class="cell no" style="display:inline-block"></i> ' + T("refused by the two engines") +
        ' &nbsp; <i class="cell fail" style="display:inline-block"></i> ' + T("difference") + "</p>" +
        '<div class="kv">' + GROUPS.map(function (g) {
          var x = s.groups[g[0]]; return x ? "<span>" + T(g[1]) + '</span><span class="v">' + T("{0} of {1}", x.pass, x.total) + "</span>" : "";
        }).join("") + "</div>";
      if (fail) h += '<div class="note crit"><span class="tag">' + T("Difference") + "</span><div>" + s.results.filter(function (x) { return !x.pass; }).slice(0, 5).map(function (x) { return "<p>" + esc(x.id + ": " + x.diffs[0]) + "</p>"; }).join("") + "</div></div>";
      h += '<p class="small muted">' + T("Expected results: the Python package that Catala generates for version {0} ({1}).", esc(data.meta.engine_version), esc(data.meta.package)) + "</p>" +
        '<div><button class="btn" id="btn-run" type="button">' + T("Run the cases again") + "</button></div>";
    }
    h += '<div class="note"><span class="tag">' + T("What it proves") + "</span><div><p>" + T("Agreement finds errors of the port. It does not find reading errors of the law: the Catala rules have their own limits, and no tax specialist has reviewed them yet.") + "</p></div></div></div>";

    h += '<div class="sheet card"><h3>' + T("The official examples") + "</h3>";
    if (checks.state === "done") {
      var rowsH = "", n = 0, okN = 0;
      window.QC_CASES.cases.filter(function (c) { return c.printed; }).forEach(function (c) {
        var r = QC[c.scope](window.QC_VERIFY.expand(c, window.QC_CASES.employee_columns));
        Object.keys(c.printed).forEach(function (k, i, all) {
          var got = r.ok ? Math.round(r[k] / 100) : null, ok = got === c.printed[k];
          n++; if (ok) okN++;
          rowsH += "<tr>" + (i === 0 ? '<td rowspan="' + all.length + '">' + esc(T(c.source)) + "</td>" : "") + "<td>" + esc(FIELD[k] ? T(FIELD[k]) : k) + '</td><td class="num">' + dollars(c.printed[k]) +
            '</td><td class="num">' + (got == null ? T("refused") : dollars(got)) + '</td><td class="num ' + (ok ? "okmark" : "failmark") + '">' + (ok ? "✓" : "✗") + "</td></tr>";
        });
      });
      h += '<p><strong class="' + (okN === n ? "okmark" : "failmark") + '">' + T("{0} of {1} printed amounts", okN, n) + '</strong><span class="muted"> ' + T("are the amounts of this page, to the dollar.") + "</span></p>" +
        '<div style="overflow-x:auto"><table class="plain"><thead><tr><th>' + T("Source") + "</th><th>" + T("Amount") + '</th><th class="num">' + T("Printed") + '</th><th class="num">' + T("This page") + "</th><th></th></tr></thead><tbody>" + rowsH + "</tbody></table></div>" +
        '<p class="small muted">' + T("An official example exists only for a full year of 365 days, with wages and equipment, no reductions, and a threshold above the $50,000 minimum. The other paths follow the form and the Act, with hand calculations as tests.") + "</p>";
    } else h += '<p class="muted">' + T("The table shows after the cases run.") + "</p>";
    h += "</div>";
    el.innerHTML = h;
  }
  function runChecks() {
    function go() {
      if (!window.QC_CASES || !window.QC_VERIFY) { checks.state = "missing"; renderChecks(); return; }
      checks.summary = window.QC_VERIFY.runAll(window.QC_CASES);
      checks.state = "done";
      renderChecks();
    }
    if (window.QC_CASES) { go(); return; }
    checks.state = "loading"; renderChecks();
    var s = document.createElement("script");
    s.src = "cases.js";
    s.onload = go;
    s.onerror = function () { checks.state = "missing"; renderChecks(); };
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ limits

  function renderLimits() {
    var r = last, i3 = false, i4 = false, i5 = false;
    if (r && r.ok) {
      var c = r["cric_" + state.decision + "_rd"];
      i3 = r.gain_from_allocation > 0;
      i4 = c.detail.employees.some(function (e) { return e.o_rd_capped || e.o_precomm_capped; });
      i5 = c.credit_rd > 0 && c.detail.contracts_counted_rd + c.detail.capital_counted_rd > 0;
    }
    var applies = function (b) { return r && r.ok ? (b ? ' <span class="badge choice">' + T("applies to this claim") + "</span>" : ' <span class="badge">' + T("does not apply to this claim") + "</span>") : ""; };
    var h = '<div class="sheet card"><h3>' + T("Not covered, and not detected") + '</h3><p class="small muted">' + T("The engine cannot see these cases in the amounts. Mark each one that applies to the claim.") + '</p><div class="checks-list">' +
      NOT_COVERED.map(function (n) {
        return '<label class="check"><input type="checkbox" data-flag="' + n[0] + '"' + (state.flags[n[0]] ? " checked" : "") + "><span>" + esc(T(n[1])) + "</span></label>";
      }).join("") + "</div></div>";
    h += '<div class="sheet card"><h3>' + T("Open points for a tax specialist") + "</h3>" +
      '<div class="rule"><span class="id">I-3</span><span>' + T("Is amount V.2 assistance in respect of SR&amp;ED? The answer changes the federal credit when a corporation has the two components.") + applies(i3) + "</span></div>" +
      '<div class="rule"><span class="id">I-4</span><span>' + T("Column O of the form and the text of the Act can differ for an employee with large reductions. The page follows the form.") + applies(i4) + "</span></div>" +
      '<div class="rule"><span class="id">I-5</span><span>' + T("Which part of amount V.1 reduces the federal expenditures, when it contains a credit for equipment or for contracts? The page subtracts all of it.") + applies(i5) + "</span></div>" +
      '<h3 style="margin-top:6px">' + T("Amounts that you must make final") + "</h3><ul>" + FINAL_AMOUNTS.map(function (t) { return "<li>" + esc(T(t)) + "</li>"; }).join("") + "</ul></div>";
    h += '<div class="sheet card"><h3>' + T("Refused: an error, not an amount") + "</h3><ul>" + REFUSED.map(function (t) { return "<li>" + esc(T(t)) + "</li>"; }).join("") +
      '</ul><p class="small muted">' + T("The page does not check that a corporation can claim, and it does not make the forms and the documents of a claim. See docs/CLAIM_FILE.md and docs/STATUS.md in the project.") + "</p></div>";
    $("sec-limits").innerHTML = h;
  }

  // ------------------------------------------------------------------ share, save, Python

  function caseJson() {
    var o = JSON.parse(JSON.stringify(state));
    delete o.example;
    o.employees.forEach(function (e) { delete e.open; });
    return JSON.stringify({ qc_credits_case: 1, amounts: "integer cents", "case": o }, null, 2);
  }
  function pyMoney(c) { return 'Money("' + pyPlain(c) + '")'; }
  /** The script is code: it is in English in the two languages of the page. */
  function pythonScript(b) {
    var x = b.input, r = last, sel = state.decision;
    var L = [];
    L.push('"""Written by the qc-credits web page. It runs the same claim with the Python package');
    L.push("that Catala generates, and compares the amounts with the amounts of the page.");
    L.push("");
    L.push("Run from the project folder, with Python 3.12 or later:");
    L.push("    python3 claim.py");
    L.push('"""');
    L.push("import os");
    L.push("import sys");
    L.push("");
    L.push('ROOT = os.getcwd()');
    L.push('TARGET = os.path.join(ROOT, "catala", "_target", "python")');
    L.push('if not os.path.isdir(os.path.join(TARGET, "qc_credits")):');
    L.push('    TARGET = os.path.join(ROOT, "dist", "python")');
    L.push('sys.path[:0] = [TARGET, os.path.join(TARGET, "libcatala")]');
    L.push("");
    L.push("import qc_credits                                                 # noqa: E402");
    L.push("");
    L.push('qc_credits.__path__.append(os.path.join(TARGET, "libcatala"))');
    L.push("");
    L.push("from catala_runtime import Array, Bool, Date, Integer, Money    # noqa: E402");
    L.push("from qc_credits.Cric import Employee                             # noqa: E402");
    L.push("from qc_credits.Rd_credits import QuebecCcpcRdCreditsIn, quebec_ccpc_rd_credits  # noqa: E402");
    L.push("");
    L.push("");
    L.push("def line(total, days, rd, red_rd, pc, red_pc):");
    L.push('    """One line of tables 2.1 and 2.2 of form RD-1029.8.CR."""');
    L.push("    return Employee(wages_total=Money(total), days_employed=Integer(days), wages_rd=Money(rd), reductions_rd=Money(red_rd),");
    L.push("                    wages_precomm=Money(pc), reductions_precomm=Money(red_pc))");
    L.push("");
    L.push("");
    L.push("employees = []");
    state.employees.forEach(function (e) {
      var n = Math.max(0, e.n | 0), d = e.days == null ? b.days : e.days;
      if (!n) return;
      L.push("employees += [line(" + ['"' + pyPlain(e.total) + '"', d, '"' + pyPlain(e.rd) + '"', '"' + pyPlain(e.red_rd) + '"', '"' + pyPlain(e.pc) + '"', '"' + pyPlain(e.red_pc) + '"'].join(", ") +
        ") for _ in range(" + n + ")]" + (e.label ? "  # " + e.label.replace(/[\r\n]/g, " ") : ""));
    });
    L.push("");
    L.push("result = quebec_ccpc_rd_credits(QuebecCcpcRdCreditsIn(");
    L.push("    tax_year_start_in=Date((" + [+x.tax_year_start.slice(0, 4), +x.tax_year_start.slice(5, 7), +x.tax_year_start.slice(8, 10)].join(", ") + ")),");
    L.push("    days_in_tax_year_in=Integer(" + x.days_in_tax_year + "),");
    L.push("    is_associated_in=Bool(" + (x.is_associated ? "True" : "False") + "),");
    L.push("    employees_in=Array(employees),");
    ["contracts_rd", "contract_reductions_rd", "contracts_precomm", "contract_reductions_precomm", "capital_rd", "capital_reductions_rd", "capital_precomm", "capital_reductions_precomm",
      "federal_salaries", "federal_salary_base", "federal_contracts_arm_length", "federal_materials", "federal_capital", "federal_other_assistance",
      "prior_year_taxable_capital", "prior_year_taxable_income"].forEach(function (k) { L.push("    " + k + "_in=" + pyMoney(x[k]) + ","); });
    L.push("))");
    L.push("");
    if (r.ok) {
      var c = "cric_" + sel + "_rd", f = "federal_" + sel + "_rd";
      L.push("# The amounts of the web page, in cents, for the decision \"" + (sel === "high" ? "R&D component as high as possible" : "R&D component as low as possible") + "\".");
      L.push("page = [");
      [["CRIC, R&D component (V.1)", "result." + c + ".credit_rd", r[c].credit_rd], ["CRIC, pre-commercialization (V.2)", "result." + c + ".credit_precomm", r[c].credit_precomm],
        ["Exclusion threshold (line 151)", "result." + c + ".threshold", r[c].threshold], ["Federal qualified expenditures", "result." + f + ".qualified_expenditures", r[f].qualified_expenditures],
        ["SR&ED credit", "result." + f + ".itc_total", r[f].itc_total], ["Refundable part", "result." + f + ".itc_refundable", r[f].itc_refundable],
        ["Total of the two credits", "result.total_" + sel + "_rd", r["total_" + sel + "_rd"]], ["Total with the other decision", "result.total_" + (sel === "high" ? "low" : "high") + "_rd", r["total_" + (sel === "high" ? "low" : "high") + "_rd"]]
      ].forEach(function (row) { L.push('    ("' + row[0] + '", ' + row[1] + ", " + row[2] + "),"); });
      L.push("]");
      L.push("same = True");
      L.push("for label, value, expected in page:");
      L.push("    ok = int(value) == expected");
      L.push("    same = same and ok");
      L.push('    print(f"  {label:<36}{int(value) / 100:>16,.2f}   {\'same as the page\' if ok else \'PAGE: \' + format(expected / 100, \',.2f\')}")');
      L.push('sys.exit(0 if same else "The package and the page do not agree.")');
    } else {
      L.push("# The web page refuses this claim. The package must give an error on the call above.");
      L.push('sys.exit("The package gave an amount for a claim that the page refuses.")');
    }
    return L.join("\n") + "\n";
  }

  function toast(text) {
    var t = document.createElement("div");
    t.className = "toast"; t.setAttribute("role", "status"); t.textContent = text;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1800);
  }
  function copy(text, done) {
    var fallback = function () {
      var ta = $("dlg-text");
      if (ta) { ta.focus(); ta.select(); try { document.execCommand("copy"); toast(done); return; } catch (e) { /* select only */ } }
      toast(T("Select the text and copy it"));
    };
    try { navigator.clipboard.writeText(text).then(function () { toast(done); }, fallback); } catch (e) { fallback(); }
  }
  function openShare(mode) {
    var b = build(state), isPy = mode === "py";
    var text = isPy ? pythonScript(b) : caseJson();
    $("dlg-body").innerHTML = '<h3 id="dlg-title">' + T("Share or save the claim") + "</h3>" +
      '<div class="row" role="group" aria-label="' + esc(T("Format")) + '"><button class="btn" type="button" data-mode="json" aria-pressed="' + !isPy + '">' + T("The claim, as data") + "</button>" +
      '<button class="btn" type="button" data-mode="py" aria-pressed="' + isPy + '">' + T("Python, for the Catala package") + "</button></div>" +
      '<p class="small muted">' + (isPy ? T("This script runs the claim with the Python package that Catala generates, and compares each amount with this page. Save it as claim.py in the project folder.")
        : T("Copy this text to keep the claim or to send it. To open a claim, paste its text here and select Load.")) + "</p>" +
      '<textarea id="dlg-text" spellcheck="false" aria-label="' + esc(isPy ? T("Python script") : T("The claim as data")) + '"' + (isPy ? " readonly" : "") + "></textarea>" +
      '<div class="row"><button class="btn primary" type="button" data-do="copy">' + T("Copy") + "</button>" +
      (isPy ? "" : '<button class="btn" type="button" data-do="load">' + T("Load the text above") + "</button>") +
      (!framed && !isPy ? '<button class="btn" type="button" data-do="link">' + T("Copy a link to this claim") + "</button>" : "") +
      (!framed ? '<button class="btn" type="button" data-do="download">' + T("Download") + "</button>" : "") +
      '<button class="btn sp" type="button" data-do="close">' + T("Close") + '</button></div><p class="small failmark" id="dlg-err" role="alert"></p>';
    $("dlg-text").value = text;
    $("dlg").dataset.mode = isPy ? "py" : "json";
    if (!$("dlg").open) $("dlg").showModal();
  }
  function wireDialog() {
    $("dlg").addEventListener("click", function (ev) {
      if (ev.target === $("dlg")) { $("dlg").close(); return; }
      var btn = ev.target.closest("button");
      if (!btn) return;
      if (btn.dataset.mode) { openShare(btn.dataset.mode); return; }
      var act = btn.dataset.do, text = $("dlg-text").value, isPy = $("dlg").dataset.mode === "py";
      if (act === "close") $("dlg").close();
      else if (act === "copy") copy(text, T("Copied"));
      else if (act === "link") copy(location.href.split("#")[0] + "#c=" + b64(JSON.stringify(state)), T("Link copied"));
      else if (act === "download") {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([text], { type: isPy ? "text/x-python" : "application/json" }));
        a.download = isPy ? "claim.py" : "qc-credits-claim.json";
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      } else if (act === "load") {
        var s = null;
        try { var o = JSON.parse(text); s = sanitize(o && o.qc_credits_case ? o["case"] : o); } catch (e) { s = null; }
        if (!s) { $("dlg-err").textContent = T("The text is not a claim of this page. Paste the text that the Copy button gave."); return; }
        state = s; state.example = null; $("dlg").close(); $("example").value = ""; renderClaim(); update(); toast(T("Claim loaded"));
      }
    });
  }

  // ------------------------------------------------------------------ update

  function update() {
    var b = build(state);
    last = QC.combined(b.input);
    refreshClaimDerived(b);
    var bad = renderResult(b);
    var top = $("top-total");
    top.classList.toggle("refused", !last.ok);
    top.innerHTML = last.ok ? "<small>" + T("Total") + "</small><b>" + fmt(last["total_" + state.decision + "_rd"]) + "</b>" : "<small>" + T("No amount") + "</small><b>" + T("Refused") + "</b>";
    markBad(bad);
    renderWorksheet(b);
    renderLimits();
    $("btn-openall").textContent = allOpen ? T("Hide the rules") : T("Show all the rules");
    save();
  }

  /** The text that is in index.html: each element with data-t has its English text as the key. */
  var staticText = [];
  function applyLanguage() {
    document.documentElement.lang = LANG;
    if (!staticText.length) document.querySelectorAll("[data-t]").forEach(function (el) { staticText.push([el, el.innerHTML.trim()]); });
    staticText.forEach(function (p) { p[0].innerHTML = T(p[1]); });
    document.title = T("qc-credits worksheet");
    $("example").innerHTML = '<option value="">' + T("Load an example…") + "</option>" + EXAMPLES.map(function (e) { return '<option value="' + e.id + '">' + esc(T(e.name)) + "</option>"; }).join("");
    $("example").setAttribute("aria-label", T("Load an example"));
    $("btn-theme").setAttribute("aria-label", T("Switch between light and dark"));
    $("btn-theme").title = T("Light or dark");
    $("top-total").setAttribute("aria-label", T("Go to the result"));
    var other = LANG === "fr" ? "EN" : "FR";
    $("btn-lang").textContent = other;
    $("btn-lang").setAttribute("aria-label", LANG === "fr" ? "Switch to English" : "Passer au français");
    $("btn-lang").title = LANG === "fr" ? "English" : "Français";
    $("btn-lang").setAttribute("lang", LANG === "fr" ? "en" : "fr");
    $("foot-engine").textContent = T("qc-credits {0}. The Catala files of the project are the reference. This page computes in your browser: it sends no amount to a server.", QC.VERSION);
  }
  function setLanguage(lang, keepExample) {
    LANG = lang === "fr" && window.QC_FR ? "fr" : "en";
    try { localStorage.setItem(LANGKEY, LANG); } catch (e) { /* convenience */ }
    // An example that the user did not change takes the labels of the new language.
    if (!keepExample && state && state.example) { var d = state.decision, fl = state.flags; loadExample(state.example); state.decision = d; state.flags = fl; }
    applyLanguage();
    renderClaim();
    update();
    renderChecks();
  }

  function init() {
    LANG = pickLang() === "fr" && window.QC_FR ? "fr" : "en";
    boot();
    var sel = $("example");
    sel.addEventListener("change", function () { if (!sel.value) return; loadExample(sel.value); openRows = {}; renderClaim(); update(); sel.value = ""; });
    if (framed) $("btn-print").hidden = true;
    $("btn-print").addEventListener("click", function () { window.print(); });
    $("btn-share").addEventListener("click", function () { openShare("json"); });
    $("btn-lang").addEventListener("click", function () { setLanguage(LANG === "fr" ? "en" : "fr"); });
    $("btn-theme").addEventListener("click", function () {
      var root = document.documentElement;
      var dark = root.dataset.theme ? root.dataset.theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
      root.dataset.theme = dark ? "light" : "dark";
      try { localStorage.setItem(THEME, root.dataset.theme); } catch (e) { /* convenience */ }
    });
    try { var t = localStorage.getItem(THEME); if ((t === "dark" || t === "light") && !document.documentElement.dataset.theme) document.documentElement.dataset.theme = t; } catch (e) { /* convenience */ }

    $("result").addEventListener("click", function (ev) {
      var f = ev.target.closest("[data-focus]"), d = ev.target.closest("[data-decision]");
      if (f) focusPath(f.dataset.focus);
      if (d) { state.decision = d.dataset.decision; update(); var again = document.querySelector('[data-decision="' + state.decision + '"]'); if (again) again.focus(); }
    });
    var tip = $("tip");
    function showTip(ev) {
      var s = ev.target.closest && ev.target.closest("[data-tip]");
      if (!s) { tip.hidden = true; return; }
      tip.textContent = s.dataset.tip; tip.hidden = false;
      var box = s.getBoundingClientRect(), x = ev.clientX || box.left + box.width / 2, y = box.top;
      tip.style.left = Math.max(8, Math.min(window.innerWidth - tip.offsetWidth - 8, x - tip.offsetWidth / 2)) + "px";
      tip.style.top = Math.max(8, y - tip.offsetHeight - 8) + "px";
    }
    $("result").addEventListener("mousemove", showTip);
    $("result").addEventListener("focusin", showTip);
    $("result").addEventListener("mouseleave", function () { tip.hidden = true; });
    $("result").addEventListener("focusout", function () { tip.hidden = true; });

    $("ws-body").addEventListener("click", function (ev) {
      var row = ev.target.closest("tr.row");
      if (!row || allOpen) return;
      var key = row.dataset.key;
      openRows[key] = !openRows[key];
      row.classList.toggle("open", openRows[key]);
      row.querySelector(".tog").setAttribute("aria-expanded", String(!!openRows[key]));
      row.nextElementSibling.hidden = !openRows[key];
    });
    $("btn-openall").addEventListener("click", function () { allOpen = !allOpen; if (!allOpen) openRows = {}; update(); });
    $("sec-limits").addEventListener("change", function (ev) {
      var k = ev.target.dataset.flag;
      if (!k) return;
      if (ev.target.checked) state.flags[k] = true; else delete state.flags[k];
      update();
    });
    $("sec-checks").addEventListener("click", function (ev) { if (ev.target.id === "btn-run") runChecks(); });

    wireClaim();
    wireDialog();
    // The labels of a saved example are in the language in which it was loaded: load it again in the language of the page.
    if (state.example) { var d0 = state.decision, f0 = state.flags; loadExample(state.example); state.decision = d0; state.flags = f0; }
    applyLanguage();
    renderClaim();
    update();
    renderChecks();
    setTimeout(runChecks, 400);
  }

  init();
})();
