import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { DemoNotice } from "@/components/dashboard/demo-notice";
import { CareerPlan } from "@/components/study/career/career-plan";
import { ClassSchedule } from "@/components/study/career/class-schedule";
import { getDb, hasDatabase } from "@/lib/db";
import { listClasses, listSubjects } from "@/lib/data/study";
import { todayAR } from "@/lib/finance";
import { PLAN_NAME, PLAN_URL, careerSummary, type Statuses, type StudyClass } from "@/lib/study/career";
import { demoStudy } from "@/lib/study/demo";

export const metadata: Metadata = { title: "Carrera" };
export const dynamic = "force-dynamic";

export default async function CarreraPage() {
  const today = todayAR();
  const canSave = hasDatabase();
  let statuses: Statuses = {};
  let classes: StudyClass[];
  if (canSave) {
    const db = getDb();
    const [subjects, list] = await Promise.all([listSubjects(db), listClasses(db)]);
    statuses = Object.fromEntries(subjects.map((s) => [s.code, s.status]));
    classes = list;
  } else {
    classes = demoStudy(today).classes;
  }
  const summary = careerSummary(statuses);
  // Para cargar horarios: primero lo que estás cursando y lo que ya podés cursar.
  const suggested = [...summary.cursando, ...summary.canTake].map((s) => s.subject.code);

  return (
    <div className="space-y-4">
      <PageHeader title="Carrera" description={PLAN_NAME}>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/estudio">
              <ArrowLeft className="h-3.5 w-3.5" /> Estudio
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={PLAN_URL} target="_blank" rel="noreferrer">
              <ExternalLink className="h-3.5 w-3.5" /> Plan en la UNS
            </a>
          </Button>
        </div>
      </PageHeader>
      {!canSave && <DemoNotice />}
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0">
          <CareerPlan statuses={statuses} canSave={canSave} />
        </div>
        <div className="min-w-0">
          <ClassSchedule classes={classes} suggested={suggested} canSave={canSave} />
        </div>
      </div>
    </div>
  );
}
