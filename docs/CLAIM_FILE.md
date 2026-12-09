# The claim file: what a CRIC claim needs besides the calculation

Source: Revenu Québec, web page "Crédit d'impôt pour la R-D et la
précommercialisation (CRIC) – Codes 112 et 113". The text of the page was
supplied on 8 December 2026, because the site refuses automated requests.
This file is a summary, not a copy. Read the page before you rely on a point.

The engine computes amounts. It does not check that a corporation can claim,
and it does not make the documents in this file.

## 1. What the page changes in the engine

Nothing. The page gives no rule for the threshold, the rates or the limit. It
agrees with the engine on three points:

- the credit applies to taxation years that begin after 25 March 2025;
- form RD-1029.8.CR computes the R&D component and the pre-commercialization
  component separately;
- amount V.1 goes to the tax return with code 112 and amount V.2 with code
  113, on one of lines 440p to 440y.

## 2. Who can claim (not checked by the engine)

The corporation must, in its taxation year:

- have an establishment in Québec and carry on a business in Québec;
- do R&D or pre-commercialization activities in Québec for its business, or
  have them done in Québec under a contract.

Excluded corporations, in short: a corporation that is exempt from tax, a
Crown corporation or its wholly-controlled subsidiary, a corporation that is
controlled by a university entity, a public research centre or a research
consortium (or related to such a corporation), and a personal services
business. The exact list is on the page and in note 2 of the form.

A corporation that is a member of a partnership can claim its share. It must be
a member at the end of the fiscal period of the partnership, and not a
specified member. The engine does not cover this case.

## 3. Dates

| Point | Rule on the page |
|---|---|
| First taxation year | A year that begins after 25 March 2025 |
| Last day to claim | Twelve months after the filing deadline of the corporate tax return for the year |
| R&D component | Revenu Québec recommends that you send the claim and the return to it and to the CRA at the same time. The CRA does the first review, because it decides if the scientific projects are eligible |

The last row matters for open point I-3 of `../RULES.md`: for the R&D
component, Québec uses the decision of the CRA on the projects. The page says
nothing of this type for the pre-commercialization component.

## 4. Forms to attach to the return

| Form | When | In this project |
|---|---|---|
| RD-1029.8.CR | Always | Encoded line by line in `catala/src/cric.catala_en` |
| RD-222 (deduction for R&D expenditures) | R&D component | Not read, not encoded |
| RD-1029.8.PR (information on pre-commercialization) | Pre-commercialization component | Not read, not encoded |
| RD-1029.8.EN (agreement on the expenditure limit) | Associated corporations | Not read. Its result is the input `expenditure_limit` |

## 5. Documents to keep, and the input that each one supports

Revenu Québec can ask for these documents. They are not attached to the
return.

| Document | Engine input that it supports |
|---|---|
| Tables 2.1 and 2.2 of the form in a spreadsheet | `employees` (one record for each line) |
| Timesheets, and the method used to divide the wages for support activities | `wages_rd`, `wages_precomm` |
| Roles and responsibilities of the employees with wages for support activities | `wages_rd`, `wages_precomm` |
| List of the specified employees in the claim, with the amount and the payment date of each bonus | `wages_rd`, `wages_precomm`, and the federal `salaries` and `salary_base` |
| Federal form T661 for the same year | All the federal inputs |
| Reconciliation of the R&D expenditures | The page does not say between which amounts. It comes after the federal form in the list |
| Detailed list of the expenditures in the calculation | All the inputs |
| List of subcontractors, at arm's length or not: name, address, amount paid, invoice date, payment date | `contracts_rd`, `contracts_precomm`, and employee records for subcontractors not at arm's length |
| Invoices and proofs of payment for each subcontractor | The same |
| Contract or agreement with an eligible research organization | `contracts_rd`, `contracts_precomm` (form line 112) |
| Contracts, invoices and purchase orders for the equipment, with a table for each property | `capital_rd`, `capital_precomm` |
| Organization chart of the corporation | None |
| Chart of the associated corporations and of the related persons and partnerships | `is_associated`, `expenditure_limit` |
| Explanation of a difference between line 18 of form CO-17.A.1 and line 50 of form RD-222 | None |
| Proof that the income of the year includes the credit received in the year for a past year, the detail of the taxation of the credit, and the item in the financial statements | None. The engine does not compute the effect on income tax |

The table for each property has these fields: description, acquisition date,
date on which the property became available for use, supplier, cost before
taxes, place of principal use, percentage of use in R&D and
pre-commercialization activities that the corporation does itself, new or
used, acquired or built, and capital cost allowance class.

## 6. What this means for the project

- The calculation is the small part of a claim. The evidence in section 5 is
  the large part. A tool that collects this evidence from payroll, accounting
  and time records is step 5 of the roadmap.
- Each engine input has a document behind it. The table in section 5 is a
  first data model for that tool.
- The credit that a corporation receives is in its income. A total of credits
  is not a net gain. The engine does not compute the difference.
- The page asks for a copy of the federal form and for a reconciliation of
  the R&D expenditures. Revenu Québec thus looks at the two claims together.
  The engine keeps the federal inputs separate from the Québec inputs, so a
  tool can show the difference between them.
- A return can be sent by Internet with authorized software. This project
  does not make a file for transmission.
