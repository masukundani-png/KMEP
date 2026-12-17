import React, { useState } from 'react';
import { ArrowRight, BarChart3, CalendarRange, Kanban, Layers, Moon, Sun } from 'lucide-react';
import { BrandMark, CornerReticles } from './BrandMark';
import { SignInPage } from './SignInPage';

interface AuthLandingProps {
  onSignIn: (email: string, password: string) => void;
  onSignUp: (displayName: string, email: string, password: string) => void;
  onResetPassword: (email: string) => void;
  onTryDemo: () => void;
  /** Real accounts only: no demo and no self sign-up. */
  liveMode?: boolean;
  signingIn: boolean;
  authError: string | null;
  authNotice: string | null;
  darkMode: boolean;
  onToggleDark: () => void;
}

export function AuthLanding({
  onSignIn,
  onSignUp,
  onResetPassword,
  onTryDemo,
  liveMode = false,
  authNotice,
  signingIn,
  authError,
  darkMode,
  onToggleDark,
}: AuthLandingProps) {
  const [view, setView] = useState<'landing' | 'signin' | 'signup'>('landing');

  if (view !== 'landing') {
    return (
      <SignInPage
        initialMode={view}
        onSignIn={onSignIn}
        onSignUp={onSignUp}
        onResetPassword={onResetPassword}
        onTryDemo={onTryDemo}
        liveMode={liveMode}
        onBack={() => setView('landing')}
        signingIn={signingIn}
        authError={authError}
        authNotice={authNotice}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#05070C] text-slate-900 dark:text-slate-100 flex flex-col bg-architectural-grid">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#080B12]/85 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a href="#top" className="text-lg font-semibold tracking-tight font-display whitespace-nowrap shrink-0">
            KME Projects
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a href="#workflows" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Workflows
            </a>
            <a href="#planning" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Planning
            </a>
            <a href="#collaboration" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Collaboration
            </a>
            <a href="#analytics" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Analytics
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle theme"
              className="p-2 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setView('signin')}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-700 dark:hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-6 pt-16 pb-16 lg:pt-24 lg:pb-20">
          <div className="grid lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <div className="flex items-center gap-2.5 text-xs font-mono tracking-wide text-sky-600 dark:text-sky-400">
                <BrandMark className="w-4 h-4" />
                <span>Project Delivery · Sprints · Timelines</span>
              </div>

              <h1 className="text-4xl lg:text-5xl font-bold tracking-tight font-display leading-[1.1] [text-wrap:balance]">
                Precision project control for high-velocity teams.
              </h1>

              <p className="text-base text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                KME Projects unites Kanban execution boards, sortable task grids, Gantt timelines, sprint cycles, and live team workload telemetry inside a unified real-time command surface.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => setView('signin')}
                  className="inline-flex items-center gap-2.5 px-6 py-3 rounded-md bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 text-sm font-semibold hover:bg-sky-700 dark:hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Sign in</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                {!liveMode && (
                <button
                  type="button"
                  onClick={() => setView('signup')}
                  className="px-6 py-3 rounded-md border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Create account
                </button>
                )}
              </div>
              {!liveMode && (
              <div>
                <button
                  type="button"
                  onClick={onTryDemo}
                  className="text-sm text-sky-600 dark:text-sky-400 underline underline-offset-4 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer"
                >
                  Try the demo (no sign-in required)
                </button>
              </div>
              )}
            </div>

            {/* Architectural Command Module Preview */}
            <div className="lg:col-span-5 relative bg-white/90 dark:bg-[#0A0E17]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-lg p-6 flex flex-col justify-between space-y-5">
              <CornerReticles />

              <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 pb-4">
                <div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Core Platform · Sprint 14
                  </div>
                  <div className="text-sm font-semibold font-display mt-0.5 tracking-tight">
                    Active Cycle Deliverables
                  </div>
                </div>
                <span className="font-mono text-xs text-sky-600 dark:text-sky-400 tabular-nums">
                  19 / 24 pts
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {[
                  { key: 'KME-11', title: 'OAuth token rotation & refresh lock', status: 'Done', color: 'text-emerald-600 dark:text-emerald-400', pts: '5 pts' },
                  { key: 'KME-12', title: 'Webhook retry queue with backoff', status: 'In Progress', color: 'text-sky-600 dark:text-sky-400', pts: '8 pts' },
                  { key: 'KME-13', title: 'Keyboard focus & contrast audit', status: 'In Review', color: 'text-amber-600 dark:text-amber-400', pts: '3 pts' },
                  { key: 'KME-14', title: 'CSV & JSON report export pipeline', status: 'To Do', color: 'text-slate-500 dark:text-slate-400', pts: '3 pts' },
                ].map((item) => (
                  <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{item.key}</span>
                        <span aria-hidden="true">·</span>
                        <span className={item.color}>{item.status}</span>
                      </div>
                      <div className="text-sm font-medium truncate mt-0.5">{item.title}</div>
                    </div>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {item.pts}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
                <span>Board · List · Timeline</span>
                <span className="text-sky-600 dark:text-sky-400">Real-time sync</span>
              </div>
            </div>
          </div>
        </section>

        {/* Capability Grid */}
        <section
          id="features"
          className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#080B12]/90 backdrop-blur-sm"
        >
          <div className="max-w-6xl mx-auto px-6 py-16 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div id="workflows" className="space-y-2.5 scroll-mt-24 p-4 -m-4 rounded-lg transition-shadow target:bg-sky-500/5 target:ring-2 target:ring-sky-500/50">
              <Kanban className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <h2 className="text-base font-semibold font-display">Kanban & List Views</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Move tasks across workflow stages or switch to a sortable high-density grid with bulk status updates and CSV export.
              </p>
            </div>
            <div id="planning" className="space-y-2.5 scroll-mt-24 p-4 -m-4 rounded-lg transition-shadow target:bg-sky-500/5 target:ring-2 target:ring-sky-500/50">
              <CalendarRange className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <h2 className="text-base font-semibold font-display">Interactive Timeline</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Map sprint horizons and task start-to-due spans across multi-week windows to resolve scheduling bottlenecks early.
              </p>
            </div>
            <div id="collaboration" className="space-y-2.5 scroll-mt-24 p-4 -m-4 rounded-lg transition-shadow target:bg-sky-500/5 target:ring-2 target:ring-sky-500/50">
              <Layers className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <h2 className="text-base font-semibold font-display">Sprints & Subtasks</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Organize backlog items into active cycles, track story points, check off subtasks, and collaborate in task threads.
              </p>
            </div>
            <div id="analytics" className="space-y-2.5 scroll-mt-24 p-4 -m-4 rounded-lg transition-shadow target:bg-sky-500/5 target:ring-2 target:ring-sky-500/50">
              <BarChart3 className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <h2 className="text-base font-semibold font-display">Team Workload & Roles</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Invite collaborators with project-scoped roles and monitor status distribution, overdue items, and assignee capacity.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-6 px-6 bg-white/60 dark:bg-[#05070C]">
        <div className="max-w-6xl mx-auto flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <BrandMark className="w-4 h-4 text-slate-700 dark:text-slate-300" />
            <span>KME Projects</span>
          </div>
          <span className="font-mono">Projects · Sprints · Timelines</span>
        </div>
      </footer>
    </div>
  );
}
