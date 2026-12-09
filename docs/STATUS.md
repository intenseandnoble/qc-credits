# Status and verification

Version 0.2.1, 8 December 2026. Paths are from the project root. The
presentation of the project is in `../README.md`. The source of each rule is
in `../RULES.md`. What a claim needs besides the calculation is in
`CLAIM_FILE.md`.

Version 0.2.1 has the rules and the tests of version 0.2. It adds
`CLAIM_FILE.md`, from the Revenu Québec page on the CRIC. That page changed no
rule.

## Results

- `clerk test`: 411 of 411 pass (400 scope tests and 11 refusal tests).
- `clerk test --backend python`: the 400 scope tests pass on the generated
  Python.
- The official examples give 13 printed amounts. The engine gives the same 13
  amounts, to the dollar.

The 400 scope tests:

| File | Tests | Content |
|---|---:|---|
| `test_cric_official` | 3 | Budget tables 5 and 6, and table 6 with the other decision for the limit |
| `test_sred_official` | 2 | CRA appendix A.1 and example 6.1 |
| `test_cric_form` | 16 | Hand calculations from the lines of form RD-1029.8.CR |
| `test_sred_act` | 21 | Hand calculations from sections 127 and 127.1 of the Income Tax Act |
| `test_rd_credits` | 6 | Hand calculations for the two credits together |
| `test_refusals` | 2 | The two reference cases that the refusals start from |
| `test_sweep_cric` | 150 | Generated: the CRIC against `oracle/oracle.py` |
| `test_sweep_federal` | 100 | Generated: the federal credit against `oracle/oracle.py` |
| `test_sweep_combined` | 100 | Generated: the two credits against `oracle/oracle.py` |

What the generated cases use (output of `oracle/gen_sweep.py`):

- CRIC, 150 cases: the minimum applies in 86, the expenditures are above the
  limit in 38, pre-commercialization in 95, a year of less than 357 days in
  50, employee reductions in 65, column O limited by column H in 10.
- Federal, 100 cases: above a limit that is not nil in 29 (9 in a short
  year), nil limit in 33, reduced limit in 40, not a CCPC in 16, qualifying
  corporation in 48, the 40% refund in 22, expenditures at zero in 8.
- Combined, 100 cases: the decision changes the total in 51.

What "verified" means here:

- An official example exists only for a full year of 365 days, with wages and
  equipment, no reductions, and a threshold above the $50,000 minimum.
- The other paths follow the lines of the form and the text of the Act. The
  hand calculations, the Catala files and the Python calculation agree. The
  same author made the reading, the hand calculations and the two programs.
  Agreement finds coding errors. It does not find reading errors.
- Only a tax specialist or a real, filed claim can confirm the reading.

A check of the first version is not repeated for this version: four rules
were changed on purpose to see that the tests fail. The numbers of that check
are not valid for the tests of this version.

## What changed in version 0.2

The first version was written from the budget documents and the CRA policies.
This version uses form RD-1029.8.CR (2026-09) and the text of the Income Tax
Act.

CRIC:

1. The day adjustment of the basic personal amount divides by 365. The first
   version divided by the days of the taxation year.
2. The $50,000 minimum is multiplied by the days of the year and divided by
   365. The corporation divides it between the two components. The first
   version divided it in proportion to the employee amounts.
3. The reductions (assistance and others) are inputs for each employee line,
   for the contracts before the 50%, and for the equipment. The first version
   had one assistance amount for each component.
4. A short taxation year is accepted. The first version refused it. The limit
   is reduced for a year of less than 357 days.
5. The outputs have the names of the form lines.

Federal credit:

6. The decrease of the limit between $15,000,000 and $75,000,000 of taxable
   capital is encoded from the Act. The first version refused these cases.
7. The limit is reduced for a taxation year of less than 51 weeks.
8. The refundable part is an output, with the test for a qualifying
   corporation.
9. The salary expenditure and the base of the proxy amount are two inputs.
10. An associated corporation is refused.

## How to run (detail)

Requirements: Catala 1.3.2 (the commands `clerk` and `catala`). Python 3.12 or
later for the generated package.

The example runs with no Catala installation: it uses the copy of the
generated package in `dist/python` when `catala/_target/python` does not
exist. After an edit of a file in `catala/src/`, that copy is out of date. Run
`clerk build`, and copy `catala/_target/python` to `dist/python` again.

    cd catala
    clerk test                      # interpreter, 411 tests
    clerk test --backend python     # generated Python, 400 tests
    clerk build                     # writes catala/_target/python
    cd .. && python3 examples/three_developers.py

To write the generated cases again:

    python3 oracle/gen_sweep.py catala/tests

After an edit of a file in `catala/src/`, the recorded errors of
`test_refusals` contain old line numbers. Run `clerk test --reset`, then read
the difference of `catala/tests/test_refusals.catala_en`: each case must fail
at the rule that its text names.

With Docker (the method of lean-qc-law; not tested, the image host was not
reachable from the workspace where this version was made):

    docker run --rm -u "$(id -u):$(id -g)" -v "$PWD:/workspace" \
      -w /workspace/catala registry.gitlab.inria.fr/catala/ci-images:1.3.2-python \
      clerk test

The compiler that ran these tests was built from the source of the 1.3.2 tag,
with OCaml 4.14.1. Two libraries were replaced because their hosts were not
reachable: `json-data-encoding` (by its ancestor `ocplib-json-typed` 0.7.1,
used only for JSON schemas) and `alcotest` (by a small stand-in, used only in
self-tests of the compiler). With that build, the test suite of lean-qc-law
passes: 242 of 242. Run the tests again with a standard Catala 1.3.2 before
you rely on them.

## What the engine refuses

It gives an error, not an amount, for:

- a taxation year that begins on or before 25 March 2025;
- a year for which the basic personal amount is not encoded (2027 and later);
- a taxation year of more than 371 days;
- an employee line with wages for the activities above the total wages, days
  employed above the days of the year, or a reduction above its amount;
- an expenditure limit above $1,000,000;
- capital expenditures in the federal credit;
- a federal salary base above the salary expenditure;
- a federal calculation for a taxation year that begins on or before
  15 December 2024;
- an associated corporation, in the federal credit and in the combined scope.

Not covered, and not detected (do not send these cases):

- a corporation that is a member of a partnership;
- assistance repaid in the year (form lines 179 and 199);
- the basic personal amount of an employee that is shared with another credit;
- excluded corporations, and the conditions for a qualified corporation
  (`CLAIM_FILE.md`, section 2);
- the Québec rules for the wages and the bonuses of specified employees (give
  the final wages);
- the federal revenue election for the expenditure limit;
- eligible Canadian public corporations;
- a previous taxation year of less than 51 weeks (adjust its taxable income to
  365 days before);
- the overall cap on the federal proxy amount;
- the calculation of the limits for specified employees (give the final
  salary expenditure and the final salary base);
- the special tax when a credit must be repaid;
- the effect of the credits on income tax. The credit that a corporation
  receives is in its income (`CLAIM_FILE.md`, section 5).

The engine does not check that an expenditure is eligible. The inputs are
amounts that already meet the conditions of the law.

## Open points for a tax specialist

See `../RULES.md`:

- I-3: is amount V.2 assistance in respect of SR&ED? The answer changes the
  federal credit when a corporation has the two components.
- I-4: column O of the form and the text of the Act, for an employee with
  large reductions.
- I-5: the part of amount V.1 that reduces the federal qualified expenditures.

## Not read

- The Income Tax Regulations. The 55% rate of the proxy amount is from the CRA
  policy.
- The application provisions of the federal amending Act (S.C. 2026, c. 3).
  The start date of the $6,000,000 limit is from a secondary source.
- The Taxation Act, line by line. Sections 1029.8.21.16.1 to 1029.8.21.16.31
  were read through an automated summary of the French text.
- Form RD-1029.8.EN (associated corporations), and forms RD-222 and
  RD-1029.8.PR, which a corporation must complete before form RD-1029.8.CR.

## Next steps

1. Rebuild one real, filed claim and compare each line of the form.
2. Get answers to I-3, I-4 and I-5 from a tax specialist.
3. Read the Taxation Act sections line by line and paste the official text
   under each heading of `cric.catala_en`.
4. Add the cases that are refused today, one at a time, each with a test:
   associated corporations, federal capital expenditures, partnerships.
