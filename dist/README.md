# dist/python: the generated Python package

This folder is a copy of the output of `clerk build` for version 0.3
(9 December 2026). It lets you call the engine with Python 3.12 or later and
no Catala installation:

    python3 examples/three_developers.py

- `qc_credits/` is generated from `catala/src/` by the Catala compiler 1.3.2.
  Do not edit it. After an edit of a file in `catala/src/`, this copy is out
  of date: run `clerk build` in `catala/`, and the example then uses the new
  package in `catala/_target/python`.
- `libcatala/` is the Python runtime and standard library of Catala. It is
  part of Catala, by Inria and its contributors, under the Apache License 2.0
  (see `libcatala/LICENSE-Catala-Apache-2.0.txt`).

The package uses only the Python standard library.
