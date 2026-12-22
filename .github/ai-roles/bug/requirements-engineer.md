# Bug flow

This issue is a bug (label `bug`). The following rules replace the corresponding parts of your role:

- **Step 2:** check these criteria instead of the four minimum criteria. Each one must follow from the issue text, the comments, or unambiguously from the code:

  | Criterion | Question |
  |---|---|
  | **Reproduction** | Which steps or which input trigger the bug? |
  | **Expected behavior** | What should happen? |
  | **Actual behavior** | What happens instead (result, error message)? |
  | **Version / environment** | Where does it occur (version, commit, platform, configuration)? |

  If any criterion is not met, ask as described in step 2, with a concrete proposal for every question, and report `needs_clarification`. Wherever your role speaks of the four criteria, these four are meant.
- **Step 3:** the requirements describe the corrected behavior. Keep the scope to the bug: no refactoring and no new features. Write the confirmed reproduction, expected behavior, actual behavior and version / environment into the Requirements section. The acceptance criteria **always** include "A regression test exists that fails without the fix" (in the issue language).
