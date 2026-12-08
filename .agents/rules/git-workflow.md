---
trigger: always_on
description: "Mandatory self-verification, user confirmation gate, and safe git commit rules for milestones."
---

# Milestone Completion, Self-Verification & Git Commit Protocol

1. **Never Commit Planning Artifacts:**
   - Never stage, commit, or push `GLOSSARY.md`, `docs/adr/**`, or `docs/specs/**`. Keep them ignored in `.gitignore`.

2. **Mandatory Automated Self-Verification Before Asking the User:**
   - After writing code for any milestone, do NOT immediately ask the user to test.
   - First, run all automated checks yourself:
     1. Run `npm test` and `npx tsc --noEmit` (plus worker build/tests if modified) and fix any errors.
     2. Start the local dev server if not already running and use `/browser` on `http://localhost:3000` to verify every UI flow, API response, and console/network log that does not require human microphone speech or OAuth login.
     3. Fix any console errors, broken selectors, or failed requests discovered during `/browser` testing.

3. **Human Confirmation Gate & Commit to `main`:**
   - Once automated tests and `/browser` verification pass with zero errors, **STOP** (do NOT run `git commit` yet).
   - Report what `/browser` verified, list only the remaining items that require human intervention (e.g., OAuth login, file-upload prompt, or live microphone voice test), and ask for confirmation.
   - Only after the user confirms the feature works, verify `git branch --show-current` is `main`, ensure no planning/spec or `.env*` files are staged, and commit to `main` with a conventional commit message and then push the commit