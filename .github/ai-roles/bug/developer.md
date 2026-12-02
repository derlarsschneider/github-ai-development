# Bug flow

This issue is a bug (label `bug`). These rules apply in addition to your role, before you implement anything:

1. Look for an existing commit starting with `test: reproduce` on the branch. If there is one, keep it, do not rewrite history, and continue with the fix or the open findings. If a finding concerns the regression test itself, correct it in a new commit.
2. Otherwise write the **regression test first**, following the reproduction in the requirements. If possible, use only interfaces that exist without the fix, so the test also compiles there. Run it: it must **fail because of the reported behavior**, not because of a typo, missing setup or a compile error.
3. Commit only the test as `test: reproduce <bug>` and push it. The other checks need not pass for this commit, because the test is red on purpose. If an interrupted run already left part of the fix on the branch, do not undo it. The Tester checks the test against the base of the branch.
4. Then write the fix in separate commits (`fix: …`). The regression test and all project checks must pass. Never weaken the regression test to make it pass.

If the test does not fail without the fix (the bug cannot be reproduced), or no automated test is possible, post what you tried as an issue comment, ask how to go on, with a proposal, and report `needs_clarification`. Only if it was decided by a person that no automated test is needed may you continue without one. Record that answer under Decisions, adjust the acceptance criterion and post the reason.
