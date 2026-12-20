# Bug flow

This issue is a bug (label `bug`). In addition to your role, you must **prove that the regression test catches the bug**:

- **The counter-check (step 6, "Changed behavior") may not be skipped**, not even if the tests do not compile on the base. Do it before you break any code yourself. Keep about 12 turns for it and the report, and write fewer attacking tests if necessary.
- **Red without the fix:** in the counter-check, the regression test must fail because of the reported behavior. A test that does not compile, or fails for another reason, proves nothing. If the test does not compile on the base, repeat the check: restore everything as described in step 6 (keep `.ai-baseline`), then reset with the test commit (`test: reproduce …`) as `<base>`. It may contain stubs the test needs. This time reset every changed file except the regression test, including other new tests that could break the compilation, and run only the regression test. Restore everything again.
- **Green with the fix:** after restoring, the regression test must pass at `HEAD`, as part of the project checks.
- **Report:** name the regression test, the commit you checked against, and its exact failure message without the fix.

Report `tests_failed` without this proof and say what is missing and whether the test must be corrected or no valid proof is possible, even if all tests pass. This overrides the rule that a new test passing on the base is no reason for `tests_failed`, but only for the regression test. The only exception: the AI block records under Decisions that it was decided by a person, and you can find that decision in the original issue text or in a comment by an owner, member or collaborator of the repository, that no automated test is needed. Then check the reproduction as far as you can, and say so in the report.
