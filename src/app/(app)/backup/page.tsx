import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { DemoNotice } from "@/components/dashboard/demo-notice";
import { BackupManager, ExportCard } from "@/components/forms/backup-manager";
import { DriveBackupCard } from "@/components/forms/drive-backup-card";
import { getDb } from "@/lib/db";
import { googleCreds } from "@/lib/google-drive";
import { driveStatus, getDriveState } from "@/lib/drive-backup";
import { loadFinanceContext } from "@/lib/data/context";
import { todayAR } from "@/lib/finance";

export const metadata: Metadata = { title: "Backup y exportar" };
export const dynamic = "force-dynamic";

export default async function BackupPage({ searchParams }: { searchParams: Promise<{ drive?: string }> }) {
  const [ctx, sp] = await Promise.all([loadFinanceContext(todayAR()), searchParams]);
  const drive = ctx.demo ? null : driveStatus(await getDriveState(getDb()).catch(() => null), Boolean(googleCreds()));
  return (
    <div className="space-y-6">
      <PageHeader title="Backup y exportar" description="Bajá una copia de tus datos, restaurala si hace falta, o llevalos a Excel." />
      {ctx.demo && <DemoNotice />}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <BackupManager canSave={!ctx.demo} lastBackupAt={ctx.settings.lastBackupAt} />
        </div>
        <div className="min-w-0 space-y-4">
          <DriveBackupCard initial={drive} result={sp.drive ?? null} canSave={!ctx.demo} />
          <ExportCard />
        </div>
      </div>
    </div>
  );
}
