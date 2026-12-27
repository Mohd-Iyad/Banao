# Banao: design

Date: 23 December 2026
Status: revision 5. On 23 December the owner asked for the design to be audited and the whole simulator built without waiting for more input **[You]**. The audit is in section 16
Revision 5, 23 December 2026: the owner asked for the ESP32 and ESP8266 boards, more parts, and a Run button that shows the code being checked and built **[You]**. Sections 1, 2, 7, 10, 12 and 15 are changed to match
The product is called "Banao". The owner uses the name for the repository, the logo and the board. **[You]**

Decisions are marked **[You]** when the owner made them and **[Call]** when they are proposals that can be changed. Unmarked statements are findings or consequences.

## 1. Intent

Banao is an online electronics simulator for everyone who wants to learn or teach the basics of IoT, electronics and robotics at low cost: enthusiasts, learners, students, and people who run events and workshops. **[You]** It takes them from a first LED to advanced circuits. It starts with Arduino, and the ESP32 and ESP8266 boards are there for those who go on. **[You]** It must be very easy to use and understand. **[You]**

**Who it is for.** Lessons users are students from 5th to 10th grade who do not know computers well. **[You]** Every screen, message and lesson is written and laid out for them first. The Workbench can offer more, but uses the same plain words.

It started from https://learn-arduino-red.vercel.app/ and the request "this but more advanced and detailed". That site is a set of guided demos: the code is read-only, the wiring is fixed, and pressing Run completes a lesson. Banao keeps its clarity and light weight, but students write real code, wire real circuits and make real mistakes.

**Why it matters.** Feedback from 56 students at an Arduino workshop praised building circuits and the challenge task. It criticised lost time, faulty parts, unready PCs and slow Wi-Fi, and some students wanted harder challenges. A simulator that opens quickly and needs no installation addresses these directly. (This link is an inference from the feedback, not a stated request.)

## 2. Goals, non-goals, anti-goals

**Goals**

1. Very light in the browser, with most of what a heavy simulator offers. **This is the main priority. [You]**
2. One simulator with two places: Lessons (guided lessons and seeded faults) and Workbench (free building). **[You]**
3. Students edit and run real Arduino C++. **[Call]**
4. Arduino first. The lessons use the Uno, except 17 and 18, which use the ESP32. The Nano, Mega and ESP8266 boards are on the workbench and in the examples. **[You]**
5. The Workbench includes MOSFETs, resistors, an oscilloscope, a power supply and similar. **[You]**
6. Precise 2D wiring, with 3D for exploring. **[You]**
7. Component models made in Blender, in the light style of the reference site. **[You]**
8. People can export their work as a file, and anyone can open it in Banao. **[You]**
9. The look starts from the reference site's palette and style, then improves on it without copying it. **[You]**

**Non-goals for now [Call]**

- Accounts, marks, or tracking of individual students
- Wiring in the 3D view
- More than two boards in one circuit, and the camera of the ESP32-CAM
- Any online storage of projects. Since 0.8.0 there is one small server, only for live classes **[You]**
- Imported SPICE models, AC analysis, RF (the signal generator and the logic analyser are built)
- An AI tutor, real-time collaboration, VR/AR

**Anti-goals: it has failed if**

- it becomes slow or heavy, even with more features;
- it shows a confident but wrong reading;
- code works here but fails on a real board for a reason we hid;
- it tells students the answer instead of helping them find the fault;
- it copies the reference site's models, artwork, code or lesson text.

## 3. Constraints

- **Class size [Call]:** up to 60 students or 15 teams at once, on slow campus Wi-Fi.
- **Devices:** desktop and laptop only. Phones see a page of their own that says "This site works only on desktop", and none of the simulator is downloaded. It has the bold look and one thing to try: a yellow button that wakes three parts one by one. Every wire starts behind the button and ends behind its part. Further down one wire runs beside the cards and fills as the thumb scrolls. **[You]** Then it helps to send the link to a computer. **[You]** A phone is recognised by a small screen **and** touch-only input, so a laptop user who zooms in is never blocked. Panels collapse when space is short. Tablets are not blocked but are not a supported target. **[Call]**
- **Browsers [Call]:** current Chrome, Edge and Firefox.
- **Reference laptop [Call]:** 4 CPU cores, 8 GB memory, integrated graphics. The first task of stage 0 is to pick a real one from a classroom. Until then, tests use the owner's laptop with the browser's 4x CPU slowdown and a 20 Mbps network limit, and results are marked provisional.
- **Cost [Call]:** free static hosting, with no server of our own. Because of that, an instructor can also serve a copy from a laptop on the room's own network.
- **Other companies' logos and copyrighted material: never. [You]** See "Original work only" below.
- **Accessibility [Call]:** full keyboard operation of lessons, code and wiring; visible focus; reduced-motion support; WCAG AA contrast; colour is never the only signal.

### Original work only

This is a firm rule with no exceptions. **[You]**

- **The Arduino logo never appears anywhere:** not on the board models, 2D drawings, icons, loading screen, lessons, website, screenshots or promotion. The same goes for every other company's logo, including chip and sensor makers.
- **Everything people see is made for Banao:** models, drawings, icons, illustrations, sounds and lesson text. Nothing is traced or copied from the reference site, product photos, datasheet pictures, other simulators or downloaded models.
- **Real parts are measured, not copied.** Sizes and pin positions are facts we can use. Our boards show pin labels, the Banao name and Banao's own plain markings.
- **The word "Arduino" is used only to describe compatibility,** such as "works with Arduino code", and never in the product name or as branding. The board is called "Uno-compatible board". The site states that Banao is independent and not endorsed by Arduino.
- **Open-source software and fonts** are the only outside material. They are used only when their licence allows it and are credited on a Credits page.
- **It is checked:** every image, model, sound and font is listed with who made it and its licence. The build fails if a file is not listed, and each model and screen is looked at for other companies' logos before release.

### Loading and weight

The earlier 1 MB limit is dropped because it is too small for a flexible simulator. **[You]** Light weight still matters: the limit is now time, and every file must earn its place.

| Moment | What happens | Limit (compressed) |
|---|---|---|
| First visit | Loading screen while the simulator, stage 1 parts and models download | 5 MB; 5 to 10 seconds on good Wi-Fi (10 Mbps or more) **[You: time]** |
| Straight after opening | The 6.1 MB Arduino compiler **always** downloads in the background **[You]** | 6.5 MB |
| Only after a click on **Check my code** | The compiler of the real ESP boards | 10 MB, and more for some libraries |
| At the first Run of an ESP32 or ESP8266, unless the switch **Run on a simulated ESP32** (or **ESP8266**) is off | The same compiler, and the chip | 10 MB, and 1 MB for the chip. ESP8266: 6 MB, and 0.1 MB. ESP32-S3: 10 MB, and ESP32-C3: 12 MB, with the chip |
| Later visits | Loaded from the device | Under 3 seconds on the reference laptop |
| Opening the Workbench (stage 2) | Instruments and extra parts | 1 MB |
| Each model | | 15 KB small part, 40 KB module, 80 KB board |

- 5 MB is a ceiling, not a target. The build fails above it.
- The loading screen shows real progress. If loading finishes sooner, the simulator opens sooner; there is no artificial wait. **[Call]**
- If someone runs edited code before the compiler arrives, a small "Getting the compiler ready" progress message appears beside **Run** and the code runs by itself when it is ready. Everything else stays usable.

Running limits on the reference laptop: 60 frames per second while dragging parts, 30 or more in 3D; under 300 MB of memory for an Arduino project before the compiler loads. **[Call]**

## 4. Approaches considered

| | A. Our own light simulator | B. Build on Velxio | C. Imitate Arduino commands |
|---|---|---|---|
| Idea | Own interface and circuit engine, small open-source chip emulators | Adapt an existing AGPL simulator | Run sketches against a pretend Arduino library |
| For | Light and realistic | Many features exist today | Lightest |
| Against | Most work | Uses an engine of about 20 MB; restyling and slimming; modified source must be offered to users | Code may pass here and fail on hardware |

**Chosen: A**, because only A is both light and realistic. The owner moved on to the build folder after A was recommended and did not name a letter, so approving this document confirms the choice.

## 5. What students see

### Opening screen

A loading screen with a friendly message such as "Wiring up the simulator..." and real progress. **[You]** The logo stays in exactly the same place from the first moment to the home page. **[You]**

Then the **home page**: the logo in the middle, parts lying around it that can be pushed about, and one button, **Let's build**. It asks where to go: **[You]**

- **Lessons** opens the lessons page.
- **Workbench** opens the free place to build.

They are two separate pages. One name for each place, everywhere: Lessons and Workbench. "Workshop" means only a real event with an organiser. **[You]** In the same tab the home page offers **Carry on** to the place left last; a new tab shows nothing about earlier work, because computers are shared. **[You]** Only the home page leads to them, and nothing inside one switches to the other. Clicking the logo goes back to the home page. **[You]** After a reload, the same tab opens what the person last had open. **[Call]** No sign-up. This replaces the earlier question "Who is using Banao?".

**The first minute for a student or beginner [Call]**

1. The lessons page opens with a large button for lesson 1.
2. Lesson 1 starts with a short warm-up before its own steps: a finished blinking-LED circuit, its code, and the page pointing at **Run**. It works immediately, before the compiler arrives.
3. A small note beside `delay(1000)`: "Try 200". It can be dismissed. No forced tour.

Examples and an empty workspace are in the Workbench, with an **Examples** button in its top bar at every window size.

### Lessons page [Call]

The page starts with one card for the next lesson. Below it are all lessons in three groups, and the five challenges: The Guard Dog, Room Watch, Light Hunt, Smart Doorbell and Lucky Button. Each has a name and one line saying what it does. An **All lessons** button inside every lesson and challenge leads back here.

One blue wire joins the lessons of a group in order, plugging out of each card and into the next. The next lesson has a thick, even outline. There is a clear gap between the lessons and the challenges. **[You]** A finished lesson shows a green circle with a tick. Ticks last for that tab only: a new tab is a new session and starts with none. **[You]**

### Shared layout

```
+----------------------------------------------------------------+
| Banao | Lessons    Lesson 3: Turn a knob           File   Export |
+-------------+--------------------------------+-----------------+
| All lessons |  [2D wiring | 3D view]         | Run Restart  1x |
| Steps       |                                |-----------------|
|  or         |   board, breadboard, wires     | Code            |
| Parts       |                                |                 |
| drawer      |                                |-----------------|
|             |                                | Serial monitor  |
|             |                    [-] [+] Fit | 2.5 V  |  512   |
+-------------+--------------------------------+-----------------+
|  Instruments                                       No problems |
+----------------------------------------------------------------+
```

Both pages use the same circuit, code and tools.

The footer has the licence on the left, the version in the middle and the developer on the right. Clicking the version twice opens the list of versions. **[You]**

**The credit line. [You]** Salsabeel K. (Sallu-k) is credited as "Co-developer" or not named at all. No other title, such as "Assisted by", "Helper" or "Contributor". Only Mohd Iyad decides to add the name, and until then the line reads "Designed & Developed by Mohd Iyad". Agreed by both on 25 December 2026. It holds for every place on the site that says who makes Banao.

**Related things stay together. [You]** How **[Call]**:

- **Run**, **Restart**, the speed and the running status sit at the top of the code column, directly above the code. **Run** becomes **Stop** while running, and the status shows the time and speed.
- The voltage at the pin and the number the code prints sit side by side under the Serial monitor heading.
- Zoom buttons sit in the bottom-right of the wiring area.
- Messages appear beside the thing that was clicked. Code errors appear beside their line.
- Instruments and the list of problems stay in the bottom bar.

**The 3D view matches the wiring view.** It shows every part in the same place and the same way round. **[You]** It opens looking from the same side. **[Call]** The board is the same board in both: every light (ON, L, TX, RX), button, chip and socket sits in the same position, because both views are drawn from one list of positions. The wiring view is flat and from above; the 3D view is from the side. **[You]** The 3D view always shows the circuit as it is now: a wire that is not connected yet is not there, a moved wire moves, and the knob turns. **[You]**

### Code box [Call]

- Clicking in it always shows a cursor, ready to type. Any focus outline goes round all four sides.
- Editing while the circuit is running stops it, and the page points at **Run**.
- Errors appear only after **Run** is clicked, beside the line and in plain words. Wrong capitals get a suggestion, such as "Did you mean analogWrite?"
- In lessons, **Reset code** puts the lesson's code back, and undo brings the student's code back. It is separate from **Restart**, which restarts the board.

### Block coding [You]

- On the workbench only, a switch above the code: **Code** or **Blocks**. Lessons teach typed code.
- The real code stands beside the blocks and changes with them, so blocks lead to typing and do not replace it. **[Call]**
- It goes one way: blocks make code. Typed code cannot become blocks, and the page says so before anything is lost. **[Call]**
- The block library is loaded only when somebody opens Blocks, so the first visit stays light. **[Call]**

### Learning by doing [You]

- No step can be skipped, and Banao never does a step for the student. A tick needs every step of the lesson.
- Help grows the way a good teacher gives it: point at the place, explain the same move in smaller pieces after 20 seconds, then up to three hints with time to try each one. After that the answer is shown with the new lines marked, and the student types it.
- A wrong first guess gets a kind word and counts, because guessing is the point there. A wrong answer about the code leads back to the lines before the next try.
- A wire is named by what it does and by the part at each end, as in "Connect GND to the short leg of the green LED". The hole is only an address, in small letters. **[You]**
- In an organiser's workshop only the chosen lessons are counted and offered. After the last one there is one way on: the page that says so, with the certificate.
- The ticks are kept in the student's own browser, so a person who can program could still fake them. **[Call]**

### One board at a time [You]

One program runs, so a circuit has one board. Picking a second one asks which board to use, before any code is written. The new board takes the place of the old one, and wires move to the same pins where both boards are of the same family. The same question comes for a pasted board or a file with two.

**Two boards on the workbench [built by Salsabeel, the owner has not confirmed it yet].** In version 1.6.0, since 27 December 2026. If the owner says no, the rule above stays as it is. Lessons keep one board either way.

- Picking a second board asks: keep only the first, add the new one as a second board, or change to it. At most two boards, of any kind.
- Each board has its own code. Two tabs above the code choose the board; the code, the serial monitor and the marked line all belong to that board. Run starts both, Restart starts both.
- Blocks belong to the first board only.
- The boards share one circuit. What one does reaches the other 10 millionths of a second later, always the same, so a run can be repeated.
- Without a shared GND the pins between them read random values, and a warning says why. Real boards may work by luck then; a student should not learn to count on that.
- On I2C the program of the other board does the answering, in its own time, and the board that asks waits for it. Every board can ask and answer. An ESP32 cannot let the other board wait, as a real one cannot: it sends what its program made ready before the question. When its code only makes the answer in `onRequest()`, a warning explains `Wire.slaveWrite()`. On the stand-in chip an ESP can only ask, and a warning says so.
- On SPI bits move at the moment of the clock, whichever board is a little ahead. An Uno, Nano or Mega can send and answer, in all four modes, with either bit first. An ESP board can only send. While bits come, the boards stay within 1 microsecond of each other, so that an answer is ready for the next byte.
- Two ESP boards hear each other over ESP-NOW, the ESP32 and the ESP8266 too. Each has its own radio address. A message to an address that no board has comes back as not delivered, as on real boards.
- Two ESP boards are on the same practice Wi-Fi: the first is 192.168.1.50, the second 192.168.1.51. One can open the web pages of the other, or a plain connection to it. Boards that name the same message server hear each other over MQTT. Not yet: one board that joins the Wi-Fi that the other one makes (`softAP`), and UDP between them.
- The page of a board, the phone and the lines that a page keeps open belong to the board whose tab is open.
- **Hide a fault** works with one board, and says so for two.
- A file keeps the code of the second board with the id of that board. An older Banao opens the file and asks which board stays.

### Pages with little on them [You]

What there is stands in the middle as one group, with its heading above it. The footer always keeps to the bottom of the window. Up to three lessons get larger cards. The page that asks for a name also shows what the class will build.

### Finding the way [You]

- Back is at the top left of a page. What leads onward is on the right.
- Back leads to the page somebody came from, at the same height, and its button says which one. Planning and the credits are reached from several pages, so they remember it.
- Coming back from a lesson shows the card of that lesson.
- Every page outside the simulator has the same bar: the logo on the left; Lessons, Workbench, Join a class, Plan a workshop and Menu on the right. The page somebody is on is yellow. Menu holds About us, Contact us, Common questions, What's new and the credits. Below 860 px the pages move into the menu. The name of the page is the big title below the bar. In a lesson the bar has the name of the lesson in the middle and the tools on the right. No page gets a header of its own.
- The loading wire wriggles towards its socket while files are coming, so that a slow internet never looks like a stuck page.
- Whatever opens on top of a page, such as a printed sheet or a live class, is a step of its own: the browser's Back button closes only that, and a reload keeps it.
- A ready-made choice never takes away somebody's own choice without a way back.
- Every page outside the simulator has the same footer as the home page.
- Lessons means learning alone. A class has its own way in, Join a class, by code or link. A student can always leave it, and comes back to the same place with the code.
- The name of a project always looks like a box to type in. While typing, a cross empties it.

### Workshops for groups [You]

Planning a workshop **is** Banao Pro, not something beside it. Banao Pro is not released yet. An organiser code is early access that the developer gives out, and every page says so.

- The organiser page opens with a code that the owner gives out. The site holds a fingerprint of each code and never the code itself. After a right code the page stays open for ten hours in that tab, also after a reload; a new tab asks again. Links for students need no code, and show only the chosen lessons until all are done. A Pro plan has its place on that page and is not released yet. Without a server this is a polite lock: a programmer could walk around it. **[You]**
- The page opens from the home page. Choose lessons or a ready-made set, then copy one link. Students who open it see only those lessons, in order.
- It prints a plan with times, all the answers for helpers, and a certificate to write names on. The times are estimates.
- Only an organiser gives certificates. See "Certificates" below.

### A teacher's own circuits [You]

- A class or a workshop can hold up to 5 circuits of the teacher, beside the lessons of Banao. They stand on the planning page above the lessons, and students get them after the lessons.
- The teacher picks a project from My projects or a .banao file, gives it a name, and may write a task. A tick decides whether the students make the wires themselves or get the circuit complete.
- For the student it is a lesson like any other: Build (one task for each wire, with the same pointing), Run, Your task. Six wires at most stand in one Build step. **[Call]**
- Without more, Banao cannot check a task that a teacher wrote. The student clicks "I have done this", which only shows while the circuit runs, and the teacher walks around. The page says so to the teacher. **[Call]**
- **Banao checks the task** when the teacher also gives the finished circuit. A hidden copy of the student's circuit has every button and sensor used, and must do the same as the finished one. How it is built does not matter: other pins, other holes and other code are fine. Printed text only counts when the teacher ticks it, or when there is nothing else to see. The student reads what a person would notice ("When you press the push button, the red LED should light up"), never how to repair it. **[Call]**
- Before the class Banao tries the finished circuit out, and refuses one that has a mistake, does nothing, or does what the starting circuit already does. Circuits with two boards, a program in Python, web pages, messages or typed text cannot be checked yet, and the page says so.
- The finished circuit travels to the students' browsers with the class, because the check runs there. A programmer could read it. When a check cannot run, the student can click "I have done this" as before. **[Call]**
- Students work on a copy. When the teacher changes a circuit, a student who is in it finishes the old one undisturbed.
- The files are checked like every file that is opened. Too large, empty or unknown circuits are refused with the reason.

### Live classes [You]

- The organiser starts a live class from the planner and sends its link. Students type a first name and join. They need no code.
- The organiser sees each student's lesson, step and ticks, who asked for help, and who has been on one step for five minutes or more. Those who need help stand first. The page renews itself every five seconds.
- A changed plan reaches every student by itself, within a minute.
- In a lesson a student can click "Ask your teacher".
- When a class has ended its lessons stay open to its students, and for 60 days to anybody with the link, for learning alone. Only the list of lessons is kept for that, no names. **[You]**
- The server checks the organiser code, so nobody can open or watch a live class without one. The planner page itself is open source, so a programmer could still show it to themselves; it only prints plans. **[Call]**
- Children use this, so it keeps as little as possible: a first name, the lesson, the step and the ticks, deleted when the class ends or a few days after the workshop. **[Call]**
- Upstash Redis was chosen because the site already runs on Vercel and a free database can be connected there. **[Call]**

### Certificates [You]

- They belong to a live class. When every lesson has a tick, the student types the name for the certificate. An email or a WhatsApp number is asked for as well, the student's or a parent's, and both may stay empty. **[Call]**
- The certificate comes by itself on the student's screen, or waits for a button if the organiser prefers that.
- The site sends no emails, because that needs an outside service. The organiser gets buttons that open their own mail program or WhatsApp with the message already written, and a button that copies it. The text can be changed.
- The certificate of Banao is always there. An organiser can use a picture of their own instead and click the place where the name goes. The picture is made smaller in the browser before it is sent.
- **A different certificate for each student.** An organiser who makes the certificates in another program downloads the names as a table (number, name, file name, email, WhatsApp, finished) and brings the finished pictures back, as one ZIP file or one by one. Banao finds the student by the name or the number in the file name, and asks when it is not clear. The organiser sees every picture with its name before anything is given. Whoever has not finished gets theirs when they do. PNG and JPG only: reading PDF would make the site heavy. **[You]**
- **Not every class gives certificates.** A tick on the planning page, and later in the class itself, turns them off. Students then see only that they are done. **[You]**
- While a student waits, the page says that the certificate may also come by email or WhatsApp. **[You]**
- Each certificate has a page of its own, `certificate.html`, which also opens on phones. The link has 16 random letters and works for 60 days. The page is laid out like planning: the same bar, Back, title, 400 px panel and footer. The look never touches the certificate itself, on the screen or on paper. **[You]**
- The email and the number are seen only by the organiser and are deleted when the class ends. The name on the certificate, the workshop, the lessons and the date stay for the 60 days. **[Call]**

### Sizes of the panels [You]

- Every line between two panels can be dragged. Nothing is drawn on it: the cursor changes and the line turns blue. A double click brings the usual size back.
- Panels never leave their places. The circuit always keeps 320 pixels, and each panel has a smallest size that still works. **[Call]**
- The sizes stay on the computer. Windows below 940 pixels arrange themselves. **[Call]**

### Wires in 3D [You]

- A wire never goes through a part or another wire. It goes over it, or round it when that is shorter, and the space above a pin stays free for the wire that plugs in there.

### Pointing at things

The blue outline is thin, equally thick everywhere and drawn inside the box it means. Round a part it follows the part's own edge. **[You]**

When an instruction names something, the page visibly points at that exact button, pin or hole. Students must never have to search the page. **[You]**

How **[Call]**: the Guide Wire (section 6) runs from the current step to the target, with a highlight on it and a short label beside it. A part is highlighted along its own outline, not with a circle round it **[You]**, such as "Click Run". This covers page buttons as well as pins and holes. If the target is hidden, it is brought into view first. In Fix and Challenge steps the page points only at what the instruction or hint names, so it never gives the fault away early.

### Lessons

**Teach before challenging. [You]** A lesson teaches the basic code, and what each part of it does, before it challenges the student. A challenge may only need things that lesson, or an earlier one, has taught.

Every lesson follows one pattern of eight steps **[Call]**:

1. **Predict** what will happen.
2. **Build** the circuit, with fewer instructions as lessons progress. Any instruction that is given still points at its target.
3. **Run** the code and see code line, pin, wire and part respond together.
4. **Measure** something with the basic meter or the serial graph. The oscilloscope joins in stage 2.
5. **Read the code**: each line is explained in plain words while the page points at it, then one quick question.
6. **Fix** a seeded fault in the wiring, the code or both.
7. **Change the code**: a small guided edit, then one new idea, shown with an example that is not the challenge's answer.
8. **Challenge**: meet a goal without step-by-step help. It is checked by behaviour and has three hints. **What you can type** lists every new piece of code it needs, what each piece does, and where it goes. After the third hint, **Show me what to type** shows the answer with the new lines marked, and the student types it.

- A lesson is complete when the circuit and program meet its checks, not when Run is pressed.
- Checks look at behaviour, such as "the LED turns on when A0 is above 2.5 V". Any correct solution passes.
- Hints come in three steps: where to look, what to measure, then what is wrong or missing. Hints never edit the student's work.
- The first five steps, and wiring faults in Fix, work without the compiler because the lesson's code is unedited. Code faults in Fix, Change the code and Challenge need it. It always downloads in the background once the simulator opens, while the student does the first steps. If it is not ready in time, the student sees progress and can carry on wiring.
- Current flow is shown after the student has predicted, not constantly.

### Workbench

- A searchable parts drawer and an empty workspace.
- **Power supply:** set voltage and current limit, output switch, live readings, constant-voltage/constant-current light.
- **Multimeter:** volts, amps, ohms and continuity, with realistic input resistance and a fuse on the current range. Stage 1 has a basic version: voltage between two points and current through a part.
- **Oscilloscope:** two channels and a ground clip; volts and time per division; position; AC/DC coupling; edge trigger with level; auto, normal and single; run/stop; cursors.
- **Schematic:** drawn automatically from the wiring and read-only at first.

### The Digital lab [You]

A switch under the search box of the Workbench's part list. Electronics and boards are the base and are always there. The lab adds digital chips and inputs on the same page.

- It is on while somebody wants it, or while the circuit has a digital part. So a file, a link, an example or a paste with a digital chip turns it on by itself. A new tab starts with it off, and lessons never show it.
- Turning it off with no digital part on the table happens at once, without a question.
- With digital parts, the run stops and a window names them, counts their wires and says "This cannot be undone." The buttons are "Keep my digital parts" (first, and what Esc does), "Save a copy first" and "Delete 3 parts and turn off". Everything else stays, and Undo and Redo are emptied.
- Searching while it is off says how many parts are in the lab, with a button that turns it on.
- The 5 gate chips, the 74HC595 and the 555 were there before the lab, so they stay in the base.
- **Which chips:** only those that people use today and can buy for prototypes and student work. No old ones [You].

The part list also has a small button for each group, and the last four parts that were picked up in this tab.

### Very big circuits [You]

Banao runs with a light load, and stays below medium when a circuit really needs more. Above a number of wires the moving dots of **Show current** are off. Turning them on shakes the switch and opens a warning with "Show current anyway" and "Cancel (recommended)". The numbers are in [plan.md](plan.md).

### Faults

| Fault | How it is found | From stage |
|---|---|---|
| Too much current or voltage; short circuit | Calculated and compared with the part's ratings | 1 |
| Floating input, unpowered part, reversed LED, wrong breadboard row, sensor pins swapped | Wiring rules | 1 |
| Too much power; missing flyback diode on a motor or relay | Calculated, plus a wiring rule for the diode | 2 |
| MOSFET gate floating or not fully switched on | Wiring rule; calculated from the gate voltage | 2 |
| No common ground between two supplies | Wiring rule | 2 |

A damaged part visibly fails and stops working until replaced. In a lesson's Fix and Challenge steps, the message gives the symptom and hints lead to the cause. In the workbench, it explains the mistake plainly, such as "This LED has no resistor". The message appears beside the part. The problems list in the bottom bar keeps wiring problems separate from code errors. If the engine cannot solve a circuit, it says so and pauses. It never shows a made-up number.

When simulation is slower than real life, the running status shows the speed, for example "Running at 0.5x speed".

### Placing and wiring [Call]

**Rule:** make it hard to be wrong by accident, but possible to be wrong on purpose. Only physically impossible things are blocked, such as two legs in one hole. Electrical mistakes are allowed and explained.

- **Add a part:** click it and it follows the pointer, or drag it in. Every part is searchable.
- **Snap:** holes glow as a part approaches. Legs always land in holes, never between them.
- **Wire:** there is no wire tool to find. Click a pin or hole, click empty space to bend, click the end. Esc cancels.
- **Wire colours:** ground is black, 5 V is red, 3.3 V is orange, signals take the least-used other colour. A manual choice sticks.
- **Move a plugged-in part:** all legs move together. Breadboard wires stay put, and any connection about to break is highlighted before the part is dropped.
- **Hover:** shows the pin's name and purpose, and lights up everything connected to it.
- **Loose legs** show an open ring, so "looks connected but isn't" is always visible.

Keyboard shortcuts are optional. Lessons never depend on them, and everything a lesson needs can be done by clicking something visible.

| Action | Keys |
|---|---|
| Find a part | `A` |
| Rotate | `R` |
| Select several | Shift+click, drag a box, Ctrl+A |
| Undo / redo | Ctrl+Z / Ctrl+Y |
| Copy, cut, paste, duplicate | Ctrl+C, X, V, D |
| Delete | Delete |
| Move around / zoom / fit | Space+drag / Ctrl+wheel / `F` |
| Run or stop | Ctrl+Enter |
| Export / open | Ctrl+S / Ctrl+O |

Everything works without a mouse: Tab moves between parts, `G` picks one up, arrows move it, Enter drops it, and `W` opens "From / To" boxes that accept `uno 13` or `a10`. Letter keys act only when the canvas has focus.

### Using a running circuit [Call]

While running, clicking operates parts. Changing the wiring asks to stop first, with a message beside the thing clicked. While it runs, a panel beside the circuit lists every sensor, knob and button, in the wiring view and in the 3D view. It never covers the circuit. **[You]** An everyday object can also be dragged in front of an infrared, motion or distance sensor. **[You]** Knobs and buttons can still be used on the parts themselves.

| Part | Control |
|---|---|
| Button | Hold it, or Shift+click to keep it pressed |
| Potentiometer | Drag the knob |
| Light sensor | Dark-to-bright slider; separate trigger level for its digital output |
| HC-SR04 | Drag an object from 2 to 400 cm, or "nothing in range" |
| DHT11 | Temperature 0 to 50 °C, humidity 20 to 90% |
| IR module | "Object present" switch |

### Saving, exporting and opening

- Work saves automatically in the browser a second after each change, with recent versions kept. The save status reads "Saved in this browser, not exported". **[Call]**
- **Export** first asks for a name and a file type: Banao project, PDF, Word document or Arduino code. **[You]** A `.banao` file holds the whole project: parts, positions, wiring, settings and code. **Open**, or dropping the file onto Banao, loads it on any computer exactly as it was. **[You]**
- **Share** makes a link that holds the whole project, packed, behind the `#`. Browsers do not send that part to any server, so nothing is stored online. An opened link goes through the same checks as a file, and the person gets their own copy. **[You]**
- Nothing is uploaded or stored online. **[You]**
- Opening a file never destroys current work: it moves to "My projects". **[Call]**
- A file never runs by itself; the person presses Run. **[Call]**
- Instructors prepare an exercise by building it, adding a written goal (**Extras**, then **Write a goal**) and exporting it. The goal stands above the circuit for whoever opens the file. Automatic checks and seeded faults belong to lesson files only.

### The `.banao` file format

Readable JSON text. Positions use breadboard holes where a part is plugged in, and hole spacings (2.54 mm) elsewhere.

```json
{
  "format": "banao", "formatVersion": 1,
  "meta": { "title": "Blink", "author": "Asha", "notes": "" },
  "parts": [
    { "id": "uno", "type": "uno-compatible", "at": [0, 0], "rot": 0 },
    { "id": "bb1", "type": "breadboard-half", "at": [32, 0], "rot": 0 },
    { "id": "r1", "type": "resistor", "leads": { "1": "bb1:c5", "2": "bb1:c10" }, "props": { "ohms": 220 } },
    { "id": "led1", "type": "led", "leads": { "A": "bb1:d10", "K": "bb1:d11" }, "props": { "color": "red" } }
  ],
  "wires": [
    { "id": "w1", "from": "uno:13", "to": "bb1:a5", "color": "yellow", "bends": [[28, -2]] },
    { "id": "w2", "from": "uno:GND.1", "to": "bb1:a11", "color": "black", "bends": [] }
  ],
  "code": [{ "name": "sketch.ino", "text": "void setup() {} void loop() {}" }],
  "view": { "mode": "2d", "center": [30, 8], "zoom": 1 }
}
```

- **Connections are worked out from holes and wires, never stored,** so a file cannot show one circuit and simulate another.
- **Old files keep opening** through tested upgrades. Files from a newer Banao open read-only where possible.
- **Unknown parts** appear as labelled placeholders and are kept when the file is exported again.
- **Starting limits:** 2 MB per file, 200 parts, 1,000 wires, 20 code files.
- **Files are treated as untrusted:** checked completely before replacing anything, shown only as text, and never able to run page scripts or load web addresses. Errors say where the problem is.

### What makes Banao different [Call]

The owner wants it to stand out from other online simulators. **[You]** Four things do that, and each one serves a goal in section 2:

1. **It points at the exact thing.** The Guide Wire joins every instruction, hint and problem to the button, pin, hole or code line it means.
2. **Slow motion.** A speed switch beside **Run** (2x, 1.5x, 1x, 1/10, 1/100, and one line at a time) lets a student watch the code line, the pin, the wire and the part change together. Moving dots on the wires show which way current flows and how much.
3. **Hide a fault.** In the workbench, one click hides a random, fixable mistake in a working circuit, so friends can challenge each other to find it. Asking for the answer is always possible. Until then, warnings are hidden and danger is shown without its cause.
4. **Build it for real.** One page to print: the parts to collect, a checklist of every wire ("5V to j4"), the drawing, warnings about real-life limits, and the code as an `.ino` file. Banao does not put programs on real boards itself: students learn to do that with the Arduino IDE. **[You]** For the ESP boards, a button on this page checks the code with the compiler of the real board, and for the ESP32 a choice runs it on a simulated one (section 15).

## 6. Visual style [Call]

The base is the reference site's warm cream, navy ink and blue board. **[You]** The layout, details, models and identity are our own. The owner has seen this look in a clickable mockup and loves it overall. **[You]**

### The bold look [You]

The owner asked for the same theme, only bolder, and chose this from a clickable mockup. `src/styles/look.css` holds it.

- **Ink outlines.** Buttons, cards, fields and windows have an outline of 2 to 2.5 px in the main text colour.
- **Buttons are push buttons.** A darker foot inside the lower edge, and they go down 2 px when pressed. The foot is part of the button and is no shadow on the page.
- **Yellow starts things.** Let's build, Open lesson and Run are yellow with ink text, one in each place. Other main actions stay blue, Stop is ink.
- **The top bar is board blue** with a cream logo, and so is the panel for the next lesson.
- **Pictures stand on one calm cream.** Lessons, parts, ready-made sets and the choices on the home page have no colours of their own: many colours looked childish. **[You]**
- **What is chosen** in a switch is ink with white text.

### What we improve

| Reference site | Banao |
|---|---|
| Whole page scales like a poster, so a bigger screen only gives bigger text | Panels resize, so a bigger screen shows more circuit and more code |
| Some text is small or too faint | Every text colour passes the WCAG AA contrast standard |
| Decorative circuit lines look like real wires | **A line is only ever a wire, the Guide Wire or a border** |
| Capital letters throughout | Normal sentence case |

### Identity: the Guide Wire

One jumper wire runs through the product. It runs down the lesson steps, and its plug clicks in as each step passes. It reaches from the current step, or a selected problem, to the exact button, pin or hole it means, ending in a ring and a short label. It is also the loading bar.

### Logo

A blue tile holding a "B" made from a jumper wire and two breadboard holes, beside the name "Banao" in original vector letters: a capital B, with all letters on one baseline. **[You]** The tile alone is the browser tab icon. The board drawings carry the logo in one colour. The Arduino logo is never used.

### Colours

| Role | Colour |
|---|---|
| Background / panels / canvas / wells | `#F3E8D3` / `#FFFAF0` / `#FBF5E9` / `#E9DCC3` |
| Main text / secondary text | `#141A2C` / `#4A5063` |
| Dividers / control borders | `#D3C19F` / `#847353` |
| Main action and selection (hover; tint) | `#2A4BA0` (`#1E3880`; `#DDE5F7`) |
| Keyboard focus only: a full ring with a cream gap | `#1E3880` |
| Success / running mark | `#0B655C` on `#D5ECE5` / `#0E8077` |
| Warning | `#7A4600` on `#FCE7B8` |
| Danger: errors and damage only | `#AE231C` on `#FBE0D9` |
| Information | `#1D5A86` on `#DCEAF3` |
| Models: board / edge / plastic / metal / breadboard | `#4566B5` / `#D9B98A` / `#2B3040` / `#D8D2C4` / `#F4EAD6` |
| Wires: black, red, orange, yellow | `#2B3040`, `#BA3627`, `#E57800`, `#FBDC79` |
| Wires: green, blue, violet, white | `#21886E`, `#7FACFE`, `#8865A0`, `#FFFFFF` |

Calculated text contrast is at least 5.1 to 1 on every surface (AA needs 4.5). Wires have a dark outline and were chosen to stay distinct in colour-blind simulations; hovering also names both ends. Light theme only at first, with colours named by role so a dark theme can follow.

### Type and spacing

- **Atkinson Hyperlegible Next** for the interface and **Atkinson Hyperlegible Mono** for code: free, small, and designed so that 0 and O, or 1 and l, are easy to tell apart. The font files must include the ohm and micro signs.
- Lesson text 16 px, controls 15, code 14, pin labels 13 and never smaller.
- Spacing in steps of 4, 8, 12, 16, 24 and 32. Controls are 36 px high. Shadows only on floating items.

### Layout sizes

| | 1366 x 768 laptop | 1920 x 1080 |
|---|---|---|
| Left drawer | 264 | 320 |
| Circuit canvas | about 702 wide | about 1080 wide |
| Code and serial | 400 | 520 |
| Bottom bar | 44, opens to 200 | 48, opens to 260 |

When space runs out, the serial monitor becomes a tab, then the drawer becomes icons, then the code hides. **Run**, **Restart**, the running status and the current lesson step always stay visible. The canvas shrinks last. While wiring on small screens, the area near the pointer is magnified.

### Key states

| State | What people see |
|---|---|
| Ready / running | Yellow **Run** / dark **Stop** with the running time and the active code line tinted |
| Slower than real life | Amber running status, "Running at 0.4x speed" |
| Wrong place for a part | Dashed outline and a reason, "This hole is already used" |
| Damaged part | Scorch mark and "LED burned out", with **Replace part** |
| Code error, after **Run** is clicked | Highlighted line with a plain sentence beside it; compiler text on request |
| Lesson passed | The plug clicks in, with the next lesson offered; no pop-up |
| Empty workbench | "Drag a board here", **Start with Blink**, **Examples**, **Open a file** |

### Loading screen

```
                         Banao

        [plug]=================-----------[socket]

              Wiring up the simulator...
              Loading parts, 1.2 of 2.4 MB      (example)
```

- The wire grows with the real download. When it reaches the socket, a small LED lights and the simulator opens.
- It does not wait for the 3D view. Those files arrive behind the open home page.
- If something fails, it says what and offers **Try again**.
- Compiler progress then shows quietly in the running status, above the code.

### Motion

Short and calm: 120 to 240 milliseconds, no bouncing, nothing moving when idle except a slow, gentle pulse on the ring that shows a student where to click. People who prefer reduced motion get still versions.

The parts on the home page run for three seconds once in a tab, and again whenever somebody presses the yellow button or a part. A finished lesson lights a lamp once. Nothing counts down, nothing pretends to be scarce, and no number is invented: many of the people here are children. **[Call]**

## 7. How it works

```
 Lesson or project
        |
   Circuit model  <---- 2D editor, 3D view, schematic
   (parts, pins, nets, code)
        |
   Simulation worker
   +-----------------+      pin levels, voltages      +----------------+
   |  Board adapter  | <----------------------------> | Circuit engine |
   |  Uno, ESP       |                                | + fault checks |
   +-----------------+                                +----------------+
        ^                                                     |
   compiled program                                  readings to instruments
        |
   Compiler: ready-made / in the browser
```

Units and their boundaries:

1. **Circuit model.** One plain-data description of parts, pins, connections, properties and code, with a version number. The wiring and 3D views share the same part positions and rotations; only the schematic has its own layout. Nothing else is the source of truth.
2. **Board adapter.** One interface for every board: load a program, run until a time, report timestamped pin changes, exchange serial data, and **ask for an input at an exact time**. When a program reads an analog or digital pin, the board pauses, the circuit catches up to that moment, and the board receives the value. The simulator never needs to know which board it has, which is what let the ESP boards be added without changing it much.
3. **Circuit engine.** Our own small solver. It takes connections and part values and returns voltages and currents. It sits behind an interface so it can be replaced.
4. **Compiler.** One interface with two sources: programs compiled in advance for unedited lessons, and the in-browser Arduino compiler. The compiler reports its real steps (check, build, join), and the page shows them after Run. A mistake stops there and is explained beside its line. All mistakes are listed at once: each one is repaired in a hidden copy, which is compiled again to find the next.
5. **Parts.** Each part is one package: electrical behaviour, ratings, 2D picture, 3D model, pin positions, properties and help text. Adding a part never changes the core.
6. **Lessons.** Data files, not code: text, what each instruction points at, starting circuit, starting program, an explanation of each code line, the quick question, the guided edit and example, checks, seeded faults and hints. Anybody can write one without touching the simulator.

**Timing.** The board's clock leads. A pin change is a timestamped event; the engine takes small steps after a change and longer ones between. A pin read moves the circuit to that exact moment first, and an input crossing its switching voltage between steps is located and reported at the right time. avr8js supports pausing on analog reads. Sensors such as HC-SR04 and DHT11, the servo and the buzzer are digital parts timed in microseconds, handled as events rather than by the circuit solver. When a circuit is too fast for real time, simulation slows down and shows it. It does not silently average a signal that an oscilloscope is watching.

**Offline.** Files are versioned and cached on the device, including the compiler. A "Prepare for workshop" button downloads what a chosen set of lessons needs, so an instructor or helper can do it on each PC before the session. Browsers may clear saved files and shared PCs may reset, so the button asks the browser to keep the files, confirms what is actually stored on that machine, and downloads anything missing.

### Technology [Call]

| Need | Choice | Reason |
|---|---|---|
| Language and build | TypeScript, Vite | Matches the owner's existing site |
| Interface | Preact | Same style as React at a fraction of the size |
| 2D editor | SVG | Sharp, light, accessible |
| 3D | Three.js, used directly | Small and widely understood |
| Code editor | CodeMirror 6 | Much lighter than Monaco |
| Uno chip | avr8js (MIT) | Mature and about 14 KB |
| ESP boards | A stand-in chip on avr8js, with our own pins and headers | No download of its own; see section 15 for its limits |
| ESP32, by choice | esp32sim (MIT) with changes, as WebAssembly | Runs the program of a real board; about 1 MB, plus the real compiler |
| Arduino compiler | avr-gcc-wasm (GPL-3.0), pinned and self-hosted | Tested; see below |

**Compiler test, 23 December 2026, on the owner's 16-thread laptop with files served locally:** Blink took 0.47 s the first time, then typically 0.14 s. A sketch using Servo, DHT and LiquidCrystal took 0.44 s, then 0.29 s. A missing semicolon gave the correct error in 0.09 s. Sixty edits in a row had no failures or slowdown. Not yet tested: a typical student laptop, campus Wi-Fi, or running the result in avr8js.

## 8. Component models

- **Source:** Blender Python scripts, so sizes are exact and every model can be rebuilt. Irregular shapes may be finished by hand. **[Call]** Blender 4.2 is installed and works, though it no longer receives updates; moving to 5.2 is the owner's decision and is not required to start.
- **Style:** simple shapes, plain colours, a small shared palette on a warm light background, dark outlines, fixed-angle camera. It should have the reference site's feel with our own shapes, colours and details. Three flat tones per colour, no textures, no gloss except LED lenses. Exact colours are in section 6.
- **Outlines:** two methods are compared in stage 0: drawn by the browser over the whole scene (what the reference site appears to do), or included as a thin shell around each model. The one that looks right and holds 30 frames per second on the reference laptop wins.
- **Triangles, including any outline shell:** 800 small part, 2,500 module, 6,000 board, 60,000 whole scene.
- **Contract:** real-world scale; pins on the 2.54 mm grid except where the real board differs; every terminal is a named point such as `pin_D13`; moving or glowing pieces are named `state_...`; part ID and contract version are stored in the file.
- **2D pictures** are produced from the same script, so both views match.
- **Dimensions** come from datasheets or measuring real parts. No third-party meshes are copied.

## 9. Lessons and parts

Lesson material starts from the owner's own workshop guides: nine experiments, five challenge cards, and predictions and troubleshooting tips. **[Call]**

**Stage 1 lessons**, using parts in the Arduino 101 kit so students can repeat them on real hardware, except where marked. The owner asked for the potentiometer, RGB LED and servo in this stage. **[You]** These lessons are general-purpose, and their text is rewritten in short, plain sentences that a 5th grader can follow. Workshop versions can be tuned later because lessons are data files.

| Lesson | From the guide | Code taught **[Call]** | Seeded fault, for example |
|---|---|---|---|
| 1. First light | Experiments 1 and 2 | `setup()` and `loop()`; switching a pin with `pinMode()`, `digitalWrite()` and `delay()` | LED reversed |
| 2. Push button | Experiment 3 | Keeping a `digitalRead()` in a variable; `Serial.println()` | Pull-down resistor missing, so the input floats |
| 3. Turn a knob | New: potentiometer (not in kit) | `analogRead()` and `analogWrite()`; `if` and `else` | Outer and middle legs swapped |
| 4. Automatic night light | Experiment 4 | A named threshold; comparing with `<` and `>` | Threshold comparison the wrong way round |
| 5. Mix colours | New: RGB LED (not in kit) | Writing your own function; `random()` with `randomSeed()` | Common leg wired to the wrong rail |
| 6. Temperature and humidity | Experiment 5 | Using a library and its decimal numbers; `&&` (and) and `\|\|` (or) | Data wire on a different pin from the code |
| 7. Distance alarm | Experiments 6 and 7 | Timing an echo with `pulseIn()`; `tone()` and `noTone()` | Trigger and echo swapped |
| 8. Move a servo | New: servo and potentiometer (servo not in kit) | `map()`; repeating and waiting with `while` | Signal wire on the wrong pin |
| 9. Smart room monitor | Experiment 9 | Joining several sensors in one program; labels with `Serial.print()` | One wiring fault and one code fault together |

Experiment 3's code uses `if`, which lesson 3 teaches, so lesson 2 uses a simpler version in which the LED copies the button.

The challenges need only code from these lessons **[Call]**:

| Challenge | Main code needed | Ready after lesson |
|---|---|---|
| The Guard Dog | Sensor reading, `if` / `else`, `tone()` | 7 |
| Room Watch | Light and DHT11 readings, `&&` | 6; 7 to use the buzzer |
| Light Hunt | `random()` inside `delay()`, then `while` to wait for the first press | 8 |
| Smart Doorbell | Button, `tone()`, `delay()`, `noTone()` | 7 |
| Lucky Button | Button, `random()`, `if` / `else`, `tone()` | 7 |

The five challenge cards become the challenges, using their printed success criteria as the automatic checks. The IR module (experiment 8) is used in the "Guard Dog" challenge. The kit's light sensor is a module with both analog and digital outputs, and is modelled as such.

Progression across all stages:

1. Voltage, current, breadboard, LED
2. Buttons, pull-up and pull-down resistors, serial, analog input
3. PWM, RGB LED, servo, digital sensors, thresholds, sound, random numbers, `while` loops, combining sensors
4. `millis()`, debouncing, state machines
5. UART and SPI in depth, reading signals
6. Interrupts, timers, EEPROM
7. Motors, relays, external power, MOSFETs, flyback, filters, using an oscilloscope
8. I2C and displays
9. Projects that include an unseen fault

## 10. Stages

Each stage is usable by itself and gets its own implementation plan.

**Stage 0: tests that decide the design.** Throwaway code.

| Test | Pass |
|---|---|
| Run compiled sketches in avr8js on the reference laptop | Real time; edited code runs within 2 s once the compiler is loaded |
| Timed parts on the Uno: HC-SR04, DHT11, servo, `tone()` | Distance within 1 cm, correct temperature, servo within 2 degrees, tone within 1%. **Stage 1 cannot start until this passes** |
| Compiler download on campus Wi-Fi with as many devices as can be gathered | Ready within 5 minutes for a full class, by measurement or scaled from it. If not, use the room copy or preparation beforehand |
| Circuit engine: 490 Hz PWM, MOSFET, motor with and without diode, plus a filter into an analog pin, and 20 deliberately broken versions | Real time with the board running; steady voltages within 5% or 20 mV of ngspice, whichever is larger; spike height within 20% of ngspice using the same part values; no freezes or invalid numbers |
| Wiring editor: place a part, plug it in, wire it, move it among other wires, undo | Of five students from 5th to 10th grade who have never used it, at least four wire an LED and resistor within 3 minutes and rearrange it, without help and without a connection changing unnoticed |
| Blender: Uno, LED and servo in both outline methods | Owner approves the look; budgets and frame rate met |

If the circuit engine fails, reconsider CircuitJS1 (GPL). That would not block stage 1, whose circuits need only steady-state solving (including LEDs) plus the timed digital parts tested above.

There is no deadline. **[You]** Stages finish when they pass their checks.

**Stage 1: Arduino simulator.** Loading screen, lessons page, pointing, 2D wiring, 3D view, code, serial monitor and graph, basic meter, faults, export and open, offline use, phone notice, the nine lessons and five challenges above, and a free workbench. Parts: Uno, breadboard, wire, LED, RGB LED, resistor, button, potentiometer, light sensor module, buzzer, HC-SR04, DHT11, IR module, servo.

**Stage 2: the Workbench.** Power supply, full multimeter, oscilloscope, schematic. Parts: DC motor, relay module, 9 V battery, MOSFETs, transistors, diodes, capacitors, inductor, op-amp. Lessons for levels 4 and 7. Motors start here. **[You]**

**Stage 3: Growth.** Built in revision 5: the ESP32 and ESP8266 boards (section 15), a screen with two lines on the I2C bus, a 0.96 inch OLED screen, buzzers that can be heard (with a button to switch the sound off), a number display, a motor driver, motion, soil, gas and LM35 temperature sensors, a slide switch, a buzzer that beeps by itself, and nine more examples. Added after that: a keypad, a remote control with its receiver, the screen with 16 pins, a stick of eight colour lights, a dot display, a stepper motor and a Bluetooth module with a phone, the libraries they use, and an example for each. Then a joystick, a display with four digits, a clock module, a card reader with two cards and a tilt sensor, with their libraries, and FastLED and AccelStepper. The remote control may have a model of 50 KB, because each of its 17 buttons moves. Version 0.5.0 added lessons 19 to 25, the Nano-compatible and Mega-compatible boards, a rotary encoder, DHT22, touch, sound, flame and rain sensors, a shift register, an SD card, a signal generator and a logic analyser. The Mega model may have 7000 triangles, because of its many pins. Version 0.6.0 let ESP sketches open web pages and serve their own, made the 32K pin of the clock tick, kept the files on the SD card after Stop, let 36 servos work on the Mega, and added two examples.

## 11. Quality checks

- Circuit engine results are compared automatically with ngspice for a growing set of circuits. ngspice is a development tool only and is never sent to students.
- Every lesson is tested automatically: the model answer passes, each seeded fault fails, and the starting circuit does not pass by accident. Each challenge's model answer uses only code already taught.
- Randomly wired circuits must never freeze the engine or produce invalid numbers.
- Exporting and reopening a project gives an identical project. Damaged and hostile files are rejected safely.
- Every image, model, sound and font has a listed author and licence, in `src/app/credits.ts`. The build fails if a shipped file or code package is not listed, and the Credits page shows the list. No other company's logo appears on any model or screen; this is checked by eye.
- Weight and model budgets are checked on every build by `tools/check-build.ts`, which prints a table and fails above a limit. The first visit counts everything the site stores before the compiler. Models of parts that no lesson uses come after it.
- A sample of lessons per stage is built on real hardware and compared.
- Before a stage is called finished, it is tried on the reference laptop, on campus Wi-Fi, and with a small group of students from 5th to 10th grade.

## 12. Risks

| Risk | Response |
|---|---|
| Circuit engine freezes or misleads | Stage 0 test, ngspice comparison, "cannot solve" message |
| Arduino compiler project is weeks old | Pin and self-host a copy with checksums; similar projects exist as replacements |
| First compiler download for 60 students on slow Wi-Fi | Background download during the lesson; prepare beforehand; a copy served inside the room |
| The stand-in ESP chip behaves differently from a real one | Its limits are listed in section 15, the README and the Credits page; code that uses a missing feature gets a message instead of a wrong result |
| Growing scope | Stages; parts and lessons are added without changing the core |

## 13. Licensing

The Arduino compiler is GPL-3.0, so its source must be made available with the site. The owner is happy to publish Banao's source code. **[You]** The whole project will use GPL-3.0, which is the simplest way to comply. **[Call]** The code goes public no later than the site does, and every library, font or asset added must be compatible with GPL-3.0. This is not legal advice.

## 14. Left to the builder

File layout, state management, solver mathematics, exact visual details within the style above, test tools, and the wording of lessons, subject to the owner's review.

## 15. The ESP32 and ESP8266 boards

The owner asked for both boards in revision 5. **[You]** The owner uses the ESP32 DevKit. **[You]** The boards modelled are the 30-pin ESP32 DevKit V1 and the NodeMCU style ESP8266.

**How it works [Call].** ESP sketches are compiled by the same in-browser compiler against headers written by Banao, and run on a stand-in chip: the avr8js processor with 64 KB of memory and 128 KB for the program, and pins that behave like those of the ESP. `int` is made 32 bits wide before compiling. The program cannot be put on a real board, but the same sketch can.

**Why not a real ESP simulator for everybody**

- [esp32sim](https://github.com/mikroverk/esp32sim) (MIT) runs in the browser and has Wi-Fi and Bluetooth. Its support for the classic ESP32 is early, and it had no way to join a circuit. Banao added that in version 1.7.0, see below.
- It needs the program of the real compiler: a large download, against goal 1, and seconds of building after each change. So it only comes for who asks. A compile server is what this design avoids.
- For the ESP8266, [esp8266-emulator](https://github.com/digitake/esp8266-emulator) (MIT) came out late in 2026. Banao joined it to the circuit in version 1.5.3.

**The check with the real compiler [Call].** On the page Build it for real, a button asks the compiler that real ESP boards use, [arduino-wasm](https://github.com/hfg-protolab/arduino-wasm), if it accepts the code. It says how full the board gets, or which line is wrong. It runs in the browser and sends nothing to a board. Its limits: at most 10 MB for the first ESP32 check, nothing before the click, and 40 MB on the server. It needs 350 to 740 MB of memory while it works, and gives it back a minute later, or after 10 seconds on a computer with 4 GB or less. Since version 1.5.3 it builds the files of large libraries side by side: two at a time on a computer with 8 GB, up to four with more, and one at a time with less than 8 GB. Each one more can take about 300 MB for that time. When the memory runs out, it says so and never blames the code. Everything about its files is in `public/esp/README.md` and `tools/esp/README.md`.

**The simulated ESP32 [Call].** The owner wants an ESP32 that runs as well as the Uno. **[You]** On the page Build it for real, there is a switch **Run on a simulated ESP32**. It is on at first since version 1.8.0, except on computers with 4 GB of memory or less and where the browser saves data. The choice is kept on that computer. Run then takes the program of the real compiler, and esp32sim runs it. Its pins, PWM, serial, SPI, I2C, voltages and Wi-Fi are joined to the circuit and to the page. The stand-in chip stays for hidden checks, for `SD_MMC.h` and `SdFat.h`, and when the real program cannot be built. Since version 1.5.3, on a computer with 8 GB of memory or more, the real program is built while Banao's own compiler still looks for mistakes. Rules:

- The time before `setup()` does not count, so a program begins at once, as on the other boards.
- After each round of `loop()` the chip rests 25 microseconds, so a loop without a `delay` does not keep the computer busy.
- A program that only waits, with `millis()`, for a pin or for text at the serial port, rests between two looks: up to 10 microseconds for a pin or `micros()`, 20 for `millis()` and 100 at the serial port. A pin with a wire that changes, or a byte that comes in, ends the rest. A program that does more than 120 instructions between two looks works, and does not rest.
- The practice Wi-Fi takes any password. https goes over a plain connection inside Banao, without a check of certificates.
- When a warning of the real library or a crash report comes, the student sees it as on a real board.
- The changes to esp32sim and the way to build it are in `tools/esp32-chip`.

**Python on the ESP32 [built by Salsabeel, the owner has not confirmed it yet].** In version 1.6.0, since 27 December 2026. Above the code of an ESP32 there is a choice: C++ or Python. Rules:

- It is the official MicroPython, unchanged, on the simulated ESP32. The program is `main.py`, as on a real board. It needs 2 MB at the first Run and no compiler, so Run starts within about two seconds.
- Starting MicroPython and copying the files does not count as time.
- A change of language keeps the other program. Changing back brings it back.
- A mistake shows when the program gets to it, as in Python everywhere. The code box marks the line and says in plain words what is wrong; the real words of Python stay on the Serial monitor.
- After the program ends, the Serial monitor is the prompt of Python, as in Thonny.
- Six libraries that MicroPython does not have come along when the code asks for them, and are saved with the program: `ssd1306`, `i2c_lcd` with `lcd_api`, `hcsr04`, `tm1637`, `bme280`.
- **Build it for real** gives the steps with Thonny. **Line by line**, blocks and **Hide a fault** work with C++ only.
- The ESP8266 and the Arduino boards have C++ only. Lessons stay in C++.

**ESP32-S3 and ESP32-C3 [built by Salsabeel, the owner has not confirmed it yet].** In version 1.6.0, since 27 December 2026. The boards are the DevKits of Espressif: ESP32-S3-DevKitC-1 and ESP32-C3-DevKitM-1. Rules:

- They work as the ESP32 does: C++ or Python, the real compiler, and a simulated chip. Each has the pins, limits and start-up pins of its own chip.
- The light on the board is a colour light, as on the real ones, and needs `rgbLedWrite` or a light strip library.
- Not there yet: Bluetooth, sound, touch pins, ESP-NOW, and answering on I2C.
- Their files have a limit of their own on the server, 60 MB, beside the 40 MB for the older boards. A student only gets those of the board on the table: 10 MB for the S3 and 12 MB for the C3.
- The 3D models follow the old style. Iyad may want to change them.

**The simulated ESP8266 [Call].** Since version 1.5.3 the same switch and the same rules count for the ESP8266. Its chip is much smaller: 0.1 MB. The changes to it are in `tools/esp8266-chip`. In deep sleep it wakes only when D0 is connected to RST, as a real board does.

**Bluetooth, sound and touch [Call].** Since version 1.5.3, on the simulated ESP32 only:

- The phone is an instrument (Phone), not a part, because it hangs on no wire. It speaks the language of real apps (GATT) with the program, so a program without a BLE2902 does not send, as on a real phone. The tab only appears when the code uses Bluetooth.
- Speaker: the board hands over numbers with a rate, not volts. The part is heard only when it has power and its three wires are on the pins that the program chose. A wrong clock wire is named under Problems. The page plays the numbers after 0.12 seconds, so that a slow moment makes no gap.
- Touch pins have no part of their own. Fingers are buttons beside the circuit, and only show when the code uses touch pins.

**Live pages and the board's own Wi-Fi [Call].** Since version 1.5.3, on both simulated chips:

- `WebSocket` and `EventSource` in the page of the board go to the sketch, over the simulated network. At most 8 at a time.
- When the board makes a Wi-Fi of its own, one practice phone joins it. When the board is also on `Banao-WiFi`, visits go over that one.
- When Banao's own compiler lacks a library, its other messages may only be echoes. Then the compiler of the real board decides, unless there is a plain mistake such as a missing quote.
- What the compiler made of an added library stays in the browser. A change in the sketch does not build the library again, unless the change is a setting that the library reads.
- A page can send forms, JSON and other text to the board, at most 4,000 characters at a time. The board gets the kind (`Content-Type`) that the page gave it.

**Which parts come next [Call].** Version 1.5.3 brought 24 parts that students meet in kits, courses and other simulators. A new part must answer on its wires as the real chip does, so that the real library works with it unchanged on the ESP boards. That is how each of them was tested. Not there yet: a colour touch screen, a camera, a microphone, radio modules (LoRa, nRF24, GSM), a fingerprint reader, e-paper, and more than one board in a circuit.

**Added libraries [Call].** Since version 1.5.3 a student can add an Arduino library from its `.zip` file. Rules:

- The library is one more file of the project, packed, so it travels with the saved file. No list of libraries on a server, and nothing is fetched from other sites.
- Only code is kept: no examples, tests or pictures. At most 8 MB of code in one library, and 1.5 MB packed in one project.
- A library with the same header as one of Banao's takes its place.
- A mistake inside a library never counts as a mistake of the student. Banao names the library, and the other library that it needs.

**What must match a real board,** because a student would meet it there: pin names and what each pin can do, 3.3 V levels and damage from 5 V, pins that stop the start, the range of `analogRead`, ADC2 pins that cannot measure while Wi-Fi is on, the light on the ESP8266 that is on when its pin is LOW, and the commands of the current ESP32 core (`ledcAttach`, not the removed `ledcSetup`).

**Known differences of the stand-in chip.** Each is also in the README. The practice network, web pages and messages work the same way on both.

- One practice network, `Banao-WiFi`, which can be joined and gives an address.
- `HTTPClient` opens pages of the real internet through the browser, so the browser's rules count: http and https only, no cookies, and only sites that allow other pages to read them (CORS). It reads the first 12,000 bytes, at most one request a second. The live site changes http to https. Hidden checks have no internet, so GET gives -1.
- `WebServer` shows the sketch's own page in Instruments, on the tab "Web page". The address 192.168.1.50 works only inside Banao.
- `PubSubClient` sends and hears MQTT messages through a practice server inside the simulation. By choice, after a warning, they go through a free public server.
- No raw `WiFiClient` connections to other computers and no OTA. The stand-in chip also has no web sockets, ESPAsyncWebServer or access point.
- No built-in Bluetooth (the separate module works), touch pins, I2S sound, deep sleep or file storage. The simulated chips have them.
- FreeRTOS tasks take turns when one of them waits. They are never interrupted and never run at the same time.
- Slower than a real ESP, with less room for the program.
- `double` has 32 bits.
- `analogRead` is a straight line with one range; a real ESP32 is less exact near both ends.

**Web pages and safety [Call].** Banao still has no server of its own: the student's browser asks the site directly. The page that a sketch serves runs in a closed frame (a sandboxed iframe), so it cannot reach Banao or saved work. Its links, forms, `fetch` and `XMLHttpRequest` go to the sketch. The tab only appears when the code uses a web server.

**Lessons.** Lesson 17 introduces the ESP32 and lesson 18 its Wi-Fi.

**Out of scope for now [Call]:** the missing network features named above, the camera (it needs the ESP32-CAM board), an I2S microphone, other ESP32 kinds (S2, C6), lessons for the ESP8266, and ready-made ESP programs, so the first Run of an ESP sketch waits for the compiler.

## 16. Audit before building, 23 December 2026

Checked against the design rules in section 6, ease of use for students from grade 5 to 10, and the goals in section 2.

| Found | Decision **[Call]** |
|---|---|
| Nothing in the plan was clearly better than other simulators except the pointing | Added "What makes Banao different" in section 5 |
| The purple focus line looked like a fault to the owner | Focus is now a dark blue ring on all four sides with a cream gap |
| Eight steps can feel long to a 10-year-old | Every step is one short action; the step list shows progress; nobody gets stuck, because the help grows step by step (see "Learning by doing") |
| Lesson 1's separate warm-up is an extra thing to understand | It becomes lesson 1's Predict step: the circuit is already built and runs first time |
| Ticks last for one tab, but work is saved in the browser. On a shared PC the next student could meet the last student's work | A new tab always starts clean. Saved work is only under **My projects**, with a **Clear** button |
| Magnifying the canvas near the pointer adds clutter | Dropped. Holes attract the pointer instead, and the hole that will be used is always highlighted |
| Two different "Reset" buttons are easy to mix up | **Restart** restarts the board; **Reset code** brings the lesson's code back |
| "490 Hz PWM" is wrong for pins 5 and 6, which run at 980 Hz | Both are tested |
| The design needs real students, a normal laptop and classroom Wi-Fi to pass stage 0 | Building goes ahead; those three checks stay open and are listed as not done until somebody does them |
| ngspice comparison needs a separate download | Circuits are checked against known formulas first; the owner agreed to ngspice on 24 December 2026, and 46 circuits agree with it within 2 mV |
