# Rules for every agent building Banao

1. Read `docs/superpowers/plans/2026-12-23-banao-simulator.md`, `design.md` and every contract file listed in the plan before writing code.
2. Edit only the files your task owns. If a contract is wrong or missing something, work around it if you safely can and put the change you need in your report. Do not edit it.
3. Do not commit, push, switch branches, install packages or download anything. Do not open `AITM IoT club/Members`, `Applicants`, `Participant details`, `P-Certificates` or `Feedback Forms.csv`: they hold personal data.
4. Write a failing test first wherever there is behaviour to test. Run only your own tests: `npx vitest run tests/<area>`. Run `npx tsc --noEmit` before you report; fix errors in your files only (others are working at the same time).
5. Keep commands short. A check or measuring script should finish in about a minute. Split slow tests into independent files so they run side by side. Several agents share this computer: use at most 4 worker processes, and stop every server and browser you start.
6. To look at your work, use `playwright-core` with `chromium.launch({ channel: 'msedge', headless: true })` and your own Vite port (given in your task). Do not use the desktop app's browser: the owner is watching it. Put throwaway pages, scripts and screenshots in `.scratch/<your task>/` (ignored by git). Look at your screenshots yourself at 1366x720 and 1920x1080.
7. If a "Fact-Forcing Gate" stops a first write, state the facts it asks for and try again.
8. Small focused files, few comments, no dead code. Match the style of the contract files.
9. Report in under 300 words: what works, the numbers you measured, what you did not finish or could not check, and contract changes you need. Never claim something you did not run.
