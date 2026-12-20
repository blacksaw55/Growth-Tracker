/** Month 2 study guides and weekly interview drills (static seed content). */
import type { InterviewDrill, TopicGuide } from '@/types/learning'

export const MONTH_2_GUIDES: Record<string, TopicGuide> = {
  // ── Week 1: React fundamentals ──────────────────────────────────────────
  'm2-w1-react-intro': {
    objectives: [
      'Explain what problem React solves compared with manual DOM updates.',
      'Set up a Vite + React + TypeScript project and understand its folder layout.',
    ],
    concepts: ['Declarative UI', 'Virtual DOM and reconciliation', 'Render and commit', 'Vite dev server and build'],
    resources: [
      { title: 'Quick Start', url: 'https://react.dev/learn', source: 'React' },
      { title: 'Render and Commit', url: 'https://react.dev/learn/render-and-commit', source: 'React' },
      { title: 'Getting Started', url: 'https://vite.dev/guide/', source: 'Vite' },
    ],
    exercises: [
      'Scaffold a react-ts project with Vite, delete the boilerplate and render a "Hello, <name>" component.',
      'Rebuild a counter first with plain DOM APIs, then in React, and list the differences in your notes.',
    ],
    interviewQuestions: [
      'What is the virtual DOM and why does React use it?',
      'What happens between calling setState and the browser updating the screen?',
      'Why would you choose Vite over Create React App today?',
    ],
    outcome: 'You can explain how React renders UI and start a typed React project from scratch.',
    completionCriteria: [
      'You can create and run a Vite + React + TS project without looking up the command.',
      'You can explain render vs. commit in two sentences.',
    ],
  },
  'm2-w1-jsx': {
    objectives: [
      'Write JSX with embedded expressions, conditional rendering and lists.',
      'Explain why list items need stable keys.',
    ],
    concepts: ['JSX compiles to function calls', 'Curly-brace expressions', 'Conditional rendering (&&, ternary)', 'Keys in lists', 'Fragments'],
    resources: [
      { title: 'Writing Markup with JSX', url: 'https://react.dev/learn/writing-markup-with-jsx', source: 'React' },
      { title: 'Conditional Rendering', url: 'https://react.dev/learn/conditional-rendering', source: 'React' },
      { title: 'Rendering Lists', url: 'https://react.dev/learn/rendering-lists', source: 'React' },
    ],
    exercises: [
      'Render a typed array of products as a list with stable keys and a "No products" empty state.',
      'Show an "Out of stock" badge conditionally and explain in a comment why {count && ...} can render 0.',
    ],
    interviewQuestions: [
      'What does JSX compile to?',
      'Why is using the array index as a key a problem when items are reordered?',
      'Why does {items.length && <List />} sometimes render 0?',
    ],
    outcome: 'You can render dynamic, conditional lists in JSX without key warnings or stray values.',
    completionCriteria: [
      'You can render a filtered list with correct keys without notes.',
      'You can explain the index-as-key bug with an example.',
    ],
  },
  'm2-w1-components': {
    objectives: [
      'Build function components and compose them into a page.',
      'Split a UI mock into a component tree with clear responsibilities.',
    ],
    concepts: ['Function components', 'Composition over inheritance', 'Pure rendering', 'Component tree', 'Import/export of components'],
    resources: [
      { title: 'Your First Component', url: 'https://react.dev/learn/your-first-component', source: 'React' },
      { title: 'Keeping Components Pure', url: 'https://react.dev/learn/keeping-components-pure', source: 'React' },
      { title: 'Thinking in React', url: 'https://react.dev/learn/thinking-in-react', source: 'React' },
    ],
    exercises: [
      'Break a profile page into Header, Avatar, StatsList and Footer components in separate files.',
      'Build a reusable Card component that wraps any content via children.',
      'Find and fix an impure component that mutates a module-level variable during render.',
    ],
    interviewQuestions: [
      'What makes a React component "pure" and why does it matter?',
      'How do you decide when to split a component?',
      'Composition vs. inheritance in React — which and why?',
    ],
    outcome: 'You can turn a design into a sensible tree of small, pure, reusable components.',
    completionCriteria: [
      'You can sketch the component tree for a given screen in under 5 minutes.',
      'Your components contain no side effects during render.',
    ],
  },
  'm2-w1-props': {
    objectives: [
      'Pass and type props, including children and optional values with defaults.',
      'Recognise prop drilling and name the ways to avoid it.',
    ],
    concepts: ['Props are read-only', 'Typing props with interfaces', 'children and React.ReactNode', 'Default values via destructuring', 'Prop drilling'],
    resources: [
      { title: 'Passing Props to a Component', url: 'https://react.dev/learn/passing-props-to-a-component', source: 'React' },
      { title: 'Using TypeScript', url: 'https://react.dev/learn/typescript', source: 'React' },
      { title: 'Everyday Types', url: 'https://www.typescriptlang.org/docs/handbook/2/everyday-types.html', source: 'TypeScript Handbook' },
    ],
    exercises: [
      'Build a typed Button with variant: \'primary\' | \'ghost\', an optional size defaulting to \'md\' and children.',
      'Pass a value through three levels of components, then refactor to composition (pass the element as children) to remove the drilling.',
    ],
    interviewQuestions: [
      'Why are props read-only?',
      'What is prop drilling and what are three ways to avoid it?',
      'How do you type a component that accepts children?',
    ],
    outcome: 'You can design typed component APIs and avoid unnecessary prop drilling.',
    completionCriteria: [
      'You can write a typed props interface with optional and union props without notes.',
      'You can show one refactor that removes prop drilling without context.',
    ],
  },
  'm2-w1-state': {
    objectives: [
      'Manage local state immutably and lift it up when siblings need it.',
      'Compute derived values instead of storing duplicate state.',
    ],
    concepts: ['State as a snapshot', 'Immutability', 'Lifting state up', 'Derived state', 'Single source of truth'],
    resources: [
      { title: 'State: A Component\'s Memory', url: 'https://react.dev/learn/state-a-components-memory', source: 'React' },
      { title: 'Sharing State Between Components', url: 'https://react.dev/learn/sharing-state-between-components', source: 'React' },
      { title: 'Choosing the State Structure', url: 'https://react.dev/learn/choosing-the-state-structure', source: 'React' },
    ],
    exercises: [
      'Build a todo list with add, toggle and delete using only immutable updates.',
      'Add a filter (all/active/done) and derive the visible list and remaining count instead of storing them.',
      'Lift the selected item of two sibling panels into their parent so both stay in sync.',
    ],
    interviewQuestions: [
      'Why must you not mutate state directly?',
      'What is derived state and why should you avoid storing it?',
      'When do you lift state up?',
    ],
    outcome: 'You can structure component state minimally and keep siblings in sync.',
    completionCriteria: [
      'Your todo app has no duplicated or derived values in state.',
      'You can explain "state as a snapshot" with a code example.',
    ],
  },
  'm2-w1-events': {
    objectives: [
      'Write typed event handlers and controlled inputs.',
      'Handle form submission without a page reload.',
    ],
    concepts: ['Synthetic events', 'React.ChangeEvent / FormEvent types', 'Controlled vs. uncontrolled inputs', 'preventDefault and stopPropagation'],
    resources: [
      { title: 'Responding to Events', url: 'https://react.dev/learn/responding-to-events', source: 'React' },
      { title: 'Reacting to Input with State', url: 'https://react.dev/learn/reacting-to-input-with-state', source: 'React' },
      { title: '<input> reference', url: 'https://react.dev/reference/react-dom/components/input', source: 'React' },
    ],
    exercises: [
      'Build a controlled sign-up form (name, email, role select) with typed onChange and onSubmit handlers.',
      'Add a nested clickable card with a button inside and use stopPropagation so only the button action fires.',
    ],
    interviewQuestions: [
      'Controlled vs. uncontrolled inputs — trade-offs?',
      'What is a synthetic event?',
      'How do you type an input change handler in TypeScript?',
    ],
    outcome: 'You can build typed, controlled forms that submit without reloading the page.',
    completionCriteria: [
      'You can type change and submit handlers without looking them up.',
      'You can explain event bubbling and when to stop it.',
    ],
  },

  // ── Week 2: Hooks ───────────────────────────────────────────────────────
  'm2-w2-use-state': {
    objectives: [
      'Use functional updates and explain batching.',
      'Update objects and arrays in state correctly.',
    ],
    concepts: ['Functional updater (prev => next)', 'Automatic batching', 'Lazy initial state', 'Updating nested objects', 'Array add/remove/replace patterns'],
    resources: [
      { title: 'useState', url: 'https://react.dev/reference/react/useState', source: 'React' },
      { title: 'Queueing a Series of State Updates', url: 'https://react.dev/learn/queueing-a-series-of-state-updates', source: 'React' },
      { title: 'Updating Arrays in State', url: 'https://react.dev/learn/updating-arrays-in-state', source: 'React' },
    ],
    exercises: [
      'Write a button that calls setCount(count + 1) three times, observe the result, then fix it with functional updates.',
      'Build a shopping cart with add, change quantity and remove on an array of objects, without mutation.',
    ],
    interviewQuestions: [
      'Why does calling setCount(count + 1) three times only add one?',
      'What is batching in React 18+?',
      'When would you use lazy initial state?',
    ],
    outcome: 'You can predict the result of multiple state updates and update complex state safely.',
    completionCriteria: [
      'You can predict the output of a batched update snippet without running it.',
      'Your cart updates never mutate the previous array or objects.',
    ],
  },
  'm2-w2-use-effect': {
    objectives: [
      'Synchronise components with external systems using effects and cleanup.',
      'Identify and remove effects that are not needed.',
    ],
    concepts: ['Dependency array', 'Cleanup functions', 'Strict Mode double-invoke', 'Race conditions in fetches', 'You might not need an effect'],
    resources: [
      { title: 'Synchronizing with Effects', url: 'https://react.dev/learn/synchronizing-with-effects', source: 'React' },
      { title: 'You Might Not Need an Effect', url: 'https://react.dev/learn/you-might-not-need-an-effect', source: 'React' },
      { title: 'useEffect', url: 'https://react.dev/reference/react/useEffect', source: 'React' },
    ],
    exercises: [
      'Fetch a user by id in an effect and prevent stale responses with an ignore flag or AbortController.',
      'Add a window resize listener and an interval clock, each with correct cleanup.',
      'Refactor a component that syncs derived state in an effect so it computes the value during render.',
    ],
    interviewQuestions: [
      'Why does React run effects twice in development Strict Mode?',
      'How do you avoid race conditions when fetching in useEffect?',
      'Give two examples where an effect is the wrong tool.',
      'What happens if you omit the dependency array?',
    ],
    outcome: 'You can write effects that clean up after themselves and avoid unnecessary ones.',
    completionCriteria: [
      'Your fetch effect handles fast id changes without showing stale data.',
      'You can name three "you might not need an effect" cases without notes.',
    ],
  },
  'm2-w2-use-memo': {
    objectives: [
      'Memoise expensive calculations with useMemo.',
      'Measure whether memoisation actually helps before keeping it.',
    ],
    concepts: ['Memoisation', 'Dependency comparison with Object.is', 'Referential stability of objects', 'Measuring with console.time / Profiler'],
    resources: [
      { title: 'useMemo', url: 'https://react.dev/reference/react/useMemo', source: 'React' },
      { title: '<Profiler>', url: 'https://react.dev/reference/react/Profiler', source: 'React' },
    ],
    exercises: [
      'Filter and sort 10,000 generated items on each keystroke, measure with console.time, then add useMemo and compare.',
      'Use useMemo to keep an options object stable for a child that depends on it, and verify with a render log.',
    ],
    interviewQuestions: [
      'When is useMemo worth it and when is it just overhead?',
      'Is useMemo a semantic guarantee or a performance hint?',
      'How does React compare dependencies?',
    ],
    outcome: 'You can decide with measurements when to memoise a calculation.',
    completionCriteria: [
      'You have before/after timings for one memoised calculation in your notes.',
      'You can explain Object.is dependency comparison without notes.',
    ],
  },
  'm2-w2-use-callback': {
    objectives: [
      'Explain referential equality of functions across renders.',
      'Combine useCallback with React.memo to skip child re-renders.',
    ],
    concepts: ['Referential equality', 'useCallback', 'React.memo', 'Stale closures', 'Functional updates to drop dependencies'],
    resources: [
      { title: 'useCallback', url: 'https://react.dev/reference/react/useCallback', source: 'React' },
      { title: 'memo', url: 'https://react.dev/reference/react/memo', source: 'React' },
    ],
    exercises: [
      'Render a memoised list row that logs on render; show it re-rendering with an inline handler, then fix with useCallback.',
      'Create a stale-closure bug in a callback with an empty dependency array and fix it with a functional update.',
    ],
    interviewQuestions: [
      'Why does useCallback alone not prevent re-renders?',
      'What is a stale closure in a React hook?',
      'useMemo vs. useCallback — what is the difference?',
    ],
    outcome: 'You can prevent unnecessary child re-renders and avoid stale-closure bugs.',
    completionCriteria: [
      'You can demonstrate a skipped re-render with memo + useCallback.',
      'You can explain why memo fails when a prop is a new object each render.',
    ],
  },
  'm2-w2-custom-hooks': {
    objectives: [
      'Extract reusable logic into typed custom hooks.',
      'Build useFetch, useDebounce and useLocalStorage.',
    ],
    concepts: ['Rules of Hooks', 'Hook naming (use prefix)', 'Generic hooks in TypeScript', 'Sharing logic, not state'],
    resources: [
      { title: 'Reusing Logic with Custom Hooks', url: 'https://react.dev/learn/reusing-logic-with-custom-hooks', source: 'React' },
      { title: 'Rules of Hooks', url: 'https://react.dev/reference/rules/rules-of-hooks', source: 'React' },
    ],
    exercises: [
      'Write a generic useLocalStorage<T>(key, initial) that survives refresh and handles invalid JSON.',
      'Write useDebounce(value, delay) and use it to debounce a search input.',
      'Write useFetch<T>(url) returning { data, error, loading } with abort on unmount.',
    ],
    interviewQuestions: [
      'What are the Rules of Hooks and why do they exist?',
      'Do two components using the same custom hook share state?',
      'How would you test a custom hook?',
    ],
    outcome: 'You can package stateful logic into reusable, typed hooks.',
    completionCriteria: [
      'All three hooks are typed with generics and have no ESLint hook warnings.',
      'You can write useDebounce from memory in under 5 minutes.',
    ],
  },

  // ── Week 3: State sharing, routing, forms, server state ─────────────────
  'm2-w3-context': {
    objectives: [
      'Share state across a tree with context and a typed provider.',
      'Avoid unnecessary re-renders caused by context value changes.',
    ],
    concepts: ['createContext / useContext', 'Provider pattern with a custom hook', 'Memoising the context value', 'Splitting state and dispatch contexts', 'useReducer + context'],
    resources: [
      { title: 'Passing Data Deeply with Context', url: 'https://react.dev/learn/passing-data-deeply-with-context', source: 'React' },
      { title: 'Scaling Up with Reducer and Context', url: 'https://react.dev/learn/scaling-up-with-reducer-and-context', source: 'React' },
      { title: 'useContext', url: 'https://react.dev/reference/react/useContext', source: 'React' },
    ],
    exercises: [
      'Build a ThemeProvider with a useTheme() hook that throws when used outside the provider.',
      'Build a cart context using useReducer and split it into CartStateContext and CartDispatchContext; log renders to compare.',
    ],
    interviewQuestions: [
      'Is context a state management tool?',
      'Why can a context provider cause every consumer to re-render?',
      'When would you choose context over Redux or Zustand?',
    ],
    outcome: 'You can share app-wide state with context without causing render storms.',
    completionCriteria: [
      'Your provider value is memoised and consumers access it via a typed hook.',
      'You can explain the split-context technique without notes.',
    ],
  },
  'm2-w3-react-router': {
    objectives: [
      'Configure routes with nested layouts and URL params.',
      'Protect routes behind authentication.',
    ],
    concepts: ['Nested routes and Outlet', 'URL params and search params', 'Loaders and data routers', 'Protected routes / redirects', 'Navigation (Link, useNavigate)'],
    resources: [
      { title: 'React Router', url: 'https://reactrouter.com/', source: 'React Router' },
    ],
    exercises: [
      'Create routes for /, /products, /products/:id and a 404, sharing one layout with an Outlet.',
      'Read a ?sort= search param to sort the product list and keep it in the URL.',
      'Add a RequireAuth wrapper that redirects to /login and returns the user to the original page after login.',
    ],
    interviewQuestions: [
      'How do nested routes and Outlet work?',
      'How would you implement a protected route?',
      'Why keep filter state in the URL?',
    ],
    outcome: 'You can build multi-page React apps with nested layouts and guarded routes.',
    completionCriteria: [
      'Deep links like /products/3?sort=price load correctly on refresh.',
      'Unauthenticated users are redirected and returned after login.',
    ],
  },
  'm2-w3-forms': {
    objectives: [
      'Build controlled forms with schema-based validation.',
      'Show accessible, field-level error messages.',
    ],
    concepts: ['Schema validation with Zod', 'Inferring types from schemas', 'Touched / dirty state', 'aria-invalid and aria-describedby', 'Submit-time vs. live validation'],
    resources: [
      { title: 'Zod documentation', url: 'https://zod.dev/', source: 'Zod' },
      { title: '<input> reference', url: 'https://react.dev/reference/react-dom/components/input', source: 'React' },
      { title: 'Client-side form validation', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Form_validation', source: 'MDN' },
    ],
    exercises: [
      'Define a Zod schema for a registration form and infer the form type with z.infer.',
      'Validate on submit and on blur, showing errors under each field linked with aria-describedby.',
      'Disable the submit button while submitting and show a server error message from a fake async call.',
    ],
    interviewQuestions: [
      'Why validate on both client and server?',
      'How do you make form errors accessible to screen readers?',
      'Controlled vs. uncontrolled forms for large forms — trade-offs?',
    ],
    outcome: 'You can build validated, accessible forms with types inferred from one schema.',
    completionCriteria: [
      'Your form type comes from the Zod schema, not a hand-written duplicate.',
      'Every error message is announced via aria-describedby.',
    ],
  },
  'm2-w3-tanstack-query': {
    objectives: [
      'Separate server state from client state using TanStack Query.',
      'Implement mutations with invalidation and optimistic updates.',
    ],
    concepts: ['Query keys', 'staleTime vs. gcTime', 'Mutations and invalidation', 'Optimistic updates with rollback', 'Loading and error states'],
    resources: [
      { title: 'TanStack Query overview', url: 'https://tanstack.com/query/latest/docs/framework/react/overview', source: 'TanStack' },
      { title: 'Query Invalidation', url: 'https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation', source: 'TanStack' },
      { title: 'Optimistic Updates', url: 'https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates', source: 'TanStack' },
    ],
    exercises: [
      'Replace a useEffect fetch of a todo list with useQuery and typed query keys.',
      'Add a create-todo mutation that invalidates the list query on success.',
      'Make toggling a todo optimistic, rolling back on error.',
    ],
    interviewQuestions: [
      'What is the difference between server state and client state?',
      'staleTime vs. gcTime — what does each control?',
      'How do you roll back an optimistic update?',
      'Why is useEffect + useState a weak replacement for a data-fetching library?',
    ],
    outcome: 'You can fetch, cache and mutate server data with predictable loading and error states.',
    completionCriteria: [
      'Your list refreshes after a mutation without a manual refetch call.',
      'You can explain staleTime and gcTime without notes.',
    ],
  },

  // ── Week 4: Redux, performance, architecture, project ──────────────────
  'm2-w4-redux-toolkit': {
    objectives: [
      'Set up a typed Redux Toolkit store with slices and typed hooks.',
      'Fetch data with RTK Query and compare it with TanStack Query.',
    ],
    concepts: ['createSlice and Immer', 'configureStore', 'Typed useAppDispatch / useAppSelector', 'Selectors', 'RTK Query endpoints and tags'],
    resources: [
      { title: 'Usage with TypeScript', url: 'https://redux-toolkit.js.org/tutorials/typescript', source: 'Redux' },
      { title: 'RTK Query Overview', url: 'https://redux-toolkit.js.org/rtk-query/overview', source: 'Redux' },
      { title: 'Redux Essentials: Overview and Concepts', url: 'https://redux.js.org/tutorials/essentials/part-1-overview-concepts', source: 'Redux' },
    ],
    exercises: [
      'Create a store with a cart slice (add, remove, clear) and typed hooks; connect two components.',
      'Write a memoised selector for the cart total.',
      'Add an RTK Query endpoint for products with a tag that a mutation invalidates.',
    ],
    interviewQuestions: [
      'Why can you "mutate" state inside createSlice reducers?',
      'When is Redux worth it over context or a lighter store?',
      'RTK Query vs. TanStack Query — how would you choose?',
    ],
    outcome: 'You can set up and justify a typed Redux Toolkit store for a real app.',
    completionCriteria: [
      'Your store, hooks and selectors are fully typed with no any.',
      'You can explain Immer\'s role in reducers without notes.',
    ],
  },
  'm2-w4-react-performance': {
    objectives: [
      'Profile a React app and find the real cause of slow renders.',
      'Apply memoisation, code splitting and list virtualisation where measured.',
    ],
    concepts: ['React DevTools Profiler', 'Unnecessary re-renders', 'lazy and Suspense', 'List virtualisation (windowing)', 'State colocation'],
    resources: [
      { title: 'lazy', url: 'https://react.dev/reference/react/lazy', source: 'React' },
      { title: '<Profiler>', url: 'https://react.dev/reference/react/Profiler', source: 'React' },
      { title: 'memo', url: 'https://react.dev/reference/react/memo', source: 'React' },
    ],
    exercises: [
      'Profile a list of 5,000 rows with a filter input, record the slow commit and fix it by colocating state or memoising rows.',
      'Lazy-load a heavy route with lazy and Suspense and compare the bundle chunks in the build output.',
    ],
    interviewQuestions: [
      'How do you find out why a component re-rendered?',
      'What is list virtualisation and when do you need it?',
      'How does code splitting improve load time?',
    ],
    outcome: 'You can measure performance problems and fix them with the right technique.',
    completionCriteria: [
      'You have a before/after Profiler measurement in your notes.',
      'A lazily loaded route produces its own chunk in the production build.',
    ],
  },
  'm2-w4-react-architecture': {
    objectives: [
      'Organise a React codebase by feature with clear boundaries.',
      'Separate data-fetching containers from presentational components.',
    ],
    concepts: ['Feature folders', 'Container / presentational split', 'Design-system components', 'Where state should live', 'Public API per feature (index.ts)'],
    resources: [
      { title: 'Thinking in React', url: 'https://react.dev/learn/thinking-in-react', source: 'React' },
      { title: 'Managing State', url: 'https://react.dev/learn/managing-state', source: 'React' },
    ],
    exercises: [
      'Restructure your week 3 app into features/products, features/cart and shared/ui folders.',
      'Split a ProductList into a container that fetches data and a presentational component that only takes props.',
    ],
    interviewQuestions: [
      'How would you structure a large React app and why?',
      'What belongs in a design-system component vs. a feature component?',
      'How do you decide where a piece of state should live?',
    ],
    outcome: 'You can justify a folder structure and component boundaries for a growing React app.',
    completionCriteria: [
      'Features import each other only through their public index files.',
      'Your presentational components have no data fetching.',
    ],
  },
  'm2-w4-react-project': {
    objectives: [
      'Build a typed React app combining routing, server state and validated forms.',
      'Prepare a short walkthrough of the project\'s design decisions.',
    ],
    concepts: ['Routing + TanStack Query integration', 'Form validation with Zod', 'Loading, empty and error states', 'Feature-based structure', 'README with trade-offs'],
    resources: [
      { title: 'Using TypeScript', url: 'https://react.dev/learn/typescript', source: 'React' },
      { title: 'Getting Started', url: 'https://vite.dev/guide/', source: 'Vite' },
      { title: 'TanStack Query overview', url: 'https://tanstack.com/query/latest/docs/framework/react/overview', source: 'TanStack' },
    ],
    exercises: [
      'Build a "Job Tracker" with list, detail and create pages using React Router and TanStack Query against a mock API.',
      'Add a Zod-validated create/edit form with optimistic updates and proper error states.',
      'Write a README covering architecture, state decisions and what you would improve next.',
    ],
    interviewQuestions: [
      'Walk me through the architecture of your project.',
      'Which state lives where in your app, and why?',
      'What would you change if the app had 10x the data?',
    ],
    outcome: 'You have a portfolio-ready typed React app and can explain its decisions.',
    completionCriteria: [
      'The app builds with no TypeScript errors and handles loading, empty and error states.',
      'You can give a 2-minute walkthrough of the project without notes.',
    ],
  },
}

export const MONTH_2_DRILLS: Record<number, InterviewDrill> = {
  1: {
    focus: 'React rendering basics and JavaScript references',
    questions: [
      'What triggers a React component to re-render?',
      'Explain the difference between == and === and how objects are compared by reference.',
      'Why should list keys be stable and unique?',
    ],
    codingProblem: 'Implement a tiny event emitter with on, off and emit (and once as a bonus) without libraries.',
    dsa: {
      topic: 'Two pointers',
      problem: { title: 'Two Sum II - Input Array Is Sorted', url: 'https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/', source: 'LeetCode' },
    },
    projectPitch: 'Give a 2-minute walkthrough of your Month 1 TypeScript project, then name one decision about state or data shape you would make differently and why.',
  },
  2: {
    focus: 'Hooks, closures and effects',
    questions: [
      'How do closures cause stale state inside useEffect or setInterval callbacks?',
      'When should you not use useEffect?',
      'What is debouncing vs. throttling, and where would you use each?',
    ],
    codingProblem: 'Implement a useDebounce(value, delay) hook without libraries, with correct timer cleanup.',
    dsa: {
      topic: 'Sliding window',
      problem: { title: 'Best Time to Buy and Sell Stock', url: 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock/', source: 'LeetCode' },
    },
    projectPitch: 'Using STAR, describe a bug you fixed caused by a side effect or stale data (at work or in a project): situation, what you tried, the fix and how you prevented it recurring.',
  },
  3: {
    focus: 'State placement: context, URL and server state',
    questions: [
      'Context vs. Redux vs. TanStack Query — which state belongs where?',
      'How would you implement a protected route?',
      'Explain how the browser event loop affects when a fetch callback runs.',
    ],
    codingProblem: 'Implement memoize(fn, keyFn?) without libraries that caches results by a computed key and supports async functions without duplicate in-flight calls.',
    dsa: {
      topic: 'Stack',
      problem: { title: 'Valid Parentheses', url: 'https://leetcode.com/problems/valid-parentheses/', source: 'LeetCode' },
    },
    projectPitch: 'Explain out loud how state is split in your current app (local, shared, URL, server) and defend one trade-off an interviewer might challenge.',
  },
  4: {
    focus: 'Performance, architecture and stores',
    questions: [
      'How do you diagnose and fix a slow React list?',
      'How does Redux Toolkit use Immer, and what does immutability buy you?',
      'What is the difference between shallow and deep copies in JavaScript?',
    ],
    codingProblem: 'Implement a mini store createStore(initial) with getState, setState(partial or updater) and subscribe returning an unsubscribe, without libraries.',
    dsa: {
      topic: 'Sliding window with a set',
      problem: { title: 'Longest Substring Without Repeating Characters', url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', source: 'LeetCode' },
    },
    projectPitch: 'Give a 2-minute walkthrough of your Mini React project: the problem, architecture, two state-management decisions with their trade-offs, and what you would do at 10x scale.',
  },
}
