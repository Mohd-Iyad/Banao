# Plan for version 1.5.2

Written on 25 December 2026, then audited the same day. **The owner said yes to A1 only, and A1 is built (25 December 2026, pushed as version 1.5.2).** A2 and the later stages wait. The next version number waits until the owner says so.

**The owner's rules for this plan (25 December 2026):**
- Learning comes first, so everything is tested. A wrong answer is worse than a missing part.
- Only chips that people use today and can buy for prototypes and student work. No old ones.
- Nothing copied. Every drawing, model, text and line of our own code is made by us.
- One name for each place, and one layout on all pages.
- On shared computers, everybody's session is private.

Two jobs:

1. **The Digital lab**: a switch in Advanced that adds digital electronics.
2. **A better experience**: small changes that help people succeed and come back. The theme and layout stay the same.

## 0. What the audit found

The idea is sound and can be built. The first plan had real mistakes. They are corrected below.

| # | The first plan said | What is true | What changes |
|---|---|---|---|
| 1 | The engine can carry digital circuits as it is | **It gives wrong answers in long chains of gates.** 18 NOT gates in a row gave a wrong output, with no warning. This affects the live site today | Repair the engine before adding any chip (section 4) |
| 2 | Few tools join boards and digital logic. "That is the gap for Banao" | **Wrong.** At least four browser tools do it already: LogicBench, PinSketch, Mokxi and de:volt | The Digital lab makes Banao complete. It does not make it unique (section 2) |
| 3 | Speed depends on the chips | The chips are cheap. **Drawing many lights is what slows the page** | A drawing task with a target (section 4) |
| 4 | "Carry on" on the home page for returning visitors | Clashes with our own rule: a new tab starts clean, so the next student on a shared computer does not meet the last student's work | Same tab only, unless the owner decides otherwise (section 6) |
| 5 | Digital parts download only when the switch is on | Files, links, copies, classes and the simulation all need the full parts list at once. Loading it late risks broken files and saves very little | Parts come with the site. Only instruments and 3D models load later (section 7) |
| 6 | Every chip needs its own new 3D model | Most chips are the same black body with 14 or 16 legs | Share the bodies |
| 7 | Show Banao circuits inside other websites | Our host forbids it today (`X-Frame-Options: SAMEORIGIN`) | The hosting must change first (stage C) |
| 8 | "This cannot be undone" | Undo keeps 200 steps, so it would bring the parts back | Turning off must also clear Undo and Redo (section 3) |
| 9 | The word generator is only an instrument | It needs legs to be wired, and must be saved in the file | It is a part on the table with a panel of its own |
| 10 | Some chips on the list were old or hard to buy | The owner wants only chips that are used today | 33 new parts became 21. An example builds an SR latch from NAND gates |
| 11 | Some research was "strong" for our case | Two findings are weaker for children or for lessons than I wrote | Corrected in section 5 |

## 1. The short answer

- **Multisim itself cannot be put inside Banao.** It is closed, paid software for Windows. Its drawings and screens belong to its owner. We build the same kind of tools ourselves, in Banao's own look.
- **The timing is still good.** Multisim Live, the browser version, closed on 15 September 2026 [1]. Other tools are already inviting its users.
- **Banao cannot win by counting parts.** Mokxi says it has 1,107. Banao wins by being light, open, honest about mistakes, and easy for a beginner of 10.
- **The order matters:** repair the engine, then a small Digital lab that is right, then the rest.

## 2. What other simulators offer

| | Arduino and ESP boards | Digital parts | Digital tools | Where it runs |
|---|---|---|---|---|
| **Multisim** | No Arduino. An older add-on ran 8051 and PIC16F84A chips, and version 14.3 removed it [24] | Very many | Word generator, logic analyser (16 lines), logic converter, probes [2] | Windows, paid |
| **LogicBench** (new in this plan) | Uno, C++ compiler | 52 chips of the 74 series | Karnaugh map solver, truth tables, expressions, state machine and counter designers, classroom with marking [25] | Browser, free |
| **PinSketch** (new) | Uno, ESP8266 | 74HC00 to 74HC595, 4017, 4060, 555 | Automatic truth tables, 49 lessons that check themselves, works offline [26] | Browser |
| **Mokxi** (new) | Uno, ESP32 and many more | 74HC gates and flip-flops, ideal gates | Logic analyser, embedding, 1,107 parts [27] | Browser, free plan |
| **de:volt** (new) | Four boards | 74xx and CD4000 chips, memory | Oscilloscope, 400 and 830 hole breadboards [28] | Browser |
| **Tinkercad** | Arduino, micro:bit, ATtiny. No ESP on its list | 22 chips [3] | None on its list | Browser |
| **Wokwi** | Arduino, ESP32 and more | Basic gates, a multiplexer, D flip-flops, 74HC595 and 74HC165 [4] | Logic analyser (8 lines), clock [4][5] | Browser |
| **CircuitVerse** | None found | Ideal symbols, flip-flops, own sub-circuits [6] | Timing diagrams [6], truth table to circuit [29] | Browser |
| **Digital** (by hneemann) | None found | Large 74xx library | Graphs, truth tables, test cases [7] | Java program |
| **Banao today** | Uno, Nano, Mega, ESP32, ESP8266 | 5 gate chips, 74HC595, 555 | Logic analyser (8 lines), oscilloscope, meter, signal generator, schematic | Browser, free, open source |

These facts come from each tool's own pages. I did not test the tools, so their numbers are their claims.

### Does Banao stand out?

**Not through digital parts.** It can stand out through things it already has: it points at the exact pin, runs in slow motion, hides a fault to find, prints a page to build the circuit for real, and runs live classes without student accounts. I did not find that whole set in one other tool, but I did not test them all. The Digital lab should use these strengths: a hidden fault in a counter, or a flip-flop in slow motion, is worth more than ten extra chips.

### Where others are ahead, and how we close each gap

| Tool | Better than Banao at | What we build | Stage |
|---|---|---|---|
| **LogicBench** | Karnaugh maps, expressions, state machines | Table to expression to circuit. The Karnaugh map is drawn from the same table | B |
| **LogicBench** | Marking students' circuits | Our truth table can check a circuit against a wanted table. Marks stay out: `design.md` says so | B |
| **PinSketch** | Digital lessons that check every combination | 6 digital examples with goals that check themselves | A |
| **Tinkercad** | 22 digital chips against our 6 | The ones that are still in use | A |
| **Tinkercad, Mokxi** | Better known, or easy to find in search | Example pages, chosen gallery, circuits inside other websites | C |
| **Tinkercad, Wokwi, Mokxi** | More everyday parts and boards | The lists below | D, E |
| **Wokwi** | Flip-flops, multiplexer, 74HC165, clock, switch row, LED bar | All of them | A |
| **de:volt** | A long breadboard | One with 63 columns. Ours has 30, and a 16-leg chip takes 8 of them | A |
| **CircuitVerse** | Timing diagrams, own chips, memory | Logic analyser from 8 to 16 lines; "Make my own chip" and one memory chip | A, B |

### Stages

| Stage | What | When |
|---|---|---|
| **A1** | Engine repair, drawing speed, the switch, 14 parts (with the word generator), logic probe, experience changes 1 to 4 | Now |
| **A2** | 7 more chips, truth table, 16 lines, experience changes 5 to 8, 6 examples | Waits for the owner, and for a test on a school computer |
| **B** | Table to expression to circuit, Karnaugh map, own chip, memory | Next |
| **C** | Being found: example pages, gallery, circuits inside other websites | Can run beside B |
| **D** | More everyday parts | After that |
| **E** | ATtiny85 | Last |

**Stage C, what must happen first.** The live site tells browsers not to show it inside other websites. The hosting must allow it for one small page only, never for the organiser pages. That setting is in the iyadlabs hosting, not in this repo.

**Stage D parts.**
- From Tinkercad's list: tilt switch, photodiode, bend sensor, pressure sensor, light bulb, vibration motor, motor with a counter, coin cell, 1.5 V batteries, solar cell, comparators LM339 and LM393, light coupler 4N35, strong transistor TIP120, motor chip L293D, double relay, double timer 556, 3.3 V regulator, small breadboards.
- From Wokwi's list: temperature sensors DS18B20 and NTC, air pressure sensor BMP180, weight sensor HX711, sliding knob, light ring, strip and grid, 4-line screen, Nokia 5110 screen, colour screen ILI9341 with and without touch, e-paper screen, bigger OLED, stepper motor with the A4988 driver, text notes on the table.

**Stage E boards.** Only the **ATtiny85**, after a test. It belongs to the same family as the Uno's chip. The Raspberry Pi Pico, newer ESP32 chips, micro:bit and STM32 are out: the owner decided that they are not needed now.

**Gaps we leave open on purpose:** wires that carry many bits at once, sub-circuits without real chips, Verilog, a gallery where anybody can publish (children use Banao and nobody would check it), marks, and rare parts such as potato batteries.

What college lab lists ask for again and again: gates, adders, multiplexers and decoders, flip-flops, counters, shift registers, and a 7-segment display with its driver [8][9].

## 3. The Digital lab

### How it works for the user

1. Advanced opens exactly as today. Boards, sensors and electronics are the base.
2. Under the search box is one switch: **Digital lab**. It is off at first.
3. **On:** the page stays the same. The digital parts appear under the switch, with small buttons to jump to a group.
4. **Off, with no digital parts on the table:** it turns off at once, without a warning. A warning for nothing teaches people to click it away [10].
5. **Off, with digital parts on the table:** the warning names the parts, counts the wires and says **"This cannot be undone."** Buttons: "Keep my digital parts", "Save a copy first", "Delete 2 parts and turn off" [10].

### Exact rules

| Situation | What happens |
|---|---|
| A file, link, example, older version or class circuit with digital parts opens | The switch is on by itself |
| Digital parts are pasted in | The switch turns on |
| Turning off while the circuit runs | The circuit stops first, then the warning |
| After deleting | Undo **and** Redo are emptied. Otherwise one Ctrl+Z brings the parts back and the warning was untrue |
| Lights and resistors that sat on a deleted part's wires | They stay. Only digital parts and the wires joined to them go |
| "Save a copy first" fails | Nothing is deleted, and the reason is shown |
| A file that can only be looked at | The switch cannot be turned off |
| Search finds a digital part while the switch is off | One line: "3 more in the Digital lab", with a button to turn it on |
| Lessons | No switch. Lessons show their own parts, as today |
| A new tab | The switch is off again, like everything else in a new tab |
| Somebody with an older, saved copy of Banao opens a digital file | It opens with unknown parts, as such files do today |
| Keyboard and screen readers | A real switch with a name and a state. The warning starts on "Keep my digital parts", and Esc means keep |

The switch has one source of truth: it is on if the person turned it on **or** the circuit has a digital part. It can then never disagree with the table.

### Drafts

These are pictures only, drawn on top of the real pages. The numbers and part names in the warning are samples.

| Picture | Shows |
|---|---|
| [1-digital-off.png](docs/drafts-1.5.2/1-digital-off.png) | Advanced as today, with the switch |
| [2-digital-on.png](docs/drafts-1.5.2/2-digital-on.png) | The switch on, with the word generator open |
| [3-digital-warning.png](docs/drafts-1.5.2/3-digital-warning.png) | The warning |
| [4-home-carry-on.png](docs/drafts-1.5.2/4-home-carry-on.png) | The home page for somebody who comes back. **Only allowed in the same tab for now**, see section 6 |

### New parts: 21

**A1, 14 parts.** Always visible, because they are useful with a board: PCF8574 (8 more pins over two wires), a bar of 10 LEDs, a breadboard with 63 columns. The rest are in the Digital lab.

| Group | A1 | A2, later |
|---|---|---|
| Digital inputs | HIGH/LOW switch, 8 switches, clock, word generator | |
| Gates | NOR 74HC02 | AND with 3 inputs 74HC11, NAND with 3 inputs 74HC10, NOT for slow signals 74HC14 |
| Flip-flops | D 74HC74, JK 74HC73 | |
| Counters | 74HC161 (0 to 15), CD4017 (ten steps) | |
| Display drivers | CD4511 | |
| Adders, choosing | Adder 74HC283 | Decoder 74HC138, multiplexer 74HC151 |
| Shift registers | | 74HC165 |
| Comparing | | 74HC85 |

The 5 gate chips, the 74HC595 and the 555 stay in the base.

**Taken out as old, rare or not needed:** 74LS47, 74LS90, 74HC75, 74HC279, 74HC93, 74HC148, 74HC193, 74HC194, 74HC153, 74HC132, 74HC20, 74HC21, 74HC27. The 74HC161 does the counting work of the 74HC93, and with one NAND gate it counts from 0 to 9. Without the 74LS chips we need no second kind of input and no "pull down only" output. Each A2 chip is checked for sale before it is drawn.

### Chip facts that change the work

| Fact | What we must do |
|---|---|
| CD4511 shows nothing for numbers above 9 | Copy that, and explain it, or students think it is broken |
| A 74HC chip at 5 V promises to see HIGH only from about 3.5 V. An ESP pin gives 3.3 V | Often it works in real life, but it is not promised. A warning, if it can be done without false alarms |
| The 74HC73 has its power legs in unusual places, and the outputs of the 74HC02 come first | Take every leg from the datasheet, never from memory |

### Instruments

| Instrument | What it does |
|---|---|
| **Word generator** (A1) | A part with 8 outputs, a clock output and GND. Its panel is a table of 0s and 1s: Step, Play once, Repeat, and a speed. The table is saved in the file |
| **Logic probe** (A1) | A fifth button in the meter. HIGH, LOW, changing, between the two, or not connected |
| **Truth table** (A2) | Choose switches as inputs and points as outputs. Banao flips the switches on a hidden copy of the circuit and fills in the table. At most 6 inputs (64 rows) |
| **Logic analyser** (A2) | From 8 to 16 lines |

**The truth table must be honest.** A circuit with memory has no truth table. Banao tries the rows in two different orders. If an answer changes, it says "This circuit remembers, so a table cannot describe it."

### What it will not do

- No copied Multisim pictures, icons or layout.
- No "magic" gates without power. Every chip is a real one. The switches, clock and word generator are lab tools, and "Build it for real" says so.
- **No delay times.** A real chip needs some billionths of a second to answer. Banao shows the settled result, so it cannot teach timing faults. Mokxi can. We say this openly.

## 4. Can the engine carry it?

### The answers: a repair is needed first

I built circuits whose right answer is known.

| Circuit | Today | With the trial repair |
|---|---|---|
| 6 and 12 gates in a row | Right | Right |
| 18 gates in a row | **Wrong** | Right |
| 60 and 120 gates in a row | **Wrong** in some or most tries | Right |
| 3 NOT gates in a ring (never settles in real life either) | One wrong answer, **no warning** | Noticed |
| Adder for 8 bits, 10 chips | 10 of 10 right | 10 of 10 right |
| SR latch from two NAND gates | Right | Not repeated |
| Ripple counters from 4 to 14 bits | Every step right | Not repeated |
| Ring counters (Johnson), 4 and 8 stages | Every step right | Not repeated |

**Why:** when one chip changes, the engine lets the others answer, at most 12 rounds (`settle()` in `src/sim/electric.ts`). A longer chain is cut off in the middle, and nothing tells the student. `design.md` calls "a confident but wrong reading" a failure.

**The repair:** allow extra rounds for every gate in the circuit, and if it still does not settle, show a new message in Problems: "This circuit never comes to rest." I tried it in a test only. A chain of 120 gates then takes 24 ms for each change, so long chains also need a speed check.

### The speed: the chips are fine, the lights are not

In a real browser, with an Uno running code and feeding a chain of 74HC595 chips. "Slowed" is the 4 times slower page that `design.md` asks for.

| Circuit | Simulation | Pictures a second | On a slowed page |
|---|---|---|---|
| 20 chips, clock 100 Hz | Real time | 60 | 60 |
| 20 chips, clock 500 Hz | Real time | 60 | Not tested |
| 5 chips and 40 LEDs, 100 Hz | Real time | 60 | 14 to 23 |
| 10 chips and 80 LEDs, 100 Hz | Real time | about 30 | 9 to 12 |
| 20 chips and 160 LEDs, 100 Hz | Real time | 7 | 4 to 6 |
| 1 chip and 8 LEDs, as fast as the Uno can | **About half speed** | 60 | 58 |
| 10 chips, as fast as the Uno can | **0.15x** | 60 | 60 |

- **The moving dots on the wires are a large part of the cost.** Without them, the slowed page went from 9 to 23 pictures with 80 LEDs, and from 4 to 16 with 160. With 40 LEDs there was no difference, so they are not the whole answer.
- **A clock without any pause is slow already today**, with one chip. The page says "Running at 0.5x speed", which is honest.
- **Limits of this test:** results differ between runs. The slowed page slows the drawing, not the simulation. The browser ran without a window. A real school computer is still untested, and only the owner can give us one.

The first test, without a browser: 40 chips with all outputs changing at 1,000 Hz use 65 % of the time, and with 160 LEDs 261 %, too slow.

**Decision:** no second engine. Repair the rounds, and draw less when much is moving.

### Engine efficiency and load

The owner's rule: Banao runs with a **light** load. When a circuit really needs more, the load may rise, but it stays **below medium**.

| Load | Share of one processor core, on an ordinary school computer | When it is allowed |
|---|---|---|
| **Light** | Up to 25 % | Every lesson, every example, and normal circuits |
| **Below medium** | 25 to 50 % | Large circuits, or a very fast clock |
| **Too much** | Over 50 % | Never by itself. Banao then draws less, or runs slower than real life and says so |

These numbers are a proposal. They need the school computer to be checked. A chip that toggles without any pause can still ask for more than this, so slowing down honestly is part of the design.

What to improve, in this order. Measure before and after each one, and keep the change only if it helps:

1. **Draw less.** Above a number of wires, the moving dots are off by themselves (built in A1, see below).
2. **Solve less.** When one gate changes, the engine works out the whole circuit again. Only the wires that the change reaches need it.
3. **Several gates in one round.** Gates that do not depend on each other can change together.
4. **Rest when nothing happens.** A circuit at rest, or a hidden tab, should use almost nothing.
5. **A speed test in the test suite,** with a fixed set of circuits, so that a slower engine is noticed on the same day.

Measured after A1, on a page slowed 4 times: 10 chips with 80 LEDs went from 12 to 43 pictures a second, because the dots are now off there. 20 chips with 160 LEDs reach 20, under the aim of 30, so points 2 and 3 are the next work.

Never faster by being less exact: the comparison with ngspice and all tests must give the same answers.

### Show current in a very big circuit

The limit is 150 wires, and the dots come back at 140. Above it the dots are off. Pressing **Show current** shakes the whole box and opens a warning, like the one of the Digital lab: "Show current anyway" and "Cancel (recommended)". The choice holds until another circuit is opened. People who asked their computer for less motion see no shaking.

## 5. What makes people stay: the research

I looked for studies, and mostly for reviews that combine many of them. For most I read the summary, not the full paper.

| What people need | What the research says | How sure, for Banao |
|---|---|---|
| **To feel "I can do this"** | Feeling able predicted students' own motivation best, then having a choice, then feeling connected. 144 studies, more than 79,000 students [11] | Strong |
| **Help first, then less help** | Beginners learn more with guidance, and the same guidance can hold back people who already know. **The effect grows with age and is strongest at university** [12] | Good. Weaker for children, so we only offer it |
| **Feedback that explains** | A medium effect on learning (0.48, 435 studies). It helps skills more than motivation [13] | Strong for learning |
| **A fast answer** | 0.1 second feels instant. After 1 second people notice. After 10 seconds they drift away [14] | Strong |
| **A challenge that fits** | Not too easy or too hard, clear goals, a sense of control [15] | Good |
| **To go back to unfinished things** | People tend to return to a task they left. The claim that we *remember* unfinished tasks better did not hold up [16] | Good |
| **To see progress** | 34 % finished a card with a head start, 19 % one without [17] | One study, with shoppers |
| **A good high point and a good end** | The best moment and the end predict how people judge an experience. **The average of the whole does so equally well** [18] | Fair. No excuse for a dull middle |
| **To make something of their own** | People value what they built, but only when they finish it [19] | Good |

### What we should not do

- **No points, badges or leaderboards.** Expected rewards reduced people's own interest (128 experiments) [20]. Other researchers found the harm small and avoidable, so this is debated. In one university course the pull of game features faded after about four weeks and then partly came back [21].
- **No streaks, countdowns or "come back" messages.** Banao's users can be 10 years old. The UK's code for children's services warns about design that pushes children to stay. I could not open the page, so this comes from a summary [22].

**The rule for Banao:** people come back because they made something work and know what to make next, not because they would lose something.

## 6. What to improve in Banao

A lot is already right: lessons start with a guess, hints come one at a time, mistakes are explained, and the end of a lesson shows the next one.

| # | What I found | What to change | Why |
|---|---|---|---|
| 1 | After starting a lesson, the home page shows nothing about it | **In the same tab:** a card with the lesson or project they left, and one yellow button, **Carry on**. **In a new tab:** only a quiet link to "My projects", without names. See decision 3 | Unfinished things |
| 2 | The home page says "Workshop" and "Advanced". The menu says "Lessons" and "Workbench" | One name for each place, everywhere | Research with children asks for a consistent design [23]. It does not test this exact case |
| 3 | The parts list has 69 parts and is almost 8 screens long | Buttons to jump to a group, and a "Used lately" row for this tab | Needed before more parts come |
| 4 | On the workbench, examples are inside "Extras" once the table is not empty | Keep "Examples" in sight | Beginners need examples most |
| 5 | No moment marks your own first working circuit | The first time in a tab that a circuit of your own runs with no problems: "It works. You built this." With "Save a picture" and "Change one thing" | Feeling able, own work |
| 6 | Each example has one idea to try, and then it stops | Three small ideas, from easy to hard | A challenge that fits |
| 7 | Every student gets the same amount of help | After three lessons without hints, offer "Try it without the steps". Never forced | Less help as skill grows |
| 8 | Waiting times are not known on a slow computer | Measure Run, opening a page and dragging. Anything over 1 second shows what it is doing | Fast answers |

"No problems" in change 5 is not the same as "works". A circuit that does nothing has no problems either. The line appears only when something visibly happens: a light, a sound, a movement, or text.

Colours, fonts, buttons, the logo and the layout do not change.

**How we will know it helped:** watch 5 beginners before and after. Count how many finish lesson 1, how long the first working circuit takes, and where they stop. Five people show where the problems are. They do not prove a percentage.

## 7. Order of work for stage A

Each step works by itself, is checked, and is committed on this computer before the next one starts.

| Step | What | Done when |
|---|---|---|
| **A1** | | |
| 1 | Engine repair, and "This circuit never comes to rest" | Chains of 1 to 120 gates and an 8-bit adder are right. A ring of 3 gives the message. All tests we have still pass |
| 2 | Drawing speed: fewer moving dots when there are many wires, then measure what is left | 10 chips with 80 LEDs: at least 30 pictures a second on the slowed page |
| 3 | The switch, its rules, and Undo | A test for every row of "Exact rules". Old files open as before |
| 4 | The 14 parts of A1 | 74HC161, a NAND gate, CD4511 and a display count from 0 to 9 and start again |
| 5 | Logic probe and the word generator's panel | The word generator tests the 74HC283 with all 256 sums |
| 6 | Experience changes 1 to 4 | Checked at all window sizes and by keyboard |
| **A2** | | |
| 7 | The 7 chips of A2 | Each matches the table in its datasheet, row by row |
| 8 | Truth table and 16 lines | Right for every gate and the adder. Refuses a flip-flop |
| 9 | Experience changes 5 to 8 | Tried with beginners |
| 10 | 6 examples that check themselves: SR latch from gates, adder, counter with display, running light, moving message, Uno reading 8 switches | Each one runs and has a hidden fault to find |
| 11 | `design.md`, Credits, `progress.md`, page previews | Then it waits for the owner's word to go out |

**If time runs short, stop after step 6.** A1 is a complete Digital lab that a student can use.

**Every new part needs:** legs checked against the datasheet, a drawing, behaviour with a test from the datasheet's table, a symbol for the schematic, plain words, fault messages, a line in "Build it for real" and in Credits. The 3D body is shared: one with 14 legs and one with 16, with the name written on it. An existing chip shows how: the same type appears in about ten files, and `tests/parts/pins.test.ts` fails if one is forgotten.

**Weight.** Measured: the 5 gate chips and the 555 take about 3 KB compressed together. So 14 parts should add about 15 to 25 KB. That is an estimate, and the build measures it.

| | Limit, compressed |
|---|---|
| First visit grows by | 60 KB (measured after A1: 40 KB, from 1.30 to 1.34 MB of the 5 MB allowed) |
| Digital instruments, loaded when first opened | 40 KB |
| 3D bodies, loaded after the first visit | 15 KB each |

**Main files:** `src/sim/electric.ts` (rounds), `src/sim/faults.ts` (messages), `src/editor/live.ts` (drawing), `src/app/store.ts` (Undo), `src/parts/` and `src/parts/models/` (parts), `src/editor/PartsDrawer.tsx` (switch), `src/instruments/` (instruments), `src/extras/behaviour.ts` (already runs hidden copies of a circuit, useful for the truth table), `src/app/Home.tsx` (Carry on).

### What could go wrong

| Risk | What we do |
|---|---|
| The engine repair slows or changes circuits that work today | All tests, all lessons and all examples run before and after |
| A wrong leg or a wrong table | The datasheet is the source, and the test is written before the chip |
| It takes too long | A1 is useful alone |
| The parts list becomes too long for beginners | The switch is off at first, and the jump buttons come in A1 |
| A real school computer is slower than our test | Try A1 on one before A2 |

## 8. Changes to design.md

These need the owner's yes, because `design.md` is the rule book: the Digital lab in "Advanced mode", CD4000 chips, the switch and its warning, "the engine shows settled results without delay times", and the new limits above. Accounts, marks and an open gallery stay out.

## 9. Decisions

| # | Question | Answer |
|---|---|---|
| 1 | What to build now? | **Owner: only A1** |
| 2 | May the home page show the last person's work in a new tab? | **Owner: no.** Everybody's session is private |
| 3 | Which boards come later? | **Owner:** no Raspberry Pi Pico and no newer ESP32 chips |
| 4 | Which chips? | **Owner:** only those that are used today and easy to buy |
| 5 | One name for each place | **Owner: yes.** "Lessons" and "Workbench" everywhere |
| 6 | A test on a school computer | **Owner** tries to get one on 26 December 2026 |
| 7 | "This cannot be undone": Banao keeps up to 10 older versions of a project. Should those stay? | Open. They stay for now, because an accident is worse than an old copy |
| 8 | Is the Digital lab free, or only for people who pay (Pro)? | **Free for everybody.** Decided by the owner on 25 December 2026 |

## 10. Sources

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
23. [Nielsen Norman Group: children's websites](https://www.nngroup.com/articles/childrens-websites-usability-issues/)
24. NI: [Circuit Design Suite 14.3 readme](https://www.ni.com/pdf/manuals/circuit-design-suite-14.3.html) and [which chips the add-on supported](https://forums.ni.com/t5/Multisim-and-Ultiboard/Can-I-add-microcontrollers-library-to-Multisim/m-p/3680273), read as search summaries
25. [LogicBench](https://www.logicbench.online/)
26. [PinSketch](https://pinsketch.github.io/)
27. [Mokxi: logic gate simulator](https://mokxi.com/logic-gate-simulator)
28. [de:volt: breadboard simulator](https://www.devoltapp.com/breadboard-simulator)
29. [CircuitVerse: source code of its combinational analysis](https://codeclimate.com/github/CircuitVerse/CircuitVerse/simulator/src/combinationalAnalysis.js/source), read as a search summary
