/* qc-credits, JavaScript port of the three Catala modules.
 *
 *   catala/src/cric.catala_en          -> QC.cric
 *   catala/src/sred_federal.catala_en  -> QC.federal
 *   catala/src/rd_credits.catala_en    -> QC.combined
 *
 * This file is a port, not generated code. The Catala files are the reference.
 * `node web/verify.js` compares this port with the Python package that Catala
 * generates, to the cent, on the cases of web/cases.js. Run it after each edit
 * of a file in catala/src/.
 *
 * Arithmetic is the arithmetic of the Catala runtime:
 *   - money is an integer number of cents;
 *   - a ratio is an exact fraction;
 *   - money x ratio is rounded to the nearest cent, half away from zero.
 * All amounts in and out are integer cents (JavaScript numbers).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.QC = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var VERSION = "0.3";
  // Québec basic personal amount, by calendar year in which the taxation year begins (form column I).
  var BASE_AMOUNT = { 2025: 1857100, 2026: 1895200 };
  var C = {
    CRIC_START_AFTER: "2025-03-25",
    FED_START_AFTER: "2024-12-15",
    MAX_DAYS: 371,
    FULL_LIMIT_DAYS: 357,
    MINIMUM: 5000000,            // $50,000
    CRIC_LIMIT: 100000000,       // $1,000,000
    FED_LIMIT: 600000000,        // $6,000,000
    FED_CAPITAL_FLOOR: 1500000000,   // $15,000,000
    FED_CAPITAL_SPAN: 6000000000,    // $60,000,000
    FED_INCOME_LIMIT: 50000000   // $500,000
  };

  // ---- money arithmetic -------------------------------------------------

  function big(v) {
    if (typeof v === "bigint") return v;
    if (typeof v !== "number" || !Number.isFinite(v) || Math.floor(v) !== v) {
      throw new TypeError("amount is not an integer number of cents: " + v);
    }
    return BigInt(v);
  }

  // cents x (num / den), rounded half away from zero. den > 0.
  function mulRat(cents, num, den) {
    var n = big(cents) * big(num), d = big(den);
    var neg = n < 0n;
    if (neg) n = -n;
    var q = (2n * n + d) / (2n * d);
    return neg ? -q : q;
  }
  function bmin(a, b) { return a < b ? a : b; }
  function bmax(a, b) { return a > b ? a : b; }
  function num(b) { return Number(b); }

  // ---- refusals ---------------------------------------------------------

  // A refusal is a reason for which the engine gives no amount.
  function refusal(code, text, where, source) {
    return { code: code, text: text, where: where || null, source: source || null };
  }

  function isIsoDate(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + "T00:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }

  function pairOk(amount, reduction) {
    return amount >= 0 && reduction >= 0 && reduction <= amount;
  }

  function cricRefusals(x) {
    var out = [];
    var limit = x.expenditure_limit === undefined ? C.CRIC_LIMIT : x.expenditure_limit;
    if (!isIsoDate(x.tax_year_start)) {
      out.push(refusal("date", "The first day of the taxation year is not a date.", "tax_year_start"));
      return out;
    }
    if (!(x.tax_year_start > C.CRIC_START_AFTER)) {
      out.push(refusal("old_regime",
        "The taxation year begins on or before 25 March 2025. The CRIC applies to taxation years that begin after that date.",
        "tax_year_start", "Rule Q1. Form RD-1029.8.CR, page 1; S.Q. 2025, c. 35, s. 94, par. 2"));
    }
    if (!(x.days_in_tax_year >= 1 && x.days_in_tax_year <= C.MAX_DAYS)) {
      out.push(refusal("days_year",
        "The taxation year must have 1 to 371 days (53 weeks at most).", "days_in_tax_year",
        "cric.catala_en, section 4"));
    }
    if (!(limit >= 0 && limit <= C.CRIC_LIMIT)) {
      out.push(refusal("cric_limit", "The expenditure limit must be between $0 and $1,000,000.",
        "expenditure_limit", "Rule Q13. Form line 160"));
    }
    var year = Number(x.tax_year_start.slice(0, 4));
    if (x.tax_year_start > C.CRIC_START_AFTER && !(year in BASE_AMOUNT)) {
      out.push(refusal("no_parameter",
        "No basic personal amount is encoded for a taxation year that begins in " + year +
        ". The parameter must be added each year.", "tax_year_start",
        "Rule Q3. Taxation Act s. 1029.8.21.16.11 al. 2 a)"));
    }
    var pairs = [
      ["contracts_rd", "contract_reductions_rd", "R&D contracts"],
      ["contracts_precomm", "contract_reductions_precomm", "Pre-commercialization contracts"],
      ["capital_rd", "capital_reductions_rd", "R&D equipment"],
      ["capital_precomm", "capital_reductions_precomm", "Pre-commercialization equipment"]
    ];
    pairs.forEach(function (p) {
      if (!pairOk(x[p[0]], x[p[1]])) {
        out.push(refusal("pair", p[2] + ": the amount cannot be negative, and its reductions cannot be more than the amount.",
          p[0], "cric.catala_en, section 4"));
      }
    });
    (x.employees || []).forEach(function (e, i) {
      var n = "Employee line " + (i + 1) + ": ";
      var w = "employees." + i;
      if (!(e.days_employed >= 0 && e.days_employed <= x.days_in_tax_year)) {
        out.push(refusal("emp_days", n + "the days employed must be between 0 and the days of the taxation year (" +
          x.days_in_tax_year + ").", w + ".days_employed", "Form column J"));
      }
      if (!pairOk(e.wages_rd, e.reductions_rd)) {
        out.push(refusal("emp_rd", n + "the R&D wages cannot be negative, and their reductions cannot be more than the wages.",
          w + ".reductions_rd", "Form table 2.1, columns E to H"));
      }
      if (!pairOk(e.wages_precomm, e.reductions_precomm)) {
        out.push(refusal("emp_pc", n + "the pre-commercialization wages cannot be negative, and their reductions cannot be more than the wages.",
          w + ".reductions_precomm", "Form table 2.2, columns E to H"));
      }
      if (!(e.wages_rd + e.wages_precomm <= e.wages_total)) {
        out.push(refusal("emp_total", n + "the wages for the two activities are more than the total wages of the employee.",
          w + ".wages_total", "Form columns M and N"));
      }
    });
    return out;
  }

  function federalRefusals(x) {
    var out = [];
    if (!isIsoDate(x.tax_year_start)) {
      out.push(refusal("date", "The first day of the taxation year is not a date.", "tax_year_start"));
      return out;
    }
    if (!(x.tax_year_start > C.FED_START_AFTER)) {
      out.push(refusal("fed_old_year",
        "The taxation year begins on or before 15 December 2024. The $6,000,000 limit applies to later years.",
        "tax_year_start", "Rule F12. Secondary source"));
    }
    if (!(x.days_in_tax_year >= 1 && x.days_in_tax_year <= C.MAX_DAYS)) {
      out.push(refusal("days_year", "The taxation year must have 1 to 371 days (53 weeks at most).",
        "days_in_tax_year", "sred_federal.catala_en, section 2"));
    }
    if (x.is_associated) {
      out.push(refusal("associated",
        "The corporation is associated with another corporation. Associated corporations divide the limits by agreement, and this is not encoded.",
        "is_associated", "Income Tax Act s. 127(10.21) to (10.4)"));
    }
    if (x.capital !== 0) {
      out.push(refusal("fed_capital",
        "Federal capital expenditures are not covered. Their refund rule is different.",
        "federal_capital", "Income Tax Act s. 127(9), s. 127.1(2), (2.01)"));
    }
    if (!(x.salary_base >= 0 && x.salary_base <= x.salaries)) {
      out.push(refusal("fed_base",
        "The federal salary base cannot be negative or more than the federal salary expenditure.",
        "federal_salary_base", "Rule F2. CRA, Prescribed Proxy Amount Policy, s. 4.0"));
    }
    var nonneg = [
      ["contracts_arm_length", "federal_contracts_arm_length", "The federal arm's-length contracts"],
      ["materials", "federal_materials", "The federal materials"],
      ["provincial_assistance", null, "The provincial assistance"],
      ["other_assistance", "federal_other_assistance", "The other assistance"],
      ["prior_year_taxable_capital", "prior_year_taxable_capital", "The taxable capital of the previous year"],
      ["prior_year_taxable_income", "prior_year_taxable_income", "The taxable income of the previous year"]
    ];
    nonneg.forEach(function (p) {
      if (!(x[p[0]] >= 0)) out.push(refusal("fed_negative", p[2] + " cannot be negative.", p[1], "sred_federal.catala_en, section 2"));
    });
    return out;
  }

  // ---- CRIC (form RD-1029.8.CR) -----------------------------------------

  // Column O for one activity of one employee line. All BigInt cents.
  function determinedAmount(wagesActivity, reductions, wagesTotal, columnL) {
    if (wagesTotal <= 0n || wagesActivity <= 0n) return { raw: 0n, value: 0n, capped: false };
    var raw = mulRat(columnL, wagesActivity, wagesTotal);
    var h = wagesActivity - reductions;
    return { raw: raw, value: bmin(h, raw), capped: h < raw };
  }

  // Put `amount` in the first column up to its room, then in the second.
  function split(amount, firstRoom, secondRoom) {
    var first = bmin(amount, firstRoom);
    return [first, bmin(amount - first, secondRoom)];
  }

  function cricCompute(x) {
    var days = x.days_in_tax_year;
    var base = big(BASE_AMOUNT[Number(x.tax_year_start.slice(0, 4))]);
    var limitIn = big(x.expenditure_limit === undefined ? C.CRIC_LIMIT : x.expenditure_limit);
    var minToRd = x.minimum_to_rd_first === undefined ? true : !!x.minimum_to_rd_first;
    var limToPc = !!x.limit_to_precomm_first;

    var wRd = 0n, wPc = 0n, dRd = 0n, dPc = 0n;
    var lines = (x.employees || []).map(function (e) {
      var total = big(e.wages_total);
      var eRd = big(e.wages_rd), rRd = big(e.reductions_rd);
      var ePc = big(e.wages_precomm), rPc = big(e.reductions_precomm);
      var colL = mulRat(base, e.days_employed, 365);
      var oRd = determinedAmount(eRd, rRd, total, colL);
      var oPc = determinedAmount(ePc, rPc, total, colL);
      wRd += eRd - rRd; wPc += ePc - rPc; dRd += oRd.value; dPc += oPc.value;
      return {
        column_l: num(colL),
        h_rd: num(eRd - rRd), o_rd: num(oRd.value), o_rd_formula: num(oRd.raw), o_rd_capped: oRd.capped,
        h_precomm: num(ePc - rPc), o_precomm: num(oPc.value), o_precomm_formula: num(oPc.raw), o_precomm_capped: oPc.capped
      };
    });

    var conRd = mulRat(big(x.contracts_rd) - big(x.contract_reductions_rd), 1, 2);
    var conPc = mulRat(big(x.contracts_precomm) - big(x.contract_reductions_precomm), 1, 2);
    var capRd = big(x.capital_rd) - big(x.capital_reductions_rd);
    var capPc = big(x.capital_precomm) - big(x.capital_reductions_precomm);
    var beforeRd = wRd + conRd + capRd;
    var beforePc = wPc + conPc + capPc;

    var minimum = mulRat(C.MINIMUM, days, 365);
    var determinedApplies = dRd + dPc >= minimum;
    var threshold = bmax(minimum, dRd + dPc);
    var tRd, tPc, s;
    if (determinedApplies) { tRd = dRd; tPc = dPc; }
    else if (minToRd) { s = split(minimum, beforeRd, beforePc); tRd = s[0]; tPc = s[1]; }
    else { s = split(minimum, beforePc, beforeRd); tPc = s[0]; tRd = s[1]; }
    var expRd = beforeRd - tRd, expPc = beforePc - tPc;

    var limit = days >= C.FULL_LIMIT_DAYS ? limitIn : mulRat(limitIn, days, 365);
    var incRd, incPc;
    if (limToPc) { s = split(limit, expPc, expRd); incPc = s[0]; incRd = s[1]; }
    else { s = split(limit, expRd, expPc); incRd = s[0]; incPc = s[1]; }

    var cr30Rd = mulRat(incRd, 30, 100), cr20Rd = mulRat(expRd - incRd, 20, 100);
    var cr30Pc = mulRat(incPc, 30, 100), cr20Pc = mulRat(expPc - incPc, 20, 100);

    return {
      base_amount: num(base),
      eligible_wages_rd: num(wRd), eligible_wages_precomm: num(wPc),
      determined_rd: num(dRd), determined_precomm: num(dPc),
      before_threshold_rd: num(beforeRd), before_threshold_precomm: num(beforePc),
      minimum_amount: num(minimum), threshold: num(threshold),
      threshold_rd: num(tRd), threshold_precomm: num(tPc),
      expenditures_rd: num(expRd), expenditures_precomm: num(expPc),
      limit: num(limit),
      increased_rate_rd: num(incRd), increased_rate_precomm: num(incPc),
      credit_rd: num(cr30Rd + cr20Rd), credit_precomm: num(cr30Pc + cr20Pc),
      credit_total: num(cr30Rd + cr20Rd + cr30Pc + cr20Pc),
      // Not outputs of the Catala scope. Intermediate amounts, for the trace.
      detail: {
        employees: lines,
        determined_applies: determinedApplies,
        minimum_to_rd_first: minToRd, limit_to_precomm_first: limToPc,
        expenditure_limit_input: num(limitIn),
        contracts_counted_rd: num(conRd), contracts_counted_precomm: num(conPc),
        capital_counted_rd: num(capRd), capital_counted_precomm: num(capPc),
        credit_30_rd: num(cr30Rd), credit_20_rd: num(cr20Rd),
        credit_30_precomm: num(cr30Pc), credit_20_precomm: num(cr20Pc)
      }
    };
  }

  // ---- federal SR&ED investment tax credit ------------------------------

  function federalCompute(x) {
    var days = x.days_in_tax_year;
    var ppa = mulRat(x.salary_base, 55, 100);
    var contractsCounted = mulRat(x.contracts_arm_length, 80, 100);
    var gross = big(x.salaries) + ppa + contractsCounted + big(x.materials);
    var qe = bmax(0n, gross - big(x.provincial_assistance) - big(x.other_assistance));
    var span = big(C.FED_CAPITAL_SPAN);
    var excess = bmin(span, bmax(0n, big(x.prior_year_taxable_capital) - big(C.FED_CAPITAL_FLOOR)));
    var limitFull = x.is_ccpc ? mulRat(C.FED_LIMIT, span - excess, span) : 0n;
    var limit = days >= C.FULL_LIMIT_DAYS ? limitFull : mulRat(limitFull, days, 365);
    var enhancedBase = bmin(qe, limit);
    var enhanced = mulRat(enhancedBase, 35, 100);
    var basic = mulRat(qe - enhancedBase, 15, 100);
    var incomeLimit = mulRat(C.FED_INCOME_LIMIT, span - excess, span);
    var qualifying = !!x.is_ccpc && big(x.prior_year_taxable_income) <= incomeLimit;
    var refund40 = qualifying ? mulRat(basic, 40, 100) : 0n;
    return {
      prescribed_proxy_amount: num(ppa),
      qualified_expenditures: num(qe),
      expenditure_limit: num(limit),
      itc_enhanced: num(enhanced), itc_basic: num(basic), itc_total: num(enhanced + basic),
      qualifying_income_limit: num(incomeLimit),
      is_qualifying_corporation: qualifying,
      itc_refundable: num(enhanced + refund40),
      detail: {
        contracts_counted: num(contractsCounted),
        gross_expenditures: num(gross),
        provincial_assistance: num(big(x.provincial_assistance)),
        capital_excess: num(excess),
        limit_full_year: num(limitFull),
        enhanced_base: num(enhancedBase),
        basic_base: num(qe - enhancedBase),
        refund_of_basic: num(refund40)
      }
    };
  }

  // ---- public functions -------------------------------------------------

  function dedupe(list) {
    var seen = {}, out = [];
    list.forEach(function (r) {
      var k = r.code + "|" + r.where + "|" + r.text;
      if (!seen[k]) { seen[k] = 1; out.push(r); }
    });
    return out;
  }

  function guard(fn, refusals) {
    if (refusals.length) return { ok: false, refusals: dedupe(refusals) };
    var r = fn();
    r.ok = true;
    return r;
  }

  /** Scope Cric. */
  function cric(x) {
    var bad;
    try { bad = cricRefusals(x); } catch (e) { bad = [refusal("input", String(e.message || e))]; }
    return guard(function () { return cricCompute(x); }, bad);
  }

  /** Scope SredFederal. */
  function federal(x) {
    return guard(function () { return federalCompute(x); }, federalRefusals(x));
  }

  function federalInput(x, provincialAssistance) {
    return {
      tax_year_start: x.tax_year_start, days_in_tax_year: x.days_in_tax_year,
      is_ccpc: true, is_associated: !!x.is_associated,
      prior_year_taxable_capital: x.prior_year_taxable_capital,
      prior_year_taxable_income: x.prior_year_taxable_income,
      salaries: x.federal_salaries, salary_base: x.federal_salary_base,
      contracts_arm_length: x.federal_contracts_arm_length, materials: x.federal_materials,
      capital: x.federal_capital, provincial_assistance: provincialAssistance,
      other_assistance: x.federal_other_assistance
    };
  }

  function withDecisions(x, minimumToRdFirst, limitToPrecommFirst) {
    var c = {};
    for (var k in x) c[k] = x[k];
    c.expenditure_limit = C.CRIC_LIMIT;            // the combined scope uses the full limit
    c.minimum_to_rd_first = minimumToRdFirst;
    c.limit_to_precomm_first = limitToPrecommFirst;
    return c;
  }

  /** Scope QuebecCcpcRdCredits: the CRIC, then the federal credit, for the two extreme decisions. */
  function combined(x) {
    var bad = [];
    if (x.is_associated) {
      bad.push(refusal("associated",
        "The corporation is associated with another corporation. The $1,000,000 and $6,000,000 limits are then divided by agreement, and this is not encoded.",
        "is_associated", "rd_credits.catala_en; Taxation Act s. 1029.8.21.16.7 to .10; Income Tax Act s. 127(10.21) to (10.4)"));
    }
    try {
      bad = bad.concat(cricRefusals(withDecisions(x, false, false)));
      bad = bad.concat(federalRefusals(federalInput(x, 0)).filter(function (r) {
        return r.code !== "associated" && r.code !== "days_year" && r.code !== "date";
      }));
    } catch (e) { bad.push(refusal("input", String(e.message || e))); }
    return guard(function () {
      var cHigh = cricCompute(withDecisions(x, false, false));
      var cLow = cricCompute(withDecisions(x, true, true));
      var fHigh = federalCompute(federalInput(x, cHigh.credit_rd));
      var fLow = federalCompute(federalInput(x, cLow.credit_rd));
      var tHigh = cHigh.credit_total + fHigh.itc_total;
      var tLow = cLow.credit_total + fLow.itc_total;
      return {
        cric_high_rd: cHigh, cric_low_rd: cLow,
        federal_high_rd: fHigh, federal_low_rd: fLow,
        total_high_rd: tHigh, total_low_rd: tLow,
        best_total: Math.max(tHigh, tLow),
        gain_from_allocation: Math.max(tHigh, tLow) - Math.min(tHigh, tLow),
        best_is_low_rd: tLow > tHigh
      };
    }, bad);
  }

  return {
    VERSION: VERSION, BASE_AMOUNT: BASE_AMOUNT, CONSTANTS: C,
    cric: cric, federal: federal, combined: combined, mulRat: mulRat
  };
});
