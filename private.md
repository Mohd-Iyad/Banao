# Plan: Banao private and paid

Written on 25 December 2026. **Nothing here has started.** Each step waits for the owner's yes.

This file is only about making Banao private and earning from it. Features and new additions are in [plan.md](plan.md).

**This file stays on the owner's computer.** The Banao repo is still public, so Git is told to skip this file. Send it to Salsabeel directly.

**This is not legal advice.** Points marked **[Lawyer]** need a lawyer's answer before Banao takes money.

## 1. The goal

- The source code of Banao is private, and nobody else may copy or sell it.
- Some features can be sold as a subscription.
- Banao stays light, and lessons, the workbench and the Digital lab stay free.
- Every rule of the software we use from others is kept.

## 2. What is in the way

| # | Problem | Solved in |
|---|---|---|
| 1 | The Arduino compiler is under the GPL, and today it runs as one program with Banao's own code. The GPL asks for the source of the whole program | Step 2 |
| 2 | Banao itself is published under the GPL, by our own choice | Step 3 |
| 3 | Two people own the code: Mohammed Iyad and Salsabeel K. (`Sallu-k` on GitHub, about a fifth of the lines). They are partners, but nothing is written down | Step 1 |
| 4 | The site and the README promise open source | Step 3 |
| 5 | The job that updates the live site reads the repo without a login, so it fails when the repo is private | Step 4 |
| 6 | Code sent to a browser can be copied, even from a private repo | Step 6 |

**Not in the way:** the other packages, the fonts and ArduinoJson use licences that allow a private, paid product (MIT, Apache 2.0, BSD, ISC, BlueOak, OFL). Their names and licences must stay on the Credits page.

**Cannot be undone:** versions up to 1.5.2 were public under the GPL. Anyone who took a copy may keep it, change it and share it under the GPL. On 25 December 2026 GitHub showed no forks. GitHub does not show us every download.

## 3. Until this is finished

- **Do not push new work.** Whatever is pushed while the repo is public is given away under the GPL.
- **Do not make the repo private yet.** The live site would stop updating, its source links would break, and people using the site would no longer get the source the GPL promises them.
- **Do not add new GPL or AGPL software.** Check the licence before adding anything.
- **Do not sell a subscription** before steps 1 to 6 are done.

If something must go live before that, it is the owners' choice: publish it as open source, or let it wait.

## 4. The steps

### Step 1. Agreement between the two partners

**Who:** Mohammed Iyad and Salsabeel K. **Needs no code.**

One page, signed by both. If one of them is under 18, a parent or guardian may need to sign too **[Lawyer]**. It says:

- [ ] Who owns Banao, and in what shares: code, drawings, 3D models, lessons, name and logo
- [ ] Both agree to end the GPL for new versions and to use our own terms
- [ ] How income and costs are shared
- [ ] What happens if one partner leaves
- [ ] Which decisions need both: selling, prices, making it public again, adding a partner
- [ ] Who holds the accounts: GitHub, Vercel, the database, the web address, payments
- [ ] Anyone who helps later signs that their work belongs to Banao, before it is added

**Done when:** both have a signed copy.

### Step 2. Separate the compiler

**How it is today:** `src/compiler/worker.ts` loads `compiler.js` into its own worker, calls its functions directly, and replaces its `fetch`. Both are one running program.

**How it will be:** two programs that only send each other plain messages.

| | Banao (private) | Compiler (public, GPL-3.0) |
|---|---|---|
| Holds | Everything we made: the engine, lessons, drawings, checking for mistakes, plain-word explanations, our header files, reading the finished program | `compiler.js`, `preprocess.js`, the `.wasm` tools, the Arduino core and libraries, and a small new worker that starts them |
| Sends | The board, and the files as text | Progress, then the finished program (`hex` and `elf`) or the error text |

- [ ] Make a small public repo, for example `arduino-compiler-worker`. It needs the GPL-3.0 text, `public/compiler/README.md`, the checksums and our changes to `compiler.js`. It must work without Banao
- [ ] Write its worker. Counting downloads and keeping the libraries ready moves there from `src/compiler/worker.ts`
- [ ] Change `build.ts`, `client.ts` and `worker.ts` so that Banao only sends and receives messages. No GPL file is imported by Banao's code
- [ ] Change `tools/precompile.ts` in the same way. It uses the compiler to prepare the lesson programs
- [ ] Copy a fixed version of the compiler into the site when it is built, in its own folder with its own licence, and link to the exact source
- [ ] On the Credits page, show the compiler as a separate program with its licence and source link
- [ ] Keep the credits and source links of the Arduino core, Servo and Wire (LGPL). The ready-made lesson programs contain parts of the core
- [ ] Run all compiler tests, all lessons and all examples. Compare the finished programs before and after: they must be the same, byte for byte
- [ ] Check that the first visit, the compile time and working offline are not worse

**What becomes public:** only the compiler and the small worker. None of it is special to Banao.

**[Lawyer]** Is this separation enough? The GPL allows separate programs side by side, but it does not draw an exact line. If the answer is no, use plan B.

| Other ways | Good | Bad |
|---|---|---|
| **B. Compiler on a server** | No copy goes to visitors, and the GPL asks for the source only when a copy is given. Up to 6 MB less to download | Costs money, every Run needs internet, a full class can cause a queue, and a server that takes code from strangers needs careful protection |
| **C. Our own compiler** | No GPL at all | A very large job. More wrong results, and fewer libraries. Not advised |

**Done when:** all tests pass and Banao's own code contains no GPL file.

### Step 3. Our own licence and honest words

- [ ] `LICENSE`: replace the GPL with "Copyright, Mohammed Iyad and Salsabeel K. All rights reserved"
- [ ] `package.json` and `package-lock.json`: the licence becomes `UNLICENSED`
- [ ] `src/app/credits.ts`: our own licence name (`OWN`), and the row about the compiler
- [ ] `src/app/Credits.tsx`: the paragraph "Banao is free software" and the licence of our 3D models
- [ ] `src/app/SiteNav.tsx`: "Free and open" says everyone can use and change the source
- [ ] `index.html`: the hidden description for search engines names the GPL
- [ ] `README.md`: the licence section
- [ ] `design.md`: section 13, and the note that the planner page is open source
- [ ] `plan.md`: two places in sections 1 and 2 that call Banao open
- [ ] New pages: Terms of use and Privacy, checked by a lawyer **[Lawyer]**
- [ ] Update the preview of all pages. The owner sees the new words before they go live

**Done when:** no page promises open source for Banao itself, and every credit to others is still there.

### Step 4. A live site that works with a private repo

The job "Update Banao" in the private repo `iyadlabs` clones Banao without a login.

| Way | Good | Bad |
|---|---|---|
| **A. A read-only deploy key (advised)** | The job keeps working by itself. The key opens only the Banao repo and cannot change it | The owner makes the key once |
| **B. Publish from the owner's computer** | No key | Must be done by hand each time |

For way A, **the owner** makes the key, adds the public half to the Banao repo under Settings > Deploy keys (without write access), and adds the private half to `iyadlabs` under Settings > Secrets and variables > Actions. The key never goes into a file, a chat or a commit. Then the job is changed to clone with it. The job also copies `LICENSE` to the site, so it must copy the new one and the compiler's own.

**Check before selling:** Vercel's free plan is meant for personal, non-commercial use. A paid Banao will probably need a paid plan. Read the current terms of Vercel and the database first.

**Done when:** the job updates the site using the key.

### Step 5. Make the repo private

- [ ] Steps 1 to 4 are done, and the new version is live
- [ ] Look through the files and the old commits for keys or codes. If one is found, replace it, because it has been public
- [ ] Salsabeel is a collaborator on the repo, or he loses access
- [ ] GitHub > Banao > Settings > General > Danger Zone > Change visibility > Private. The owner does this. The repo loses its stars
- [ ] Run "Update Banao" by hand once, and open the live site
- [ ] Open the source links on the site. They must lead to the public compiler repo

**Done when:** a visitor without a login cannot open the Banao repo, and the live site still updates.

### Step 6. Protect what people pay for

A private repo stops people from reading our tidy source. It does not stop them from copying the shortened code that the browser downloads. So the paid part must need our server.

| Part | Today | Before selling |
|---|---|---|
| Live classes | The server checks the organiser code and keeps the class | Good. The server also checks that the subscription is active |
| Organiser codes | Fingerprints of the codes are inside the code of the site | Move them to the database, so codes can be added and stopped without a new version |
| Workshop planner | Runs in the browser, so it can be opened without a code | The server makes the plan, or it becomes free |
| Certificates | In a live class the server already takes part in giving them. The certificate itself is made in the browser | The server gives each certificate a number, and a page confirms that it is real |
| New paid features | None yet | Decide for each one, before building it, what the server does |

Also useful: do not publish source maps, use the terms from step 3, and ask about registering the name and logo **[Lawyer]**. Renaming is paused, so choose the final name before paying to register one.

**Done when:** changing the code in the browser does not open any paid feature.

### Step 7. Subscriptions

Only an outline. It gets its own plan when steps 1 to 6 are done.

- [ ] Decide what is paid, the price, and who buys. A teacher, school or parent should buy, not a child
- [ ] Use a known payment company. Banao never sees or keeps card numbers
- [ ] Accounts for buyers only. Students keep joining without one
- [ ] Rules for refunds, ending a subscription, tax and children's data **[Lawyer]**

## 5. The order

| Step | Who | Needs first |
|---|---|---|
| 1. Agreement | Both partners | Nothing |
| 2. Separate the compiler | Code | A yes from the owner |
| 3. Licence and words | Code, then the owner reads them | 1 and 2 |
| 4. Private update of the live site | The owner makes the key, then code | Nothing, but goes live with 3 |
| 5. Repo private | The owner | 1 to 4 |
| 6. Protect the paid part | Code | 5 |
| 7. Subscriptions | Its own plan | 6, and the lawyer's answers |

## 6. Questions for the lawyer

1. Is a separate worker that only exchanges messages enough to keep the GPL away from Banao's own code?
2. May both owners put new versions under closed terms, after publishing older ones under the GPL?
3. Do we owe anything more to people who used the public versions, once those are no longer online?
4. What must the partner agreement say, and who must sign it?
5. What do we need for terms, privacy, children's data and tax before the first sale?
6. Is it worth registering the name and logo now?

## 7. Decisions still open

| # | Question | Advice | Answer |
|---|---|---|---|
| 1 | How is the compiler separated: A, B or C? | A | |
| 2 | How does the live site update: key or by hand? | Key | |
| 3 | Does new work wait until the repo is private? | Yes | |
| 4 | Is the workshop planner paid or free? | Decide in step 6 | |
| 5 | When does step 2 start? | After the agreement is signed | |

## 8. How sure this is

- Read directly: the licence text in the repo, the licences of the packages, how the compiler is loaded, the server and the update job.
- Not checked: the official GPL questions page did not open, and the Vercel terms were not read again for this plan.
