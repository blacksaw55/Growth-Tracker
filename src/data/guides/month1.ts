/** Month 1 study guides and weekly interview drills (static seed content). */
import type { InterviewDrill, TopicGuide } from '@/types/learning'

const MDN = 'MDN'
const TS = 'TypeScript Handbook'

export const MONTH_1_GUIDES: Record<string, TopicGuide> = {
  // ---------- Week 1: execution model, scope, closures ----------
  'm1-w1-execution-context': {
    objectives: [
      'Explain how the engine creates the global and function execution contexts.',
      'Trace the call stack for nested and recursive calls by hand.',
    ],
    concepts: ['Global execution context', 'Function execution context', 'Creation vs. execution phase', 'Call stack', 'this binding', 'Stack overflow'],
    resources: [
      { title: 'JavaScript execution model', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model', source: MDN },
      { title: 'Call stack (glossary)', url: 'https://developer.mozilla.org/en-US/docs/Glossary/Call_stack', source: MDN },
    ],
    exercises: [
      'Write three nested functions that log on entry and exit, then draw the call stack at each log line before running it.',
      'Write a recursive factorial without a base case, catch the RangeError and log the stack depth reached.',
      'Predict and verify the value of this inside a plain function, a method and an arrow function defined in that method.',
    ],
    interviewQuestions: [
      'What is an execution context and what are its phases?',
      'What happens on the call stack when a function calls itself recursively?',
      'How is this decided for a regular function versus an arrow function?',
    ],
    outcome: 'You can explain step by step what the engine does before and while a script runs.',
    completionCriteria: [
      'You can draw the call stack for a 3-level nested call without notes.',
      'You can explain the creation and execution phases in under 2 minutes.',
    ],
  },
  'm1-w1-hoisting': {
    objectives: ['Explain how var, let, const, functions and classes are hoisted.', 'Identify temporal dead zone errors before running code.'],
    concepts: ['Hoisting', 'Temporal dead zone', 'Function declarations vs. expressions', 'Class hoisting'],
    resources: [
      { title: 'Hoisting (glossary)', url: 'https://developer.mozilla.org/en-US/docs/Glossary/Hoisting', source: MDN },
      { title: 'let and the temporal dead zone', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/let', source: MDN },
    ],
    exercises: [
      'Write 6 short snippets (var, let, const, function declaration, function expression, class) used before declaration and predict each output or error.',
      'Refactor a var-based loop that captures the wrong index in setTimeout so it logs 0, 1, 2.',
    ],
    interviewQuestions: [
      'What is hoisting, and are let and const hoisted?',
      'What is the temporal dead zone?',
      'Why can you call a function declaration before it appears but not a function expression?',
    ],
    outcome: 'You can predict the result of any declare-before-use snippet.',
    completionCriteria: ['You get all 6 hoisting snippets right without running them.', 'You can define the TDZ in one sentence.'],
  },
  'm1-w1-scope': {
    objectives: ['Explain global, function and block scope.', 'Trace how the scope chain resolves a variable name.'],
    concepts: ['Lexical scope', 'Block scope', 'Scope chain', 'Shadowing', 'Lexical environment'],
    resources: [
      { title: 'Scope (glossary)', url: 'https://developer.mozilla.org/en-US/docs/Glossary/Scope', source: MDN },
      { title: 'Functions guide: scope and closures', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Functions', source: MDN },
    ],
    exercises: [
      'Write a snippet with a variable shadowed at three levels (global, function, block) and log it from each level.',
      'Draw the lexical environments for a function defined inside another function and verify by logging.',
      'Find and fix a bug where a block-scoped variable is read outside its block.',
    ],
    interviewQuestions: [
      'What is the difference between lexical and dynamic scope? Which does JavaScript use?',
      'How does the scope chain work?',
      'What is variable shadowing and when does it cause bugs?',
    ],
    outcome: 'You can say exactly which binding any identifier refers to in nested code.',
    completionCriteria: ['You can draw a scope chain diagram for nested functions without notes.', 'You can explain block vs. function scope with an example.'],
  },
  'm1-w1-closures': {
    objectives: ['Explain what a closure is and why it keeps variables alive.', 'Build practical utilities that rely on closures.'],
    concepts: ['Closure', 'Private state', 'Module pattern', 'Memoisation', 'Stale closures'],
    resources: [{ title: 'Closures', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures', source: MDN }],
    exercises: [
      'Build createCounter() returning increment, decrement and value functions with no way to touch the count directly.',
      'Write memoize(fn) that caches results by a JSON key and log cache hits.',
      'Write once(fn) so the wrapped function runs only on the first call and returns the cached result afterwards.',
    ],
    interviewQuestions: [
      'What is a closure? Give a real use case from your work.',
      'What does this loop log: for (var i = 0; i < 3; i++) setTimeout(() => console.log(i))? How do you fix it?',
      'Can closures cause memory leaks? How?',
    ],
    outcome: 'You can explain closures clearly and use them to hide state and cache results.',
    completionCriteria: ['You can write createCounter and memoize from memory.', 'You can explain the var-in-loop bug and two fixes.'],
  },

  // ---------- Week 2: asynchronous JavaScript ----------
  'm1-w2-event-loop': {
    objectives: ['Explain how the call stack, task queue and microtask queue interact.', 'Predict the output order of mixed sync and async code.'],
    concepts: ['Event loop', 'Macrotask (task) queue', 'Microtask queue', 'queueMicrotask', 'Rendering steps', 'process.nextTick (Node)'],
    resources: [
      { title: 'JavaScript execution model', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model', source: MDN },
      { title: 'Using microtasks in JavaScript', url: 'https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide', source: MDN },
      { title: 'The Node.js event loop', url: 'https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick', source: 'Node.js' },
    ],
    exercises: [
      'Write 5 snippets mixing console.log, setTimeout, Promise.then and queueMicrotask; predict the order, then run them.',
      'Show how a long synchronous loop blocks a setTimeout(0) callback and measure the delay with performance.now().',
    ],
    interviewQuestions: [
      'Explain the event loop in your own words.',
      'What is the difference between microtasks and macrotasks?',
      'Why does setTimeout(fn, 0) not run immediately?',
    ],
    outcome: 'You can predict the output of tricky async ordering questions.',
    completionCriteria: ['You get 4 of 5 ordering snippets right before running them.', 'You can draw the event loop diagram without notes.'],
  },
  'm1-w2-callbacks': {
    objectives: ['Write and consume error-first callbacks.', 'Explain why deeply nested callbacks are hard to maintain.'],
    concepts: ['Callback function', 'Error-first callbacks', 'Callback hell', 'Inversion of control'],
    resources: [
      { title: 'Callback function (glossary)', url: 'https://developer.mozilla.org/en-US/docs/Glossary/Callback_function', source: MDN },
      { title: 'Asynchronous programming and callbacks', url: 'https://nodejs.org/en/learn/asynchronous-work/javascript-asynchronous-programming-and-callbacks', source: 'Node.js' },
    ],
    exercises: [
      'Write readUser(id, cb) that calls cb(err, user) after a random delay and fails for unknown ids.',
      'Chain three dependent callback calls (user, orders, invoice), then flatten them with named functions.',
    ],
    interviewQuestions: ['What is an error-first callback?', 'What is callback hell and how do you avoid it?'],
    outcome: 'You can read and write callback-based APIs and explain their drawbacks.',
    completionCriteria: ['You can write an error-first callback API from memory.', 'You can name two problems with nested callbacks.'],
  },
  'm1-w2-promises': {
    objectives: ['Explain promise states and how chaining passes values.', 'Convert callback APIs into promise-based ones.'],
    concepts: ['Pending, fulfilled, rejected', 'then/catch/finally', 'Chaining and returning promises', 'Unhandled rejections', 'Promisification'],
    resources: [
      { title: 'Using promises', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises', source: MDN },
      { title: 'Promise reference', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise', source: MDN },
    ],
    exercises: [
      'Write promisify(fn) that turns an error-first callback function into one returning a promise.',
      'Write sleep(ms) and use it in a chain that logs three steps one second apart.',
      'Show what happens when you forget to return inside a then() and fix it.',
    ],
    interviewQuestions: [
      'What are the states of a promise? Can a settled promise change state?',
      'What is the difference between then(a, b) and then(a).catch(b)?',
      'How would you implement promisify?',
    ],
    outcome: 'You can build and chain promises and convert callback APIs safely.',
    completionCriteria: ['You can write promisify without notes.', 'You can explain how errors propagate through a chain.'],
  },
  'm1-w2-async-await': {
    objectives: ['Write async functions with proper error handling.', 'Choose between sequential and parallel awaits.'],
    concepts: ['async functions', 'await', 'try/catch/finally', 'Sequential vs. parallel', 'Top-level await'],
    resources: [{ title: 'async function', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function', source: MDN }],
    exercises: [
      'Rewrite the user/orders/invoice chain with async/await and a single try/catch.',
      'Fetch three independent resources sequentially, then in parallel, and log the time saved.',
    ],
    interviewQuestions: [
      'What does an async function return?',
      'What is wrong with await inside a forEach loop?',
      'How do you run awaits in parallel and still handle errors?',
    ],
    outcome: 'You can write readable async code and avoid accidental sequential waits.',
    completionCriteria: ['You can explain the forEach + await problem and fix it.', 'Your parallel version is measurably faster.'],
  },
  'm1-w2-promise-combinators': {
    objectives: ['Pick the right combinator: all, allSettled, race or any.', 'Implement timeout and retry helpers.'],
    concepts: ['Promise.all', 'Promise.allSettled', 'Promise.race', 'Promise.any', 'AggregateError'],
    resources: [
      { title: 'Promise.all()', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all', source: MDN },
      { title: 'Promise.allSettled()', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled', source: MDN },
      { title: 'Promise.race()', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/race', source: MDN },
    ],
    exercises: [
      'Write withTimeout(promise, ms) using Promise.race that rejects with a TimeoutError.',
      'Write retry(fn, attempts, delayMs) that retries a failing async function and rethrows the last error.',
    ],
    interviewQuestions: [
      'What is the difference between Promise.all and Promise.allSettled?',
      'When would you use Promise.any instead of Promise.race?',
      'Does Promise.race cancel the losing promises?',
    ],
    outcome: 'You can coordinate multiple async operations with timeouts and retries.',
    completionCriteria: ['You can state what each combinator resolves or rejects with.', 'withTimeout and retry pass your own quick tests.'],
  },

  // ---------- Week 3: TypeScript foundations ----------
  'm1-w3-ts-fundamentals': {
    objectives: ['Set up a strict TypeScript project and compile it.', 'Use annotations only where inference is not enough.'],
    concepts: ['tsc and tsconfig', 'strict mode', 'Primitive types', 'Type inference', 'any vs. unknown'],
    resources: [
      { title: 'The Basics', url: 'https://www.typescriptlang.org/docs/handbook/2/basic-types.html', source: TS },
      { title: 'Everyday Types', url: 'https://www.typescriptlang.org/docs/handbook/2/everyday-types.html', source: TS },
      { title: 'TSConfig reference', url: 'https://www.typescriptlang.org/tsconfig/', source: TS },
    ],
    exercises: [
      'Create a project with tsc --init, enable strict and noUncheckedIndexedAccess, and fix the errors in a small JS file you port.',
      'Write a function parsing unknown JSON input and narrow it safely instead of using any.',
    ],
    interviewQuestions: [
      'What does strict mode enable in TypeScript?',
      'What is the difference between any and unknown?',
      'Does TypeScript exist at runtime?',
    ],
    outcome: 'You can start a strict TypeScript project and type everyday code confidently.',
    completionCriteria: ['Your ported file compiles under strict with zero any.', 'You can explain any vs. unknown with an example.'],
  },
  'm1-w3-types-interfaces': {
    objectives: ['Model object shapes with interfaces and type aliases.', 'Explain when to prefer one over the other.'],
    concepts: ['Object types', 'interface vs. type', 'Optional and readonly properties', 'extends', 'Index signatures'],
    resources: [{ title: 'Object Types', url: 'https://www.typescriptlang.org/docs/handbook/2/objects.html', source: TS }],
    exercises: [
      'Model User, Address and Order types for a small shop with optional and readonly fields.',
      'Extend a base Entity interface (id, createdAt) into two domain types and write a function accepting either.',
      'Show declaration merging with interfaces and the equivalent error with type aliases.',
    ],
    interviewQuestions: [
      'What are the differences between an interface and a type alias?',
      'What does readonly guarantee and what does it not?',
      'What is declaration merging?',
    ],
    outcome: 'You can design clean, reusable object types for an app domain.',
    completionCriteria: ['You can list 3 differences between interface and type without notes.', 'Your shop model compiles with no any.'],
  },
  'm1-w3-union-intersection': {
    objectives: ['Model alternatives with union and literal types.', 'Combine shapes with intersection types.'],
    concepts: ['Union types', 'Literal types', 'Intersection types', 'never from impossible intersections'],
    resources: [
      { title: 'Everyday Types: union types', url: 'https://www.typescriptlang.org/docs/handbook/2/everyday-types.html', source: TS },
      { title: 'Object Types: intersection types', url: 'https://www.typescriptlang.org/docs/handbook/2/objects.html', source: TS },
    ],
    exercises: [
      "Type a Status as 'idle' | 'loading' | 'success' | 'error' and write a label function for it.",
      'Combine WithTimestamps and WithAuthor into a Post type using an intersection and create a valid object.',
    ],
    interviewQuestions: [
      'What is the difference between a union and an intersection type?',
      'Why are literal unions often better than enums?',
      'What is the type of string & number?',
    ],
    outcome: 'You can express "one of" and "all of" shapes precisely.',
    completionCriteria: ['You can explain union vs. intersection with a drawing or example.', 'Your Status function rejects invalid strings at compile time.'],
  },
  'm1-w3-narrowing': {
    objectives: ['Narrow unions safely with built-in checks and custom guards.', 'Use never to make switch statements exhaustive.'],
    concepts: ['typeof / instanceof / in', 'Discriminated unions', 'Type predicates (x is T)', 'Exhaustive checks with never', 'Control-flow analysis'],
    resources: [{ title: 'Narrowing', url: 'https://www.typescriptlang.org/docs/handbook/2/narrowing.html', source: TS }],
    exercises: [
      'Model a Shape union (circle, square, rectangle) with a kind field and write area() with an exhaustive switch.',
      'Write isApiError(value: unknown): value is ApiError and use it in a catch block.',
      'Add a new Shape variant and confirm the never check produces a compile error.',
    ],
    interviewQuestions: [
      'What is a discriminated union?',
      'How do you write a user-defined type guard?',
      'How does never help with exhaustive checks?',
    ],
    outcome: 'You can handle every case of a union with compiler-checked safety.',
    completionCriteria: ['You can write a discriminated union and exhaustive switch from memory.', 'You can write a type predicate without notes.'],
  },

  // ---------- Week 4: advanced TypeScript and a mini project ----------
  'm1-w4-generics': {
    objectives: ['Write generic functions, interfaces and constraints.', 'Build reusable typed helpers for real code.'],
    concepts: ['Type parameters', 'Constraints with extends', 'keyof', 'Default type parameters', 'Generic inference'],
    resources: [
      { title: 'Generics', url: 'https://www.typescriptlang.org/docs/handbook/2/generics.html', source: TS },
      { title: 'Keyof Type Operator', url: 'https://www.typescriptlang.org/docs/handbook/2/keyof-types.html', source: TS },
    ],
    exercises: [
      'Write fetchJson<T>(url): Promise<T> with typed errors for non-2xx responses.',
      'Write groupBy<T, K extends PropertyKey>(items, keyFn) returning Record<K, T[]>.',
      'Write getProperty<T, K extends keyof T>(obj, key) and confirm invalid keys fail to compile.',
    ],
    interviewQuestions: [
      'What problem do generics solve compared with any?',
      'What does K extends keyof T mean?',
      'When should you not use a generic?',
    ],
    outcome: 'You can write small, reusable, fully typed utilities.',
    completionCriteria: ['You can write getProperty and groupBy from memory.', 'You can explain generic constraints in under a minute.'],
  },
  'm1-w4-utility-types': {
    objectives: ['Use the built-in utility types to derive types.', 'Write a simple mapped type of your own.'],
    concepts: ['Partial / Required / Readonly', 'Pick / Omit', 'Record', 'ReturnType / Parameters', 'Mapped types'],
    resources: [
      { title: 'Utility Types', url: 'https://www.typescriptlang.org/docs/handbook/utility-types.html', source: TS },
      { title: 'Mapped Types', url: 'https://www.typescriptlang.org/docs/handbook/2/mapped-types.html', source: TS },
    ],
    exercises: [
      'Derive CreateUserInput (Omit id/createdAt) and UpdateUserInput (Partial of that) from a User type.',
      'Write your own MyPartial<T> and MyReadonly<T> mapped types and compare them with the built-ins.',
    ],
    interviewQuestions: [
      'What is the difference between Pick and Omit?',
      'How would you implement Partial yourself?',
      'When is ReturnType useful?',
    ],
    outcome: 'You can derive API input and output types instead of duplicating them.',
    completionCriteria: ['You can implement Partial and Readonly from memory.', 'You can name 6 utility types and a use for each.'],
  },
  'm1-w4-ts-apis': {
    objectives: ['Type API responses and validate them at runtime.', 'Handle network and parsing errors without crashing.'],
    concepts: ['Types vs. runtime validation', 'Schema validation (Zod)', 'Result / discriminated error types', 'Response.ok and status codes', 'AbortController'],
    resources: [
      { title: 'Using the Fetch API', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch', source: MDN },
      { title: 'Zod documentation', url: 'https://zod.dev', source: 'Zod' },
      { title: 'AbortController', url: 'https://developer.mozilla.org/en-US/docs/Web/API/AbortController', source: MDN },
    ],
    exercises: [
      'Write a Zod schema for a public API response and infer the TypeScript type from it.',
      "Wrap fetch in a function returning { ok: true, data } | { ok: false, error } and handle HTTP, network and validation errors.",
      'Add a timeout using AbortController and test it against a slow endpoint.',
    ],
    interviewQuestions: [
      'Why are TypeScript types not enough for data coming from an API?',
      'How do you handle errors from fetch? Does fetch reject on a 404?',
      'How do you cancel an in-flight request?',
    ],
    outcome: 'You can consume an external API with types you can actually trust.',
    completionCriteria: ['Your wrapper returns a typed error for a 404, a network failure and bad data.', 'You can explain why fetch resolves on HTTP errors.'],
  },
  'm1-w4-ts-project': {
    objectives: ['Build a small typed app that consumes a public API end to end.', 'Explain your design and trade-offs out loud.'],
    concepts: ['Project structure', 'Typed API layer', 'Error and loading states', 'README and scripts', 'Strict compiler settings'],
    resources: [
      { title: 'TypeScript for JavaScript programmers', url: 'https://www.typescriptlang.org/docs/handbook/typescript-in-5-minutes.html', source: TS },
      { title: 'TSConfig reference', url: 'https://www.typescriptlang.org/tsconfig/', source: TS },
    ],
    exercises: [
      'Pick a public API and build a CLI or browser page that lists, searches and shows details, using your fetch wrapper and Zod schemas.',
      'Add a debounced search input and a retry button for failed requests.',
      'Write a README with setup steps, a feature list and three design decisions.',
    ],
    interviewQuestions: [
      'Walk me through how you structured this project and why.',
      'How did you handle errors from the API?',
      'What would you change if this had to scale to many endpoints?',
    ],
    outcome: 'You have a finished, typed portfolio project you can demo and explain.',
    completionCriteria: ['The project compiles under strict with no any and runs from the README steps.', 'You can give a 2-minute walkthrough of it without notes.'],
  },
}

export const MONTH_1_DRILLS: Record<number, InterviewDrill> = {
  1: {
    focus: 'Scope, hoisting and closures',
    questions: [
      'Explain closures with an example you could use in real code.',
      'What is the output of a var loop with setTimeout, and how do you fix it?',
      'Are let and const hoisted? Explain the temporal dead zone.',
    ],
    codingProblem: 'Implement debounce(fn, wait) without libraries, so rapid calls only trigger fn once after the last call.',
    dsa: {
      topic: 'Big-O and arrays',
      problem: { title: 'Contains Duplicate', url: 'https://leetcode.com/problems/contains-duplicate/', source: 'LeetCode' },
    },
    projectPitch: 'Introduce yourself and your current role in 60 seconds: what you build, the stack, and one thing you improved recently.',
  },
  2: {
    focus: 'Event loop and async patterns',
    questions: [
      'Explain microtasks vs. macrotasks and predict the output of a mixed snippet.',
      'What is the difference between Promise.all and Promise.allSettled?',
      'Why is await inside forEach a problem?',
    ],
    codingProblem: 'Implement a Promise.all polyfill (promiseAll) that preserves order and rejects on the first failure.',
    dsa: {
      topic: 'Hash maps',
      problem: { title: 'Two Sum', url: 'https://leetcode.com/problems/two-sum/', source: 'LeetCode' },
    },
    projectPitch: 'Give a 2-minute walkthrough of one project from work: the problem, your part, the stack and the result.',
  },
  3: {
    focus: 'TypeScript types and narrowing',
    questions: [
      'Interface vs. type alias: when do you choose each?',
      'What is a discriminated union and how do you make a switch exhaustive?',
      'What is the difference between any, unknown and never?',
    ],
    codingProblem: 'Implement a typed deepClone(value) without libraries that handles objects, arrays, dates and nested values.',
    dsa: {
      topic: 'Strings',
      problem: { title: 'Valid Anagram', url: 'https://leetcode.com/problems/valid-anagram/', source: 'LeetCode' },
    },
    projectPitch: 'Tell a STAR story about a bug you fixed at work: situation, task, action and the measurable result.',
  },
  4: {
    focus: 'Generics, utility types and API typing',
    questions: [
      'What does K extends keyof T mean? Write getProperty.',
      'How would you implement Partial<T> yourself?',
      'How do you make API data type-safe at runtime?',
    ],
    codingProblem: 'Implement a typed EventEmitter with on, off and emit, where event names and payloads are checked by a generic map.',
    dsa: {
      topic: 'Hash-map grouping',
      problem: { title: 'Group Anagrams', url: 'https://leetcode.com/problems/group-anagrams/', source: 'LeetCode' },
    },
    projectPitch: 'Present your mini TypeScript project in 2 minutes, then name two trade-offs you made and what you would do differently.',
  },
}
