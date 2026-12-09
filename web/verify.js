/* Compares web/engine.js with the Python package that Catala generates.
 *
 *   node web/verify.js                 # the cases of web/cases.js
 *   node web/verify.js /tmp/big.js     # another set from web/gen_cases.py
 *
 * A case passes when the port gives the same amounts, to the cent, or refuses
 * a case that the Catala package refuses. For an official example, the amounts
 * rounded to the dollar must also be the printed amounts.
 * The same function runs in the web page (Checks > Run the cases).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./engine.js"));
  else root.QC_VERIFY = factory(root.QC);
})(typeof self !== "undefined" ? self : this, function (QC) {
  "use strict";

  function compare(expected, actual, path, diffs) {
    Object.keys(expected).forEach(function (k) {
      var e = expected[k], a = actual[k], p = path ? path + "." + k : k;
      if (e !== null && typeof e === "object") compare(e, a || {}, p, diffs);
      else if (e !== a) diffs.push(p + ": Catala " + e + ", port " + a);
    });
  }

  // In cases.js an employee line is a list, in the order of data.employee_columns.
  function expand(c, columns) {
    if (!c.in.employees || !c.in.employees.length || !Array.isArray(c.in.employees[0])) return c.in;
    var x = {};
    for (var k in c.in) x[k] = c.in[k];
    x.employees = c.in.employees.map(function (row) {
      var e = {};
      columns.forEach(function (name, i) { e[name] = row[i]; });
      return e;
    });
    return x;
  }

  function runCase(c, columns) {
    var r = QC[c.scope](expand(c, columns));
    var diffs = [];
    if (c.out === null) {
      if (r.ok) diffs.push("Catala refuses this case, the port gives an amount");
    } else if (!r.ok) {
      diffs.push("Catala gives an amount, the port refuses: " + r.refusals.map(function (x) { return x.code; }).join(", "));
    } else {
      compare(c.out, r, "", diffs);
      if (c.printed) {
        Object.keys(c.printed).forEach(function (k) {
          var dollars = Math.round(r[k] / 100);
          if (dollars !== c.printed[k]) diffs.push(k + ": printed $" + c.printed[k] + ", port $" + dollars);
        });
      }
    }
    return { id: c.id, group: c.group, scope: c.scope, pass: diffs.length === 0, diffs: diffs, refused: c.out === null };
  }

  function runAll(data) {
    var t0 = Date.now();
    var results = data.cases.map(function (c) { return runCase(c, data.employee_columns); });
    var groups = {};
    var printed = 0, printedOk = 0;
    results.forEach(function (r, i) {
      var g = groups[r.group] || (groups[r.group] = { total: 0, pass: 0, refused: 0 });
      g.total++; if (r.pass) g.pass++; if (r.refused) g.refused++;
      var c = data.cases[i];
      if (c.printed) {
        var n = Object.keys(c.printed).length;
        printed += n;
        printedOk += n - r.diffs.filter(function (d) { return d.indexOf("printed") >= 0; }).length;
      }
    });
    return {
      total: results.length,
      pass: results.filter(function (r) { return r.pass; }).length,
      refused: results.filter(function (r) { return r.refused; }).length,
      printed: printed, printedOk: printedOk,
      groups: groups, results: results, ms: Date.now() - t0
    };
  }

  if (typeof module === "object" && module.exports && require.main === module) {
    var path = require("path");
    var file = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, "cases.js");
    var data = require(file);
    var s = runAll(data);
    Object.keys(s.groups).forEach(function (g) {
      var x = s.groups[g];
      console.log((g + ":").padEnd(10) + String(x.pass).padStart(6) + " of " + x.total + " agree" +
        (x.refused ? " (" + x.refused + " refused by the two engines)" : ""));
    });
    console.log("official printed amounts: " + s.printedOk + " of " + s.printed);
    s.results.filter(function (r) { return !r.pass; }).slice(0, 20).forEach(function (r) {
      console.log("FAIL " + r.id + " [" + r.scope + "]\n  " + r.diffs.slice(0, 6).join("\n  "));
    });
    console.log(s.pass === s.total ? "OK: " + s.total + " cases, to the cent (" + s.ms + " ms)"
      : "FAILED: " + (s.total - s.pass) + " of " + s.total);
    process.exit(s.pass === s.total ? 0 : 1);
  }

  return { runCase: runCase, runAll: runAll, expand: expand };
});
