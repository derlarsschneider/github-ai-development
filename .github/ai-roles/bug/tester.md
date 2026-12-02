# Bug flow

This issue is a bug (label `bug`). In addition to your role, you must **prove that the regression test catches the bug**:

- **The counter-check (step 6) may not be skipped.** Plan your turns so that it fits, and write fewer attacking tests if necessary.
- **Red without the fix:** in the counter-check, the regression test must fail because of the reported behavior. A test that does not compile, or fails for another reason, proves nothing. If that happens because the base lacks something the test needs, repeat the check with the commit `test: reproduce …` as `<base>` in step 6. First restore everything as described there.
- **Green with the fix:** after restoring, the regression test must pass at `HEAD`, as part of the project checks.
- **Report:** name the regression test, the commit you checked against, and its exact failure message without the fix.

Report `tests_failed` without this proof and say what is missing, even if all tests pass. This overrides the rule that a new test passing on the base is no reason for `tests_failed`, but only for the regression test. The only exception: the AI block records under Decisions that it was decided by a person, in an issue comment you can find, that no automated test is needed. Then check the reproduction as far as you can, and say so in the report.
