// Static content: subjects, skills, badges and the starter problems used if the bank fails to load.
import type { BlockId, RawProblem, Settings, SkillDef, Subject } from "./types";

export const SUBJ: Record<BlockId, { name: string; short: string; c: string }> = {
  math:    {name:'Math Lab',      short:'Math',    c:'var(--math)'},
  science: {name:'Science Lab',   short:'Science', c:'var(--sci)'},
  english: {name:'Word Workshop', short:'English', c:'var(--eng)'},
  review:  {name:'Fix-it & Boss', short:'Review',  c:'var(--rev)'}
};
export const BLOCK_ORDER: BlockId[] = ['math','science','english','review'];
export const SKILLS: SkillDef[] = [
  {id:'m-number',  s:'math', name:'Number Sense', d:'place value to millions, decimals to thousandths, estimation, mental math strategies, comparing quantities'},
  {id:'m-fraction',s:'math', name:'Fractions, Decimals & Percents', d:'equivalence, operations with fractions, converting forms, percent of a number, percent change'},
  {id:'m-ratio',   s:'math', name:'Ratios & Rates', d:'equivalent ratios, unit rates, scaling recipes and maps, speed-distance-time, proportional reasoning'},
  {id:'m-integer', s:'math', name:'Integers & Operations', d:'negative numbers, order of operations, exponents, temperature and elevation contexts'},
  {id:'m-algebra', s:'math', name:'Patterns & Algebra', d:'growing patterns, writing and solving equations, variables, inequalities, generalizing a rule'},
  {id:'m-geometry',s:'math', name:'Geometry & Measurement', d:'area of triangles, parallelograms, trapezoids and composite shapes, angles, volume and surface area, coordinates, transformations'},
  {id:'m-data',    s:'math', name:'Data & Probability', d:'mean, median, mode, range, reading graphs critically, theoretical vs experimental probability, sample spaces'},
  {id:'m-finance', s:'math', name:'Money & Financial Literacy', d:'budgets, unit prices, discounts and sales tax (Ontario HST 13%), simple interest, best-buy decisions'},
  {id:'m-numtheory',s:'math',name:'Number Theory', d:'primes, factors, multiples, divisibility rules, GCD and LCM, remainders, digit puzzles', stretch:true},
  {id:'m-counting',s:'math', name:'Counting & Combinatorics', d:'systematic lists, multiplication principle, arrangements, paths on grids, handshakes, overlapping sets', stretch:true},
  {id:'m-logic',   s:'math', name:'Logic & Strategy', d:'logic grids, truth-tellers and liars, weighing puzzles, invariants and parity, winning strategies for games', stretch:true},

  {id:'s-inquiry', s:'science', name:'Scientific Inquiry', d:'testable questions, hypotheses, independent, dependent and controlled variables, fair tests, sources of error'},
  {id:'s-bio',     s:'science', name:'Biodiversity & Ecosystems', d:'classification, adaptations, food webs, invasive species in Ontario, human impact, interdependence'},
  {id:'s-flight',  s:'science', name:'Flight & Forces', d:'lift, weight, thrust and drag, how wings work, gliders, animals that fly, balanced and unbalanced forces'},
  {id:'s-elec',    s:'science', name:'Electricity & Circuits', d:'static vs current electricity, series and parallel circuits, conductors and insulators, energy conversion and conservation'},
  {id:'s-space',   s:'science', name:'Space & Earth Systems', d:'seasons, moon phases, eclipses, solar system scale, gravity, tides, space exploration including Canadian contributions'},
  {id:'s-matter',  s:'science', name:'Matter & Chemistry', d:'particle theory, states of matter, mixtures and solutions, physical vs chemical change, density', stretch:true},
  {id:'s-energy',  s:'science', name:'Energy & Motion', d:'kinetic and potential energy, energy transfer, heat, simple machines, speed and acceleration basics', stretch:true},
  {id:'s-data',    s:'science', name:'Data & Estimation', d:'interpreting experimental data and graphs, Fermi estimation, scale and orders of magnitude', stretch:true},

  {id:'e-infer',   s:'english', name:'Inference & Evidence', d:'read an original passage, make an inference and support it with quoted evidence'},
  {id:'e-main',    s:'english', name:'Main Idea & Summary', d:'identify the central idea, summarize in your own words, separate key details from minor ones'},
  {id:'e-craft',   s:'english', name:"Author's Craft", d:'figurative language, tone and mood, point of view, effect of word choice, text structure'},
  {id:'e-vocab',   s:'english', name:'Vocabulary & Word Roots', d:'meaning from context, Greek and Latin roots, prefixes and suffixes, shades of meaning'},
  {id:'e-grammar', s:'english', name:'Grammar & Editing', d:'fragments, run-ons, commas, subject-verb agreement, pronoun clarity, combining sentences'},
  {id:'e-argue',   s:'english', name:'Argument Writing', d:'clear claim, reasons, evidence, a counterargument and rebuttal in one well-organized paragraph'},
  {id:'e-create',  s:'english', name:'Creative Writing', d:'vivid description, dialogue, show-don\'t-tell, strong openings and endings', stretch:true}
];
export const SK: Record<string, SkillDef | undefined> = Object.fromEntries(SKILLS.map(s=>[s.id,s]));
export const LEVEL_NAME = ['','Core','Strong','Stretch','Contest','Olympiad'];
export const RANKS = ['Apprentice','Tinkerer','Investigator','Strategist','Inventor','Mastermind','Polymath','Grandmaster'];
export const BADGES: Record<string, { n: string; d: string }> = {
  first:   {n:'First Solve',    d:'Solve your first problem'},
  streak3: {n:'3-Day Streak',   d:'Practise 3 days in a row'},
  streak7: {n:'7-Day Streak',   d:'Practise 7 days in a row'},
  boss:    {n:'Boss Slayer',    d:'Beat a daily Boss Puzzle'},
  nohint:  {n:'No-Hint Hero',   d:'10 Level-3+ solves without hints'},
  fixer:   {n:'Comeback',       d:'Fully fix 5 notebook mistakes'},
  writer:  {n:'Wordsmith',      d:'Score 80+ on 5 writing pieces'},
  mission: {n:'Mission Complete',d:'Finish a full daily mission'},
  olympiad:{n:'Olympiad Zone',  d:'Reach Level 5 in any skill'}
};
export const INTERESTS = ['Minecraft','Soccer','Hockey','Basketball','Space','Animals','Dinosaurs','Robots & coding','Video games','Cooking','Music','Drawing','Cars','Mythology','Ocean','Superheroes'];
export const DEFAULT_SETTINGS: Settings = {blocks:{math:35,science:30,english:30,review:25}, breakMin:5};

/* starter problems: used only if the weekly bank cannot be loaded */
export const SEED: Partial<Record<Subject, RawProblem[]>> = {
  math:[
    {skill:'m-numtheory',diff:4,title:'The Locker Hallway',answerType:'number',answerLabel:'Number of open lockers',finalAnswer:'10',
     prompt:'A school hallway has **100 closed lockers**, numbered 1 to 100. Student 1 walks by and opens every locker. Student 2 toggles every 2nd locker (closes it if open, opens it if closed). Student 3 toggles every 3rd locker, and so on, until student 100 toggles only locker 100.\n\nHow many lockers are **open** at the end? Explain *why* those lockers end up open.',
     hints:['Try it with just 10 lockers and 10 students. Which lockers end up open?','A locker is toggled once for every student whose number divides the locker number. How many times is locker 12 toggled? Locker 9?','Most numbers have factors that come in pairs. Which numbers have a factor with no partner?'],
     solution:'Locker n is toggled once for each factor of n. It ends open if it is toggled an odd number of times. Factors come in pairs (like 2 × 6 = 12), except when a number is a perfect square (3 × 3 = 9), where one factor pairs with itself. So only perfect squares have an odd number of factors: 1, 4, 9, 16, 25, 36, 49, 64, 81, 100. That is **10 lockers**.',
     rubric:'- Final answer 10\n- Connects toggles to factors\n- Explains why perfect squares have an odd number of factors'},
    {skill:'m-ratio',diff:2,title:'Trail Mix Trouble',answerType:'number',answerLabel:'Cups of trail mix',finalAnswer:'10',
     prompt:'A trail mix recipe uses **3 cups of oats for every 2 cups of raisins**. Amir has 7 cups of oats and 4 cups of raisins. He wants to make as much trail mix as possible while keeping the recipe ratio exactly the same.\n\nHow many cups of trail mix (oats + raisins) can he make? Which ingredient runs out first, and how much of the other is left over?',
     hints:['Imagine using all the raisins. How many cups of oats would that need?','Now imagine using all the oats. How many raisins would that need? Does Amir have that many?','The ingredient that limits you is the one you run out of first.'],
     solution:'Using all 4 cups of raisins needs 4 × 3/2 = 6 cups of oats, which Amir has. Using all 7 cups of oats would need 7 × 2/3 ≈ 4.67 cups of raisins, which he does not have. So raisins run out first. He uses 6 oats + 4 raisins = **10 cups**, with 1 cup of oats left over.',
     rubric:'- Final answer 10 cups\n- Identifies raisins as the limiting ingredient\n- States 1 cup of oats left over'},
    {skill:'m-geometry',diff:3,title:'The Garden Cross',answerType:'number',answerLabel:'Area of the path (m²)',finalAnswer:'64',
     prompt:'A rectangular garden is **20 m long and 14 m wide**. Two straight paths, each **2 m wide**, cross the garden: one runs the full length and one runs the full width, crossing in the middle like a plus sign.\n\nWhat is the total area covered by the paths? Then explain a mistake a student might make on this problem.',
     hints:['Find the area of each path separately.','Look at where the two paths cross. Did you count that square once or twice?','Total = path 1 + path 2 − the overlap.'],
     solution:'Long path: 20 × 2 = 40 m². Short path: 14 × 2 = 28 m². They overlap in a 2 × 2 = 4 m² square that was counted twice. Total = 40 + 28 − 4 = **64 m²**. A common mistake is answering 68 m² by forgetting the overlap.',
     rubric:'- Final answer 64 m²\n- Subtracts the overlap\n- Names the double-counting mistake'}
  ],
  science:[
    {skill:'s-inquiry',diff:2,title:'Paper Plane Showdown',answerType:'explain',finalAnswer:'',
     prompt:'Maya thinks paper planes with **longer wings** fly farther. She builds a long-wing plane from printer paper and a short-wing plane from cardboard, throws the long-wing one indoors and the short-wing one outside on a windy day. The long-wing plane goes farther, so she says she is right.\n\n1. What is wrong with Maya\'s test? Name at least three problems.\n2. Describe a fair test she could do instead. Name the independent variable, the dependent variable, and at least three controlled variables.',
     hints:['Compare everything that was different between the two throws, not just the wings.','A fair test changes only ONE thing on purpose. What should that be?','How many times should she throw each plane, and why?'],
     solution:'Problems: different materials (paper vs cardboard), different places (indoors vs outside), wind outside, only one throw each, possibly different throwing force. Fair test: independent variable = wing length; dependent variable = distance flown; controlled = same paper type and size, same body design, same launch place (indoors), same launcher or launch device, same launch angle. Repeat each design at least 5 times and compare averages.',
     rubric:'- Identifies at least 3 uncontrolled differences\n- Correct independent and dependent variables\n- At least 3 controlled variables and repeated trials'},
    {skill:'s-elec',diff:3,title:'The Two-Bulb Mystery',answerType:'explain',finalAnswer:'',
     prompt:'Leo builds two circuits with identical batteries and identical bulbs.\n\n- **Circuit A:** two bulbs in **series** (one path).\n- **Circuit B:** two bulbs in **parallel** (two separate paths).\n\n1. In which circuit are the bulbs brighter? Explain why.\n2. Leo unscrews one bulb in each circuit. What happens to the other bulb in A? In B? Explain.\n3. Which type of circuit is used in your home, and why?',
     hints:['In series, the current has to pass through both bulbs one after another. What does that do to how much current flows?','In parallel, each bulb gets its own path straight back to the battery.','Think about a string of old holiday lights where one bad bulb made them all go out.'],
     solution:'1. Parallel bulbs (B) are brighter: each bulb gets the full battery voltage on its own path, while in series the two bulbs share the voltage and the total resistance is higher, so less current flows. 2. In A, removing a bulb breaks the only path, so the other bulb goes out. In B, the other bulb stays lit because its path is still complete. 3. Homes use parallel circuits so each device gets full voltage and can be switched on and off independently.',
     rubric:'- Parallel is brighter with a reason about shared voltage or current\n- Correct prediction for both circuits when a bulb is removed\n- Homes use parallel, with a reason'},
    {skill:'s-space',diff:3,title:'Summer Far From the Sun',answerType:'explain',finalAnswer:'',
     prompt:'Earth\'s orbit is not a perfect circle. Earth is actually **farthest from the Sun in early July** and closest in early January.\n\nYour friend says: "That can\'t be true, because July is summer in Ontario, and summer happens when we are closer to the Sun."\n\nExplain what really causes seasons, and use it to explain why Australia has summer in January.',
     hints:['If distance caused seasons, would the whole Earth have summer at the same time?','Earth\'s axis is tilted about 23.5°. What does that tilt change about sunlight in July for the Northern Hemisphere?','Think about two things: how high the Sun gets in the sky, and how many hours of daylight there are.'],
     solution:'Seasons are caused by the 23.5° tilt of Earth\'s axis, not distance. In July the Northern Hemisphere is tilted toward the Sun: sunlight hits more directly (concentrated on a smaller area) and days are longer, so Ontario gets more energy and has summer. At the same time the Southern Hemisphere is tilted away, so Australia has winter. In January it reverses, and Australia has summer. The distance change is small (about 3%) and has a much smaller effect.',
     rubric:'- Names axial tilt as the cause\n- Explains direct sunlight and day length\n- Explains opposite seasons in the hemispheres'}
  ],
  english:[
    {skill:'e-infer',diff:2,title:'The Last Bus',answerType:'explain',finalAnswer:'',
     prompt:'Read the passage.\n\n> Nadia checked her watch for the fourth time. The bus shelter smelled of wet cardboard, and the streetlight above it flickered like it couldn\'t decide whether to stay awake. She pulled her sleeves over her fingers. Across the road, the bakery owner flipped his sign to CLOSED and glanced at her, frowning. Nadia straightened her back and pretended to read the timetable she already knew by heart. When headlights finally swung around the corner, she let out a breath she hadn\'t noticed she was holding — but the bus didn\'t slow down.\n\n**Question:** How is Nadia feeling, and how do you know? Make an inference and support it with **at least two quotations** from the passage. Then predict what she might do next and explain why.',
     hints:['Look for actions, not just words. What do her actions tell you?','Why would someone pretend to read a timetable they already know?','What does "a breath she hadn\'t noticed she was holding" suggest about how she felt while waiting?'],
     solution:'Nadia is anxious and worried, but trying to look calm. Evidence: she "checked her watch for the fourth time" (impatient, worried); she "pretended to read the timetable she already knew by heart" (hiding her nervousness from the bakery owner); "let out a breath she hadn\'t noticed she was holding" (she was tense). The bus not slowing suggests she has missed the last bus. A good prediction: she will call a parent or ask the bakery owner for help, because she is alone, it is late and the shop is closing.',
     rubric:'- Clear inference about feelings (anxious, nervous, worried)\n- Two relevant quotations, explained\n- Reasonable prediction linked to the text'},
    {skill:'e-grammar',diff:2,title:'Editor on Duty',answerType:'explain',finalAnswer:'',
     prompt:'Each sentence below has **one** error. Rewrite each sentence correctly and name the type of error.\n\n1. The team of scientists were amazed by the results.\n2. Because the storm knocked out the power.\n3. My cousin loves hockey he practises every morning before school.\n4. When Sam gave Jordan the book, he smiled.\n5. Its important to check your work, especially on tests.',
     hints:['Sentence 1: what is the real subject: "team" or "scientists"?','Sentence 2: does it express a complete thought?','Sentence 4: who smiled? Could a reader be confused?'],
     solution:'1. "The team of scientists **was** amazed" (subject-verb agreement; "team" is singular). 2. "Because the storm knocked out the power, **we used candles.**" (sentence fragment). 3. "My cousin loves hockey**;** he practises…" or "…hockey, **and** he…" (run-on). 4. "When Sam gave Jordan the book, **Jordan** smiled." (unclear pronoun). 5. "**It\'s** important…" (its vs it\'s).',
     rubric:'- All five corrected\n- Error types named correctly\n- Corrections keep the original meaning'},
    {skill:'e-argue',diff:2,title:'The Four-Day Week',answerType:'writing',finalAnswer:'',
     prompt:'Some schools have switched to a **four-day school week** with longer school days.\n\nWrite **one strong paragraph** (7 to 10 sentences) arguing for OR against this idea. Include:\n- a clear claim\n- two reasons with specific examples\n- one counterargument and your response to it\n- a concluding sentence',
     hints:['Start with your claim in one clear sentence.','For each reason, ask yourself: "For example…?" and add a specific detail.','Begin the counterargument with "Some people argue that…" then answer it with "However…".'],
     solution:'A strong paragraph has a one-sentence claim, two distinct reasons each backed by a concrete example, a fairly stated counterargument with a rebuttal, transition words, and a concluding sentence that restates the claim in new words.',
     rubric:'- Clear claim\n- Two reasons with specific examples\n- Counterargument and rebuttal\n- Organization, transitions, and correct conventions'}
  ]
};

export const BREAK_TIPS = ['Stand up, stretch your arms to the ceiling, and roll your shoulders 10 times.','Look at something at least 6 metres away for 20 seconds. Your eyes will thank you.','Get a glass of water. A thirsty brain thinks slower.','Do 15 jumping jacks to wake up your brain.','Close your eyes and take 5 slow breaths: in for 4, out for 6.','Walk around the house once and come back.'];
