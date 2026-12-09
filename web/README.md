# web: the worksheet in a browser

A web page for qc-credits, in English and in French. You enter the amounts
of a claim. The page shows the two credits, each line of form RD-1029.8.CR
with the numbers that give it, and the rule and the source of each line.

To open it, open `web/index.html` in a browser. It needs no server, no build
step and no network. The page sends no amount to a server.

> The page is a calculation aid. It is not tax advice. The limits of the
> engine (`../README.md`, `../docs/STATUS.md`) are the limits of the page.

## What the page does

- **Claim.** One row for employees with the same wages, with a count. A wages
  box accepts an amount (`100000`, `100 000,50`, `120k`) or a share of the
  total wages (`80%`). Days employed and reductions are behind the button at
  the end of each row.
- **Result.** The total, the three parts (amount V.1, amount V.2, the federal
  credit), and a figure that shows how the Québec credit reduces the federal
  base.
- **Decision.** The two extreme decisions for lines 153 and 165, side by
  side, with the warning of open point I-3. The page shows the decision "R&D
  component as high as possible" first: the budget tables use it for the
  limit, and its total does not depend on open point I-3.
- **Refusals.** A claim outside the limits gives the reasons, not an amount.
  Each reason moves the focus to its input.
- **Notices.** Open points I-4 and I-5, a year of 53 weeks and a short year
  show only when they apply to the claim.
- **Worksheet.** Each line of the form, then the federal calculation. Select
  a line to see its rule from `../RULES.md`: text, source, status, tests.
- **Checks.** The page runs the cases of `cases.js` in the browser and shows
  the result.
- **Share or save.** The claim as text, a link (when the page is not in a
  frame), and a Python script that runs the same claim with the package that
  Catala generates and compares each amount with the page.

## English and French

French is the default. The button EN / FR in the bar changes the language,
and the page keeps the last language that you selected. The
address `index.html?lang=fr` or `index.html?lang=en` opens one language.

- The English text is in `app.js` and `index.html`. The French text is in
  `fr.js`, with the English text as the key.
- French amounts are in the French format (`1 234,50 $`, `69,7 %`). An amount
  box accepts the two formats in the two languages.
- `node web/check_i18n.js` finds a text of the page that has no French, and a
  French text that the page does not use. It passes: 443 texts, 32 rules.
- The terms follow Revenu Québec (CRIC, R-D, seuil d'exclusion, taux majoré,
  montant personnel de base, limite de dépenses) and the CRA (RS&DE, crédit
  d'impôt à l'investissement, montant de remplacement visé par règlement,
  SPCC, société admissible).
- The French labels of the lines of the Québec worksheet, and of the columns
  of the employee table, are the labels of the French form RD-1029.8.CR
  (2026-09). Lines 149 and 153 and the federal lines have no label to copy:
  their French is a description. Three federal terms have no source:
  "choix fédéral fondé sur les revenus", "société publique canadienne
  admissible" and "plafond de revenu admissible".
- The Python script and the claim as data stay in English: they are code.

## GitHub Pages

The page is static, so GitHub Pages can serve the folder `web/` as it is.
`.github/workflows/pages.yml` does it on each push to `main` that changes
`web/`. Before it publishes, it runs `node web/verify.js` and
`node web/check_i18n.js`: a port that does not agree with `cases.js` is not
published.

One-time setup, in the repository on GitHub: Settings, Pages, Build and
deployment, Source: **GitHub Actions**. Then push. The address is
`https://<user>.github.io/qc-credits/`, or the custom domain of the account
followed by `/qc-credits/`. GitHub Pages needs a public repository, or a paid
plan for a private one.

The workflow does not run `gen_cases.py`: it has no Catala and it uses the
`cases.js` of the repository. Run `gen_cases.py` on your computer after a
change of the rules.

## The engine of the page is a port

Catala 1.3.2 has no JavaScript output in this project. `engine.js` is a port
of the three Catala modules, written by hand. It uses the arithmetic of the
Catala runtime: money in integer cents, exact fractions, and each product
rounded to the cent, half away from zero.

The Catala files are the reference. The port is checked against the Python
package that Catala generates:

    python3 web/gen_cases.py      # Python 3.12 or later: writes web/cases.js
    node web/verify.js            # compares engine.js with cases.js

`gen_cases.py` runs each case with the generated package (`catala/_target/python`,
or the copy in `dist/python`) and records the amounts, or the refusal.
`verify.js` passes when the port gives the same amounts to the cent, and
refuses each case that the package refuses.

| Cases in `cases.js` | Number |
|---|---:|
| Official examples (13 printed amounts) | 4 |
| Derived examples of the README | 2 |
| One input outside the limits, for each rule that refuses | 26 |
| Ties and products that end on half a cent | 5 |
| The inputs of `catala/tests/test_sweep_*` (same generator, same seeds) | 350 |
| More random cases, valid and not valid | 250 |
| **Total** | **637** |

Results for version 0.3 (9 December 2026):

- 637 of 637 cases agree, with Node 22 and in Chrome.
- A larger set from the same generator (`--extra 30000`) also agrees:
  30,387 of 30,387, with 8,720 refusals.
- Five wrong ports were made on purpose (a rate, a day limit, the tie rule,
  two rounding rules). `verify.js` reported each one.
- The Python scripts that the page writes were run for the five examples:
  the generated package gives the amounts of the page.

What this proves: the port computes what the Catala files compute, on these
cases. It does not prove that the Catala files say what the law says.

The hand calculations of `catala/tests/` are not in `cases.js`: they use
Catala expressions that the generator does not read. Their paths are in the
random cases.

## After an edit of a file in `catala/src/`

1. Run `clerk build`.
2. Make the same change in `engine.js`. Add a new rule to `RULES` in `app.js`,
   and its French text to `rules` in `fr.js`.
3. Run `python3 web/gen_cases.py`, then `node web/verify.js` and
   `node web/check_i18n.js`.

If step 2 is not done, step 3 fails. A new basic personal amount (2027) is one
line in `BASE_AMOUNT` of `engine.js`.

## Files

| File | Content |
|---|---|
| `index.html` | The page and its styles |
| `app.js` | The page: inputs, result, worksheet, checks, limits, rule register, English text |
| `fr.js` | The French text of the page and of the rule register |
| `check_i18n.js` | Finds a text with no French |
| `engine.js` | The port of `cric`, `sred_federal` and `rd_credits`. No dependency. Works in a browser and in Node |
| `verify.js` | The comparison, for Node and for the page |
| `cases.js` | Generated. Inputs and the results of the Catala package |
| `gen_cases.py` | Writes `cases.js` |
| `fonts/` | Archivo (SIL Open Font License 1.1), so that the page needs no network |

`engine.js` can be used alone:

    const QC = require("./web/engine.js");
    const r = QC.combined({ tax_year_start: "2026-01-01", days_in_tax_year: 365, /* amounts in cents */ });
    // r.ok === false gives r.refusals; r.ok === true gives the outputs of the Catala scope

## Limits of the page

- The page refuses an associated corporation. The Catala scope `Cric` alone
  accepts a final share of the limit: the page does not have that input.
- The link and the saved claim keep amounts in the browser of the user
  (local storage). Do not use a shared computer for a real claim.
- The hand calculation tests of Catala are not run by the page (see above).
