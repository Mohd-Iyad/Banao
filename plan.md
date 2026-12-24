# Plan for version 1.5.2

Written on 25 December 2026. **Nothing here is built yet.** The site stays as it is, and the version number stays 1.5.1, until the owner says yes.

Two jobs:

1. **The Digital lab**: a switch in Advanced that adds digital electronics.
2. **A better experience**: small changes that help people succeed and come back. The theme and layout stay the same.

## 1. The short answer

- **Multisim itself cannot be put inside Banao.** It is closed, paid software for Windows. Its drawings and screens belong to its owner. What we can do is build the same kind of tools ourselves, in Banao's own look.
- **The timing is good.** Multisim had a version for the browser, Multisim Live. It closed on 15 September 2026 [1].
- **Few online tools join both worlds.** Wokwi has boards but few digital chips. CircuitVerse has digital logic but no boards. Tinkercad comes closest, but its parts list has no word generator, logic analyser or truth table tool. That is the gap for Banao.
- **Banao's engine is fast enough to start.** I tested it with up to 40 chips (section 4).
- **For the experience, the biggest gap is the return visit.** Somebody who comes back sees the same home page as a stranger.

## 2. What other simulators offer

| | Arduino and ESP boards | Digital parts | Digital instruments | Where it runs |
|---|---|---|---|---|
| **Multisim** | Not checked | Very many: gates, flip-flops, counters, decoders | Word generator, logic analyser (16 lines), logic converter, probes [2] | Windows, paid. The browser version has closed [1] |
| **Tinkercad** | Arduino, micro:bit, ATtiny. No ESP on its list | 22 chips: gates, flip-flops 7473 and 7474, latch 7475, counters 7493 and 4017, adder 74283, display driver 4511 [3] | None on its list. It has a meter, an oscilloscope and a function generator | Browser |
| **Wokwi** | Arduino, ESP32 and more | Basic gates, a multiplexer, D flip-flops, 74HC595 and 74HC165 [4] | Logic analyser (8 lines), clock [4][5] | Browser |
| **CircuitVerse** | None found | Ideal symbols, flip-flops, own sub-circuits [6] | Timing diagrams, truth table to circuit [6] | Browser |
| **Digital** (by hneemann) | None found | Large 74xx library | Graphs, truth tables, test cases [7] | Java program, open source |
| **Banao today** | Uno, Nano, Mega, ESP32, ESP8266 | 5 gate chips, 74HC595, 555 timer | Logic analyser (8 lines), oscilloscope, meter, signal generator, schematic | Browser |

### Where others are ahead, and how we close each gap

The owner wants every gap closed. The letters are the stages below.

| Tool | Better than Banao at | What we build | Stage |
|---|---|---|---|
| **Tinkercad** | 22 digital chips against our 6 | All the 16 we lack, and more that its list does not have | A |
| **Tinkercad** | It is much better known | Circuits that can be shown inside other websites, a page for each example that search engines can find, and a gallery of chosen circuits | C |
| **Tinkercad** | More everyday parts, micro:bit and ATtiny | The parts and boards listed below | D, E |
| **Wokwi** | D flip-flops, a multiplexer, 74HC165, clock, switch row, LED bar | All of them | A |
| **Wokwi** | Well known among ESP makers, with newer ESP32 chips, Pico and STM32 | The same work as for Tinkercad, and newer boards. Its list has no ESP8266, and we have one: we should say so | C, E |
| **Wokwi** | More screens and sensors | The parts listed below | D |
| **CircuitVerse** | Flip-flops of every kind (D, JK, T, SR) | D, JK and SR chips. T is a JK with its two inputs joined, shown in an example | A |
| **CircuitVerse** | Timing diagrams | Our logic analyser draws them already. It grows from 8 to 16 lines | A |
| **CircuitVerse** | Circuits made from truth tables | Fill in a table, get the expression, and Banao builds the circuit from real chips | B |
| **CircuitVerse** | Your own circuit as one block | "Make my own chip" from a part of your circuit | B |
| **CircuitVerse** | Memory (RAM, ROM) | One memory chip | B |

**Stages.** Each stage is useful by itself.

| Stage | What | When |
|---|---|---|
| **A** | The Digital lab: switch, 32 parts, word generator, logic probe, truth table, 16 lines. Also the experience changes in section 6 | 1.5.2 |
| **B** | Circuit from a truth table, expressions, your own chip, memory | Next |
| **C** | Being found: circuits inside other websites, example pages, gallery | Next, can run beside B |
| **D** | More everyday parts | After that |
| **E** | More boards | Last, because it is the hardest |

**Stage D parts.**
- From Tinkercad's list: tilt switch, photodiode, bend sensor, pressure sensor, light bulb, vibration motor, motor with a counter, coin cell, 1.5 V batteries, solar cell, comparators LM339 and LM393, light coupler 4N35, strong transistor TIP120, motor chip L293D, double relay, double timer 556, 3.3 V regulator, small breadboards.
- From Wokwi's list: temperature sensors DS18B20 and NTC, air pressure sensor BMP180, weight sensor HX711, sliding knob, light ring, strip and grid, 4-line screen, Nokia 5110 screen, colour screen ILI9341 with and without touch, e-paper screen, bigger OLED, stepper motor with the A4988 driver, text notes on the table.

**Stage E boards.** ATtiny85, newer ESP32 chips (C3 and S3 first), Raspberry Pi Pico, micro:bit, STM32. Each needs its own chip simulation and compiler. The compiler has a limit of 6.5 MB, so each one needs a test before we promise it.

**Gaps we leave open on purpose:**
- Wires that carry many bits at once, and sub-circuits without real chips. Banao stays close to what you can build on a breadboard.
- An open gallery where anybody can publish. Children use Banao, and nobody would check what gets posted. The gallery holds circuits that the owner chose.
- Potato and lemon batteries, the PAL television, and a few other rare parts.

**Being better known cannot be built.** Stage C makes Banao easier to find and share. The rest is showing it to teachers and makers.

What college lab lists ask for again and again: gates, adders, multiplexers and decoders, flip-flops, counters, shift registers, and a 7-segment display with its driver [8][9]. That is the list we should cover.

## 3. The Digital lab

### How it works for the user

1. Advanced opens exactly as today. Boards, sensors and electronics are the base.
2. Under the search box is one switch: **Digital lab**. It is off at first.
3. **On:** the page stays the same. The digital parts appear under the switch, with small buttons to jump to a group. The instruments get two more tabs, and the meter gets a logic probe.
4. **Off, with no digital parts on the table:** it turns off at once. No warning, because nothing is lost. A warning that appears for nothing teaches people to click it away [10].
5. **Off, with digital parts on the table:** the warning appears. It names the parts and counts the wires. It says **"This cannot be undone."** The buttons say what they do: "Keep my digital parts", "Save a copy first", "Delete 2 parts and turn off" [10].

Opening a file, link or class circuit that has digital parts turns the switch on by itself.

### Drafts

These are pictures only, drawn on top of the real pages. The numbers and part names in the warning are samples.

| Picture | Shows |
|---|---|
| [1-digital-off.png](docs/drafts-1.5.2/1-digital-off.png) | Advanced as today, with the switch |
| [2-digital-on.png](docs/drafts-1.5.2/2-digital-on.png) | The switch on, with the word generator open |
| [3-digital-warning.png](docs/drafts-1.5.2/3-digital-warning.png) | The warning |
| [4-home-carry-on.png](docs/drafts-1.5.2/4-home-carry-on.png) | The home page for somebody who comes back (section 6) |

### New parts: 32

| Group | Parts |
|---|---|
| More gates (8) | NOR 74HC02, AND with 3 inputs 74HC11, NAND with 3 inputs 74HC10, NOR with 3 inputs 74HC27, AND with 4 inputs 74HC21, NAND with 4 inputs 74HC20, NOT and NAND for slow signals 74HC14 and 74HC132 |
| Flip-flops (4) | D 74HC74, JK 74HC73, SR latch 74HC279, latch 74HC75 |
| Counters (5) | 74HC93 (0 to 15), 7490 type (0 to 9), 74HC161, 74HC193 (up and down), CD4017 (ten steps) |
| Display drivers (2) | CD4511 and 7447 type, one for each kind of 7-segment display |
| Combine and choose (6) | Adder 74HC283, comparer 74HC85, multiplexers 74HC151 and 74HC153, decoder 74HC138, encoder 74HC148 |
| Shift registers (2) | 74HC165, 74HC194 |
| More pins for a board (1) | PCF8574, 8 more pins over two wires |
| Inputs and lights (4) | HIGH/LOW switch, row of 8 switches, clock, bar of 10 LEDs |

The 5 gate chips, the 74HC595 and the 555 timer **stay in the base**. Examples and lessons use them already.

### New instruments: 3

| Instrument | What it does |
|---|---|
| **Word generator** | A table of 0s and 1s. Each step puts one row on up to 8 wires. Step, Play once, Repeat, and a speed |
| **Logic probe** | Touch a wire: HIGH, LOW, changing, or not connected |
| **Truth table** | Choose the inputs and outputs of your circuit. Banao tries every combination and fills in the table |

The logic analyser that we have grows from 8 to 16 lines. The expression from a table, and building a circuit from a table, come in stage B.

### What it will not do

- No copied Multisim pictures, icons or layout.
- No ideal "magic" gates without power. The parts are real chips with real legs, so the circuit can be built on a real breadboard afterwards.
- No Verilog, VHDL or chip design.

## 4. Can the engine carry it?

I ran a speed test on this computer. Every chip changed all its outputs at each clock pulse, which is the hardest case. Under 100 % keeps up with real time.

| Circuit | Clock 100 Hz | Clock 1,000 Hz |
|---|---|---|
| 1 chip | 2 % | 5 % |
| 10 chips | 3 % | 15 % |
| 20 chips | 5 % | 33 % |
| 40 chips | 15 % | 65 % |
| 10 chips and 40 LEDs | 5 % | 32 % |
| 20 chips and 80 LEDs | 14 % | 78 % |
| 40 chips and 160 LEDs | 40 % | **261 %, too slow** |

**What this means:** normal lab circuits fit on the engine we have, so there is no need for a second one.

**What it does not show yet:** the test ran without a board running code and without drawing the page. Both cost time, and a school computer may be slower. So the first job in the build is to repeat the test in the browser with an Uno. If it is too slow there, chips that only talk to chips get a faster path.

## 5. What makes people stay: the research

I looked for studies, not opinions, and mostly for reviews that combine many studies. For most of them I read the summary, not the full paper.

| What people need | What the research says | How sure |
|---|---|---|
| **To feel "I can do this"** | Feeling able, having a choice and feeling connected are linked to motivation. Feeling able was the strongest of the three in one large review [11] | Strong |
| **Help first, then less help** | Beginners learn more with guidance. The same guidance can slow down people who already know [12] | Strong |
| **Feedback that explains** | Feedback helps learning, and what it says matters. The review covers 435 studies [13] | Strong |
| **A fast answer** | 0.1 second feels instant. After 1 second people notice the wait. After 10 seconds they drift away [14] | Strong |
| **A challenge that fits** | Deep focus needs a task that is not too easy or too hard, clear goals and a sense of control [15] | Good |
| **To go back to unfinished things** | People tend to return to a task they left. The popular claim that we *remember* unfinished tasks better did not hold up [16] | Good |
| **To see progress** | In a car wash test, 34 % finished a card that had a head start and 19 % finished one without. Both needed the same number of washes [17] | One study, with shoppers |
| **A good high point and a good end** | People judge an experience mostly by its best moment and its end [18] | Strong for memory, not tested on lessons |
| **To make something of their own** | People value what they built themselves, but only when they finish it [19] | Good |

### What we should not do

- **No points, badges or leaderboards.** Expected rewards reduced people's own interest, and more in children than in students (128 experiments) [20]. In one course, the pull of game features began to fade after about four weeks [21].
- **No streaks, countdowns or "come back" messages.** Banao's users can be 10 years old. The UK's code for children's services warns about design that pushes children to stay longer. I could not open the page itself, so this comes from a summary [22].

**The rule for Banao:** people come back because they made something work and know what to make next, not because they would lose something.

## 6. What to improve in Banao

I walked through the site as a new visitor and as somebody who comes back. A lot is already right: lessons start with a guess, hints come one at a time, mistakes are explained, and the end of a lesson shows the next one.

| # | What I found | What to change | Why |
|---|---|---|---|
| 1 | After starting a lesson, the home page in a new tab shows nothing about it | A card with the lesson or project they left, and one yellow button: **Carry on**. New visitors see today's page | Unfinished things, progress |
| 2 | The same place has two names. The home page says "Workshop" and "Advanced". The menu says "Lessons" and "Workbench" | One name for each place, everywhere | Studies with children found that this frustrates them [23] |
| 3 | The parts list has 69 parts and is almost 8 screens long | Buttons to jump to a group, and a "Used lately" row at the top | Less searching. Needed before 32 more parts |
| 4 | On the workbench, examples are inside "Extras" once the table is not empty | Keep "Examples" in sight | Beginners need examples most |
| 5 | I found no moment that marks your own first working circuit | The first time a circuit of your own runs with no problems, one quiet line: "It works. You built this." It offers "Save a picture" and "Change one thing" | High point, own work |
| 6 | Each example has one idea to try, and then it stops | Three small ideas for each example, from easy to hard | A challenge that fits, choice |
| 7 | Every student gets the same amount of help | After a few lessons without hints, offer "Try it without the steps". It is an offer, never forced | Less help as skill grows |
| 8 | Waiting times have not been measured on a slow computer | Measure Run, opening a page and dragging. Anything over 1 second shows what it is doing | Fast answers |

Colours, fonts, buttons, the logo and the layout do not change.

**How we will know it helped:** watch 5 beginners use it, before and after. Count how many finish lesson 1, how long the first working circuit takes, and where they stop. This matters more than any study, because none of the studies are about Banao.

## 7. Order of work for stage A (1.5.2)

Each step works by itself and is checked before the next one starts.

| Step | What | Done when |
|---|---|---|
| 1 | Speed test in the browser, with an Uno running | 20 chips and an Uno keep up with real time at 1,000 Hz |
| 2 | The switch, the groups, the warning, files and links | Turning off deletes only digital parts and their wires. Old files open as before |
| 3 | First 10 parts: 74HC02, 74HC74, 74HC73, 74HC93, CD4017, CD4511, HIGH/LOW switch, row of switches, clock, LED bar | A counter with a display works from 0 to 9 |
| 4 | Logic probe and word generator | The word generator can test an adder made of gates |
| 5 | The other 22 parts | Each one matches the table in its datasheet |
| 6 | Truth table, and 16 lines in the logic analyser | The table is right for every gate and for the adder |
| 7 | Experience changes 1 to 4 | Checked at all window sizes |
| 8 | Experience changes 5 to 8 | Tried with beginners |
| 9 | 6 digital examples, `Versions.tsx`, `progress.md`, page previews | Everything goes out as one version, when the owner says so |

**Every new part needs:** a drawing, a 3D model, legs checked against the datasheet, a behaviour test, a symbol for the schematic, plain words, and fault messages.

**Weight:** all digital parts and instruments download only when the switch is on. Limit: 150 KB compressed. The first visit must not grow by more than 10 KB.

**Main files:** `src/parts/chips.ts` and `def.ts` (parts and groups), `src/parts/models/` (behaviour, like `shift.ts`), `src/editor/PartsDrawer.tsx` (switch and groups), `src/instruments/InstrumentsBar.tsx` and `tabs.ts` (instruments), `src/save/file.ts` (files), `src/app/Home.tsx` (Carry on).

## 8. Decisions for the owner

| # | Question | My advice |
|---|---|---|
| 1 | Should 1.5.2 be stage A only, with B to E in later versions? | Yes. All five stages together would keep the new version away from users for very long. The version numbers are yours to choose |
| 2 | "This cannot be undone": Banao also keeps older versions of a project by itself every few minutes. Should those stay? | Yes. Undo will not bring the parts back, as you asked, but an older version in My projects might. If you want them gone for good, we must delete those versions too |
| 3 | Which names: "Lessons" or "Workshop", "Workbench" or "Advanced"? | "Lessons" and "Workbench", because they say what you find there |
| 4 | Is the Digital lab free or Pro? | Free, like the rest of the workbench |

## 9. Sources

1. [Digilent: Multisim Live end-of-life letter](https://support.digilent.com/hc/en-us/articles/41178584173979-Multisim-Live-EOL-Letter)
2. [NI: instruments in Multisim](https://www.ni.com/en/support/documentation/supplemental/07/explore-circuit-behavior-using-simulation-driven-instruments-in-.html)
3. [Tinkercad: component library](https://www.tinkercad.com/help-center/component-library)
4. [Wokwi: supported hardware](https://docs.wokwi.com/getting-started/supported-hardware)
5. [Wokwi: logic analyser](https://docs.wokwi.com/guides/logic-analyzer)
6. [CircuitVerse: key features](https://circuitverse-docs.netlify.app/chapter1/chapter1-keyfeatures)
7. [Digital, by hneemann](https://github.com/hneemann/Digital)
8. [MITS: Digital Electronics Lab](https://mits.ac.in/assets/pdf/eee/5.%20Digital%20Electronics%20Lab.pdf)
9. [BMSIT: Digital System Design Lab](https://bmsit.ac.in/public/assets/pdf/ece/studymaterial/18ECL38%20-%20Hamsavahini%20R.pdf)
10. [Nielsen Norman Group: confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/)
11. [Pathways to Student Motivation, a meta-analysis](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8935530/)
12. [Expertise reversal effect, a meta-analysis](https://d-nb.info/1398457086/34)
13. [The Power of Feedback Revisited, a meta-analysis](https://www.frontiersin.org/articles/10.3389/fpsyg.2019.03087/full)
14. [Nielsen Norman Group: time scales](https://www.nngroup.com/articles/powers-of-10-time-scales-in-ux/)
15. [Review of flow research, 2022](https://www.frontiersin.org/articles/10.3389/fpsyg.2022.815665/full)
16. [Zeigarnik and Ovsiankina effects, a meta-analysis, 2025](https://ideas.repec.org/a/pal/palcom/v12y2025i1d10.1057_s41599-025-05000-w.html)
17. [Nunes and Drèze: the endowed progress effect](https://msbfile03.usc.edu/digitalmeasures/jnunes/intellcont/Endowed%20Progress%20Effect-1.pdf)
18. [Peak-end rule, a meta-analysis, 2022](https://ideas.repec.org/a/eee/jobhdp/v170y2022ics0749597822000334.html)
19. [Norton, Mochon and Ariely: the IKEA effect](https://papers.ssrn.com/abstract=1777100)
20. [Deci, Koestner and Ryan: rewards and motivation](https://www.semanticscholar.org/paper/A-meta-analytic-review-of-experiments-examining-the-Deci-Koestner/8ad9801baea65b40fbbe6fc56e34b2b7be47d0ba)
21. [Rodrigues and others: does gamification fade? 2022](https://link.springer.com/article/10.1186/s41239-021-00314-6)
22. [UK ICO: children's code, nudge techniques](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/13-nudge-techniques/)
23. [Nielsen Norman Group: children's websites](https://nngroup.com/articles/childrens-websites-usability-issues)
