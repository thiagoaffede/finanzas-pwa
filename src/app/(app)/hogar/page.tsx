import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { DemoNotice } from "@/components/dashboard/demo-notice";
import { HomeTabs, HOME_TABS, type HomeTab } from "@/components/home/tabs";
import { MonthList } from "@/components/home/month-list";
import { MovingList } from "@/components/home/moving-list";
import { Catalog } from "@/components/home/catalog";
import { OwnedList } from "@/components/home/owned-list";
import { getDb, hasDatabase } from "@/lib/db";
import { getSettings, listAccounts } from "@/lib/data/repository";
import { loadHome, type HomeData } from "@/lib/data/home";
import { todayAR } from "@/lib/finance";
import type { HomePricesSync } from "@/lib/hogar/refresh";
import type { AccountOpt } from "@/components/home/month-list";

export const metadata: Metadata = { title: "Hogar" };
export const dynamic = "force-dynamic";

const empty = (month: string): HomeData => ({
  products: [],
  month: { id: "demo-mes", kind: "mes", month, name: "Súper del mes", budgetCents: null, goalId: null, items: [] },
  moving: { id: "demo-mudanza", kind: "mudanza", month: null, name: "Mudanza", budgetCents: null, goalId: null, items: [] },
  owned: [],
  goal: null,
  sepa: { carrefour: { date: null, count: 0 }, mas: { date: null, count: 0 } },
});

export default async function HogarPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v } = await searchParams;
  const tab: HomeTab = HOME_TABS.some((t) => t.key === v) ? (v as HomeTab) : "mes";
  const today = todayAR();
  const month = today.slice(0, 7);
  const canSave = hasDatabase();
  let data = empty(month);
  let accounts: AccountOpt[] = [];
  let sync: HomePricesSync | null = null;
  if (canSave) {
    const db = getDb();
    const [d, accs, settings] = await Promise.all([loadHome(db, month), listAccounts(db), getSettings(db)]);
    data = d;
    accounts = accs.filter((a) => a.kind !== "plazo_fijo" && a.currency === "ARS").map((a) => ({ id: a.id, name: a.name }));
    sync = settings.homePricesSync;
  }
  const monthOpen = data.month.items.filter((i) => i.status !== "comprado").length;
  const movingOpen = data.moving.items.filter((i) => i.status !== "comprado").length;
  const spent = data.month.items.reduce((a, i) => a + (i.status === "comprado" ? i.paidCents ?? 0 : 0), 0);

  return (
    <div>
      <PageHeader title="Hogar" description="Compras del mes, la mudanza y los precios de la Coope, ChangoMás y Carrefour Bahía." />
      {!canSave && <DemoNotice />}
      <HomeTabs current={tab} counts={{ mes: monthOpen, mudanza: movingOpen, productos: data.products.length, tengo: data.owned.length }} />
      {tab === "mes" && <MonthList list={data.month} products={data.products} accounts={accounts} today={today} canSave={canSave} spentCents={spent} />}
      {tab === "mudanza" && <MovingList list={data.moving} goal={data.goal} owned={data.owned} accounts={accounts} today={today} canSave={canSave} />}
      {tab === "productos" && <Catalog products={data.products} sync={sync} sepa={data.sepa} canSave={canSave} />}
      {tab === "tengo" && <OwnedList owned={data.owned} canSave={canSave} />}
    </div>
  );
}
