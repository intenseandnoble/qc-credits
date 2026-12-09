"""Writes catala/tests/test_sweep_*.catala_en: random cases, with the result of
oracle.py as the expected value.

The tolerance is $1: Catala rounds each product to the cent, and the oracle
uses exact fractions.

Usage: python3 oracle/gen_sweep.py catala/tests
"""
import random
import sys
from fractions import Fraction as F

from oracle import CricInput, Employee, cric, quebec_ccpc, sred_federal

TOL = "$1"
CRIC_SEED, CRIC_CASES = 20261208, 150
FED_SEED, FED_CASES = 1271, 100
BOTH_SEED, BOTH_CASES = 761208, 100


def m(v) -> str:
    """A Catala money literal."""
    cents = round(F(v) * 100)
    sign = "-" if cents < 0 else ""
    cents = abs(cents)
    return f"{sign}${cents // 100:,}" + (f".{cents % 100:02d}" if cents % 100 else "")


def emp(e: Employee) -> str:
    return ("Cric.Employee { -- wages_total: %s -- days_employed: %d -- wages_rd: %s -- reductions_rd: %s "
            "-- wages_precomm: %s -- reductions_precomm: %s }"
            % (m(e.wages_total), e.days_employed, m(e.wages_rd), m(e.reductions_rd),
               m(e.wages_precomm), m(e.reductions_precomm)))


def near(expr: str, v) -> str:
    return f"  assertion ({expr} - {m(v)} <= {TOL} and {m(v)} - {expr} <= {TOL})"


def cric_args(x: CricInput, with_decisions=True) -> str:
    lines = [
        f"      -- tax_year_start: |{x.start[0]:04d}-{x.start[1]:02d}-{x.start[2]:02d}|",
        f"      -- days_in_tax_year: {x.days_in_tax_year}",
        "      -- employees: [" + ";\n          ".join(emp(e) for e in x.employees) + "]",
        f"      -- contracts_rd: {m(x.contracts_rd)}",
        f"      -- contract_reductions_rd: {m(x.contract_reductions_rd)}",
        f"      -- contracts_precomm: {m(x.contracts_precomm)}",
        f"      -- contract_reductions_precomm: {m(x.contract_reductions_precomm)}",
        f"      -- capital_rd: {m(x.capital_rd)}",
        f"      -- capital_reductions_rd: {m(x.capital_reductions_rd)}",
        f"      -- capital_precomm: {m(x.capital_precomm)}",
        f"      -- capital_reductions_precomm: {m(x.capital_reductions_precomm)}",
    ]
    if with_decisions:
        lines += [f"      -- expenditure_limit: {m(x.expenditure_limit)}",
                  f"      -- minimum_to_rd_first: {'true' if x.minimum_to_rd_first else 'false'}",
                  f"      -- limit_to_precomm_first: {'true' if x.limit_to_precomm_first else 'false'}"]
    return "\n".join(lines)


def rand_employees(rng, days_year, few):
    out = []
    for _ in range(rng.randint(0, 3 if few else 14)):
        total = rng.randrange(35_000, 190_000, 500)
        rd = rng.choice([0, 0, total, rng.randrange(0, total + 1, 250)])
        rest = total - rd
        pc = rng.choice([0, 0, rest, rng.randrange(0, rest + 1, 250)])
        red_rd = rng.choice([0, 0, 0, rng.randrange(0, rd + 1, 250)])
        red_pc = rng.choice([0, 0, 0, rng.randrange(0, pc + 1, 250)])
        days = rng.choice([days_year, days_year, days_year, rng.randint(0, days_year)])
        out.append(Employee(F(total), days, F(rd), F(red_rd), F(pc), F(red_pc)))
    return out


def rand_amount(rng, top, factor):
    """Zero in two cases of three; if not, a multiple of $100 up to top x factor."""
    base = rng.choice([0, 0, rng.randrange(0, top, 1000)])
    return F(round(base * factor / 100) * 100)


def rand_reduction(rng, amount):
    return F(rng.choice([0, 0, 0, rng.randrange(0, int(amount) + 1, 100)]))


def rand_case(rng) -> CricInput:
    start = rng.choice([(2025, 4, 1), (2025, 7, 1), (2025, 10, 1), (2026, 1, 1), (2026, 4, 1), (2026, 9, 1)])
    days_year = rng.choice([365, 365, 365, 371, 364, 357, 356, 200, 90])
    # small: the $50,000 minimum applies in most cases. large: above the limits.
    size = rng.choice(["small", "small", "medium", "large"])
    emps = rand_employees(rng, days_year, few=(size == "small"))
    if size == "large":
        emps = emps * 4
    factor = {"small": F(1, 10), "medium": F(1), "large": F(12)}[size]
    c_rd, c_pc = rand_amount(rng, 400_000, factor), rand_amount(rng, 150_000, factor)
    k_rd, k_pc = rand_amount(rng, 120_000, factor), rand_amount(rng, 40_000, factor)
    return CricInput(
        start=start, days_in_tax_year=days_year, employees=emps,
        contracts_rd=c_rd, contract_reductions_rd=rand_reduction(rng, c_rd),
        contracts_precomm=c_pc, contract_reductions_precomm=rand_reduction(rng, c_pc),
        capital_rd=k_rd, capital_reductions_rd=rand_reduction(rng, k_rd),
        capital_precomm=k_pc, capital_reductions_precomm=rand_reduction(rng, k_pc),
        expenditure_limit=F(rng.choice([1_000_000, 1_000_000, 1_000_000, 400_000, 0])),
        minimum_to_rd_first=rng.random() < 0.5,
        limit_to_precomm_first=rng.random() < 0.5,
    )


CRIC_FIELDS = ["eligible_wages_rd", "eligible_wages_precomm", "determined_rd", "determined_precomm",
               "before_threshold_rd", "before_threshold_precomm", "minimum_amount", "threshold",
               "threshold_rd", "threshold_precomm", "expenditures_rd", "expenditures_precomm", "limit",
               "increased_rate_rd", "increased_rate_precomm", "credit_rd", "credit_precomm", "credit_total"]


def write_cric(path, n=CRIC_CASES, seed=CRIC_SEED):
    rng = random.Random(seed)
    out = ["> Using Cric", "", "# Generated cases for the CRIC (do not edit; see oracle/gen_sweep.py)", ""]
    for i in range(n):
        x = rand_case(rng)
        r = cric(x)
        out += ["```catala", "#[test]", f"declaration scope SweepCric{i:03d}:", "  output res content Cric.Cric", "",
                f"scope SweepCric{i:03d}:", "  definition res equals", "    output of Cric.Cric with {",
                cric_args(x), "    }"]
        out += [near(f"res.{k}", r[k]) for k in CRIC_FIELDS]
        out += ["```", ""]
    open(path, "w", encoding="utf-8").write("\n".join(out))


FED_FIELDS = ["prescribed_proxy_amount", "qualified_expenditures", "expenditure_limit", "itc_enhanced",
              "itc_basic", "itc_total", "qualifying_income_limit", "itc_refundable"]


def rand_federal_case(rng) -> dict:
    salaries = F(rng.choice([rng.randrange(0, 400_000, 1000), rng.randrange(0, 8_000_000, 1000)]))
    return dict(
        start=rng.choice([(2025, 1, 1), (2025, 7, 1), (2026, 1, 1), (2026, 10, 1)]),
        days_in_tax_year=rng.choice([365, 365, 365, 371, 364, 357, 356, 200, 90]),
        is_ccpc=rng.random() < 0.85,
        prior_year_taxable_capital=F(rng.choice([0, 2_000_000, 15_000_000, 15_000_001, 20_000_000, 30_000_000,
                                                  45_000_000, 52_500_000, 71_000_000, 74_999_999, 75_000_000,
                                                  90_000_000])),
        prior_year_taxable_income=F(rng.choice([0, 0, 100_000, 250_000, 250_001, 400_000, 500_000, 500_001,
                                                 900_000])),
        salaries=salaries,
        salary_base=F(round(salaries * F(rng.choice([100, 100, 85, 60]), 100))),
        contracts_arm_length=F(rng.choice([0, 0, rng.randrange(0, 1_500_000, 1000)])),
        materials=F(rng.choice([0, 0, rng.randrange(0, 300_000, 500)])),
        provincial_assistance=F(rng.choice([0, rng.randrange(0, 600_000, 250)])),
        other_assistance=F(rng.choice([0, 0, rng.randrange(0, 200_000, 500)])),
    )


def write_federal(path, n=FED_CASES, seed=FED_SEED):
    rng = random.Random(seed)
    out = ["> Using Sred_federal", "",
           "# Generated cases for the federal credit (do not edit; see oracle/gen_sweep.py)", ""]
    for i in range(n):
        c = rand_federal_case(rng)
        r = sred_federal(**c)
        out += ["```catala", "#[test]", f"declaration scope SweepFederal{i:03d}:",
                "  output res content Sred_federal.SredFederal", "",
                f"scope SweepFederal{i:03d}:", "  definition res equals",
                "    output of Sred_federal.SredFederal with {",
                f"      -- tax_year_start: |{c['start'][0]:04d}-{c['start'][1]:02d}-{c['start'][2]:02d}|",
                f"      -- days_in_tax_year: {c['days_in_tax_year']}",
                f"      -- is_ccpc: {'true' if c['is_ccpc'] else 'false'}",
                "      -- is_associated: false",
                f"      -- prior_year_taxable_capital: {m(c['prior_year_taxable_capital'])}",
                f"      -- prior_year_taxable_income: {m(c['prior_year_taxable_income'])}",
                f"      -- salaries: {m(c['salaries'])}",
                f"      -- salary_base: {m(c['salary_base'])}",
                f"      -- contracts_arm_length: {m(c['contracts_arm_length'])}",
                f"      -- materials: {m(c['materials'])}",
                "      -- capital: $0",
                f"      -- provincial_assistance: {m(c['provincial_assistance'])}",
                f"      -- other_assistance: {m(c['other_assistance'])}",
                "    }"]
        out += [near(f"res.{k}", r[k]) for k in FED_FIELDS]
        out += [f"  assertion {'' if r['is_qualifying_corporation'] else 'not '}res.is_qualifying_corporation",
                "```", ""]
    open(path, "w", encoding="utf-8").write("\n".join(out))


def rand_federal(rng, x: CricInput) -> dict:
    net_rd_wages = sum((e.wages_rd - e.reductions_rd for e in x.employees), F(0))
    salaries = F(round(net_rd_wages * F(rng.choice([100, 100, 90]), 100)))
    return dict(
        federal_salaries=salaries,
        federal_salary_base=F(round(salaries * F(rng.choice([100, 100, 85, 60]), 100))),
        federal_contracts_arm_length=F(rng.choice([0, 0, rng.randrange(0, 300_000, 1000)])),
        federal_materials=F(rng.choice([0, 0, rng.randrange(0, 50_000, 500)])),
        federal_other_assistance=F(rng.choice([0, 0, 0, rng.randrange(0, 40_000, 500)])),
        prior_year_taxable_capital=F(rng.choice([0, 2_000_000, 15_000_000, 30_000_000, 52_500_000,
                                                  71_000_000, 75_000_000, 90_000_000])),
        prior_year_taxable_income=F(rng.choice([0, 0, 120_000, 250_000, 400_000, 500_000, 900_000])),
    )


def write_combined(path, n=BOTH_CASES, seed=BOTH_SEED):
    rng = random.Random(seed)
    out = ["> Using Rd_credits", "", "> Using Cric", "", "> Using Sred_federal", "",
           "# Generated cases for the combined Québec and federal credits (do not edit)", ""]
    for i in range(n):
        x = rand_case(rng)
        x.expenditure_limit = F(1_000_000)          # the combined scope uses the full limit
        fed = rand_federal(rng, x)
        q = quebec_ccpc(x, **fed)
        qualifying = q["low_rd"]["federal"]["is_qualifying_corporation"]
        out += ["```catala", "#[test]", f"declaration scope SweepBoth{i:03d}:",
                "  output res content Rd_credits.QuebecCcpcRdCredits", "",
                f"scope SweepBoth{i:03d}:", "  definition res equals",
                "    output of Rd_credits.QuebecCcpcRdCredits with {",
                cric_args(x, with_decisions=False),
                "      -- is_associated: false",
                f"      -- federal_salaries: {m(fed['federal_salaries'])}",
                f"      -- federal_salary_base: {m(fed['federal_salary_base'])}",
                f"      -- federal_contracts_arm_length: {m(fed['federal_contracts_arm_length'])}",
                f"      -- federal_materials: {m(fed['federal_materials'])}",
                "      -- federal_capital: $0",
                f"      -- federal_other_assistance: {m(fed['federal_other_assistance'])}",
                f"      -- prior_year_taxable_capital: {m(fed['prior_year_taxable_capital'])}",
                f"      -- prior_year_taxable_income: {m(fed['prior_year_taxable_income'])}",
                "    }",
                near("res.cric_high_rd.credit_total", q["high_rd"]["cric"]["credit_total"]),
                near("res.cric_high_rd.credit_rd", q["high_rd"]["cric"]["credit_rd"]),
                near("res.cric_low_rd.credit_rd", q["low_rd"]["cric"]["credit_rd"]),
                near("res.cric_low_rd.credit_precomm", q["low_rd"]["cric"]["credit_precomm"]),
                near("res.federal_high_rd.prescribed_proxy_amount", q["high_rd"]["federal"]["prescribed_proxy_amount"]),
                near("res.federal_high_rd.expenditure_limit", q["high_rd"]["federal"]["expenditure_limit"]),
                near("res.federal_high_rd.qualified_expenditures", q["high_rd"]["federal"]["qualified_expenditures"]),
                near("res.federal_high_rd.itc_total", q["high_rd"]["federal"]["itc_total"]),
                near("res.federal_low_rd.itc_total", q["low_rd"]["federal"]["itc_total"]),
                near("res.federal_low_rd.itc_refundable", q["low_rd"]["federal"]["itc_refundable"]),
                f"  assertion {'' if qualifying else 'not '}res.federal_low_rd.is_qualifying_corporation",
                near("res.total_high_rd", q["high_rd"]["total"]),
                near("res.total_low_rd", q["low_rd"]["total"]),
                near("res.best_total", q["best_total"]),
                near("res.gain_from_allocation", q["gain_from_allocation"]),
                "```", ""]
    open(path, "w", encoding="utf-8").write("\n".join(out))


def coverage() -> str:
    """What the generated cases exercise (computed with the oracle)."""
    rng = random.Random(CRIC_SEED)
    c = dict(minimum=0, above_limit=0, precomm=0, short=0, reductions=0, cap_h=0)
    for _ in range(CRIC_CASES):
        x = rand_case(rng)
        r = cric(x)
        line = r["line"]
        c["minimum"] += line["150"] < line["149"] and line["138A"] + line["138B"] > 0
        c["above_limit"] += line["156A"] + line["156B"] > line["164"] > 0
        c["precomm"] += line["156B"] > 0
        c["short"] += x.days_in_tax_year < 357
        c["reductions"] += any(e.reductions_rd or e.reductions_precomm for e in x.employees)
        c["cap_h"] += any(0 < e.wages_rd - e.reductions_rd < r["base_amount"] * e.days_employed / 365
                          * e.wages_rd / e.wages_total for e in x.employees if e.wages_total > 0)
    text = (f"CRIC: {CRIC_CASES} cases; minimum applies {c['minimum']}; above the limit {c['above_limit']}; "
            f"pre-commercialization {c['precomm']}; short year {c['short']}; "
            f"employee reductions {c['reductions']}; column O limited by column H {c['cap_h']}\n")
    rng = random.Random(FED_SEED)
    c = dict(above=0, nil=0, short_above=0, reduced=0, qualifying=0, refund_40=0, not_ccpc=0, floor=0)
    for _ in range(FED_CASES):
        k = rand_federal_case(rng)
        r = sred_federal(**k)
        above = r["qualified_expenditures"] > r["expenditure_limit"] > 0
        c["above"] += above
        c["nil"] += r["expenditure_limit"] == 0
        c["short_above"] += above and k["days_in_tax_year"] < 357
        c["reduced"] += k["is_ccpc"] and 0 < k["prior_year_taxable_capital"] - 15_000_000 < 60_000_000
        c["qualifying"] += r["is_qualifying_corporation"]
        c["refund_40"] += r["is_qualifying_corporation"] and r["itc_basic"] > 0
        c["not_ccpc"] += not k["is_ccpc"]
        c["floor"] += r["qualified_expenditures"] == 0
    text += (f"federal: {FED_CASES} cases; above a limit that is not nil {c['above']} (short year: {c['short_above']}); "
             f"nil limit {c['nil']}; reduced limit {c['reduced']}; not a CCPC {c['not_ccpc']}; "
             f"qualifying corporation {c['qualifying']}; 40% refund used {c['refund_40']}; "
             f"expenditures at zero {c['floor']}\n")
    rng = random.Random(BOTH_SEED)
    c = dict(gain=0, reduced=0, nil=0, qualifying=0, above=0, short_limit=0)
    for _ in range(BOTH_CASES):
        x = rand_case(rng)
        x.expenditure_limit = F(1_000_000)
        fed = rand_federal(rng, x)
        q = quebec_ccpc(x, **fed)
        f = q["low_rd"]["federal"]
        c["gain"] += q["gain_from_allocation"] > 0
        c["reduced"] += 0 < fed["prior_year_taxable_capital"] - 15_000_000 < 60_000_000
        c["nil"] += f["expenditure_limit"] == 0
        c["qualifying"] += f["is_qualifying_corporation"]
        c["above"] += f["qualified_expenditures"] > f["expenditure_limit"] > 0
        c["short_limit"] += x.days_in_tax_year < 357 and f["qualified_expenditures"] > f["expenditure_limit"] > 0
    text += (f"combined: {BOTH_CASES} cases; allocation changes the total {c['gain']}; "
             f"reduced federal limit {c['reduced']}; nil federal limit {c['nil']}; "
             f"above a federal limit that is not nil {c['above']} (short year: {c['short_limit']}); "
             f"qualifying corporation {c['qualifying']}")
    return text


if __name__ == "__main__":
    d = sys.argv[1]
    write_cric(f"{d}/test_sweep_cric.catala_en")
    write_federal(f"{d}/test_sweep_federal.catala_en")
    write_combined(f"{d}/test_sweep_combined.catala_en")
    print(coverage())
