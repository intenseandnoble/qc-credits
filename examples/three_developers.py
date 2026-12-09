"""Calls the Python code that `clerk build` generates from the Catala files.

Run from the project folder:
    python3 examples/three_developers.py
Needs Python 3.12 or later (the generated runtime uses its syntax).

The script uses the package that `clerk build` writes in catala/_target/python.
If that folder does not exist, it uses the copy in dist/python.
"""
import os
import sys

if sys.version_info < (3, 12):
    sys.exit("This example needs Python 3.12 or later.")

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
TARGET = os.path.join(ROOT, "catala", "_target", "python")
if not os.path.isdir(os.path.join(TARGET, "qc_credits")):
    TARGET = os.path.join(ROOT, "dist", "python")
sys.path[:0] = [TARGET, os.path.join(TARGET, "libcatala")]

import qc_credits                                                 # noqa: E402

# The generated modules look for the Catala standard library in their own
# package. The build puts it in the folder libcatala, so add that folder.
qc_credits.__path__.append(os.path.join(TARGET, "libcatala"))

from catala_runtime import Array, Bool, Date, Integer, Money    # noqa: E402
from qc_credits.Cric import Employee                             # noqa: E402
from qc_credits.Rd_credits import QuebecCcpcRdCreditsIn, quebec_ccpc_rd_credits  # noqa: E402

ZERO = Money("0")


def dollars(m) -> str:
    return f"${int(m) / 100:,.2f}"


def employee(wages_total: str, wages_rd: str = "0", wages_precomm: str = "0", days: int = 365) -> Employee:
    """One line of tables 2.1 and 2.2 of form RD-1029.8.CR, with no reductions."""
    return Employee(wages_total=Money(wages_total), days_employed=Integer(days),
                    wages_rd=Money(wages_rd), reductions_rd=ZERO,
                    wages_precomm=Money(wages_precomm), reductions_precomm=ZERO)


def credits(employees, federal_salaries: str):
    """A full taxation year that begins on 1 January 2026, wages only."""
    return quebec_ccpc_rd_credits(QuebecCcpcRdCreditsIn(
        tax_year_start_in=Date((2026, 1, 1)),
        days_in_tax_year_in=Integer(365),
        is_associated_in=Bool(False),
        employees_in=Array(employees),
        contracts_rd_in=ZERO, contract_reductions_rd_in=ZERO,
        contracts_precomm_in=ZERO, contract_reductions_precomm_in=ZERO,
        capital_rd_in=ZERO, capital_reductions_rd_in=ZERO,
        capital_precomm_in=ZERO, capital_reductions_precomm_in=ZERO,
        federal_salaries_in=Money(federal_salaries),
        federal_salary_base_in=Money(federal_salaries),   # no bonus, no specified employee
        federal_contracts_arm_length_in=ZERO, federal_materials_in=ZERO,
        federal_capital_in=ZERO, federal_other_assistance_in=ZERO,
        prior_year_taxable_capital_in=ZERO, prior_year_taxable_income_in=ZERO,
    ))


# 1. Three developers, $100,000 each, 80% of the wages for R&D.
result = credits([employee("100000", wages_rd="80000") for _ in range(3)], federal_salaries="240000")
q, f = result.cric_high_rd, result.federal_high_rd
print("Three developers, $100,000 each, 80% of the wages for R&D, taxation year 2026\n")
rows = [
    ("R&D wages (form line 59)", q.eligible_wages_rd),
    ("Determined amounts: 3 x $18,952 x 80% (line 79)", q.determined_rd),
    ("Exclusion threshold: the $50,000 minimum (line 151)", q.threshold),
    ("Expenditures above the threshold (line 156)", q.expenditures_rd),
    ("CRIC, Quebec: 30% (line 180)", q.credit_total),
    ("Federal proxy amount: 55% of the salary base", f.prescribed_proxy_amount),
    ("Federal qualified expenditures, after the CRIC", f.qualified_expenditures),
    ("SR&ED credit, federal: 35%", f.itc_total),
    ("Total of the two credits", result.best_total),
]
for label, value in rows:
    print(f"  {label:<54}{dollars(value):>14}")
print(f"  {'Share of the R&D wages':<54}{int(result.best_total) / int(q.eligible_wages_rd):>13.1%}")

# 2. Twelve employees on R&D and six on pre-commercialization, $100,000 each.
#    The corporation decides how the $1,000,000 limit is divided (form line 165).
result = credits([employee("100000", wages_rd="100000") for _ in range(12)]
                 + [employee("100000", wages_precomm="100000") for _ in range(6)],
                 federal_salaries="1200000")
print("\nTwelve employees on R&D, six on pre-commercialization, $100,000 each\n")
print(f"  {'Decision for the limit':<38}{'CRIC, R&D':>14}{'CRIC, pre-comm.':>18}{'Federal':>14}{'Total':>14}")
for label, c, fed, total in (
        ("R&D first", result.cric_high_rd, result.federal_high_rd, result.total_high_rd),
        ("Pre-commercialization first", result.cric_low_rd, result.federal_low_rd, result.total_low_rd)):
    print(f"  {label:<38}{dollars(c.credit_rd):>14}{dollars(c.credit_precomm):>18}"
          f"{dollars(fed.itc_total):>14}{dollars(total):>14}")
print(f"  Difference: {dollars(result.gain_from_allocation)}. It depends on interpretation choice I-3 (see RULES.md).")
