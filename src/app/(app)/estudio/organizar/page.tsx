import type { Metadata } from "next";
import { onAgenda } from "@/lib/study/types";
import Link from "next/link";
import { ArrowLeft, BookOpen, CalendarDays, ListTodo, NotebookPen } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { DemoNotice } from "@/components/dashboard/demo-notice";
import { Notebook } from "@/components/study/organizer/notebook";
import { TasksPanel } from "@/components/study/organizer/tasks-panel";
import { WeekPlanner } from "@/components/study/organizer/week-planner";
import { getDb, hasDatabase } from "@/lib/db";
import { loadStudy, type StudyData } from "@/lib/data/study";
import { addDays, todayAR } from "@/lib/finance";
import { buildWeek, unplannedTasks } from "@/lib/study/organizer";
import { weekStart } from "@/lib/study/pace";
import { demoStudy } from "@/lib/study/demo";
import { StretchPill } from "@/components/ui/stretch-pill";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Organizar estudio" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "semana", label: "Semana", icon: CalendarDays },
  { id: "tareas", label: "Tareas", icon: ListTodo },
  { id: "resumenes", label: "Resúmenes", icon: BookOpen },
  { id: "anotador", label: "Anotador", icon: NotebookPen },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function OrganizarPage({ searchParams }: { searchParams: Promise<{ tab?: string; semana?: string; materia?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "semana";
  const offset = Math.max(-26, Math.min(26, Number.parseInt(sp.semana ?? "0", 10) || 0));
  const today = todayAR();
  const canSave = hasDatabase();
  const data: StudyData = canSave ? await loadStudy(getDb(), today) : demoStudy(today);
  const { courses, events, sessions, notes, tasks, classes } = data;
  const courseOpts = courses.map((c) => ({ id: c.id, name: c.name, blocks: c.blocks.map(({ id, name }) => ({ id, name })) }));
  const pendingTasks = tasks.filter((t) => !t.done).length;
  const openDoubts = notes.filter((n) => n.kind === "duda" && !n.resolved).length;
  const count: Record<Tab, number> = { semana: 0, tareas: pendingTasks, resumenes: 0, anotador: openDoubts };

  // Temas sin aprobar con fecha objetivo hasta dentro de una semana (y sin tarea pendiente): se ofrecen pasar a tareas.
  const withTask = new Set(tasks.filter((t) => !t.done && t.blockId).map((t) => t.blockId));
  const horizon = addDays(today, 7);
  const pendingTargets = courses
    .filter((c) => c.status === "cursando")
    .flatMap((c) => c.blocks)
    .filter((b) => b.status !== "aprobado" && b.targetDate && b.targetDate <= horizon && !withTask.has(b.id)).length;

  const monday = addDays(weekStart(today), offset * 7);

  return (
    <div className="space-y-4">
      <PageHeader title="Organizar" description="Plan de la semana, tareas, resúmenes por bloque y anotador.">
        <Button asChild variant="ghost" size="sm">
          <Link href="/estudio">
            <ArrowLeft className="h-3.5 w-3.5" /> Estudio
          </Link>
        </Button>
      </PageHeader>
      {!canSave && <DemoNotice />}

      <nav className="glass relative flex gap-1 rounded-2xl p-1" aria-label="Secciones">
        <StretchPill index={TABS.findIndex((t) => t.id === tab)} count={TABS.length} inset={4} gap={4} className="inset-y-1 rounded-xl bg-ink" />
        {TABS.map(({ id, label, icon: Icon }) => (
          <Link
            key={id}
            href={`/estudio/organizar?tab=${id}`}
            aria-current={tab === id ? "page" : undefined}
            className={cn(
              "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors duration-200 sm:flex-row sm:gap-1.5 sm:px-2 sm:py-2 sm:text-sm",
              tab === id ? "text-paper" : "text-ink-2 hover:bg-glass/60",
            )}
          >
            <Icon className="h-[18px] w-[18px] shrink-0 sm:h-4 sm:w-4" strokeWidth={1.7} />
            <span className="truncate">{label}</span>
            {count[id] > 0 && (
              <span className={cn("absolute right-1.5 top-1 rounded-full px-1.5 text-[10px] sm:static", tab === id ? "bg-glass/20" : "bg-ink/[0.07]")} title={id === "anotador" ? "Dudas sin resolver" : "Pendientes"}>
                {count[id]}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {tab === "semana" && (
        <WeekPlanner
          days={buildWeek(monday, { events: onAgenda(events), courses, tasks, sessions, classes })}
          unplanned={unplannedTasks(tasks, monday)}
          courses={courseOpts}
          today={today}
          offset={offset}
          canSave={canSave}
        />
      )}
      {tab === "tareas" && <TasksPanel tasks={tasks} courses={courseOpts} today={today} canSave={canSave} pendingTargets={pendingTargets} />}
      {tab === "resumenes" && (
        <Notebook
          key="resumenes"
          notes={notes}
          courses={courseOpts}
          canSave={canSave}
          initialCourse={courses.some((c) => c.id === sp.materia) ? sp.materia : undefined}
          summaries={courses.map((c) => ({ id: c.id, name: c.name, blocks: c.blocks.map(({ id, name, groupName, status, level }) => ({ id, name, groupName, status, level })) }))}
        />
      )}
      {tab === "anotador" && <Notebook notes={notes} courses={courseOpts} canSave={canSave} initialCourse={courses.some((c) => c.id === sp.materia) ? sp.materia : undefined} />}
    </div>
  );
}
