# Working on Moon

More than one person, each with their own AI, works on this repo. Read this before you start.

## Start of a session

1. Pull the newest `main`.
2. Read the newest file in `handoffs/`, plus any written since your last session. Clocks can differ between PCs, so go by commit order: `git log --stat -- handoffs`.
3. Read `PLAN.md`, the only plan, including **Details** for anything you will work on. Work on what the person you work for asks, and suggest the first open priority if they ask what is next. Never start something from **Ideas**.
4. Check open pull requests and **In progress** in `PLAN.md`, and don't change files that another session is still working on. `PLAN.md` is the exception: anyone can always add ideas, answers or their own line there, even while a pull request changes it. Keep those edits small.
5. Add your own line under **In progress** on your branch, push it and open a draft pull request before you start, so the others can see it.

## End of a session

1. Add one new file: `handoffs/YYYY-MM-DD-HHMM-name.md`, using the headings in `handoffs/TEMPLATE.md`.
2. Never edit an older handoff. One file per session avoids merge conflicts.
3. Update `PLAN.md`: what is in progress, what is done, and any new ideas.
4. Commit both together with your work. If you stop halfway, write the handoff anyway and say what is unfinished.

Say what you tested and how. If something was not tested, say so.
Never put passwords, API keys, private messages or personal details in a handoff or in `PLAN.md`.
