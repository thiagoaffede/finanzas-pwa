import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { GroupedList, GroupedRow } from "@/components/ui/grouped-list";
import { LogoutButton } from "@/components/forms/settings-forms";
import { NAV_ITEMS, SETTINGS_ITEM } from "@/components/layout/nav-items";

export const metadata: Metadata = { title: "Más" };

/** En el celu: las secciones que no entran en la barra de abajo, en una lista estilo Ajustes. */
export default function MasPage() {
  const sections = NAV_ITEMS.filter((i) => !i.bottom);
  const row = ({ href, label, hint, icon, tint }: (typeof NAV_ITEMS)[number]) => <GroupedRow key={href} href={href} icon={icon} tint={tint} label={label} hint={hint} />;
  return (
    <div className="space-y-6">
      <PageHeader title="Más" />
      <GroupedList title="Secciones">{sections.map(row)}</GroupedList>
      <GroupedList>{row(SETTINGS_ITEM)}</GroupedList>
      <LogoutButton />
    </div>
  );
}
