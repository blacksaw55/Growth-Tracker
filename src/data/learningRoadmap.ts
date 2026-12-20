/**
 * The default 4-month learning roadmap (seed data, not progress).
 *
 * Each week's estimates fit inside the default weekly study capacity
 * (12 h — see `defaultStudySchedule.ts`). The learning store checks this
 * again whenever a topic is added or edited.
 */
import type { LearningMonth, LearningTopic, Priority } from '@/types/learning'

export const LEARNING_MONTHS: readonly LearningMonth[] = [
  { number: 1, title: 'JavaScript + TypeScript', summary: 'Language internals, async JavaScript and type-safe code.' },
  { number: 2, title: 'React + TypeScript', summary: 'Components, hooks, state management and app architecture.' },
  { number: 3, title: 'Backend Development', summary: 'Node.js, Express, auth, PostgreSQL and real-time features.' },
  { number: 4, title: 'Full Stack + AI', summary: 'Integration, deployment, LLM features and interview prep.' },
]

export const WEEKS_PER_MONTH = 4

/** 4 months × 4 weeks of 7 days: the core roadmap. Remaining challenge days are the buffer. */
export const CORE_ROADMAP_WEEKS = LEARNING_MONTHS.length * WEEKS_PER_MONTH
export const CORE_ROADMAP_DAYS = CORE_ROADMAP_WEEKS * 7

/** 0-based roadmap week index of a topic (Month 2 Week 1 → 4). */
export function roadmapWeekIndex(month: number, week: number): number {
  return (month - 1) * WEEKS_PER_MONTH + (week - 1)
}

/**
 * What the buffer days after the core weeks are for (days 113–120 by default).
 * Unfinished topics are carried into the buffer first; free time goes here.
 */
export const BUFFER_ACTIVITIES: readonly { title: string; description: string }[] = [
  { title: 'Revision: JavaScript + TypeScript', description: 'Re-read your Month 1 notes, redo two exercises from memory and answer the week drills out loud.' },
  { title: 'Revision: React + TypeScript', description: 'Rebuild one hook and one component from your Month 2 notes without looking; review the interview questions.' },
  { title: 'Revision: Backend', description: 'Walk through your API, data model and auth flow; redo one SQL query and one middleware from memory.' },
  { title: 'Catch-up', description: 'Finish any unfinished topic or exercise. If nothing is left, polish the weakest topic from your notes.' },
  { title: 'Project completion', description: 'Close the final project: README, deployment, screenshots and a short demo recording.' },
  { title: 'Mock interview: JavaScript + React', description: '45 min timed: 2 JS questions, 1 React question, 1 coding problem; note what to improve.' },
  { title: 'Mock interview: Backend + system design', description: '45 min timed: API and database design, caching, and one DSA problem.' },
  { title: 'Mock interview: projects + review', description: 'Explain your two best projects (STAR), then review the whole challenge and plan what comes next.' },
]

type SeedTopic = readonly [slug: string, title: string, minutes: number, priority: Priority, description: string]

const ROADMAP: Record<number, Record<number, readonly SeedTopic[]>> = {
  1: {
    1: [
      ['execution-context', 'Execution context', 150, 'high', 'How JS creates global and function execution contexts, the call stack, and the creation vs. execution phases.'],
      ['hoisting', 'Hoisting', 90, 'medium', 'Hoisting of var, let, const, functions and classes, and the temporal dead zone.'],
      ['scope', 'Scope and lexical environment', 150, 'high', 'Global, function and block scope; lexical environments and how the scope chain resolves variables.'],
      ['closures', 'Closures', 180, 'high', 'Functions that remember their lexical scope. Build a counter factory, a memoize helper and a module with private state.'],
    ],
    2: [
      ['event-loop', 'Event loop', 150, 'high', 'Call stack, task queue, microtask queue and rendering — predict the output of tricky async snippets.'],
      ['callbacks', 'Callbacks', 90, 'medium', 'Callback patterns, error-first callbacks and why callback hell happens.'],
      ['promises', 'Promises', 150, 'high', 'Promise states, chaining, error handling and writing a promisified helper.'],
      ['async-await', 'Async/await', 120, 'high', 'Async functions, try/catch error handling and sequential vs. parallel awaits.'],
      ['promise-combinators', 'Promise.all and Promise.race', 90, 'medium', 'Promise.all, race, allSettled and any — when each fits, with timeout and retry examples.'],
    ],
    3: [
      ['ts-fundamentals', 'TypeScript fundamentals', 150, 'high', 'Compiler setup, strict mode, primitive types, inference and type annotations.'],
      ['types-interfaces', 'Types and interfaces', 150, 'high', 'Object types, interfaces vs. type aliases, optional/readonly properties and extending types.'],
      ['union-intersection', 'Union and intersection types', 120, 'medium', 'Modelling alternatives with unions, combining shapes with intersections, literal types.'],
      ['narrowing', 'Type narrowing', 150, 'high', 'typeof, instanceof, in, discriminated unions, type guards and exhaustive checks with never.'],
    ],
    4: [
      ['generics', 'Generics', 180, 'high', 'Generic functions, interfaces and constraints; write a typed fetch wrapper and a generic list utility.'],
      ['utility-types', 'Utility types', 120, 'medium', 'Partial, Required, Pick, Omit, Record, ReturnType and building a mapped type of your own.'],
      ['ts-apis', 'TypeScript with APIs', 150, 'high', 'Typing API responses, runtime validation at the boundary and handling errors safely.'],
      ['ts-project', 'Mini TypeScript project', 240, 'high', 'Build a small typed CLI or browser app that consumes a public API end to end.'],
    ],
  },
  2: {
    1: [
      ['react-intro', 'React introduction', 60, 'medium', 'What React solves, the virtual DOM, and setting up a Vite + React + TypeScript project.'],
      ['jsx', 'JSX', 90, 'medium', 'JSX syntax, expressions, conditional rendering and rendering lists with keys.'],
      ['components', 'Components', 120, 'high', 'Function components, composition and splitting UI into small reusable pieces.'],
      ['props', 'Props', 90, 'high', 'Passing and typing props, children, default values and prop drilling.'],
      ['state', 'State', 120, 'high', 'Local state, immutability, lifting state up and derived values.'],
      ['events', 'Event handling', 90, 'medium', 'Typed event handlers, controlled inputs and form submission.'],
    ],
    2: [
      ['use-state', 'useState', 90, 'high', 'State updates, functional updates, batching and state with objects and arrays.'],
      ['use-effect', 'useEffect', 150, 'high', 'Side effects, dependency arrays, cleanup and when you do not need an effect.'],
      ['use-memo', 'useMemo', 90, 'medium', 'Memoising expensive calculations and measuring whether it actually helps.'],
      ['use-callback', 'useCallback', 90, 'medium', 'Stable callbacks, referential equality and React.memo.'],
      ['custom-hooks', 'Custom hooks', 150, 'high', 'Extracting reusable logic: useFetch, useDebounce and useLocalStorage.'],
    ],
    3: [
      ['context', 'Context API', 120, 'high', 'Sharing state with context, provider patterns and avoiding unnecessary re-renders.'],
      ['react-router', 'React Router', 120, 'medium', 'Routes, nested layouts, params, loaders and protected routes.'],
      ['forms', 'Forms and validation', 150, 'high', 'Controlled forms, schema validation and accessible error messages.'],
      ['tanstack-query', 'TanStack Query', 180, 'high', 'Server state, caching, mutations, invalidation and optimistic updates.'],
    ],
    4: [
      ['redux-toolkit', 'Redux Toolkit', 180, 'medium', 'Slices, store setup, typed hooks and RTK Query basics.'],
      ['react-performance', 'Performance optimization', 150, 'high', 'Profiling, memoisation, code splitting and list virtualisation.'],
      ['react-architecture', 'Component architecture', 120, 'high', 'Feature folders, container/presentational split and design-system components.'],
      ['react-project', 'Mini React project', 240, 'high', 'Build a typed React app with routing, server state and forms.'],
    ],
  },
  3: {
    1: [
      ['node-fundamentals', 'Node.js fundamentals', 150, 'high', 'The Node runtime, globals, the fs/path/http modules and npm scripts.'],
      ['node-modules', 'Modules', 90, 'medium', 'CommonJS vs. ES modules, package.json exports and module resolution.'],
      ['node-event-loop', 'Event loop', 120, 'high', 'The Node event loop phases, libuv, process.nextTick and setImmediate.'],
      ['express', 'Express.js', 180, 'high', 'Routing, request/response, error handling and project structure.'],
    ],
    2: [
      ['rest-apis', 'REST APIs', 150, 'high', 'Resource design, HTTP methods, status codes, pagination and versioning.'],
      ['middleware', 'Middleware', 120, 'high', 'Writing middleware for logging, validation, rate limiting and errors.'],
      ['jwt', 'JWT authentication', 180, 'high', 'Password hashing, access/refresh tokens and secure cookie storage.'],
      ['rbac', 'Role-based access control', 150, 'medium', 'Roles and permissions, authorization middleware and testing access rules.'],
    ],
    3: [
      ['postgresql', 'PostgreSQL', 150, 'high', 'Installing Postgres, psql, data types, constraints and transactions.'],
      ['sql-queries', 'SQL queries', 180, 'high', 'SELECT, JOINs, GROUP BY, subqueries, CTEs and window functions.'],
      ['relationships', 'Relationships', 120, 'high', 'One-to-many and many-to-many relations, foreign keys and cascades.'],
      ['database-design', 'Database design', 180, 'high', 'Normalisation, indexing strategy and migrations for a real schema.'],
    ],
    4: [
      ['redis', 'Redis', 120, 'medium', 'Redis data structures, TTLs and running Redis locally.'],
      ['caching', 'Caching', 120, 'medium', 'Cache-aside, invalidation strategies and HTTP caching headers.'],
      ['websockets', 'WebSockets', 150, 'medium', 'Real-time updates with WebSockets/Socket.IO and scaling considerations.'],
      ['backend-project', 'Backend project', 300, 'high', 'Build a REST API with auth, PostgreSQL, Redis caching and tests.'],
    ],
  },
  4: {
    1: [
      ['fullstack-architecture', 'Full-stack application architecture', 180, 'high', 'Monorepo vs. separate repos, API contracts, shared types and environments.'],
      ['react-node', 'React and Node integration', 240, 'high', 'Connect the React client to the Node API with typed requests and error handling.'],
      ['auth-integration', 'Authentication integration', 240, 'high', 'End-to-end login, protected routes and token refresh across client and server.'],
    ],
    2: [
      ['docker', 'Docker fundamentals', 240, 'high', 'Images, containers, Dockerfiles, volumes and docker compose for app + database.'],
      ['env-config', 'Environment configuration', 120, 'medium', 'Environment variables, secrets handling and per-environment config.'],
      ['deployment', 'Deployment', 240, 'high', 'Deploy the full-stack app with CI, migrations and a production checklist.'],
    ],
    3: [
      ['llm-apis', 'LLM APIs', 150, 'high', 'Calling LLM APIs, prompts, streaming responses, tokens and cost control.'],
      ['structured-outputs', 'Structured outputs', 120, 'high', 'Getting reliable JSON from models and validating it with schemas.'],
      ['tool-calling', 'AI tool calling', 180, 'high', 'Defining tools, handling tool calls and building a small agent loop.'],
      ['rag', 'Basic RAG', 240, 'high', 'Embeddings, chunking, vector search and grounding answers in your documents.'],
    ],
    4: [
      ['dsa', 'DSA revision', 180, 'high', 'Arrays, hashing, two pointers, trees and graphs — timed practice problems.'],
      ['system-design', 'System design fundamentals', 180, 'high', 'Scalability basics, load balancing, caching, queues and trade-offs.'],
      ['interview-prep', 'Interview preparation', 120, 'high', 'Mock interviews, project walkthroughs and behavioural answers.'],
      ['final-project', 'Final full-stack project', 240, 'high', 'Ship a polished full-stack + AI project for the portfolio.'],
    ],
  },
}

/** Stable id of a seeded topic, e.g. `m1-w1-closures`. */
export function seedTopicId(month: number, week: number, slug: string): string {
  return `m${month}-w${week}-${slug}`
}

/** Fresh copies of every seeded topic. */
export function createSeedTopics(nowISO: string): LearningTopic[] {
  const topics: LearningTopic[] = []
  for (const [monthKey, weeks] of Object.entries(ROADMAP)) {
    const month = Number(monthKey)
    for (const [weekKey, entries] of Object.entries(weeks)) {
      const week = Number(weekKey)
      entries.forEach(([slug, title, estimatedMinutes, priority, description], index) => {
        topics.push({
          id: seedTopicId(month, week, slug),
          month,
          week,
          order: index,
          title,
          description,
          estimatedMinutes,
          priority,
          completedAt: null,
          notes: '',
          isCustom: false,
          createdAt: nowISO,
          updatedAt: nowISO,
        })
      })
    }
  }
  return topics
}
