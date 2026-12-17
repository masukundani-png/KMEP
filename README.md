# KME Projects

Project management workspace for small teams: Kanban boards, sortable task lists, an interactive timeline, sprint planning and team analytics. Part of the KME business suite (CRM, Projects, HR, Accounting, BI), sharing one sign-in with the other apps.

**Live demo:** https://masukundani-png.github.io/KMEP/ (runs on sample data in your browser; nothing is sent to a server)
**Portfolio:** https://masukundani-png.github.io/

## Features

- **Board, list and timeline views** of the same tasks, with status and priority indicators
- **Sprints** and **My tasks**, plus a task detail drawer with subtasks and comments
- **Analytics** for the team
- **Roles** enforced by the database: owner, admin, member, viewer

## Stack

React 19, TypeScript, Vite, Tailwind CSS 4. Optional Supabase (shared KME accounts and storage), Firebase sign-in, and a Gemini-powered server component (`@google/genai`).

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # unit tests
npm run test:rules   # Firestore rules (needs the Firebase emulator)
```

With no keys it runs as a browser demo. To use real accounts and shared data, follow [`supabase/README.md`](supabase/README.md) (live mode).
