"""Writes web/cases.js: the cases that web/verify.js and the web page run.

Each case has its inputs and the result of the Python package that Catala
generates from catala/src/ (catala/_target/python, or the copy in dist/python).
The result is the amounts to the cent, or a refusal. The JavaScript port in
web/engine.js must give the same result for each case.

Cases:
- the 350 generated cases of catala/tests/test_sweep_*.catala_en (same seeds
  and same generator as oracle/gen_sweep.py);
- the four official examples, with the 13 printed amounts, and the two derived
  examples of the README;
- refusals: one input outside the limits for each rule that refuses;
- edge cases: determined amounts equal to the minimum, products that end on
  half a cent;
- more random cases, valid and not valid (seed EXTRA_SEED).

Usage, from the project folder (Python 3.12 or later):
    python3 web/gen_cases.py                 # writes web/cases.js
    python3 web/gen_cases.py --extra 20000 --out /tmp/big.js    # a larger set
"""
import argparse
import contextlib
import copy
import io
import json
import os
import random
import sys
from fractions import Fraction as F

if sys.version_info < (3, 12):
    sys.exit("This script needs Python 3.12 or later (the generated runtime uses its syntax).")

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
TARGET = os.path.join(ROOT, "catala", "_target", "python")
if not os.path.isdir(os.path.join(TARGET, "qc_credits")):
    TARGET = os.path.join(ROOT, "dist", "python")
sys.path[:0] = [TARGET, os.path.join(TARGET, "libcatala"), os.path.join(ROOT, "oracle")]

import qc_credits                                                  # noqa: E402

qc_credits.__path__.append(os.path.join(TARGET, "libcatala"))

from catala_runtime import (Array, Bool, CatalaError, CatalaTuple, Date, Integer, Money,  # noqa: E402
                            Option, SourcePosition)
from qc_credits import Cric, Rd_credits, Sred_federal             # noqa: E402
import gen_sweep                                                   # noqa: E402

EXTRA_SEED = 20261209
POS = SourcePosition("web/gen_cases.py", 0, 0, 0, 0, [])

CRIC_OUT = ["base_amount"] + gen_sweep.CRIC_FIELDS
FED_OUT = gen_sweep.FED_FIELDS + ["is_qualifying_corporation"]
MONEY_KEYS = ["contracts_rd", "contract_reductions_rd", "contracts_precomm", "contract_reductions_precomm",
              "capital_rd", "capital_reductions_rd", "capital_precomm", "capital_reductions_precomm"]
EMP_KEYS = ["wages_total", "wages_rd", "reductions_rd", "wages_precomm", "reductions_precomm"]


def cents(v) -> int:
    c = F(v) * 100
    assert c.denominator == 1, v
    return int(c)


def iso(start) -> str:
    return "%04d-%02d-%02d" % tuple(start)


# ---- inputs as plain data (amounts in cents) ------------------------------

def cric_dict(x, with_decisions=True) -> dict:
    d = dict(tax_year_start=iso(x.start), days_in_tax_year=x.days_in_tax_year,
             employees=[dict(wages_total=cents(e.wages_total), days_employed=e.days_employed,
                             wages_rd=cents(e.wages_rd), reductions_rd=cents(e.reductions_rd),
                             wages_precomm=cents(e.wages_precomm), reductions_precomm=cents(e.reductions_precomm))
                        for e in x.employees])
    for k in MONEY_KEYS:
        d[k] = cents(getattr(x, k))
    if with_decisions:
        d.update(expenditure_limit=cents(x.expenditure_limit), minimum_to_rd_first=x.minimum_to_rd_first,
                 limit_to_precomm_first=x.limit_to_precomm_first)
    return d


def federal_dict(c) -> dict:
    return dict(tax_year_start=iso(c["start"]), days_in_tax_year=c["days_in_tax_year"], is_ccpc=c["is_ccpc"],
                is_associated=False, prior_year_taxable_capital=cents(c["prior_year_taxable_capital"]),
                prior_year_taxable_income=cents(c["prior_year_taxable_income"]), salaries=cents(c["salaries"]),
                salary_base=cents(c["salary_base"]), contracts_arm_length=cents(c["contracts_arm_length"]),
                materials=cents(c["materials"]), capital=0, provincial_assistance=cents(c["provincial_assistance"]),
                other_assistance=cents(c["other_assistance"]))


def combined_dict(x, fed) -> dict:
    d = cric_dict(x, with_decisions=False)
    d.update(is_associated=False, federal_salaries=cents(fed["federal_salaries"]),
             federal_salary_base=cents(fed["federal_salary_base"]),
             federal_contracts_arm_length=cents(fed["federal_contracts_arm_length"]),
             federal_materials=cents(fed["federal_materials"]), federal_capital=0,
             federal_other_assistance=cents(fed["federal_other_assistance"]),
             prior_year_taxable_capital=cents(fed["prior_year_taxable_capital"]),
             prior_year_taxable_income=cents(fed["prior_year_taxable_income"]))
    return d


# ---- the Catala-generated package -----------------------------------------

def date(s):
    return Date(tuple(int(p) for p in s.split("-")))


def employees(d):
    return Array([Cric.Employee(wages_total=Money(e["wages_total"]), days_employed=Integer(e["days_employed"]),
                                wages_rd=Money(e["wages_rd"]), reductions_rd=Money(e["reductions_rd"]),
                                wages_precomm=Money(e["wages_precomm"]),
                                reductions_precomm=Money(e["reductions_precomm"])) for e in d["employees"]])


def context(d, key, wrap):
    return Option(CatalaTuple(wrap(d[key]), POS)) if key in d else Option(None)


def plain(v):
    return bool(v) if isinstance(v, Bool) else int(v)


def run_cric(d):
    r = Cric.cric(Cric.CricIn(
        tax_year_start_in=date(d["tax_year_start"]), days_in_tax_year_in=Integer(d["days_in_tax_year"]),
        employees_in=employees(d), **{k + "_in": Money(d[k]) for k in MONEY_KEYS},
        expenditure_limit_in=context(d, "expenditure_limit", Money),
        minimum_to_rd_first_in=context(d, "minimum_to_rd_first", Bool),
        limit_to_precomm_first_in=context(d, "limit_to_precomm_first", Bool)))
    return {k: plain(getattr(r, k)) for k in CRIC_OUT}


def run_federal(d):
    r = Sred_federal.sred_federal(Sred_federal.SredFederalIn(
        tax_year_start_in=date(d["tax_year_start"]), days_in_tax_year_in=Integer(d["days_in_tax_year"]),
        is_ccpc_in=Bool(d["is_ccpc"]), is_associated_in=Bool(d["is_associated"]),
        **{k + "_in": Money(d[k]) for k in ("prior_year_taxable_capital", "prior_year_taxable_income", "salaries",
                                            "salary_base", "contracts_arm_length", "materials", "capital",
                                            "provincial_assistance", "other_assistance")}))
    return {k: plain(getattr(r, k)) for k in FED_OUT}


def run_combined(d):
    r = Rd_credits.quebec_ccpc_rd_credits(Rd_credits.QuebecCcpcRdCreditsIn(
        tax_year_start_in=date(d["tax_year_start"]), days_in_tax_year_in=Integer(d["days_in_tax_year"]),
        is_associated_in=Bool(d["is_associated"]), employees_in=employees(d),
        **{k + "_in": Money(d[k]) for k in MONEY_KEYS},
        **{k + "_in": Money(d[k]) for k in ("federal_salaries", "federal_salary_base",
                                            "federal_contracts_arm_length", "federal_materials", "federal_capital",
                                            "federal_other_assistance", "prior_year_taxable_capital",
                                            "prior_year_taxable_income")}))
    out = {k: plain(getattr(r, k)) for k in ("total_high_rd", "total_low_rd", "best_total", "gain_from_allocation",
                                             "best_is_low_rd")}
    for k in ("cric_high_rd", "cric_low_rd"):
        out[k] = {f: plain(getattr(getattr(r, k), f)) for f in CRIC_OUT}
    for k in ("federal_high_rd", "federal_low_rd"):
        out[k] = {f: plain(getattr(getattr(r, k), f)) for f in FED_OUT}
    return out


RUN = dict(cric=run_cric, federal=run_federal, combined=run_combined)


def case(scope, name, d, group, **more):
    try:
        # the runtime prints the inputs of an assertion that fails: keep the output of this script short
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            out = RUN[scope](d)
    except CatalaError as err:
        out = None
        more["error"] = type(err).__name__
    return dict(id=name, scope=scope, group=group, **{"in": d}, out=out, **more)


EMP_ORDER = ["wages_total", "days_employed", "wages_rd", "reductions_rd", "wages_precomm", "reductions_precomm"]


def compact(c):
    """One employee line as a list, in the order of EMP_ORDER: the file is three times smaller."""
    if "employees" in c["in"]:
        c = dict(c, **{"in": dict(c["in"], employees=[[e[k] for k in EMP_ORDER] for e in c["in"]["employees"]])})
    return c


# ---- the sets of cases -----------------------------------------------------

def sweep():
    out = []
    rng = random.Random(gen_sweep.CRIC_SEED)
    for i in range(gen_sweep.CRIC_CASES):
        out.append(case("cric", f"SweepCric{i:03d}", cric_dict(gen_sweep.rand_case(rng)), "sweep"))
    rng = random.Random(gen_sweep.FED_SEED)
    for i in range(gen_sweep.FED_CASES):
        out.append(case("federal", f"SweepFederal{i:03d}", federal_dict(gen_sweep.rand_federal_case(rng)), "sweep"))
    rng = random.Random(gen_sweep.BOTH_SEED)
    for i in range(gen_sweep.BOTH_CASES):
        x = gen_sweep.rand_case(rng)
        x.expenditure_limit = F(1_000_000)
        out.append(case("combined", f"SweepBoth{i:03d}", combined_dict(x, gen_sweep.rand_federal(rng, x)), "sweep"))
    return out


def emp(total, rd=0, pc=0, days=365):
    return dict(wages_total=total * 100, days_employed=days, wages_rd=rd * 100, reductions_rd=0,
                wages_precomm=pc * 100, reductions_precomm=0)


def cric_in(start, emps, capital_rd=0, capital_precomm=0, days=365):
    d = dict(tax_year_start=start, days_in_tax_year=days, employees=emps)
    d.update({k: 0 for k in MONEY_KEYS})
    d.update(capital_rd=capital_rd * 100, capital_precomm=capital_precomm * 100)
    return d


def fed_in(salary_base, provincial_assistance=0, start="2026-01-01"):
    return dict(tax_year_start=start, days_in_tax_year=365, is_ccpc=True, is_associated=False,
                prior_year_taxable_capital=0, prior_year_taxable_income=0, salaries=salary_base * 100,
                salary_base=salary_base * 100, contracts_arm_length=0, materials=0, capital=0,
                provincial_assistance=provincial_assistance * 100, other_assistance=0)


def both_in(emps, federal_salaries, start="2026-01-01"):
    d = cric_in(start, emps)
    d.update(is_associated=False, federal_salaries=federal_salaries * 100,
             federal_salary_base=federal_salaries * 100, federal_contracts_arm_length=0, federal_materials=0,
             federal_capital=0, federal_other_assistance=0, prior_year_taxable_capital=0,
             prior_year_taxable_income=0)
    return d


def examples():
    budget = "Québec budget 2025-2026, Innover pour prospérer"
    policy = "CRA, Assistance and Contract Payments Policy"
    t6 = [emp(90000, 90000)] * 26 + [emp(90000, 60000)] + [emp(90000, 0, 90000)] * 6 + [emp(90000, 0, 60000)]
    return [
        case("cric", "BudgetTable5",
             cric_in("2025-04-01", [emp(90000, 90000)] * 3 + [emp(90000, 10000, 70000)], 20000, 5000), "official",
             source=budget + ", table 5 (project of $500,000)",
             printed=dict(threshold=72221, credit_total=90834, credit_rd=72667, credit_precomm=18167)),
        case("cric", "BudgetTable6", cric_in("2025-04-01", t6, 280000, 70000), "official",
             source=budget + ", table 6 (project of $5,000,000)",
             printed=dict(threshold=619033, credit_total=646193, credit_rd=536955, credit_precomm=109239)),
        case("federal", "CraAppendixA1", fed_in(800000, 124000), "official", source=policy + ", appendix A.1",
             printed=dict(prescribed_proxy_amount=440000, qualified_expenditures=1116000, itc_total=390600)),
        case("federal", "CraExample61", fed_in(100000, 15500), "official", source=policy + ", example 6.1",
             printed=dict(prescribed_proxy_amount=55000, qualified_expenditures=139500)),
        case("combined", "ThreeDevelopers", both_in([emp(100000, 80000)] * 3, 240000), "derived",
             source="README, three developers (derived case, not an official example)"),
        case("combined", "TwelveAndSix", both_in([emp(100000, 100000)] * 12 + [emp(100000, 0, 100000)] * 6, 1200000),
             "derived", source="examples/three_developers.py, second case (derived)"),
    ]


def refusals():
    base_c = cric_in("2026-01-01", [emp(100000, 70000, 20000, 300)])
    base_c.update(contracts_rd=5000000, expenditure_limit=100000000)
    base_f = fed_in(100000)
    base_b = both_in([emp(100000, 80000)] * 3, 240000)
    out = []

    def add(scope, name, base, text, **change):
        d = copy.deepcopy(base)
        for k, v in change.items():
            if k.startswith("emp_"):
                d["employees"][0][k[4:]] = v
            else:
                d[k] = v
        out.append(case(scope, name, d, "refusal", source=text))

    add("cric", "OldRegimeYear", base_c, "Taxation year that begins on 25 March 2025", tax_year_start="2025-03-25")
    add("cric", "FirstCricDay", base_c, "Taxation year that begins on 26 March 2025: accepted",
        tax_year_start="2025-03-26")
    add("cric", "NoParameterYet", base_c, "Taxation year that begins in 2027: no basic personal amount",
        tax_year_start="2027-01-01")
    add("cric", "YearOf372Days", base_c, "Taxation year of 372 days", days_in_tax_year=372)
    add("cric", "YearOf0Days", base_c, "Taxation year of 0 days", days_in_tax_year=0, emp_days_employed=0)
    add("cric", "WagesAboveTotal", base_c, "Wages for the activities above the total wages", emp_wages_total=8000000)
    add("cric", "DaysAboveYear", base_c, "Days employed above the days of the year", emp_days_employed=366)
    add("cric", "NegativeDays", base_c, "Days employed below zero", emp_days_employed=-1)
    add("cric", "ReductionAboveWages", base_c, "Reductions above the R&D wages", emp_reductions_rd=7000001)
    add("cric", "ReductionAbovePrecomm", base_c, "Reductions above the pre-commercialization wages",
        emp_reductions_precomm=2000001)
    add("cric", "ReductionAboveContract", base_c, "Contract reductions above the contracts",
        contract_reductions_rd=5000001)
    add("cric", "NegativeEquipment", base_c, "Equipment below zero", capital_rd=-1)
    add("cric", "LimitAboveMaximum", base_c, "Expenditure limit above $1,000,000", expenditure_limit=100000001)
    add("cric", "NegativeLimit", base_c, "Expenditure limit below zero", expenditure_limit=-1)
    add("federal", "FederalOldYear", base_f, "Federal: taxation year that begins on 15 December 2024",
        tax_year_start="2024-12-15")
    add("federal", "FederalFirstDay", base_f, "Federal: taxation year that begins on 16 December 2024: accepted",
        tax_year_start="2024-12-16")
    add("federal", "FederalAssociated", base_f, "Federal: associated corporation", is_associated=True)
    add("federal", "FederalCapital", base_f, "Federal: capital expenditures", capital=100)
    add("federal", "FederalBaseAboveSalaries", base_f, "Federal: salary base above the salary expenditure",
        salary_base=10000001)
    add("federal", "FederalNegativeMaterials", base_f, "Federal: materials below zero", materials=-1)
    add("federal", "FederalYearOf372Days", base_f, "Federal: taxation year of 372 days", days_in_tax_year=372)
    add("combined", "CombinedAssociated", base_b, "Combined: associated corporation", is_associated=True)
    add("combined", "CombinedCapital", base_b, "Combined: federal capital expenditures", federal_capital=100)
    add("combined", "CombinedOldYear", base_b, "Combined: taxation year that begins on 25 March 2025",
        tax_year_start="2025-03-25")
    add("combined", "CombinedNoParameter", base_b, "Combined: taxation year that begins in 2027",
        tax_year_start="2027-01-01")
    add("combined", "CombinedBaseAboveSalaries", base_b, "Combined: salary base above the salary expenditure",
        federal_salary_base=24000001)
    return out


def edges():
    """Cases that random inputs do not reach: a tie, and a product that ends on half a cent."""
    out = []
    # 2 x $18,952 + $18,952 x 120,960 / 189,520 = $50,000.00: the determined amounts are equal to the minimum.
    tie = [emp(100000, 100000)] * 2 + [emp(189520, 120960)]
    for first in (True, False):
        d = cric_in("2026-01-01", tie, capital_precomm=30000)
        d.update(expenditure_limit=100000000, minimum_to_rd_first=first, limit_to_precomm_first=False)
        out.append(case("cric", "DeterminedEqualsMinimum" + ("RdFirst" if first else "PrecommFirst"), d, "edge",
                        source="The determined amounts are equal to the $50,000 minimum: the determined amounts apply"))
    d = both_in(tie, 320960)
    d.update(capital_precomm=3000000)
    out.append(case("combined", "DeterminedEqualsMinimumBoth", d, "edge", source="The same tie, for the two credits"))
    d = cric_in("2026-01-01", [emp(100000, 80000)])
    d.update(contracts_rd=1000001, contracts_precomm=300003, contract_reductions_precomm=2, expenditure_limit=100000000,
             minimum_to_rd_first=True, limit_to_precomm_first=False)
    out.append(case("cric", "HalfCent", d, "edge", source="Half of $10,000.01: the product ends on half a cent"))
    d = fed_in(100000)
    d.update(salary_base=9999990, contracts_arm_length=1000003, prior_year_taxable_capital=1500000100)
    out.append(case("federal", "FederalHalfCent", d, "edge", source="55% of $99,999.90 and 80% of $10,000.03"))
    return out


def mutate(rng, scope, d):
    """Change one input. About half of the changes put the case outside the limits."""
    pick = rng.randrange(14)
    if pick == 0:
        d["tax_year_start"] = rng.choice(["2025-03-25", "2025-03-26", "2025-01-01", "2024-12-15", "2024-12-16",
                                          "2027-01-01", "2026-12-31", "2028-02-29"])
    elif pick == 1:
        d["days_in_tax_year"] = rng.choice([0, 1, 7, 356, 357, 358, 370, 371, 372, 400, -3])
    elif pick == 2 and scope != "cric":
        d["is_associated"] = True
    elif pick == 3 and scope != "cric":
        d["capital" if scope == "federal" else "federal_capital"] = rng.choice([1, 50000, -100])
    elif pick == 4 and scope != "cric":
        base, sal = ("salary_base", "salaries") if scope == "federal" else ("federal_salary_base", "federal_salaries")
        d[base] = d[sal] + rng.choice([1, 100000, -d[sal] - 1, 0])
    elif pick == 5 and scope != "federal" and d["employees"]:
        e = rng.choice(d["employees"])
        k = rng.choice(["days_employed", "wages_total", "reductions_rd", "reductions_precomm", "wages_rd"])
        if k == "days_employed":
            e[k] = rng.choice([d["days_in_tax_year"] + 1, d["days_in_tax_year"], 0, -1, 1])
        elif k == "wages_total":
            e[k] = rng.choice([e["wages_rd"] + e["wages_precomm"] - 1, e["wages_rd"] + e["wages_precomm"], 0])
        elif k == "wages_rd":
            e[k] = rng.choice([-1, e["wages_total"] - e["wages_precomm"] + 1, e["wages_total"] - e["wages_precomm"]])
        else:
            w = e["wages_rd" if k == "reductions_rd" else "wages_precomm"]
            e[k] = rng.choice([w + 1, w, -1])
    elif pick == 6 and scope != "federal":
        k = rng.choice(["contract_reductions_rd", "contract_reductions_precomm", "capital_reductions_rd",
                        "capital_reductions_precomm"])
        amount = d[k.replace("contract_reductions", "contracts").replace("capital_reductions", "capital")]
        d[k] = rng.choice([amount + 1, amount, -1])
    elif pick == 7 and scope == "cric":
        d["expenditure_limit"] = rng.choice([100000001, 100000000, -1, 1, 33333333])
    elif pick == 8 and scope != "cric":
        k = rng.choice(["prior_year_taxable_capital", "prior_year_taxable_income",
                        "other_assistance" if scope == "federal" else "federal_other_assistance",
                        "materials" if scope == "federal" else "federal_materials"])
        d[k] = rng.choice([-1, 1, 1499999999, 1500000001, 7499999999, 50000001, 49999999])
    elif pick == 9:
        # amounts with cents: the generator of the sweep gives whole dollars only
        for k, v in list(d.items()):
            if isinstance(v, int) and not isinstance(v, bool) and k != "days_in_tax_year" and v > 100000:
                d[k] = v - rng.randrange(0, 100)
        for e in d.get("employees", []):
            for k in ("wages_rd", "wages_precomm"):
                if e[k] > 100000:
                    e[k] -= rng.randrange(0, 100)
            for k in ("reductions_rd", "reductions_precomm"):
                if e[k] > 100:
                    e[k] -= rng.randrange(0, 100)
    return d


def extra(n, seed=EXTRA_SEED):
    rng = random.Random(seed)
    out = []
    for i in range(n):
        scope = rng.choice(["cric", "federal", "combined", "combined"])
        if scope == "cric":
            d = cric_dict(gen_sweep.rand_case(rng))
        elif scope == "federal":
            d = federal_dict(gen_sweep.rand_federal_case(rng))
        else:
            x = gen_sweep.rand_case(rng)
            x.expenditure_limit = F(1_000_000)
            d = combined_dict(x, gen_sweep.rand_federal(rng, x))
        for _ in range(rng.choice([0, 1, 1, 2])):
            d = mutate(rng, scope, d)
        out.append(case(scope, f"Extra{i:05d}", d, "extra"))
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--extra", type=int, default=250)
    ap.add_argument("--out", default=os.path.join(ROOT, "web", "cases.js"))
    args = ap.parse_args()
    cases = examples() + refusals() + edges() + sweep() + extra(args.extra)
    meta = dict(engine_version="0.3", package=os.path.relpath(TARGET, ROOT).replace(os.sep, "/"),
                count=len(cases), refused=sum(c["out"] is None for c in cases),
                groups={g: sum(c["group"] == g for c in cases)
                        for g in ("official", "derived", "refusal", "edge", "sweep", "extra")})
    body = json.dumps(dict(meta=meta, employee_columns=EMP_ORDER, cases=[compact(c) for c in cases]), separators=(",", ":"), ensure_ascii=False)
    text = ("/* Generated by web/gen_cases.py from the Python package that Catala generates. Do not edit. */\n"
            "(function (root, data) {\n"
            "  if (typeof module === \"object\" && module.exports) module.exports = data;\n"
            "  else root.QC_CASES = data;\n"
            "})(typeof self !== \"undefined\" ? self : this, " + body + ");\n")
    with open(args.out, "w", encoding="utf-8") as f:
        f.write(text)
    print(json.dumps(meta))
