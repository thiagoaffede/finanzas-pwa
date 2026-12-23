import type { Metadata } from "next";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MovementsView } from "@/components/forms/movements-view";
import { AccountsManager } from "@/components/forms/accounts-manager";
import { BillsList, NewBillForm } from "@/components/forms/bills-list";
import { DocumentUpload } from "@/components/forms/document-upload";
import { ImportStatement } from "@/components/forms/import-statement";
import { MercadoPagoCard } from "@/components/forms/mercadopago-card";
import { BillMailCard } from "@/components/forms/bill-mail-card";
import { DemoNotice } from "@/components/dashboard/demo-notice";
import { filterMovements, loadFinanceContext, toTxView } from "@/lib/data/context";
import { categoryHistory, searchTransactions, type MovementFilters } from "@/lib/data/repository";
import { buildCategoryHints } from "@/lib/finance/category-guess";
import { addMonthsToDate } from "@/lib/finance/dates";
import { getDb } from "@/lib/db";
import { billAnomalies, budgetSummary, nextIncome, pendingSalary } from "@/lib/dashboard";
import { todayAR } from "@/lib/finance";

export const metadata: Metadata = { title: "Movimientos y servicios" };
export const dynamic = "force-dynamic";

type Search = { q?: string; mes?: string; cuenta?: string; cat?: string; tipo?: string };

function readFilters(sp: Search): MovementFilters | null {
  const f: MovementFilters = {
    q: sp.q?.trim().slice(0, 80) || undefined,
    month: sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : undefined,
    accountId: sp.cuenta && /^[0-9a-f-]{36}$/i.test(sp.cuenta) ? sp.cuenta : undefined,
    category: sp.cat?.slice(0, 40) || undefined,
    type: sp.tipo === "gasto" || sp.tipo === "ingreso" ? sp.tipo : undefined,
  };
  return Object.values(f).some(Boolean) ? f : null;
}

export default async function MovimientosPage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await loadFinanceContext(todayAR());
  const filters = readFilters(await searchParams);
  // Con filtros se busca en todos los meses; sin filtros, el mes actual con sus transferencias.
  const movements = !filters ? ctx.movements : ctx.demo ? filterMovements(ctx.movements, filters) : (await searchTransactions(getDb(), filters)).map(toTxView);
  const categoryHints = buildCategoryHints(ctx.demo ? ctx.movements : await categoryHistory(getDb(), addMonthsToDate(ctx.today, -12)));
  const transfers = !filters ? ctx.transfers : filters.accountId && !filters.q && !filters.category && !filters.type && (!filters.month || filters.month === ctx.month)
    ? ctx.transfers.filter((t) => t.fromAccountId === filters.accountId || t.toAccountId === filters.accountId)
    : [];
  const accounts = ctx.accounts.map(({ id, name, kind, currency, balanceCents }) => ({ id, name, kind, currency, balanceCents }));
  const pesoAccounts = accounts.filter((a) => a.currency !== "USD");
  const next = ctx.netIncomeCents > 0 ? nextIncome(ctx) : null;
  const anomalies = Object.fromEntries(billAnomalies(ctx).filter((a) => a.isAnomaly).map((a) => [a.billId, a.reason]));

  return (
    <div className="space-y-6">
      <PageHeader title="Movimientos y servicios" description="Gastos, cuotas, boletas de servicios y plata a recuperar.">
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <a href="/api/export?format=csv&what=transactions">
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href="/api/export?format=json&what=all">
              <Download className="h-3.5 w-3.5" /> Backup JSON
            </a>
          </Button>
        </div>
      </PageHeader>
      {ctx.demo && <DemoNotice />}
      {!ctx.demo && <MercadoPagoCard accounts={pesoAccounts.filter((a) => a.kind !== "plazo_fijo" && a.kind !== "tarjeta").map(({ id, name }) => ({ id, name }))} />}
      <MovementsView
        transactions={movements}
        transfers={transfers}
        filters={filters}
        categoryHints={categoryHints}
        pendingOwed={filters ? undefined : ctx.pendingOwed}
        month={ctx.month}
        budgets={budgetSummary(ctx).rows.map(({ category, limitCents, spentCents }) => ({ category, limitCents, spentCents }))}
        canSave={!ctx.demo}
        accounts={accounts}
        salary={ctx.netIncomeCents > 0 ? pendingSalary(ctx) : null}
        nextPayday={next?.salary.date}
      />
      <AccountsManager accounts={ctx.accounts} canSave={!ctx.demo} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Servicios</CardTitle>
              <CardDescription>Boletas y gastos fijos, separados por el mes en que vencen.</CardDescription>
            </div>
          </CardHeader>
          <BillsList bills={ctx.bills} today={ctx.today} anomalies={anomalies} canSave={!ctx.demo} accounts={pesoAccounts} />
        </Card>
        <div className="space-y-4">
          {!ctx.demo && <BillMailCard />}
          <DocumentUpload kind="bill" canSave={!ctx.demo} />
          <ImportStatement accounts={ctx.accounts.filter((a) => a.currency !== "USD" && a.kind !== "plazo_fijo").map(({ id, name, kind }) => ({ id, name, kind }))} canSave={!ctx.demo} />
          <NewBillForm canSave={!ctx.demo} today={ctx.today} />
        </div>
      </div>
    </div>
  );
}
