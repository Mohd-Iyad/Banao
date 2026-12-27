// What changed in each version, newest first. Add a line here whenever the number in package.json goes up.
import { useLayoutEffect, useRef } from 'preact/hooks'
import { version } from '../../package.json'

interface Version { n: string; date: string; news: string[] }
export const VERSIONS: Version[] = [
  { n: '1.6.0', date: '27 December 2026', news: [
    'Two boards in one circuit: put a second board on the Workbench. Each has its own code, its own Serial monitor and its own line beside Run',
    'The two boards can talk to each other: over wires with pins, Serial, I2C and SPI, and without wires between two ESP boards with ESP-NOW, web pages and MQTT',
    'Python: the ESP32 now runs MicroPython too. Choose C++ or Python above the code. Mistakes are explained in plain words at their line. It starts without the compiler',
    'Two new boards, ESP32-S3 and ESP32-C3, in C++ and Python, each with a colour light on the board. They do not have Bluetooth, sound, touch pins, ESP-NOW and answering on I2C yet',
    'Teachers: a task of your own can check itself. Give Banao the finished circuit, and it tells each student if their circuit does the same, and what is still different. For now it works with one board and with C++',
    'Seven new examples: Two boards talk, Light without a wire, three in Python, and one for each new board',
    'A program on the simulated ESP32 that waits, for text or for a button, needs much less of your computer',
    'ESP32 and ESP8266: SPI follows the mode and the bit order of your program, and a light stick shows its first colour right',
  ] },
  { n: '1.5.3', date: '25 December 2026', news: [
    'ESP32 and ESP8266: Run now uses a simulated chip, with the same program that a real board gets and with the real libraries. The first time, it downloads 6 to 11 MB. You can switch it off in Extras, Build it for real. On computers with 4 GB of memory or less it stays off until you switch it on',
    'Extras, Build it for real, can check your ESP code with the compiler of the real board before you use the Arduino IDE',
    '24 new parts. Sensors: one-wire thermometer (DS18B20), weather (BME280), light meter, current meter, heat, magnet, heartbeat, water, shaking, a force pad, GPS and a scale',
    'For more pins and more power: a big stepper motor with its driver (A4988), the motor chip L293D, a board for 16 servos, 8 more inputs (74HC165) and exact measuring (ADS1115)',
    'Also a speaker with its amplifier, a slider, 8 small switches, a ring of 16 lights, a screen with 4 lines, and the screen of an old Nokia phone. Five new examples show how to use the new parts',
    'You can add your own Arduino libraries: Extras, Add a library, and choose the .zip file. It works on every board, and the library stays in your project',
    'ESP32: Bluetooth works, with a phone inside Banao in Instruments, on the tab Phone. Real sound over I2S, touch pins, deep sleep and light sleep, and files that stay through a restart work too',
    'ESP32 and ESP8266: the web page of your board can stay in touch with it, with WebSocket and EventSource, and can send JSON. A board that makes a Wi-Fi of its own can be visited',
    'Large libraries such as ESPAsyncWebServer can be used. The first time takes up to a minute, and later runs are much faster',
    'Circuits run more smoothly on slow computers, and the number beside a slider is now exact',
  ] },
  { n: '1.5.2', date: '25 December 2026', news: [
    'Digital lab, free for everybody: a new switch in the part list of the Workbench. It adds a word generator, HIGH and LOW switches, a clock, a NOR gate chip, flip-flops, counters, a number display driver and an adder',
    'Turning the Digital lab off asks first when your circuit has digital parts, and lets you save a copy',
    'New parts for everybody: 8 more pins over two wires (PCF8574), a bar of 10 LEDs and a breadboard with 63 columns',
    'The meter has a new "Logic" button. It says HIGH, LOW, Changing, In between or Not connected',
    'Very big circuits run more smoothly. With more than 150 wires the moving current is off, and Banao asks before it turns it on',
    'Banao warns when a 3.3 V board pin drives a 74HC chip that runs on 5 V',
    'A power supply that is switched off now looks switched off before you press Run',
    'Long rows of logic gates now always give the right answer, and Banao tells you when a circuit can never come to rest',
    'The two places have one name everywhere: Lessons and Workbench',
    'When you go back to the home page, "Carry on" returns you to your lesson or circuit. It works only in the same tab, so nobody else sees your work',
    'An "Examples" button is always in sight on the Workbench. In narrow windows Share and Export are inside File',
    'All pages have the same header, title size, spacing and footer',
    'The part list has buttons that jump to each group, and shows the parts you used lately',
    'The home page fits a very narrow window: nothing is cut off at the side, and the parts stay above the end of the page',
  ] },
  { n: '1.5.1', date: '24 December 2026', news: [
    'Put it on a real board is gone from Extras. To put your code on a real board, use the Arduino IDE: Extras, Build it for real, shows every step',
  ] },
  { n: '1.5.0', date: '24 December 2026', news: [
    'Teachers can put their own circuits into a class: from My projects or from a file, with a task of their own',
    'The teacher chooses whether students get the circuit complete, or make every wire themselves with Banao showing where it goes',
    'After the last lesson of a class without certificates, the button no longer speaks of a certificate',
  ] },
  { n: '1.4.0', date: '24 December 2026', news: [
    'Put your code on a real Arduino Uno or Nano, straight from the browser: plug in the USB cable, open Extras and click Put it on a real board. It works in Chrome and Edge on a computer',
  ] },
  { n: '1.3.0', date: '24 December 2026', news: [
    'A different certificate for each student: download the names for Excel, make the certificates, and bring them back as one ZIP file or as single pictures',
    'The teacher chooses whether a class gives certificates',
    'When a class has ended, its lessons stay open',
    'The top bar has page buttons and a Menu: About us, Contact us, Common questions, What\'s new, and Credits and licences',
    'The wire on the loading screen wriggles while it waits',
    'The page for phones shows every wire going to its part, and one more wire that fills as you scroll',
    'The box for asking the teacher for help stands clear of the footer',
  ] },
  { n: '1.2.3', date: '24 December 2026', news: [
    'Finished lessons show their tick again',
    'Show all lessons no longer touches the lesson below it',
  ] },
  { n: '1.2.2', date: '24 December 2026', news: [
    'The page of a certificate is laid out like every other page: the same bar, Back button, title, panel and footer',
    'The page name in the top bar stands level with the logo',
  ] },
  { n: '1.2.1', date: '24 December 2026', news: [
    'The page of a certificate has the bold look too, and leads on to your next circuit',
    'A printed certificate fills the paper evenly. Before, there was a thin white strip on the left',
    'New credit line in the footer',
  ] },
  { n: '1.2.0', date: '24 December 2026', news: [
    'A new page for phones: press the yellow button, wake up three parts, and send the link to your computer',
    'Coming back from a lesson shows the card of that lesson, not the top of the list. The first visit starts at the top',
    'The workbench has a Back button too',
    'Planning keeps its place: the browser\'s Back button closes a sheet or a class first, and a reload keeps the class open',
    'A ready-made set no longer wipes out your own choice of lessons: one click puts it back',
  ] },
  { n: '1.1.0', date: '24 December 2026', news: [
    'Back goes to the page you came from, at the same height, and says which page that is',
    'Windows, fields, instruments and the hand controls of sensors follow the new look',
    'The small bar beside a part you clicked is easier to read and to hit',
  ] },
  { n: '1.0.0', date: '24 December 2026', news: [
    'A bolder look on every page: buttons that look and feel like push buttons, a board-blue top bar, and a colour for every lesson',
    'Yellow starts things: Let\'s build, Open lesson and Run',
  ] },
  { n: '0.9.2', date: '24 December 2026', news: [
    'A new version of Banao now arrives by itself. Before, a browser with two Banao tabs could stay on an old version for good',
  ] },
  { n: '0.9.1', date: '24 December 2026', news: [
    'A circuit keeps its speed however long it runs. Before, a blink became too fast after about two minutes',
    'Every step of a lesson is done by hand: nothing can be skipped or filled in, and the help explains instead',
    'In a workshop only the lessons of the organiser count, and after the last one comes the page with the certificate',
    'Lessons say what each wire is for and which part it goes to, not only the number of a hole',
    'Pick a second board, and Banao asks which one you want to use',
    'Planning a workshop is part of Banao Pro. An organiser code opens it early',
    'The page of a workshop stands in the middle, with the footer at the bottom',
    'Join a class with a code of 6 letters and numbers, and leave it whenever you want',
    'Back is always on the left, the footer is on every page, and the name of a project can be cleared with one click',
  ] },
  { n: '0.9.0', date: '24 December 2026', news: [
    'The parts on the home page work: press the yellow button',
    'Certificates come from an organiser: at once when a student finishes, with the organiser\'s own picture if there is one, and a ready message for email or WhatsApp',
    'A finished lesson lights a lamp and shows how far you are',
    'Dragging the line between two panels is smooth, the examples open faster, and running the code again takes half the time',
    'The marked line is always the one that runs, also during a long delay',
    'The Serial monitor shows every number your code prints on a line, not only the last one',
    'The circuit keeps its place in low windows, and "Show my circuit" brings it back when it is out of sight',
    'A double click on a wire no longer deletes it, and a double click on Run no longer stops it',
  ] },
  { n: '0.8.1', date: '24 December 2026', news: [
    'Drag the line between two panels to make them bigger or smaller. Click it twice for the usual size',
    'The organiser page shows what Banao Pro will be',
    'Live classes: an organiser sees where each student is and who needs help',
    'In 3D, wires go over parts and other wires, or round them, and never through them',
    'The blue outline is thinner and stays inside the thing it points at',
  ] },
  { n: '0.8.0', date: '24 December 2026', news: [
    'Blocks: snap blocks together and see the real code they make. Click "Blocks" above the code on the workbench',
    'Share: one link opens your circuit and its code on another computer',
    'Plan a workshop: choose lessons, send one link to your group, print a plan and the answers. It opens with an organiser code',
    'A certificate to print when all lessons have a tick',
    'New chips: the 555 timer and five logic gate chips (AND, OR, NOT, NAND, XOR)',
    'New power parts: Zener diode, 7805 and LM317 voltage regulators',
    'Four new examples, such as "Blink without code"',
  ] },
  { n: '0.7.0', date: '24 December 2026', news: [
    'ESP32 and ESP8266 boards send and receive messages with MQTT (PubSubClient): see them in Instruments, on the tab "Messages"',
    'Messages stay on your computer, or go through a free public server if you choose that',
    'If a site does not let your code read a page, you can paste the text of the page yourself',
    'Banao tells you when the memory of the board is almost full, or has run out',
    'New example: "Messages with MQTT"',
    'In lessons, the code stays marked while you type',
  ] },
  { n: '0.6.0', date: '24 December 2026', news: [
    'ESP32 and ESP8266 code can open web pages from the real internet',
    'ESP32 and ESP8266 code can make its own web page: see it in Instruments, on the tab "Web page"',
    'Two new examples: "Web page switch" and "Weather from the internet"',
    'Files on the SD card stay after Stop, until you open another circuit or close the page',
    'The 32K pin of the clock ticks when a wire is on it',
    'Up to 36 servos work on the Mega-compatible board',
    'Lessons show a wire that is in the wrong hole, and can put back what was removed from the circuit',
    'Undo and Redo in lessons, and hints that always come into sight',
    'Line numbers copied with code are left out when you paste it',
    'Messages no longer cover the Run button',
  ] },
  { n: '0.5.0', date: '23 December 2026', news: [
    'Seven new lessons, 19 to 25: Serial, shift registers, interrupts, timers, memory, and two projects where you find the fault like a detective',
    'Two new boards: Nano-compatible and Mega-compatible',
    'Nine new parts: turning knob with clicks, DHT22, touch, sound, flame and rain sensors, shift register, SD card and signal generator',
    'A logic analyser that reads Serial, I2C and SPI',
    'The clock alarms, and the extra pins of the clock, card reader and tilt sensor',
    'Examples start at once, without waiting for the compiler',
    'Lesson 12 now shows the oscilloscope it needs',
    'Credits name who made every picture, model and font',
  ] },
  { n: '0.4.3', date: '23 December 2026', news: [
    'Every lesson and challenge shows what you can type, what each piece of code does, and where it goes',
    'After the third hint, "Type it for me" fills in the answer of a challenge',
    'Browse examples from the empty table',
    'Write a goal for others: it shows above the circuit and is saved in the file',
  ] },
  { n: '0.4.2', date: '23 December 2026', news: [
    'Hide a fault no longer gives the answer away: warnings stay hidden until the fault is found or the answer is shown',
  ] },
  { n: '0.4.1', date: '23 December 2026', news: [
    'Run now lists all the mistakes it can find in the code, not only the first five',
    'Repairing one mistake leaves the messages of the others in place',
  ] },
  { n: '0.4.0', date: '23 December 2026', news: [
    'Five new parts: joystick, 4-digit number display, clock, card reader and tilt sensor',
    'Six more examples, such as a digital clock and a door that opens with a card',
    'Libraries for the new parts, and FastLED for colour lights and AccelStepper for the stepper motor',
  ] },
  { n: '0.3.0', date: '23 December 2026', news: [
    'Seven new parts: keypad, remote control, 16-pin screen, colour lights, dot display, stepper motor and Bluetooth',
    'An example circuit for each new part',
    'More libraries, for the new parts, a second serial line and JSON',
    'Circuits with many motors run faster',
    'No more false pin warnings when USB power runs short',
  ] },
  { n: '0.2.2', date: '23 December 2026', news: [
    'Labels no longer cover the buttons of a chosen part, or each other',
    'While the code runs, the name of what you point at shows at the top left, so it does not cover the circuit',
  ] },
  { n: '0.2.1', date: '23 December 2026', news: [
    'The U8g2 and U8x8 libraries for the OLED screen',
    'The Bounce2 and ezButton libraries for the push button',
    'Pressing Enter very quickly in the Export window saves the file',
  ] },
  { n: '0.2.0', date: '23 December 2026', news: [
    'A home page, with Workshop and Advanced as two separate pages',
    'A panel beside the circuit for every sensor, knob and button while the code runs, in the wiring view and the 3D view',
    'An object to move in front of the infrared, motion and distance sensors',
    'Export asks for a name and a file type: Banao, PDF, Word or Arduino code',
    'The guide shows the outline of a part, not a circle around it',
    'Code can run at 1.5x and 2x speed',
    'Every challenge explains its code first, and then changes it in small steps',
    'Better on slim windows',
  ] },
  { n: '0.1.0', date: '23 December 2026', news: [
    'Wiring view and 3D view, real code, Serial monitor and instruments',
    '18 lessons and 5 challenges',
    'Uno-compatible, ESP32 and ESP8266 boards',
    '22 example circuits',
  ] },
]

export default function Versions({ close }: { close: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { const d = box.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={box} class="versions" aria-label="Versions of Banao" onClose={close} onClick={e => { if (e.target === box.current) box.current!.close() }}><div>
    <div class="top"><h2>Versions of Banao</h2><button type="button" class="btn small" onClick={() => box.current!.close()}>Close</button></div>
    {VERSIONS.map(v => <section key={v.n}><h3>Version {v.n}{v.n === version && <em>You are using this one</em>}</h3><p>{v.date}</p><ul>{v.news.map(t => <li key={t}>{t}</li>)}</ul></section>)}
  </div></dialog>
}
