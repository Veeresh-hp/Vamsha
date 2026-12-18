# Vamsha – Smart Family Tree & Relationship Finder

Vamsha is a full-stack, bilingual (**English & Kannada / ಕನ್ನಡ**) family heritage platform with an interactive multi-generation family tree visualizer, a graph-based kinship calculation engine, timeline & photo archive, event reminders, role-based access control, and heritage report exports.

---

## Core Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, React Router, Lucide Icons, R<!-- m -->eact Flow (`@xyflow/react`), `html-to-image`, `jspdf`
- **Backend**: Node.js + Express + TypeScript REST API (`server/`)
- **Database**:
  - **Local / Self-Hosted**: Relational SQLite (`node:sqlite` in Node 22+) with full foreign-key enforcement, unique constraints, and automatic migrations (`server/db/migrations/001_init.sql`)
  - **Production PostgreSQL / Supabase**: Complete PostgreSQL + Row-Level Security (RLS) migration provided in `supabase/migrations/001_initial_schema.sql`
- **Graph Relationship Engine (`shared/relationshipEngine.ts`)**:
  - Weighted BFS shortest-path + LCA common ancestor finder
  - Dynamically calculates English & culturally accurate Kannada kinship terms (`ತಂದೆಯ ಅಣ್ಣ`, `ತಂದೆಯ ತಮ್ಮ`, `ತಾಯಿಯ ಸಹೋದರ / ಮಾವ`, `ಅಕ್ಕ`, `ತಂಗಿ`, `ಅತ್ತೆ`, `ಮಾವ`, `ಸೋದರಳಿಯ`, `ಅಳಿಯ`, `ಸೊಸೆ`, etc.)
  - Supports customizable family-specific Kannada kinship overrides
  - Handles multi-generation trees, multiple marriages, half-siblings, step-parents, adoptive children, and unknown parents (never fabricates uncertain relationships)

---

## Setup & Running Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and set a secure `JWT_SECRET`:
```bash
cp .env.example .env
```

### 3. Run Database Migrations
```bash
npm run db:migrate
```

*(Optional)* Seed the 4-generation Kannada/English sample demo tree for testing:
```bash
npm run db:seed
```
You can also click **"Try Interactive Demo"** on the Landing or Login page inside the UI.

### 4. Start Development Servers (Frontend + Backend)
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000`

### 5. Run Tests & Production Build
```bash
npm test
npm run build
```

---

## Production Deployment

1. **Database (Supabase)**:
   - Run `supabase/migrations/001_initial_schema.sql` in the Supabase SQL Editor to create all 13 tables, indexes, and RLS policies.
   - Create a private storage bucket named `family-media` for profile photos and albums.
2. **Backend (Render / Railway / Fly.io)**:
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Set environment variables: `PORT`, `JWT_SECRET`, `NODE_ENV=production`, `DATABASE_PATH` (on a persistent disk) or Supabase credentials.
3. **Frontend (Vercel)**:
   - Configure `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` or API proxy rewrites to your backend service.
