---
name: unit-testing
description: MUST be loaded before writing, changing, fixing or reviewing unit tests in any language, and before investigating a failing or flaky test, even when the fix looks like one line. Covers a single regression test for a bug fix too. Rules for choosing what to test, finding edge cases, structure, naming, mocks and flaky tests, for proving that a test can fail, for deciding whether the code or the test is wrong, and for changing code that has no tests yet.
---

# Unit testing

Project conventions win. Before writing, read a neighbouring test and find the command that runs a single test, then match the framework, file location, naming and helpers. For framework API, use its own skill if there is one (`vitest`, `rust-best-practices`).

**Changing existing code that has no tests?** Read [references/legacy-code.md](references/legacy-code.md) before the first edit, however small the change. It covers the order of work, pinning current behaviour and breaking dependencies such as a hard-coded clock.

## What to test

- Test **behaviour** through the public API: returned values, visible state, errors, and messages sent to external systems. One method may have several behaviours, and one behaviour may span several methods, so don't map tests to methods one to one.
- The check: a refactoring that keeps behaviour must keep the tests green. If a private function seems to need its own test, test it through its caller or extract it into a unit with its own API.
- Start with business rules, complex branching and edge cases. Skip trivial getters, plain delegation and the framework's own behaviour.
- Coverage shows what is untested, not what is tested well. Use it to find gaps, never as a reason to add a test without a meaningful assertion.
- For a bug, first write a test that reproduces it and watch it fail, then fix the code.

## Edge cases

List the cases before writing, then cover each one that can occur and has a defined outcome:

| Kind | Look for |
| --- | --- |
| Boundaries | On, just below and just above every limit in the code; zero, negative, maximum |
| Size | Empty, one, many, duplicates |
| Absence | Null, missing field, not found |
| Text and time | Whitespace, Unicode, time zones, DST, end of month |
| Failure | Every error the unit raises or handles, and the state left behind after it |
| Sequence | Called twice, out of order, after close, concurrently |

If the right outcome is unclear, ask or report it. Don't lock in whatever the code happens to do.

For parsers, serializers, round trips and invariants, add a property-based test if the project has a library for it. Keep a few literal examples beside it.

## Writing the test

- **Arrange, act, assert**, separated by blank lines, with one action. Several assertions are fine when they describe the same behaviour.
- The name states the scenario and the outcome: `withdraw_fails_when_balance_is_insufficient`, not `testWithdraw2`.
- Write expected values as literals from the spec or a worked example. Recomputing them with the code's own formula, or pasting its output, proves nothing. The one exception is a characterization test for legacy code.
- No `if`, loops or `try/catch` around assertions. Use the framework's parameterized tests and exception assertions.
- Clarity beats DRY. Keep every value that affects the outcome visible in the test, and hide the irrelevant ones in a builder with defaults (`make_order(total=0)`). Use shared setup only for what no assertion depends on.
- Assert precisely: the specific error and value, not "something was thrown" or "not null". Keep snapshots small and read them before accepting.

```python
def test_withdraw_fails_when_balance_is_insufficient():
    account = Account(balance=100)

    with pytest.raises(InsufficientFunds):
        account.withdraw(150)

    assert account.balance == 100
```

## Test doubles

- Use real objects by default. Replace only what crosses the process boundary or is non-deterministic: third-party APIs, mail, payments, clock, randomness.
- Prefer a simple in-memory fake to a mock with scripted calls. Wrap a third-party client in your own narrow interface and replace that.
- Stub incoming data and don't verify those calls. Verify a call only when it is the outcome, such as "the email was sent".
- If a test needs many mocks, the design is the problem: separate the logic from I/O and test the logic directly. Tell the user rather than starting a large refactoring.

## Reliability

- Tests pass alone, in any order and in parallel. Each one creates its own data and cleans up what it touches.
- Pass the clock and random generator in as dependencies, or use the framework's fake timers and a fixed seed.
- Wait for a condition or signal, never for a fixed `sleep`.
- Treat a flaky test as a bug: find the shared state, race or time dependency. Retries only hide it. If you can't fix it, propose removing it and say what is no longer covered.

## Prove that the test can fail

A test you have only seen green is unproven. For each new behaviour:

1. Watch the test go red. If the code already exists, break the line that implements the behaviour (flip the condition, change the boundary, return early). Make the break and its undo with your file-editing tool, and run the tests as a separate command.
2. Check that it fails on the intended assertion, not on an import or setup error.
3. Undo exactly your own edit. Don't use `git checkout` or `git restore`: the file may hold uncommitted work. Then run the test again.

If the test stays green while the code is broken, fix the test. For a parameterized group, one break per rule is enough.

## When a test goes red

First decide which side is wrong: the code, the test, or an intentionally changed requirement. Name the evidence.

- Code is wrong: fix the code and leave the test alone.
- Requirement changed: update the expectation and tell the user which behaviour changed.
- Test is wrong (coupled to the implementation, bad setup): fix it so that it still checks the same behaviour.

Never reach green by loosening an assertion, copying the actual value into the expectation, skipping or deleting the test, regenerating a snapshot unread, or special-casing test input in the code. If you can't make it pass honestly, leave it red and report it.

## Before finishing

Run the new tests, then the suite of the affected module. Report what you covered, how you saw it fail, and any edge cases you left out.
