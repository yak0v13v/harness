# Tests for legacy code

Legacy code here means code without tests that you have to change. The goal is to change it safely, so cover what the task touches, not the whole module.

## Order of work

1. Find the lines the task will change and the callers that observe their effect.
2. Find a **seam**: a place where you can call the code and see its result without editing it. Prefer the closest public function.
3. If a dependency (clock, network, database, global) blocks the test, break only that dependency.
4. Pin the current behaviour with characterization tests, and prove that they can fail by breaking each branch they pin. They start out green, so this is the only evidence that they check anything.
5. Make the change. Add ordinary tests for the new behaviour, written before the code where possible.
6. Replace characterization tests with ordinary ones where the intended behaviour is now known. Keep the rest, still marked.

## Characterization tests

They record what the code does today, right or wrong, so this is the only place where the expected value comes from actual output.

- Call the code with a chosen input, observe the result, and write it down as a literal.
- Pick inputs that reach every branch you are about to touch.
- Mark them in the name or a comment (`characterizes_rounding_of_negative_totals`), so nobody reads them as a specification.
- If the recorded behaviour looks like a bug, pin it and report it. Fix it only if the task asks: a caller may depend on it.

## Breaking a dependency

Use the cheapest option that works:

1. Add a parameter whose default keeps existing callers unchanged.
2. Extract the calculation into a pure function and test that.
3. Wrap the external client in a narrow interface and pass in a fake.
4. Inject the dependency through the constructor.

```python
# Before: the result depends on the day the test runs
def is_expired(card):
    return card.expires_on < date.today()

# After: callers are unchanged, tests pass a fixed date
def is_expired(card, today=None):
    return card.expires_on < (today or date.today())
```

Patching a global or a module from the test is a last resort, for when the code can't be edited.

## Edits before tests exist

Nothing protects these edits, so keep them small and mechanical: extract, rename, add a parameter. Use the IDE or compiler to check them where you can, and keep them separate from any change of behaviour.

If even that is too risky, write the new logic as a separate tested function and add a single call to it in the old code. Tell the user that the old code is still uncovered.
