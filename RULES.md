# Rule register

Each rule of the engine, its source, how far it is verified, and the tests
that fail if the rule changes.

Status values:

- **Example**: an official worked example gives the same amount.
- **Form**: the rule is a line of form RD-1029.8.CR. A hand calculation from
  the form is a test. No official example covers this path.
- **Act**: the rule is in the text of the Income Tax Act, which was read in
  full for sections 127 and 127.1. A hand calculation is a test.
- **Policy**: the rule is in a CRA policy.
- **Secondary**: the rule is in a professional summary, not in an official
  text.
- **Choice**: a reading where the texts do not decide. A tax specialist must
  confirm it.

Sources:

- F = Revenu Québec, form RD-1029.8.CR (2026-09), with its English courtesy
  translation RD-1029.8.CR-T. "F 153" is line 153.
- TA = Taxation Act, sections 1029.8.21.16.1 to 1029.8.21.16.31 (S.Q. 2025,
  c. 35, s. 94). ".11" is section 1029.8.21.16.11. ".11 al. 2 a)" is paragraph
  a) of its second "alinéa". With no "al.", the first "alinéa" is meant. The
  French text was read through an automated summary, not line by line.
  `tools/check_citations.py` checks each section and each pinpoint against
  the index of lean-qc-law: see `docs/CITATIONS.md`.
- RA = Budget 2025-2026, Renseignements additionnels.
- MF = Ministère des Finances du Québec, parameters of the personal income tax
  system for 2026.
- IP = Budget 2025-2026, Innover pour prospérer.
- ITA = Income Tax Act, consolidation current to 12 November 2026.
- AP = CRA, Assistance and Contract Payments Policy.
- PP = CRA, Prescribed Proxy Amount Policy.
- CP = CRA, Contract Expenditures for SR&ED Performed on Behalf of a Claimant
  Policy.
- RC = Raymond Chabot Grant Thornton, Planiguide.
- RQP = Revenu Québec, web page "Crédit d'impôt pour la R-D et la
  précommercialisation (CRIC) – Codes 112 et 113".

Tests are in `catala/tests/`. The 350 generated cases (`test_sweep_*`) use all
the rules and are not in the tables.

## CRIC (`catala/src/cric.catala_en`)

| # | Rule | Source | Status | Tests |
|---|---|---|---|---|
| Q1 | Applies to taxation years that begin after 25 March 2025 | F page 1; RQP; S.Q. 2025, c. 35, s. 94, par. 2 | Form | `OldRegimeYear` |
| Q2 | Eligible wages for one line: wages for the activity, less assistance, benefits, contract payments and wages that give another credit (column H) | F 20 to F 26, notes 3 to 8; TA .3 a), b), d), f), h), .4 a), b), d), f), h), .16, .22 | Example without reductions; Form with reductions | `BudgetTable5`, `BudgetTable6`, `Reductions` |
| Q3 | Basic personal amount of the calendar year in which the taxation year begins: $18,571 (2025), $18,952 (2026) | F column I, note 9; TA .11 al. 2 a); TA s. 752.0.0.1, 750.2; RA p. A.5; MF; Revenu Québec | Example for 2025; official parameter table for 2026 | `BudgetTable5`, `ContractsOnly`, `NoParameterYet` |
| Q4 | Column L = basic personal amount x days employed / 365. The divisor is 365 in all cases | F columns I to L; TA .11 al. 2 a), .12 al. 2 a) | Form | `PartYearEmployee`, `ShortYearMinimum`, `Year356Days` to `Year371Days` |
| Q5 | Column O = column L x wages for the activity / total wages of the employee | F columns M to O; TA .11 b), .11 al. 2, .12 b), .12 al. 2 | Example | `BudgetTable5`, `BudgetTable6`, `TwoLinesOneEmployee` |
| Q6 | Column O cannot be more than column H | F column O; TA .11 b), .12 b) | Form; **point I-4** | `Reductions` |
| Q7 | Half of the consideration paid at arm's length, after its reductions | F 110 to F 121; TA .3 c), e), g), i), j), .4 c), e), g), i), j) | Form | `ContractsOnly`, `Reductions` |
| Q8 | Equipment in full, after its reductions. Other current expenses do not count | F 125 to F 131, note 28; TA .3 k), .4 k); IP tables 5, 6 | Example without reductions; Form with reductions | `BudgetTable5`, `BudgetTable6`, `Reductions` |
| Q9 | Minimum = $50,000 x days of the taxation year / 365, with the real days in all cases | F 145 to F 149; TA .11 a) | Form | `ShortYearMinimum`, `Year356Days` to `Year371Days` |
| Q10 | Exclusion threshold = the greater of the minimum and the total of the determined amounts | F 150, F 151 | Example above the minimum; Form for the minimum | `BudgetTable5`, `BudgetTable6`, `ContractsOnly`, `ThreeDevelopers` |
| Q11 | When the determined amounts are the threshold, each component takes its own amounts | F 153; TA .11 b), .12 b) | Example | `BudgetTable5`, `BudgetTable6` |
| Q12 | When the minimum is the threshold, the corporation divides it between the components. A part cannot be more than line 152 | F 153; TA .11 a), .12 a) | Form | `MinimumToRdFirst`, `MinimumToPrecommFirst`, `BelowTheMinimum` |
| Q13 | Limit = $1,000,000, or the share of the corporation in an associated group | F 160; TA .6 a), b), .7, .8 | Form | `ShareOfTheLimit`, `LimitAboveMaximum` |
| Q14 | For a taxation year of less than 357 days (51 weeks), limit x days / 365 | F 161 to F 164, note 33; TA .9 b) | Form | `ShortYearLimit`, `Year356Days`, `Year357Days` |
| Q15 | The corporation divides the limit between the components. A part cannot be more than line 156 | F 165 to F 167; TA .13 al. 2 e), .13 al. 2 f) | Example for "R&D first"; Form for the other decision | `BudgetTable6`, `LimitToRdFirst`, `LimitToPrecommFirst` |
| Q16 | For each component: 30% of the expenditures at the increased rate, 20% of the remainder. The limit is counted after the threshold | F 170 to F 178, F 190 to F 198; TA .13 a), .13 b); IP table 6 | Example | `BudgetTable5`, `BudgetTable6` |
| Q17 | The federal investment tax credit is not assistance for the CRIC | F note 4 | Form | No test: the CRIC is computed before the federal credit |

Not encoded: a corporation that claims as a member of a partnership (F part 4;
TA .14), the credit for assistance repaid in the year (F 179, F 199;
TA .17 to .21), the special tax when a credit must be repaid (F part 8;
TA s. 1129.0.10.11 to 1129.0.10.17), the sharing of the basic personal amount
between several credits (F note 9), the rules for an associated group
(TA .7 to .10: the input is the final share of the limit), and the conditions
for a qualified corporation and for each expenditure (TA .1 to .5, .15,
.22 to .31).

## Federal credit (`catala/src/sred_federal.catala_en`)

| # | Rule | Source | Status | Tests |
|---|---|---|---|---|
| F1 | Proxy amount = 55% of the salary base | ITA s. 127(9) "qualified expenditure" (b); PP s. 3.0; AP appendix A.1 | Example | `CraAppendixA1`, `CraExample61` |
| F2 | The salary base is a part of the salary expenditure: the two are separate inputs | PP s. 4.0, 4.1 | Policy | `SalaryBaseBelowSalaries`, `FederalBaseAboveSalaries` |
| F3 | Salaries and materials count in full. 80% of an arm's-length contract counts | ITA s. 127(9) "qualified expenditure" (a)(i), (a)(ii); CP | Act | `ContractsAndMaterials` |
| F4 | Assistance in respect of SR&ED reduces the qualified expenditures. A provincial R&D credit is assistance, the part for the proxy amount included | ITA s. 127(18); AP s. 4.5, appendix A.1, example 6.1 | Example | `CraAppendixA1`, `CraExample61`, `AssistanceAboveExpenditures` |
| F5 | Credit = 15% of the qualified expenditures | ITA s. 127(9) "investment tax credit" (a.1) | Act | `LimitAt75Million`, `NotACcpc` |
| F6 | 20% more for a CCPC, up to the expenditure limit (35% in total) | ITA s. 127(10.1); AP appendix A.1 | Example for the rate | `CraAppendixA1`, `LimitAt45Million` |
| F7 | Limit = $6,000,000 x ($60,000,000 - A) / $60,000,000. A is the taxable capital of the previous year above $15,000,000, $60,000,000 at most | ITA s. 127(10.2) | Act | `LimitNoCapital` to `LimitAt90Million` |
| F8 | For a taxation year of less than 51 weeks, limit x days / 365 | ITA s. 127(10.5)(b) | Act | `ShortYear200Days`, `Year356DaysFederal`, `Year357DaysFederal` |
| F9 | For a CCPC, the 35% credit on current expenditures is refundable in full | ITA s. 127.1(2), (2.01) | Act | `RefundBelowLimitHighIncome`, `RefundNotQualifying` |
| F10 | A qualifying corporation also gets 40% of the 15% credit | ITA s. 127.1(2) | Act | `RefundQualifying`, `RefundNoLimitNoIncome` |
| F11 | Qualifying corporation: taxable income of the previous year not more than $500,000 x ($60,000,000 - A) / $60,000,000 | ITA s. 127.1(2) | Act | `RefundQualifying`, `RefundNotQualifying`, `RefundNoLimitSomeIncome` |
| F12 | The $6,000,000 limit applies to taxation years that begin after 15 December 2024 | RC | Secondary | `FederalOldYear` |

Not encoded, and refused: capital expenditures, associated corporations.

Not encoded, and not detected: the revenue election (ITA s. 127(10.31),
(10.32)), eligible Canadian public corporations (s. 127(10.6)), excluded
corporations, a previous taxation year of less than 51 weeks (s. 127.1(4)),
the overall cap on the proxy amount (PP s. 5.0), and the calculation of the
limits for specified employees (PP s. 4.1).

## Combination (`catala/src/rd_credits.catala_en`)

| # | Rule | Source | Status | Tests |
|---|---|---|---|---|
| C1 | The R&D component of the CRIC (amount V.1) is the provincial assistance of the federal calculation | ITA s. 127(18); AP s. 4.5 | Policy | `ThreeDevelopers` |
| C2 | The pre-commercialization component (amount V.2) is not assistance in respect of SR&ED | F note 1 | **Choice I-3** | `AllocationOfMinimum`, `AllocationOfLimit`, `BudgetTable6Both` |
| C3 | All of amount V.1 reduces the federal qualified expenditures | none | **Choice I-5** | `BudgetTable6Both` |
| C4 | The federal inputs are separate inputs | PP s. 4.0 | Policy | `AllocationOfLimit` |

## Open points for a tax specialist

**I-3. Amount V.2 and the federal credit.** The form lets the corporation
divide the $50,000 minimum (line 153) and the $1,000,000 limit (line 165)
between R&D and pre-commercialization. The total CRIC does not change. Amount
V.1 changes. If only amount V.1 is assistance in respect of SR&ED, the federal
credit changes too: $2,100 in `AllocationOfMinimum`, $16,060 in
`AllocationOfLimit`, $19,117 with the wages of budget table 6. Question: is
amount V.2 assistance "in respect of" SR&ED under ITA s. 127(18)? And does the
CRA accept each division that the form permits? One fact for this question
(RQP): for the R&D component, Revenu Québec says that the CRA decides if the
scientific projects are eligible. The page says nothing of this type for the
pre-commercialization component.

**I-4. Column O of the form and the text of the Act.** On the form, the ratio
uses the wages for the activity before the reductions (column M is column E),
and the result cannot be more than the wages after the reductions (column H).
In the Act, as read through a summary, the amount for an employee is the
lesser of the wages "taken into account" in the expenditure and the result of
the formula, and the reductions for assistance are in a different section
(.16). The two readings can differ for an employee whose wages have large
reductions. The engine follows the form. Question: does the form give the
amount that the Act gives in that case? One fact for this question
(`docs/CITATIONS.md`): in the data of lean-qc-law, section .16 refers to the
expenditure sections (.3, .4) and to the credit sections (.13, .14). It does
not refer to the threshold sections (.11, .12), and they do not refer to it.

**I-5. Amount V.1 and expenditures that are not in the federal claim.** Amount
V.1 can contain a credit for equipment, and for contracts at 50%. The federal
calculation here has no equipment and takes contracts at 80%. The engine
subtracts all of amount V.1 from the federal qualified expenditures. This can
make the federal credit too small. Question: which part of amount V.1 is "in
respect of" the expenditures of the federal claim?

**Settled by the form** (they were choices I-1 and I-2 in the first version):

- The day adjustment divides by 365, not by the days of the taxation year.
- The $50,000 minimum is not divided in proportion to the employee amounts.
  The corporation divides it.

**Literal results of the form to know about:**

- A taxation year of 53 weeks has 371 days. Line 149 then gives a minimum of
  $50,821.92, and an employee who is employed all the year gets 371/365 of the
  basic personal amount. The form has no note on these lines.
- When the determined amounts are equal to the minimum, the engine uses the
  determined amounts for line 153.
