"""Independent reference calculation for the CRIC and the federal SR&ED credit.

Written separately from the Catala files, with exact fractions (no rounding
until the end). The CRIC part follows the lines of form RD-1029.8.CR (2026-09).
It encodes the same reading of the rules as the Catala modules, so agreement
finds coding errors, not reading errors. Reading errors are found by the
official examples in catala/tests/test_*_official.catala_en.
"""
from dataclasses import dataclass, field, replace
from fractions import Fraction as F
from typing import List

BASE_AMOUNT = {2025: F(18571), 2026: F(18952)}   # Québec basic personal amount (form column I)


class OutOfScope(Exception):
    """The case is not covered. No number is returned."""


@dataclass
class Employee:                       # one line of tables 2.1 and 2.2
    wages_total: F                    # column N
    days_employed: int                # column J
    wages_rd: F = F(0)                # column E, table 2.1
    reductions_rd: F = F(0)           # columns F + G, table 2.1
    wages_precomm: F = F(0)           # column E, table 2.2
    reductions_precomm: F = F(0)      # columns F + G, table 2.2


@dataclass
class CricInput:
    start: tuple                      # (year, month, day), first day of the taxation year
    days_in_tax_year: int             # lines 146 and 161
    employees: List[Employee] = field(default_factory=list)
    contracts_rd: F = F(0)            # line 113 A
    contract_reductions_rd: F = F(0)  # line 114 A
    contracts_precomm: F = F(0)
    contract_reductions_precomm: F = F(0)
    capital_rd: F = F(0)              # line 125 A
    capital_reductions_rd: F = F(0)   # line 126 A
    capital_precomm: F = F(0)
    capital_reductions_precomm: F = F(0)
    expenditure_limit: F = F(1_000_000)     # line 160
    minimum_to_rd_first: bool = True        # decision on line 153
    limit_to_precomm_first: bool = False    # decision on line 165


def _split(amount: F, first_room: F, second_room: F):
    """Put `amount` in the first column up to its room, then in the second."""
    first = min(amount, first_room)
    return first, min(amount - first, second_room)


def cric(x: CricInput) -> dict:
    if x.start <= (2025, 3, 25):
        raise OutOfScope("taxation year begins on or before 25 March 2025")
    if not 1 <= x.days_in_tax_year <= 371:          # a taxation year has 53 weeks at most
        raise OutOfScope("number of days in the taxation year")
    if x.start[0] not in BASE_AMOUNT:
        raise OutOfScope(f"no basic personal amount for {x.start[0]}")
    if not 0 <= x.expenditure_limit <= 1_000_000:
        raise OutOfScope("expenditure limit")
    for amount, red in ((x.contracts_rd, x.contract_reductions_rd), (x.contracts_precomm, x.contract_reductions_precomm),
                        (x.capital_rd, x.capital_reductions_rd), (x.capital_precomm, x.capital_reductions_precomm)):
        if not 0 <= red <= amount:
            raise OutOfScope("incoherent contract or equipment amounts")
    for e in x.employees:
        ok = (0 <= e.days_employed <= x.days_in_tax_year and 0 <= e.reductions_rd <= e.wages_rd
              and 0 <= e.reductions_precomm <= e.wages_precomm and e.wages_rd + e.wages_precomm <= e.wages_total)
        if not ok:
            raise OutOfScope("incoherent employee record")

    line = {}
    base = BASE_AMOUNT[x.start[0]]

    def column_o(e: Employee, wages: F, reductions: F) -> F:
        if e.wages_total <= 0 or wages <= 0:
            return F(0)
        column_l = base * e.days_employed / 365
        return min(wages - reductions, column_l * wages / e.wages_total)

    line["59"] = sum((e.wages_rd - e.reductions_rd for e in x.employees), F(0))
    line["60"] = sum((e.wages_precomm - e.reductions_precomm for e in x.employees), F(0))
    line["79"] = sum((column_o(e, e.wages_rd, e.reductions_rd) for e in x.employees), F(0))
    line["80"] = sum((column_o(e, e.wages_precomm, e.reductions_precomm) for e in x.employees), F(0))
    line["138A"] = line["59"] + (x.contracts_rd - x.contract_reductions_rd) / 2 + x.capital_rd - x.capital_reductions_rd
    line["138B"] = (line["60"] + (x.contracts_precomm - x.contract_reductions_precomm) / 2
                    + x.capital_precomm - x.capital_reductions_precomm)
    line["149"] = F(50_000) * x.days_in_tax_year / 365
    line["150"] = line["79"] + line["80"]
    line["151"] = max(line["149"], line["150"])
    if line["150"] >= line["149"]:
        line["153A"], line["153B"] = line["79"], line["80"]
    elif x.minimum_to_rd_first:
        line["153A"], line["153B"] = _split(line["149"], line["138A"], line["138B"])
    else:
        line["153B"], line["153A"] = _split(line["149"], line["138B"], line["138A"])
    line["156A"] = line["138A"] - line["153A"]
    line["156B"] = line["138B"] - line["153B"]
    line["164"] = x.expenditure_limit if x.days_in_tax_year >= 357 else x.expenditure_limit * x.days_in_tax_year / 365
    if x.limit_to_precomm_first:
        line["167B"], line["167A"] = _split(line["164"], line["156B"], line["156A"])
    else:
        line["167A"], line["167B"] = _split(line["164"], line["156A"], line["156B"])
    line["180"] = line["167A"] * F(30, 100) + (line["156A"] - line["167A"]) * F(20, 100)   # V.1, code 112
    line["200"] = line["167B"] * F(30, 100) + (line["156B"] - line["167B"]) * F(20, 100)   # V.2, code 113
    return dict(line=line, base_amount=base,
                eligible_wages_rd=line["59"], eligible_wages_precomm=line["60"],
                determined_rd=line["79"], determined_precomm=line["80"],
                before_threshold_rd=line["138A"], before_threshold_precomm=line["138B"],
                minimum_amount=line["149"], threshold=line["151"],
                threshold_rd=line["153A"], threshold_precomm=line["153B"],
                expenditures_rd=line["156A"], expenditures_precomm=line["156B"],
                limit=line["164"], increased_rate_rd=line["167A"], increased_rate_precomm=line["167B"],
                credit_rd=line["180"], credit_precomm=line["200"], credit_total=line["180"] + line["200"])


def sred_federal(start, is_ccpc, prior_year_taxable_capital, salary_base, contracts_arm_length=F(0),
                 materials=F(0), capital=F(0), provincial_assistance=F(0), other_assistance=F(0),
                 prior_year_taxable_income=F(0), days_in_tax_year=365, is_associated=False,
                 salaries=None) -> dict:
    """`salaries` is the SR&ED salary expenditure. Without it, it is the salary base."""
    salaries = salary_base if salaries is None else salaries
    if start <= (2024, 12, 15):
        raise OutOfScope("taxation year begins before 16 December 2024")
    if not 1 <= days_in_tax_year <= 371:
        raise OutOfScope("number of days in the taxation year")
    if is_associated:
        raise OutOfScope("associated corporations")
    if capital != 0:
        raise OutOfScope("capital expenditures")
    if min(salary_base, contracts_arm_length, materials, provincial_assistance, other_assistance,
           prior_year_taxable_capital, prior_year_taxable_income) < 0:
        raise OutOfScope("negative amount")
    if salary_base > salaries:
        raise OutOfScope("salary base above the salary expenditure")
    ppa = salary_base * F(55, 100)
    qe = max(F(0), salaries + ppa + contracts_arm_length * F(80, 100) + materials
             - provincial_assistance - other_assistance)
    # Income Tax Act, s. 127(10.2) and s. 127.1(2): the same A in the two formulas
    a = min(F(60_000_000), max(F(0), prior_year_taxable_capital - 15_000_000))
    scale = (F(60_000_000) - a) / F(60_000_000)
    limit = F(6_000_000) * scale if is_ccpc else F(0)
    if days_in_tax_year < 357:                       # s. 127(10.5)(b): less than 51 weeks
        limit = limit * days_in_tax_year / 365
    income_limit = F(500_000) * scale
    qualifying = is_ccpc and prior_year_taxable_income <= income_limit
    at_35 = min(qe, limit)
    enhanced, basic = at_35 * F(35, 100), (qe - at_35) * F(15, 100)
    return dict(prescribed_proxy_amount=ppa, qualified_expenditures=qe, expenditure_limit=limit,
                itc_enhanced=enhanced, itc_basic=basic, itc_total=enhanced + basic,
                qualifying_income_limit=income_limit, is_qualifying_corporation=qualifying,
                itc_refundable=enhanced + (basic * F(40, 100) if qualifying else F(0)))


def quebec_ccpc(x: CricInput, federal_salary_base: F, federal_contracts_arm_length=F(0), federal_materials=F(0),
                federal_capital=F(0), federal_other_assistance=F(0), prior_year_taxable_capital=F(0),
                prior_year_taxable_income=F(0), is_associated=False, federal_salaries=None) -> dict:
    if is_associated:
        raise OutOfScope("associated corporations")
    out = {}
    for name, to_rd, to_pc in (("high_rd", False, False), ("low_rd", True, True)):
        c = cric(replace(x, minimum_to_rd_first=to_rd, limit_to_precomm_first=to_pc))
        f = sred_federal(x.start, True, prior_year_taxable_capital, federal_salary_base,
                         contracts_arm_length=federal_contracts_arm_length, materials=federal_materials,
                         capital=federal_capital, provincial_assistance=c["credit_rd"],
                         other_assistance=federal_other_assistance, prior_year_taxable_income=prior_year_taxable_income,
                         days_in_tax_year=x.days_in_tax_year, salaries=federal_salaries)
        out[name] = dict(cric=c, federal=f, total=c["credit_total"] + f["itc_total"])
    a, b = out["high_rd"]["total"], out["low_rd"]["total"]
    out["best_total"] = max(a, b)
    out["gain_from_allocation"] = max(a, b) - min(a, b)
    out["best_is_low_rd"] = b > a
    return out


def dollars(v: F) -> str:
    return f"{float(v):,.2f}"


if __name__ == "__main__":
    full = lambda rd=0, pc=0, total=90000: Employee(F(total), 365, F(rd), F(0), F(pc), F(0))
    # Budget 2025-2026, "Innover pour prospérer", table 5 (page 35)
    r = cric(CricInput((2025, 4, 1), 365, [full(90000)] * 3 + [full(10000, 70000)],
                       capital_rd=F(20000), capital_precomm=F(5000)))
    print("table 5:", dollars(r["threshold"]), dollars(r["credit_total"]), dollars(r["credit_rd"]),
          dollars(r["credit_precomm"]), "| official 72,221 90,834 72,667 18,167")
    # table 6 (page 36)
    big = [full(90000)] * 26 + [full(60000)] + [full(0, 90000)] * 6 + [full(0, 60000)]
    r = cric(CricInput((2025, 4, 1), 365, big, capital_rd=F(280000), capital_precomm=F(70000)))
    print("table 6:", dollars(r["threshold"]), dollars(r["credit_total"]), dollars(r["credit_rd"]),
          dollars(r["credit_precomm"]), "| official 619,033 646,193 536,955 109,239")
    # CRA, Assistance and Contract Payments Policy, appendix A.1 and example 6.1
    f = sred_federal((2026, 1, 1), True, F(0), F(800000), provincial_assistance=F(124000))
    print("CRA A.1:", dollars(f["prescribed_proxy_amount"]), dollars(f["qualified_expenditures"]),
          dollars(f["itc_total"]), "| official 440,000 1,116,000 390,600")
    f = sred_federal((2026, 1, 1), True, F(0), F(100000), provincial_assistance=F(15500))
    print("CRA 6.1:", dollars(f["qualified_expenditures"]), "| official 139,500")
    # derived: three developers, $100,000 each, 80% on R&D, year 2026
    q = quebec_ccpc(CricInput((2026, 1, 1), 365, [full(80000, 0, 100000)] * 3), federal_salary_base=F(240000))
    print("3 devs :", dollars(q["high_rd"]["cric"]["credit_total"]), dollars(q["high_rd"]["federal"]["itc_total"]),
          dollars(q["best_total"]))
