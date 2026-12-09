# qc-credits

**Executable rules for the R&D tax credits of a Québec company.**

A Québec company that does R&D can claim two credits on the same work: the
CRIC from Québec and the SR&ED investment tax credit from Canada. qc-credits
computes the two from one set of inputs. Each rule is written in
[Catala](https://catala-lang.org), a programming language made for
legislation, with a reference to its official source. The Québec part follows
form RD-1029.8.CR line by line. The results are tested against the examples
that the two governments publish.

> **This is a calculation engine. It is not tax advice. No tax specialist has reviewed it yet.

| | |
|---|---|
| Credits | CRIC (Québec; "tax credit for R&D and pre-commercialization" on the form) and SR&ED investment tax credit (federal) |
| Company profile | Canadian-controlled private corporation (CCPC) in Québec that is not associated with another corporation |
| Sources of the rules | Form RD-1029.8.CR (2026-09), Income Tax Act sections 127 and 127.1, the Québec budget documents, three CRA policies |
| Official amounts reproduced | 13 of 13, from 4 published examples |
| Tests | 411 pass in the Catala interpreter, 400 pass on the generated Python |
| Citations | 40 Taxation Act sections and 37 paragraphs checked against the index of lean-qc-law: all in force |
| Output | A Python package that other software can call |

## An example

Three developers, $100,000 each, 80% of the wages for R&D, taxation year 2026.

| Step | Amount |
|---|---:|
| R&D wages (form line 59) | $240,000 |
| Exclusion threshold: the $50,000 minimum applies (line 151) | $50,000 |
| **CRIC, Québec:** 30% of $190,000 (line 180) | **$57,000** |
| Federal proxy amount: 55% of $240,000 | $132,000 |
| Federal qualified expenditures: $240,000 + $132,000 - $57,000 | $315,000 |
| **SR&ED credit, federal:** 35% of $315,000 | **$110,250** |
| **Total of the two credits** | **$167,250** |

The total is 69.7% of the R&D wages. This table is the output of
`examples/three_developers.py`. It is a derived case, not an official example.
The engine does not compute the effect of the credits on income tax.

## Why rules as code

The two calculations are linked: the Québec credit reduces the base of the
federal credit. Québec also changed its rules. For taxation years that begin
after 25 March 2025, one new credit, the CRIC, replaces the previous R&D
credits. It has a threshold that is computed for each employee.

These rules are arithmetic in legal language. When they are code:

- each amount has a trace to a rule, and each rule has a source;
- the examples that a government publishes become tests;
- a program can compare the decisions that the law gives to the company.

## Who it is for

- A developer who builds a tax or finance tool and needs a tested calculation.
- An accountant or a claim preparer who wants a second, independent calculation.
- A founder who wants to see how the two credits are computed.

## The rules, in short

| Credit | Rule | Source |
|---|---|---|
| CRIC | Eligible wages: for each employee, the wages for the activity less assistance and other reductions | Form, tables 2.1 and 2.2 |
| CRIC | Half of arm's-length contracts and all of new equipment, each after its reductions | Form, part 5 |
| CRIC | Amount for one employee: basic personal amount x days employed / 365 x share of the wages for the activity | Form, columns I to O |
| CRIC | Exclusion threshold: the greater of the employee amounts and $50,000 x days of the year / 365 | Form, part 6.1 |
| CRIC | Two components, R&D and pre-commercialization. For each: 30% up to its part of the $1,000,000 limit, 20% on the remainder | Form, parts 7 and 8 |
| CRIC | The corporation divides the $50,000 minimum and the $1,000,000 limit between the two components | Form, lines 153 and 165 |
| Federal | Proxy amount: 55% of the salary base | Income Tax Act s. 127(9); CRA policy |
| Federal | Qualified expenditures: salaries, proxy amount, 80% of arm's-length contracts, materials, less the provincial credit and other assistance | s. 127(9), 127(18) |
| Federal | 35% up to the expenditure limit for a CCPC, 15% above | s. 127(9), 127(10.1) |
| Federal | Limit: $6,000,000. It decreases when the taxable capital is above $15,000,000 and is nil at $75,000,000 | s. 127(10.2) |
| Federal | Refundable part: all of the 35% credit, and 40% of the 15% credit for a qualifying corporation | s. 127.1 |

[RULES.md](RULES.md) gives the source of each rule, how far it is verified,
and the tests that fail if the rule changes.

## How it is checked

**1. Official examples.** The engine gives the printed amount, to the dollar,
for each of these 13 amounts.

| Official example | Amounts compared |
|---|---|
| Québec budget 2025-2026, table 5 (project of $500,000) | Threshold $72,221, CRIC $90,834, R&D component $72,667, pre-commercialization component $18,167 |
| Québec budget 2025-2026, table 6 (project of $5,000,000) | Threshold $619,033, CRIC $646,193, components $536,955 and $109,239 |
| CRA, Assistance and Contract Payments Policy, appendix A.1 | Proxy amount $440,000, qualified expenditures $1,116,000, federal credit $390,600 |
| Same policy, example 6.1 | Proxy amount $55,000, qualified expenditures $139,500 |

**2. Hand calculations from the form and the Act.** 43 cases are worked line
by line in the test files, to the cent: 16 from the lines of form
RD-1029.8.CR, 21 from sections 127 and 127.1 of the Income Tax Act, and 6 for
the two credits together. They cover what the official examples do not: short
taxation years, the $50,000 minimum, reductions, contracts, the two decisions
of the corporation, the federal limit and the refundable part.

**3. A second calculation.** `oracle/oracle.py` computes the same credits in
Python with exact fractions. It was written separately from the Catala files.
The two agree within $1 on 350 random cases.

**4. The generated code.** Catala compiles the rules to Python. The same 400
tests pass on that Python package.

**5. Refusals.** 11 tests make sure that a case outside the limits gives an
error and not an amount.

**6. Citations.** `tools/check_citations.py` compares each Taxation Act
citation with the data of
[lean-qc-law](https://github.com/andrewkoumoudjian/lean-qc-law), which states
each article of the Québec statutes with its status, its paragraphs and its
references to other provisions. The 40 cited sections and the 37 cited
paragraphs exist and are in force. 40 references between sections that the
text of the engine relies on are as expected. The result is in
[docs/CITATIONS.md](docs/CITATIONS.md). This check proves that a citation
points to a real provision. It does not prove that the rule says what the
provision says.

The limit of these checks: an official example exists only for a full year
with wages and equipment. For the other paths, the hand calculations and the
two programs agree, but the same author made the reading of the form, the
hand calculations and the two programs. Agreement finds coding errors. It does
not find reading errors. A tax specialist or a real, filed claim must confirm
the reading.

## It refuses what it does not cover

The engine gives an error, not an amount, for:

- a taxation year that begins on or before 25 March 2025;
- a year with no encoded parameter (2027 and later);
- employee lines and amounts that are not coherent;
- capital expenditures in the federal credit;
- an associated corporation.

Some cases are not covered and not detected: partnerships, assistance repaid
in the year, the federal revenue election, and others. The engine also does
not check that an expenditure is eligible. The complete list is in
[docs/STATUS.md](docs/STATUS.md).

## A decision that the engine compares

The form lets the corporation divide the $50,000 minimum (line 153) and the
$1,000,000 limit (line 165) between R&D and pre-commercialization. The Québec
credit is the same for each decision. In this encoding the federal credit is
not the same, because only the R&D component of the CRIC reduces the federal
base. The engine computes the two extreme decisions.

With the wages of budget table 6, the difference is $19,117.

This is a reading of the texts, not a confirmed rule. It is open point I-3 in
[RULES.md](RULES.md). A tax specialist must confirm it before any use.

## How it works

```
 employee lines, contracts,           +----------------------------+
 equipment, reductions -------------> | Cric                       | --> Québec credit:
                                      | cric.catala_en             |     amounts V.1 and V.2
                                      +-------------+--------------+
                                                    |  amount V.1 =
                                                    v  provincial assistance
 federal salaries, salary base, ----> +----------------------------+
 contracts, materials                 | SredFederal                | --> federal credit and
                                      | sred_federal.catala_en     |     its refundable part
                                      +-------------+--------------+
                                                    v
                                      +----------------------------+
                                      | QuebecCcpcRdCredits        | --> total, for the two
                                      | rd_credits.catala_en       |     extreme decisions
                                      +----------------------------+
```

`clerk build` compiles the three modules to the Python package `qc_credits`.

## Quick start

To run the example, Python 3.12 or later is sufficient. The folder
`dist/python` has a copy of the generated package.

    python3 examples/three_developers.py

To run the tests and to build the package again, you need Catala 1.3.2 (the
commands `clerk` and `catala`).

    cd catala
    clerk test                      # 411 tests
    clerk test --backend python     # the 400 scope tests, on the generated Python
    clerk build                     # writes catala/_target/python/qc_credits
    cd ..
    python3 examples/three_developers.py

To run the citation check, you need a copy of lean-qc-law. The check reads
its files as text. It does not need Lean.

    git clone https://github.com/andrewkoumoudjian/lean-qc-law ../lean-qc-law
    python3 tools/check_citations.py --index ../lean-qc-law --report docs/CITATIONS.md

Without a local Catala, the container image that lean-qc-law uses is an
alternative. It was not tested with this project.

    docker run --rm -u "$(id -u):$(id -g)" -v "$PWD:/workspace" \
      -w /workspace/catala registry.gitlab.inria.fr/catala/ci-images:1.3.2-python \
      clerk test

## Project layout

| Path | Content |
|---|---|
| `catala/src/` | The three modules: `cric`, `sred_federal`, `rd_credits` |
| `catala/tests/` | Official examples, hand calculations, 350 generated cases, refusals |
| `oracle/` | The second calculation, and the generator of the random cases |
| `tools/` | The citation check, and the list of references that it expects |
| `examples/` | A script that calls the generated Python package |
| `dist/python/` | A copy of the generated Python package for this version |
| `RULES.md` | Each rule, its source, its verification status, its tests |
| `docs/STATUS.md` | Test results, changes, limits, and open points in detail |
| `docs/CLAIM_FILE.md` | What a claim needs besides the calculation: conditions, dates, forms, documents to keep |
| `docs/CITATIONS.md` | The result of the citation check (generated) |

## Roadmap

1. Rebuild one real, filed claim and compare each line of the form.
2. Get a review by a tax specialist, with the three open points of RULES.md.
3. Add the refused cases, one at a time, each with a test: associated
   corporations, federal capital expenditures, partnerships.
4. Add other credit programs for Québec businesses.
5. Connect the evidence (payroll, time records, invoices) and draft the claim.
   [docs/CLAIM_FILE.md](docs/CLAIM_FILE.md) lists the documents that Revenu
   Québec asks a corporation to keep, with the engine input that each one
   supports.

The aim is one engine that finds each amount that a government owes a Québec
business, and shows the proof.

## Sources

- Revenu Québec, form RD-1029.8.CR, "Crédit d'impôt pour la R-D et la
  précommercialisation" (2026-09), and its English courtesy translation
  RD-1029.8.CR-T
- [Revenu Québec, CRIC, codes 112 and 113](https://www.revenuquebec.ca/fr/entreprises/impots/impot-des-societes/credits-dimpot-des-societes/credits-auxquels-une-societe-peut-avoir-droit/credit-dimpot-pour-la-r-d-et-la-precommercialisation-cric-codes-112-et-113/) (conditions, dates, forms, documents to keep)
- [S.Q. 2025, chapter 35](https://www.publicationsduquebec.gouv.qc.ca/fileadmin/Fichiers_client/lois_et_reglements/LoisAnnuelles/fr/2025/2025C35F.PDF), section 94 (Taxation Act, sections 1029.8.21.16.1 to 1029.8.21.16.31)
- [Income Tax Act](https://laws-lois.justice.gc.ca/eng/acts/I-3.3/), sections 127 and 127.1, consolidation current to 12 November 2026
- [Québec budget 2025-2026, Renseignements additionnels](https://www.finances.gouv.qc.ca/Budget_et_mise_a_jour/budget/documents/Budget2526_RenseignementsAdd.pdf), section A
- [Québec budget 2025-2026, Innover pour prospérer](https://www.finances.gouv.qc.ca/Budget_et_mise_a_jour/budget/documents/Budget2526_InnoverPourProsperer.pdf), tables 5 and 6
- [Québec.ca, CRIC](https://www.quebec.ca/entreprises-et-travailleurs-autonomes/gerer-finances/fiscalite/aide-fiscale-projets-r-d-innovation/credit-impot-recherche-innovation-commercialisation)
- [Ministère des Finances du Québec, parameters of the personal income tax system for 2026](https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTEN_IncomeTax2026.pdf) (basic personal amount for 2025 and 2026)
- [Revenu Québec, principal changes for 2026](https://www.revenuquebec.ca/fr/entreprises/retenues-a-la-source-et-cotisations-de-lemployeur/employeur-principaux-changements-2027/employeur-principaux-changements-2026/) (basic personal amount for 2026)
- [CRA, Assistance and Contract Payments Policy](https://www.canada.ca/en/revenue-agency/services/scientific-research-experimental-development-tax-incentive-program/assistance-contract-payments-policy.html)
- [CRA, Prescribed Proxy Amount Policy](https://www.canada.ca/en/revenue-agency/services/scientific-research-experimental-development-tax-incentive-program/prescribed-proxy-amount-policy.html)
- [CRA, Contract Expenditures for SR&ED Performed on Behalf of a Claimant Policy](https://www.canada.ca/en/revenue-agency/services/scientific-research-experimental-development-tax-incentive-program/contract-expenditures-performed-on-behalf-a-claimant-policy.html)
- [Raymond Chabot Grant Thornton, Planiguide, SR&ED credit table](https://www.rcgt.com/fr/planiguide/tableaux/4-impot-des-societes-et-impot-federal-americain/credits-dimpot-pour-la-rsde/) (secondary source, for the start date of the $6,000,000 limit only)

How each source was read: the form, the Revenu Québec page on the CRIC, and
sections 127 and 127.1 of the Income Tax Act were read in full. The Taxation
Act sections were read through an automated summary of the French text, not
line by line. The structure of these sections (status, paragraphs, references)
was then checked against lean-qc-law. The Income Tax Regulations were not
read: the 55% rate is from the CRA policy.

## Acknowledgements

- [lean-qc-law](https://github.com/andrewkoumoudjian/lean-qc-law) by Andrew
  Koumoudjian. The project layout and the test style follow its `catala/`
  folder. The citation check reads its index of the Taxation Act and its
  lists of references. Its Catala files encode the previous Québec R&D
  credit: the three modules here are new.
- [Catala](https://catala-lang.org) is developed by Inria and its contributors.

## Disclaimer

This software is a calculation aid. It does not replace a tax professional,
and it can be wrong. Do not file a claim from its output without a review.
