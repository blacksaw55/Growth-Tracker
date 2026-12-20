/** Month 4 study guides and weekly interview drills (static seed content). */
import type { InterviewDrill, TopicGuide } from '@/types/learning'

export const MONTH_4_GUIDES: Record<string, TopicGuide> = {
  // ── Week 1: Full-stack integration ────────────────────────────────────────
  'm4-w1-fullstack-architecture': {
    objectives: [
      'Compare a monorepo with separate client and server repositories for a small team.',
      'Design an API contract and share request/response types between client and server.',
      'Plan local, staging and production environments for one app.',
    ],
    concepts: ['Monorepo and workspaces', 'API contract', 'Shared types package', 'TypeScript project references', 'Environment parity'],
    resources: [
      { title: 'Project References', url: 'https://www.typescriptlang.org/docs/handbook/project-references.html', source: 'TypeScript' },
      { title: 'npm workspaces', url: 'https://docs.npmjs.com/cli/using-npm/workspaces', source: 'npm' },
      { title: 'The Twelve-Factor App', url: 'https://12factor.net/', source: 'Twelve-Factor' },
    ],
    exercises: [
      'Set up an npm-workspaces monorepo with apps/client, apps/server and packages/shared, and import a shared User type in both apps.',
      'Write the API contract for a tasks resource (routes, status codes, error shape) as TypeScript types in packages/shared.',
    ],
    interviewQuestions: [
      'When would you choose a monorepo over separate repositories, and what are the costs?',
      'How do you keep frontend and backend types in sync without duplicating them?',
      'What belongs in a consistent API error format, and why does it matter for the client?',
    ],
    outcome: 'You can lay out a full-stack TypeScript project and defend the structure in an interview.',
    completionCriteria: [
      'Client and server both compile against one shared types package.',
      'You can sketch the folder layout and request flow on paper without notes.',
    ],
  },
  'm4-w1-react-node': {
    objectives: [
      'Build a typed fetch client that the React app uses for every API call.',
      'Handle loading, error and empty states consistently across screens.',
      'Configure CORS or a dev proxy so the client talks to the Node API locally.',
    ],
    concepts: ['Fetch API and AbortController', 'CORS and preflight', 'Vite dev proxy', 'Typed API client', 'Race conditions in effects'],
    resources: [
      { title: 'Using the Fetch API', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch', source: 'MDN' },
      { title: 'Cross-Origin Resource Sharing (CORS)', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS', source: 'MDN' },
      { title: 'Synchronizing with Effects', url: 'https://react.dev/learn/synchronizing-with-effects', source: 'React' },
    ],
    exercises: [
      'Write an apiClient<T>() wrapper around fetch that parses JSON, throws a typed ApiError on non-2xx and accepts an AbortSignal.',
      'Build a tasks list page that uses the client, cancels the request on unmount and shows loading, error and empty states.',
      'Add a create-task form with optimistic update and rollback when the server returns an error.',
    ],
    interviewQuestions: [
      'What is a CORS preflight request and when does the browser send one?',
      'How do you avoid a race condition when a component fetches data in useEffect?',
      'Where should validation live: client, server or both? Why?',
    ],
    outcome: 'You can connect a React client to a Node API with typed, cancellable and error-safe requests.',
    completionCriteria: [
      'Every API call in the client goes through one typed wrapper.',
      'You can explain CORS and the effect cleanup race fix without notes.',
    ],
  },
  'm4-w1-auth-integration': {
    objectives: [
      'Implement login, logout and protected routes across client and server.',
      'Choose between httpOnly cookies and bearer tokens and justify the choice.',
      'Implement access-token refresh without logging the user out mid-session.',
    ],
    concepts: ['httpOnly, Secure and SameSite cookies', 'Access vs. refresh tokens', 'Token rotation', 'Protected routes', 'CSRF'],
    resources: [
      { title: 'Using HTTP cookies', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies', source: 'MDN' },
      { title: 'Session Management Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html', source: 'OWASP' },
      { title: 'Authentication Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html', source: 'OWASP' },
    ],
    exercises: [
      'Add login and logout endpoints that set and clear an httpOnly refresh-token cookie and return a short-lived access token.',
      'Build a ProtectedRoute component and an AuthProvider that restores the session on page load.',
      'Make the API client retry once after a 401 by calling /refresh, sharing a single in-flight refresh promise across parallel requests.',
    ],
    interviewQuestions: [
      'Where would you store a JWT in the browser and what are the XSS/CSRF trade-offs?',
      'How does refresh-token rotation detect a stolen token?',
      'How do you stop five parallel requests from triggering five token refreshes?',
    ],
    outcome: 'You can ship end-to-end authentication and explain its security trade-offs.',
    completionCriteria: [
      'Refreshing the page keeps you logged in; logout invalidates the refresh token.',
      'You can draw the login and refresh sequence diagram without notes.',
    ],
  },

  // ── Week 2: Docker, config and deployment ─────────────────────────────────
  'm4-w2-docker': {
    objectives: [
      'Explain images, containers, layers, volumes and networks.',
      'Write a small production Dockerfile for the Node API.',
      'Run the API and PostgreSQL together with docker compose.',
    ],
    concepts: ['Image vs. container', 'Layer caching', 'Multi-stage builds', 'Volumes', 'Compose networking and service names'],
    resources: [
      { title: 'Get started', url: 'https://docs.docker.com/get-started/', source: 'Docker' },
      { title: 'Dockerfile reference', url: 'https://docs.docker.com/reference/dockerfile/', source: 'Docker' },
      { title: 'Docker Compose', url: 'https://docs.docker.com/compose/', source: 'Docker' },
    ],
    exercises: [
      'Write a multi-stage Dockerfile for the API (build with dev dependencies, run with production dependencies as a non-root user) and add a .dockerignore.',
      'Create a compose.yaml with api, postgres (named volume) and redis services, and connect the API using service names.',
      'Reorder Dockerfile instructions so a code-only change rebuilds in seconds, and note the before/after build time.',
    ],
    interviewQuestions: [
      'What is the difference between an image and a container?',
      'Why does instruction order in a Dockerfile affect build speed?',
      'How does data survive a container restart, and what is the difference between a volume and a bind mount?',
    ],
    outcome: 'You can containerise a Node + PostgreSQL app and run it with one command.',
    completionCriteria: [
      'docker compose up starts the full stack on a clean machine.',
      'You can explain layer caching and multi-stage builds without notes.',
    ],
  },
  'm4-w2-env-config': {
    objectives: [
      'Separate config from code using environment variables.',
      'Validate configuration at startup and fail fast on missing values.',
      'Explain what may and may not be exposed to the browser bundle.',
    ],
    concepts: ['Twelve-factor config', 'process.env', 'Vite env variables and modes', 'Secrets management', 'Fail-fast validation'],
    resources: [
      { title: 'III. Config', url: 'https://12factor.net/config', source: 'Twelve-Factor' },
      { title: 'Env Variables and Modes', url: 'https://vite.dev/guide/env-and-mode', source: 'Vite' },
      { title: 'Secrets Management Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html', source: 'OWASP' },
    ],
    exercises: [
      'Write a config.ts for the server that reads process.env, validates it with a schema and exports a typed, frozen config object.',
      'Add .env.example files for client and server and confirm the client only reads VITE_-prefixed variables.',
    ],
    interviewQuestions: [
      'Why should config live in the environment instead of in the code?',
      'Is an API key in a VITE_ variable secret? Why or why not?',
      'How would you rotate a leaked database password with minimal downtime?',
    ],
    outcome: 'You can configure an app per environment without leaking secrets.',
    completionCriteria: [
      'The server refuses to start with a clear message when a required variable is missing.',
      'No secret is committed to git or bundled into the client build.',
    ],
  },
  'm4-w2-deployment': {
    objectives: [
      'Set up a CI pipeline that type-checks, tests and builds on every push.',
      'Deploy the full-stack app and run database migrations safely.',
      'Write a production checklist covering health checks, logs and rollback.',
    ],
    concepts: ['Continuous integration', 'Build artifacts', 'Migrations in deploys', 'Health checks', 'Rollback strategy'],
    resources: [
      { title: 'GitHub Actions documentation', url: 'https://docs.github.com/en/actions', source: 'GitHub' },
      { title: 'Docker Compose', url: 'https://docs.docker.com/compose/', source: 'Docker' },
    ],
    exercises: [
      'Write a GitHub Actions workflow that installs, type-checks, tests and builds client and server on every push.',
      'Add a /health endpoint that checks the database connection, and run migrations as a separate step before the new version starts.',
      'Deploy the app to a host of your choice and write a one-page production checklist including how to roll back.',
    ],
    interviewQuestions: [
      'How do you deploy a database migration without downtime?',
      'What is the difference between liveness and readiness checks?',
      'Walk me through what happens from git push to the code running in production.',
    ],
    outcome: 'You can take an app from a git push to a running production deployment.',
    completionCriteria: [
      'CI fails the build on a type error or failing test.',
      'The app is reachable at a public URL and you can describe the rollback steps without notes.',
    ],
  },

  // ── Week 3: AI features ───────────────────────────────────────────────────
  'm4-w3-llm-apis': {
    objectives: [
      'Call an LLM API from the server with system prompts and message history.',
      'Stream responses to the browser and render tokens as they arrive.',
      'Estimate and control token usage and cost.',
    ],
    concepts: ['Messages API', 'System prompt', 'Streaming (server-sent events)', 'Tokens and context window', 'Rate limits and retries'],
    resources: [
      { title: 'Claude documentation', url: 'https://docs.anthropic.com/en/docs/', source: 'Anthropic' },
      { title: 'Using server-sent events', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events', source: 'MDN' },
      { title: 'Streams API', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Streams_API', source: 'MDN' },
    ],
    exercises: [
      'Add a POST /api/chat endpoint that keeps the API key on the server and forwards a conversation to the LLM.',
      'Stream the response to React and render text incrementally, with a Stop button that aborts the request.',
    ],
    interviewQuestions: [
      'Why must LLM calls go through your backend instead of the browser?',
      'How would you stream model output to a client, and what happens if the user disconnects?',
      'How would you limit cost per user in an AI feature?',
    ],
    outcome: 'You can add a streaming chat feature to a full-stack app safely.',
    completionCriteria: [
      'Responses stream into the UI and can be cancelled mid-way.',
      'You can explain tokens, context windows and cost control without notes.',
    ],
  },
  'm4-w3-structured-outputs': {
    objectives: [
      'Prompt a model to return JSON that matches a defined schema.',
      'Validate model output at runtime and recover from invalid responses.',
    ],
    concepts: ['JSON Schema', 'Runtime validation with Zod', 'Parse, validate, retry', 'Type inference from schemas'],
    resources: [
      { title: 'Getting started step-by-step', url: 'https://json-schema.org/learn/getting-started-step-by-step', source: 'JSON Schema' },
      { title: 'Zod documentation', url: 'https://zod.dev', source: 'Zod' },
    ],
    exercises: [
      'Build an endpoint that extracts { title, dueDate, priority } from free text and validates the model output with a Zod schema.',
      'Add one automatic retry that sends the validation error back to the model, then return a typed 422 if it still fails.',
    ],
    interviewQuestions: [
      'Why is TypeScript alone not enough to trust JSON from an API or a model?',
      'How do you handle a model response that fails schema validation?',
    ],
    outcome: 'You can turn unstructured model output into validated, typed data.',
    completionCriteria: [
      'Invalid model output never reaches the database or the UI.',
      'You can write a Zod schema and infer its TypeScript type without notes.',
    ],
  },
  'm4-w3-tool-calling': {
    objectives: [
      'Define tools with names, descriptions and input schemas.',
      'Implement the tool-use loop: model requests a tool, server runs it, result goes back.',
      'Add guardrails such as a step limit and input validation.',
    ],
    concepts: ['Tool definitions', 'Tool-use loop', 'Agent step limit', 'Validating tool inputs', 'Least-privilege tools'],
    resources: [
      { title: 'Claude documentation', url: 'https://docs.anthropic.com/en/docs/', source: 'Anthropic' },
      { title: 'Getting started step-by-step', url: 'https://json-schema.org/learn/getting-started-step-by-step', source: 'JSON Schema' },
    ],
    exercises: [
      'Define two tools (searchTasks and createTask) backed by your database and expose them to the model.',
      'Write the agent loop that executes tool calls, appends results and stops after a final answer or five steps.',
      'Log every tool call with inputs, duration and errors, and reject inputs that fail validation.',
    ],
    interviewQuestions: [
      'Explain how tool calling works between the model and your server.',
      'How do you stop an agent from looping forever or calling a dangerous tool?',
      'How would you test an agent loop without calling the real model?',
    ],
    outcome: 'You can build a small, safe agent that acts on your own app data.',
    completionCriteria: [
      'The agent answers a question that needs at least one tool call.',
      'You can describe the tool-use message flow without notes.',
    ],
  },
  'm4-w3-rag': {
    objectives: [
      'Explain embeddings, chunking and similarity search.',
      'Build a basic RAG pipeline over your own documents with pgvector.',
      'Ground answers in retrieved chunks and cite sources.',
    ],
    concepts: ['Embeddings', 'Chunking and overlap', 'Cosine similarity', 'pgvector indexes', 'Grounding and citations'],
    resources: [
      { title: 'pgvector', url: 'https://github.com/pgvector/pgvector', source: 'GitHub' },
      { title: 'Claude documentation', url: 'https://docs.anthropic.com/en/docs/', source: 'Anthropic' },
      { title: 'PostgreSQL documentation', url: 'https://www.postgresql.org/docs/current/', source: 'PostgreSQL' },
    ],
    exercises: [
      'Write an ingest script that splits markdown files into overlapping chunks, embeds them and stores them in a pgvector table.',
      'Add a /api/ask endpoint that retrieves the top 5 chunks by cosine distance and answers only from them, returning source ids.',
      'Create 10 test questions and record whether the right chunk is retrieved for each.',
    ],
    interviewQuestions: [
      'What is RAG and when is it better than fine-tuning?',
      'How do chunk size and overlap affect retrieval quality?',
      'How would you evaluate whether your RAG system gives correct answers?',
    ],
    outcome: 'You can build and evaluate a basic RAG feature on PostgreSQL.',
    completionCriteria: [
      'Answers cite the chunks they used, and the app says "I don\'t know" when nothing relevant is found.',
      'You can explain the ingest and query pipeline without notes.',
    ],
  },

  // ── Week 4: Interview readiness and final project ─────────────────────────
  'm4-w4-dsa': {
    objectives: [
      'Revise the core patterns: hashing, two pointers, sliding window, trees and graphs.',
      'Solve medium problems under a time limit while explaining your thinking aloud.',
    ],
    concepts: ['Hash maps', 'Two pointers and sliding window', 'Tree traversal', 'BFS and DFS', 'Big-O analysis'],
    resources: [
      { title: 'NeetCode roadmap', url: 'https://neetcode.io/roadmap', source: 'NeetCode' },
      { title: 'Number of Islands', url: 'https://leetcode.com/problems/number-of-islands/', source: 'LeetCode' },
    ],
    exercises: [
      'Solve three timed problems (25 minutes each) from different roadmap categories, speaking your approach out loud.',
      'Re-solve one problem you previously failed and write its pattern on a flashcard.',
    ],
    interviewQuestions: [
      'What is the time and space complexity of your solution, and can you improve it?',
      'When would you use BFS instead of DFS?',
    ],
    outcome: 'You can solve common medium problems within interview time while communicating clearly.',
    completionCriteria: [
      'You solved at least two of three timed problems within 25 minutes.',
      'You can name the pattern for each roadmap category without notes.',
    ],
  },
  'm4-w4-system-design': {
    objectives: [
      'Explain scalability basics: load balancing, caching, queues and replication.',
      'Run a 45-minute system design answer with requirements, estimates, design and trade-offs.',
    ],
    concepts: ['Horizontal vs. vertical scaling', 'Load balancers', 'Caching layers', 'Message queues', 'CAP and consistency trade-offs'],
    resources: [
      { title: 'The System Design Primer', url: 'https://github.com/donnemartin/system-design-primer', source: 'GitHub' },
    ],
    exercises: [
      'Design a URL shortener on paper: requirements, capacity estimate, API, data model and scaling plan.',
      'Redraw your own final project architecture for 100x traffic and list what breaks first.',
    ],
    interviewQuestions: [
      'How would you design a URL shortener?',
      'Where would you add a cache in a typical web app and how do you invalidate it?',
      'When would you introduce a message queue?',
    ],
    outcome: 'You can lead a structured junior-to-mid level system design conversation.',
    completionCriteria: [
      'You can draw a scalable web architecture with load balancer, cache, database and queue without notes.',
      'You can name a trade-off for every component you add.',
    ],
  },
  'm4-w4-interview-prep': {
    objectives: [
      'Practise a 2-minute and a 10-minute walkthrough of your best project.',
      'Prepare STAR answers for common behavioural questions.',
    ],
    concepts: ['STAR method', 'Project walkthrough', 'Mock interviews', 'Questions to ask the interviewer'],
    resources: [
      { title: 'NeetCode roadmap', url: 'https://neetcode.io/roadmap', source: 'NeetCode' },
      { title: 'The System Design Primer', url: 'https://github.com/donnemartin/system-design-primer', source: 'GitHub' },
    ],
    exercises: [
      'Record yourself giving a 2-minute project pitch, watch it and rewrite the weakest part.',
      'Write five STAR stories (conflict, failure, ownership, tight deadline, learning something fast).',
    ],
    interviewQuestions: [
      'Tell me about yourself.',
      'Describe a bug that was hard to find and how you fixed it.',
      'Tell me about a technical decision you would make differently today.',
    ],
    outcome: 'You can answer behavioural and project questions confidently and concisely.',
    completionCriteria: [
      'You completed one full mock interview (coding + project + behavioural).',
      'You can give your project pitch in under 2 minutes without notes.',
    ],
  },
  'm4-w4-final-project': {
    objectives: [
      'Ship a polished full-stack + AI project with auth, a database and one AI feature.',
      'Make the project portfolio-ready with a README, live demo and tests.',
    ],
    concepts: ['Scope control', 'README and architecture diagram', 'Error and empty states', 'Basic tests', 'Accessibility basics'],
    resources: [
      { title: 'GitHub Actions documentation', url: 'https://docs.github.com/en/actions', source: 'GitHub' },
      { title: 'Accessibility', url: 'https://developer.mozilla.org/en-US/docs/Web/Accessibility', source: 'MDN' },
    ],
    exercises: [
      'Cut the scope to one core flow plus one AI feature and finish it end to end with loading, error and empty states.',
      'Write a README with setup steps, an architecture diagram, trade-offs and a link to the live demo.',
      'Add tests for the two most important API endpoints and run them in CI.',
    ],
    interviewQuestions: [
      'Walk me through the architecture of your project.',
      'What was the hardest bug you hit and how did you fix it?',
      'What would you change if this project had 10,000 users?',
    ],
    outcome: 'You have a deployed portfolio project you can demo and defend in an interview.',
    completionCriteria: [
      'The project is live, CI is green and the README explains how to run it.',
      'You can demo it and explain every architecture decision without notes.',
    ],
  },
}

export const MONTH_4_DRILLS: Record<number, InterviewDrill> = {
  1: {
    focus: 'Full-stack request flow and authentication',
    questions: [
      'What happens, step by step, between a React button click and a row being saved in PostgreSQL?',
      'Explain the event loop and why a slow synchronous function blocks every request in Node.',
      'How do httpOnly cookies protect tokens, and what extra protection do they need against CSRF?',
    ],
    codingProblem: 'Implement a typed fetch client with a timeout, AbortSignal support and up to 3 retries with exponential backoff for 5xx responses, without libraries.',
    dsa: {
      topic: 'Graphs (BFS/DFS on grids)',
      problem: { title: 'Number of Islands', url: 'https://leetcode.com/problems/number-of-islands/', source: 'LeetCode' },
    },
    projectPitch: 'Explain your backend project as in a mock interview: architecture, auth flow, how it would scale, one failure you handled and what you would do differently.',
  },
  2: {
    focus: 'Shipping to production',
    questions: [
      'How would you deploy a schema change without downtime?',
      'What is the difference between useMemo and useCallback, and when is neither needed?',
      'How do you debug a container that exits immediately after starting?',
    ],
    codingProblem: 'Implement a token-bucket rate limiter as Express-style middleware keyed by IP, without libraries.',
    dsa: {
      topic: 'Sorting and intervals',
      problem: { title: 'Merge Intervals', url: 'https://leetcode.com/problems/merge-intervals/', source: 'LeetCode' },
    },
    projectPitch: 'Walk through how your app goes from git push to production: CI, Docker, config, migrations, monitoring, and how you would roll back a bad release.',
  },
  3: {
    focus: 'AI features in a full-stack app',
    questions: [
      'How would you stream an LLM response from Node to React, and handle the user cancelling?',
      'How do you make an AI feature reliable when the model output is non-deterministic?',
      'What is the difference between a Promise and an async iterator, and when would you use for await?',
    ],
    codingProblem: 'Implement a streaming parser that reads a ReadableStream of server-sent events and yields each complete data payload, handling events split across chunks.',
    dsa: {
      topic: 'Heaps / priority queues',
      problem: { title: 'Kth Largest Element in an Array', url: 'https://leetcode.com/problems/kth-largest-element-in-an-array/', source: 'LeetCode' },
    },
    projectPitch: 'Explain the AI feature you built: why it needs AI, how data flows, how you validate output, cost and latency limits, failure modes and how you evaluated quality.',
  },
  4: {
    focus: 'Full mock interview',
    questions: [
      'Design a simple chat application with message history: components, data model and scaling.',
      'How does React decide what to re-render, and how would you find a slow component?',
      'How would you find and fix a slow PostgreSQL query in production?',
    ],
    codingProblem: 'Implement a tiny in-memory vector search: store embeddings with ids and return the top-k by cosine similarity, without libraries.',
    dsa: {
      topic: 'Dynamic programming',
      problem: { title: 'Coin Change', url: 'https://leetcode.com/problems/coin-change/', source: 'LeetCode' },
    },
    projectPitch: 'Give a full 10-minute walkthrough of your final project: problem, architecture, key trade-offs, scaling to 100x users, a production failure scenario and what you would do differently.',
  },
}
