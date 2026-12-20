/** Month 3 study guides and weekly interview drills (static seed content). */
import type { InterviewDrill, TopicGuide } from '@/types/learning'

export const MONTH_3_GUIDES: Record<string, TopicGuide> = {
  // ── Week 1: Node.js and Express ─────────────────────────────────────────
  'm3-w1-node-fundamentals': {
    objectives: [
      'Explain what the Node.js runtime adds on top of V8 and how it differs from the browser.',
      'Use the fs, path and http core modules to read files and serve HTTP responses.',
      'Organise a project with package.json scripts for dev, build and test.',
    ],
    concepts: ['V8 + libuv', 'process and globals', 'fs/promises', 'path.join vs. path.resolve', 'http.createServer', 'npm scripts'],
    resources: [
      { title: 'Introduction to Node.js', url: 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs', source: 'Node.js' },
      { title: 'File system (fs) API', url: 'https://nodejs.org/api/fs.html', source: 'Node.js' },
      { title: 'HTTP API', url: 'https://nodejs.org/api/http.html', source: 'Node.js' },
    ],
    exercises: [
      'Write a CLI script that reads a JSON file with fs/promises, counts its keys and prints the result, exiting with code 1 on error.',
      'Build a plain http server with GET /health and GET /notes that returns JSON from a file, and 404 for anything else.',
      'Add "dev" and "start" npm scripts and read the port from process.env.PORT with a default.',
    ],
    interviewQuestions: [
      'What is Node.js and why is it good for I/O-heavy workloads?',
      'How is the Node.js global environment different from the browser\'s?',
      'When would you use fs.readFileSync over fs.promises.readFile, if ever?',
    ],
    outcome: 'You can build and run a small Node.js program and HTTP server using only core modules.',
    completionCriteria: [
      'You can write a plain http server that routes two paths without notes.',
      'You can explain the roles of V8 and libuv in one minute.',
    ],
  },
  'm3-w1-node-modules': {
    objectives: [
      'Compare CommonJS and ES modules and choose one for a new project.',
      'Configure package.json "type" and "exports" fields correctly.',
    ],
    concepts: ['require vs. import', '"type": "module"', 'package exports', 'module resolution', 'module caching'],
    resources: [
      { title: 'ECMAScript modules', url: 'https://nodejs.org/api/esm.html', source: 'Node.js' },
      { title: 'Modules: Packages', url: 'https://nodejs.org/api/packages.html', source: 'Node.js' },
      { title: 'CommonJS modules', url: 'https://nodejs.org/api/modules.html', source: 'Node.js' },
    ],
    exercises: [
      'Create a tiny package with an "exports" map exposing a main entry and a "./utils" subpath, and import both from another folder.',
      'Convert a two-file CommonJS script to ES modules, replacing __dirname with import.meta.url.',
    ],
    interviewQuestions: [
      'What are the main differences between CommonJS and ES modules?',
      'Why is a module\'s top-level code executed only once even if it is required twice?',
      'What does the "exports" field in package.json control?',
    ],
    outcome: 'You can set up module boundaries in a Node project and debug import/require errors.',
    completionCriteria: [
      'You can explain CJS vs. ESM loading (sync vs. async, live bindings) without notes.',
      'Your sample package resolves both its main and subpath exports.',
    ],
  },
  'm3-w1-node-event-loop': {
    objectives: [
      'Describe the phases of the Node.js event loop and where callbacks run.',
      'Predict the output order of code mixing nextTick, promises, setTimeout and setImmediate.',
    ],
    concepts: ['event loop phases', 'libuv thread pool', 'process.nextTick', 'microtask queue', 'setImmediate vs. setTimeout', 'blocking the loop'],
    resources: [
      { title: 'The Node.js Event Loop', url: 'https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick', source: 'Node.js' },
      { title: 'Don\'t Block the Event Loop', url: 'https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop', source: 'Node.js' },
    ],
    exercises: [
      'Write a script logging from nextTick, Promise.then, setTimeout 0 and setImmediate inside an fs callback; predict the order, then run it.',
      'Block a server with a CPU-heavy loop, measure the delay on a second request, then fix it by chunking the work with setImmediate.',
    ],
    interviewQuestions: [
      'Walk me through the phases of the Node.js event loop.',
      'What is the difference between process.nextTick and setImmediate?',
      'How would you handle a CPU-intensive task in a Node.js API?',
    ],
    outcome: 'You can reason about async execution order in Node and avoid blocking the event loop.',
    completionCriteria: [
      'You correctly predict the output of a mixed timers/microtasks snippet before running it.',
      'You can name at least two ways to offload CPU-heavy work (chunking, worker threads).',
    ],
  },
  'm3-w1-express': {
    objectives: [
      'Build an Express app with routers, route params and JSON bodies.',
      'Handle errors centrally with an error-handling middleware.',
      'Structure a project into routes, controllers and services.',
    ],
    concepts: ['app vs. Router', 'req.params / req.query / req.body', 'express.json()', 'error-handling middleware', 'async errors', 'layered structure'],
    resources: [
      { title: 'Routing', url: 'https://expressjs.com/en/guide/routing.html', source: 'Express' },
      { title: 'Error handling', url: 'https://expressjs.com/en/guide/error-handling.html', source: 'Express' },
      { title: 'Hello world example', url: 'https://expressjs.com/en/starter/hello-world.html', source: 'Express' },
    ],
    exercises: [
      'Build a TypeScript Express "notes" API with in-memory CRUD routes under /api/notes using express.Router.',
      'Add a central error handler that returns { error, message } JSON and a 404 fallback route.',
      'Wrap async route handlers so rejected promises reach the error handler, and test it with a thrown error.',
    ],
    interviewQuestions: [
      'How does Express decide which route or middleware handles a request?',
      'How do you handle errors thrown in async route handlers in Express?',
      'How would you structure a medium-sized Express project?',
    ],
    outcome: 'You can build a structured CRUD API in Express with consistent error responses.',
    completionCriteria: [
      'Your notes API passes manual tests for all CRUD routes and returns JSON errors.',
      'You can write an error-handling middleware signature from memory.',
    ],
  },

  // ── Week 2: APIs, middleware and auth ───────────────────────────────────
  'm3-w2-rest-apis': {
    objectives: [
      'Design resource-oriented REST endpoints with correct methods and status codes.',
      'Implement pagination, filtering and versioning for a list endpoint.',
    ],
    concepts: ['resources and URIs', 'idempotency and safe methods', 'status codes', 'offset vs. cursor pagination', 'API versioning'],
    resources: [
      { title: 'HTTP request methods', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Methods', source: 'MDN' },
      { title: 'HTTP response status codes', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Status', source: 'MDN' },
      { title: 'RFC 9110: HTTP Semantics', url: 'https://www.rfc-editor.org/rfc/rfc9110', source: 'IETF' },
    ],
    exercises: [
      'Design and document (as a table) the endpoints, methods and status codes for a "projects and tasks" API.',
      'Add ?page&limit pagination and a ?status filter to GET /api/notes, returning items plus total and nextPage.',
    ],
    interviewQuestions: [
      'What is the difference between PUT and PATCH, and which are idempotent?',
      'When do you return 400, 401, 403, 404, 409 and 422?',
      'Compare offset and cursor pagination; when would you choose each?',
    ],
    outcome: 'You can design a clean, predictable REST API and justify your status codes.',
    completionCriteria: [
      'You can map CRUD operations to methods and status codes without notes.',
      'Your list endpoint supports pagination and filtering with correct metadata.',
    ],
  },
  'm3-w2-middleware': {
    objectives: [
      'Write reusable Express middleware for logging, validation and rate limiting.',
      'Explain middleware order and how next() and next(err) flow.',
    ],
    concepts: ['(req, res, next)', 'middleware order', 'next(err)', 'request validation', 'rate limiting', 'request ids'],
    resources: [
      { title: 'Writing middleware', url: 'https://expressjs.com/en/guide/writing-middleware.html', source: 'Express' },
      { title: 'Using middleware', url: 'https://expressjs.com/en/guide/using-middleware.html', source: 'Express' },
    ],
    exercises: [
      'Write a logging middleware that prints method, path, status and duration once the response finishes.',
      'Write a validate(schema) middleware factory that rejects invalid bodies with 400 and a list of field errors.',
    ],
    interviewQuestions: [
      'What happens if a middleware neither calls next() nor sends a response?',
      'Why does the order of app.use calls matter? Give an example.',
      'How would you implement a simple rate limiter as middleware?',
    ],
    outcome: 'You can add cross-cutting behaviour to an API through small, composable middleware.',
    completionCriteria: [
      'You can write a middleware factory that takes options, from memory.',
      'Your API logs every request and rejects invalid bodies with 400.',
    ],
  },
  'm3-w2-jwt': {
    objectives: [
      'Implement registration and login with hashed passwords.',
      'Issue short-lived access tokens and rotating refresh tokens stored in httpOnly cookies.',
    ],
    concepts: ['password hashing (bcrypt/argon2)', 'JWT structure and signature', 'access vs. refresh tokens', 'httpOnly / Secure / SameSite cookies', 'token expiry and rotation'],
    resources: [
      { title: 'Introduction to JSON Web Tokens', url: 'https://jwt.io/introduction', source: 'jwt.io' },
      { title: 'RFC 7519: JSON Web Token', url: 'https://www.rfc-editor.org/rfc/rfc7519', source: 'IETF' },
      { title: 'Password Storage Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html', source: 'OWASP' },
    ],
    exercises: [
      'Add POST /auth/register and POST /auth/login that hash passwords and return a 15-minute access token.',
      'Add a refresh token in an httpOnly cookie with POST /auth/refresh and POST /auth/logout that invalidates it.',
      'Write an auth middleware that verifies the bearer token and attaches the user to req.',
    ],
    interviewQuestions: [
      'What are the three parts of a JWT and what does the signature guarantee?',
      'Where should a web app store access and refresh tokens, and why?',
      'How do you revoke a JWT before it expires?',
    ],
    outcome: 'You can build a secure login flow with hashed passwords and access/refresh tokens.',
    completionCriteria: [
      'Protected routes return 401 without a valid token and succeed after login.',
      'You can explain the refresh-token flow and cookie flags without notes.',
    ],
  },
  'm3-w2-rbac': {
    objectives: [
      'Model roles and permissions for an API.',
      'Enforce authorization in middleware and test the access rules.',
    ],
    concepts: ['authentication vs. authorization', 'roles vs. permissions', 'deny by default', 'resource ownership checks', '401 vs. 403'],
    resources: [
      { title: 'Authorization Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html', source: 'OWASP' },
      { title: 'REST Security Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html', source: 'OWASP' },
    ],
    exercises: [
      'Write requireRole(...roles) and requirePermission(perm) middleware and apply them to admin routes.',
      'Add an ownership check so users can edit only their own notes while admins can edit any, and test both cases.',
    ],
    interviewQuestions: [
      'What is the difference between authentication and authorization?',
      'How would you design RBAC for an app with admin, editor and viewer roles?',
      'Why is checking the role alone not enough for "edit my own post"?',
    ],
    outcome: 'You can protect API routes with role and ownership rules that default to deny.',
    completionCriteria: [
      'A viewer gets 403 on write routes and an owner can edit only their own records.',
      'You can explain 401 vs. 403 and deny-by-default without notes.',
    ],
  },

  // ── Week 3: PostgreSQL ──────────────────────────────────────────────────
  'm3-w3-postgresql': {
    objectives: [
      'Install PostgreSQL and use psql to create databases and tables.',
      'Choose appropriate data types and constraints for a table.',
      'Use transactions to keep multi-step writes consistent.',
    ],
    concepts: ['psql basics', 'data types (text, integer, numeric, timestamptz, uuid, jsonb)', 'NOT NULL / UNIQUE / CHECK', 'primary keys', 'BEGIN / COMMIT / ROLLBACK', 'ACID'],
    resources: [
      { title: 'PostgreSQL Tutorial', url: 'https://www.postgresql.org/docs/current/tutorial.html', source: 'PostgreSQL' },
      { title: 'Constraints', url: 'https://www.postgresql.org/docs/current/ddl-constraints.html', source: 'PostgreSQL' },
      { title: 'Transactions', url: 'https://www.postgresql.org/docs/current/tutorial-transactions.html', source: 'PostgreSQL' },
    ],
    exercises: [
      'Create a users table with uuid primary key, unique email, CHECK on role and created_at timestamptz default now().',
      'Write a transaction that transfers credits between two accounts and rolls back if a balance would go negative.',
    ],
    interviewQuestions: [
      'What does ACID mean? Give an example of each property.',
      'When would you use jsonb instead of separate columns?',
      'What is the difference between a primary key and a unique constraint?',
    ],
    outcome: 'You can create well-constrained tables and run safe transactions in PostgreSQL.',
    completionCriteria: [
      'You can create a table with keys and constraints in psql without notes.',
      'Your transfer transaction never leaves data in a half-updated state.',
    ],
  },
  'm3-w3-sql-queries': {
    objectives: [
      'Write SELECT queries with JOINs, GROUP BY and HAVING.',
      'Use subqueries, CTEs and window functions for reporting queries.',
    ],
    concepts: ['INNER vs. LEFT JOIN', 'GROUP BY / HAVING', 'subqueries', 'WITH (CTEs)', 'window functions (ROW_NUMBER, RANK, SUM OVER)', 'parameterised queries'],
    resources: [
      { title: 'Queries', url: 'https://www.postgresql.org/docs/current/queries.html', source: 'PostgreSQL' },
      { title: 'Window Functions tutorial', url: 'https://www.postgresql.org/docs/current/tutorial-window.html', source: 'PostgreSQL' },
      { title: 'SQL Injection Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html', source: 'OWASP' },
    ],
    exercises: [
      'Using users and orders tables, write queries for: total spend per user, users with no orders, and the top 3 customers.',
      'Use a window function to return each user\'s latest order, then rewrite it with a CTE.',
      'Connect Node to Postgres with the pg driver and run a parameterised query from an Express route.',
    ],
    interviewQuestions: [
      'What is the difference between WHERE and HAVING?',
      'Explain INNER JOIN vs. LEFT JOIN with an example.',
      'How would you find the second-highest salary per department?',
      'How do parameterised queries prevent SQL injection?',
    ],
    outcome: 'You can answer realistic reporting questions with SQL and run them safely from Node.',
    completionCriteria: [
      'You can write a JOIN + GROUP BY query and a window-function query without notes.',
      'Your Express route uses placeholders ($1, $2), never string concatenation.',
    ],
  },
  'm3-w3-relationships': {
    objectives: [
      'Model one-to-many and many-to-many relationships with foreign keys.',
      'Choose the right ON DELETE behaviour for each relationship.',
    ],
    concepts: ['foreign keys', 'one-to-many', 'many-to-many join tables', 'ON DELETE CASCADE / SET NULL / RESTRICT', 'composite keys'],
    resources: [
      { title: 'Foreign Keys tutorial', url: 'https://www.postgresql.org/docs/current/tutorial-fk.html', source: 'PostgreSQL' },
      { title: 'Joins Between Tables', url: 'https://www.postgresql.org/docs/current/tutorial-join.html', source: 'PostgreSQL' },
    ],
    exercises: [
      'Model users, posts and tags with a post_tags join table and a composite primary key.',
      'Write queries for "all posts with their tags" and "posts having tag X", and test what ON DELETE CASCADE removes.',
    ],
    interviewQuestions: [
      'How do you model a many-to-many relationship in SQL?',
      'When would you use ON DELETE CASCADE versus RESTRICT?',
      'What is the N+1 query problem and how do you avoid it?',
    ],
    outcome: 'You can model related data with foreign keys and query it efficiently.',
    completionCriteria: [
      'You can draw and create a many-to-many schema without notes.',
      'You can explain the delete behaviour you chose for each foreign key.',
    ],
  },
  'm3-w3-database-design': {
    objectives: [
      'Normalise a schema to third normal form and know when to denormalise.',
      'Plan indexes from real query patterns and verify them with EXPLAIN.',
      'Manage schema changes with versioned migrations.',
    ],
    concepts: ['1NF / 2NF / 3NF', 'B-tree indexes', 'composite index column order', 'EXPLAIN ANALYZE', 'migrations (up/down)'],
    resources: [
      { title: 'Indexes', url: 'https://www.postgresql.org/docs/current/indexes.html', source: 'PostgreSQL' },
      { title: 'Using EXPLAIN', url: 'https://www.postgresql.org/docs/current/using-explain.html', source: 'PostgreSQL' },
    ],
    exercises: [
      'Design the schema (tables, keys, constraints) for the month 3 backend project and write it as migration files.',
      'Seed 100k rows, run EXPLAIN ANALYZE on a slow filter query, add an index and compare the plans.',
    ],
    interviewQuestions: [
      'What is normalisation and when would you deliberately denormalise?',
      'How does an index speed up reads, and what does it cost?',
      'How would you add a NOT NULL column to a large production table safely?',
    ],
    outcome: 'You can design a normalised schema with indexes and migrations for a real application.',
    completionCriteria: [
      'Your project schema exists as runnable migrations.',
      'You can read an EXPLAIN plan and say whether an index was used.',
    ],
  },

  // ── Week 4: Redis, caching, real-time and project ───────────────────────
  'm3-w4-redis': {
    objectives: [
      'Run Redis locally and use its core data structures from Node.',
      'Use TTLs to expire keys automatically.',
    ],
    concepts: ['strings, hashes, lists, sets, sorted sets', 'EXPIRE / TTL', 'atomic INCR', 'in-memory persistence trade-offs'],
    resources: [
      { title: 'Understand Redis data types', url: 'https://redis.io/docs/latest/develop/data-types/', source: 'Redis' },
      { title: 'EXPIRE command', url: 'https://redis.io/docs/latest/commands/expire/', source: 'Redis' },
    ],
    exercises: [
      'Use redis-cli to store a user as a hash, a leaderboard as a sorted set and a session key with a 30-minute TTL.',
      'Build a fixed-window rate limiter middleware in Express using INCR and EXPIRE.',
    ],
    interviewQuestions: [
      'Why is Redis fast, and what are the trade-offs of keeping data in memory?',
      'Which Redis data structure would you use for a leaderboard, and why?',
      'How would you implement rate limiting with Redis?',
    ],
    outcome: 'You can use Redis data structures and TTLs to solve common backend problems.',
    completionCriteria: [
      'Your Redis rate limiter returns 429 after the limit is reached.',
      'You can pick the right Redis type for three use cases without notes.',
    ],
  },
  'm3-w4-caching': {
    objectives: [
      'Implement the cache-aside pattern for an expensive API endpoint.',
      'Choose an invalidation strategy and set correct HTTP caching headers.',
    ],
    concepts: ['cache-aside', 'TTL vs. explicit invalidation', 'cache stampede', 'Cache-Control', 'ETag and 304 Not Modified'],
    resources: [
      { title: 'HTTP caching', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching', source: 'MDN' },
      { title: 'Cache-Control header', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Cache-Control', source: 'MDN' },
    ],
    exercises: [
      'Add cache-aside with Redis to GET /api/posts/:id and invalidate the key on update and delete.',
      'Return Cache-Control and ETag headers from a public endpoint and verify the 304 response with curl.',
    ],
    interviewQuestions: [
      'Explain the cache-aside pattern and its consistency risks.',
      'How do you invalidate a cache when the underlying data changes?',
      'What is the difference between Cache-Control: no-cache and no-store?',
    ],
    outcome: 'You can speed up read-heavy endpoints with caching without serving stale data for long.',
    completionCriteria: [
      'A repeated request is served from cache and an update clears it.',
      'You can explain cache invalidation trade-offs without notes.',
    ],
  },
  'm3-w4-websockets': {
    objectives: [
      'Explain how WebSockets differ from HTTP polling and server-sent events.',
      'Build a real-time feature with Socket.IO rooms and authentication.',
    ],
    concepts: ['WebSocket handshake', 'full-duplex messaging', 'Socket.IO rooms and namespaces', 'auth on connect', 'scaling with a Redis adapter'],
    resources: [
      { title: 'The WebSocket API', url: 'https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API', source: 'MDN' },
      { title: 'Socket.IO documentation', url: 'https://socket.io/docs/v4/', source: 'Socket.IO' },
      { title: 'RFC 6455: The WebSocket Protocol', url: 'https://www.rfc-editor.org/rfc/rfc6455', source: 'IETF' },
    ],
    exercises: [
      'Build a Socket.IO chat with per-project rooms where messages are broadcast only to that room.',
      'Verify the JWT during the connection handshake and reject unauthenticated sockets.',
    ],
    interviewQuestions: [
      'When would you use WebSockets instead of polling or server-sent events?',
      'How do you scale WebSocket servers across multiple instances?',
      'How do you authenticate a WebSocket connection?',
    ],
    outcome: 'You can add authenticated real-time updates to an API and explain how to scale them.',
    completionCriteria: [
      'Two browser tabs in the same room receive each other\'s messages; other rooms do not.',
      'You can explain sticky sessions and the Redis adapter in one minute.',
    ],
  },
  'm3-w4-backend-project': {
    objectives: [
      'Build a REST API with auth, PostgreSQL, Redis caching and tests.',
      'Apply security basics: validation, hashed passwords, parameterised queries and rate limiting.',
      'Document the API and explain its design decisions.',
    ],
    concepts: ['layered architecture', 'migrations and seeds', 'integration tests', 'environment config', 'security checklist', 'README and API docs'],
    resources: [
      { title: 'Production best practices: security', url: 'https://expressjs.com/en/advanced/best-practice-security.html', source: 'Express' },
      { title: 'REST Security Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html', source: 'OWASP' },
    ],
    exercises: [
      'Build a task-manager API: auth (access + refresh), projects/tasks CRUD with RBAC, Postgres migrations and Redis caching for list endpoints.',
      'Write integration tests for login, a protected route (401/403/200) and one cached endpoint.',
      'Write a README with setup steps, an endpoint table and a short "design decisions" section.',
    ],
    interviewQuestions: [
      'Walk me through the architecture of your backend project.',
      'What security measures did you add, and what would you add for production?',
      'How did you design your database schema and indexes?',
    ],
    outcome: 'You have a portfolio-ready backend API that you can demo and defend in an interview.',
    completionCriteria: [
      'The API runs from a fresh clone using only the README.',
      'Tests for auth and authorization pass.',
      'You can explain the project in two minutes without notes.',
    ],
  },
}

export const MONTH_3_DRILLS: Record<number, InterviewDrill> = {
  1: {
    focus: 'Node runtime and Express basics',
    questions: [
      'Explain the Node.js event loop and the difference between process.nextTick and setImmediate.',
      'What is the difference between CommonJS and ES modules?',
      'What is a closure in JavaScript, and where do Express middleware factories use one?',
    ],
    codingProblem: 'Implement a minimal Express-style app object with use(fn) and handle(req, res) that runs middleware in order via next() and skips to error handlers when next(err) is called.',
    dsa: {
      topic: 'Binary search',
      problem: { title: 'Binary Search', url: 'https://leetcode.com/problems/binary-search/', source: 'LeetCode' },
    },
    projectPitch: 'In 2 minutes, explain a past project\'s backend: what it does, its main API endpoints and why you chose Node/Express (or what you would choose now).',
  },
  2: {
    focus: 'REST design, middleware and authentication',
    questions: [
      'How does JWT authentication work, and where would you store the tokens in a web app?',
      'When do you return 401 versus 403?',
      'What is the difference between Promise.all and Promise.allSettled, and when would an API use each?',
    ],
    codingProblem: 'Implement an in-memory fixed-window rate limiter middleware that allows N requests per IP per minute and returns 429 with a Retry-After header.',
    dsa: {
      topic: 'Linked lists',
      problem: { title: 'Reverse Linked List', url: 'https://leetcode.com/problems/reverse-linked-list/', source: 'LeetCode' },
    },
    projectPitch: 'Explain your auth flow end to end: registration, login, token refresh and logout, and one security trade-off you made (e.g. cookies vs. localStorage).',
  },
  3: {
    focus: 'SQL, data modelling and query performance',
    questions: [
      'Explain INNER vs. LEFT JOIN and write a query that finds users with no orders.',
      'What is an index, and when can it make performance worse?',
      'How do parameterised queries prevent SQL injection?',
    ],
    codingProblem: 'Implement retryWithBackoff(fn, { retries, baseMs }) that retries a failing async function with exponential backoff plus jitter and rethrows the last error.',
    dsa: {
      topic: 'Trees and recursion',
      problem: { title: 'Maximum Depth of Binary Tree', url: 'https://leetcode.com/problems/maximum-depth-of-binary-tree/', source: 'LeetCode' },
    },
    projectPitch: 'Sketch and explain your project\'s data model: the main tables, their relationships, one index you added and why.',
  },
  4: {
    focus: 'Caching, real-time and backend project walkthrough',
    questions: [
      'Explain the cache-aside pattern and how you handle invalidation.',
      'How would you scale a WebSocket server across multiple instances?',
      'What does the event loop do while an await is waiting on a database query?',
    ],
    codingProblem: 'Implement an in-memory TTL cache class with get, set(key, value, ttlMs) and delete, where expired entries are never returned.',
    dsa: {
      topic: 'Hash map + linked list design',
      problem: { title: 'LRU Cache', url: 'https://leetcode.com/problems/lru-cache/', source: 'LeetCode' },
    },
    projectPitch: 'Give a 3-minute walkthrough of your backend project: API design, data model, auth and security choices, caching, and what you would change for production scale.',
  },
}
