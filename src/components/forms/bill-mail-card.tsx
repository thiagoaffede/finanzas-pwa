"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, FileText } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { formatARS } from "@/lib/finance/money";
import { dateLabel } from "@/lib/labels";
import { send } from "@/lib/client-api";
import { toast } from "@/lib/ui/toast";

type Pending = { id: string; provider: "PERSONAL" | "BVC"; amountCents: number; totalCents: number | null; dueDate: string; secondDueDate: string | null; existing: { label: string; amountCents: number; paid: boolean } | null };
type Data = { line: string | null; lastSeenAt: string | null; script: string | null; pending: Pending[] };

const fetchData = (): Promise<Data | null> => fetch("/api/bill-mail").then((r) => (r.ok ? r.json() : null), () => null);

/** Facturas que llegan por mail (Personal: solo tu línea; BVC): se confirman acá. */
export function BillMailCard() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const d = await fetchData();
    if (d) setData(d);
  }, []);

  useEffect(() => {
    let alive = true;
    fetchData().then((d) => alive && d && setData(d));
    return () => {
      alive = false;
    };
  }, []);

  if (!data) return null;

  async function post(body: Record<string, string>, done?: string) {
    setBusy(true);
    setError(null);
    const r = await send("/api/bill-mail", "POST", body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (done) toast(done);
    await load();
    router.refresh();
  }

  async function copy(script: string) {
    try {
      await navigator.clipboard.writeText(script);
      toast("Script copiado");
    } catch {
      setError("No se pudo copiar: seleccioná el texto a mano.");
    }
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Facturas por mail</CardTitle>
          <CardDescription>Personal (solo tu línea) y BVC llegan desde Gmail. No se cargan hasta que las confirmes.</CardDescription>
        </div>
      </CardHeader>

      {data.pending.map((p) => (
        <div key={p.id} className="mb-3 rounded-xl border border-warn/30 bg-warn-soft p-3 text-sm">
          <p className="font-medium">
            {p.provider === "BVC" ? "BVC" : "Personal, tu línea"}: <span className="num">{formatARS(p.amountCents)}</span> · vence {dateLabel(p.dueDate)}
          </p>
          <p className="mt-1 text-xs text-ink-2">
            {p.totalCents ? `La factura completa es de ${formatARS(p.totalCents)}. ` : ""}
            {p.secondDueDate ? `Segundo vencimiento: ${dateLabel(p.secondDueDate)}. ` : ""}
            {p.existing?.paid
              ? `«${p.existing.label}» de ese mes ya figura pagado (${formatARS(p.existing.amountCents)}): no se cambia.`
              : p.existing
                ? `Actualiza «${p.existing.label}», que tenías en ${formatARS(p.existing.amountCents)}.`
                : ""}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={busy} onClick={() => post({ action: "confirm", id: p.id }, "Listo")}>
              <Check className="h-3.5 w-3.5" /> {p.existing?.paid ? "Entendido" : "Cargar"}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => post({ action: "discard", id: p.id }, "Descartada")}>
              Descartar
            </Button>
            <a href={`/api/documents/${p.id}`} target="_blank" rel="noopener" className="ml-auto inline-flex items-center gap-1 text-xs text-accent hover:underline">
              <FileText className="h-3.5 w-3.5" /> Ver PDF
            </a>
          </div>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          {data.line ? "Ver conexión" : "Conectar Gmail"}
        </Button>
        {data.line && <span className="text-xs text-ink-3">{data.lastSeenAt ? `Último PDF recibido: ${dateLabel(data.lastSeenAt.slice(0, 10))}` : "Todavía no llegó ningún PDF"}</span>}
      </div>
      {error && !open && <p className="mt-2 text-xs text-bad">{error}</p>}

      {open && (
        <Dialog title="Conectar Gmail" onClose={() => setOpen(false)}>
          <div className="grid gap-3 text-sm">
            <Field label="Tu número de línea de Personal" hint="Con característica, sin 0 ni 15.">
              <Input inputMode="tel" defaultValue={data.line ?? ""} onChange={(e) => setLine(e.target.value)} placeholder="291 4000000" />
            </Field>
            <Button size="sm" variant="outline" disabled={busy || !line} onClick={() => post({ action: "setup", line }, "Línea guardada")}>
              Guardar línea
            </Button>
            {data.script && (
              <>
                <ol className="list-decimal space-y-1 pl-5 text-ink-2">
                  <li>
                    Con tu Gmail abierto, entrá a{" "}
                    <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener" className="text-accent underline">
                      script.google.com
                    </a>
                    .
                  </li>
                  <li>Borrá lo que aparece, pegá el script y guardá.</li>
                  <li>Tocá Ejecutar (arriba tiene que decir &quot;instalar&quot;).</li>
                  <li>Aceptá los permisos. Si dice que Google no verificó la app: Configuración avanzada → Ir al proyecto.</li>
                </ol>
                <Button size="sm" onClick={() => copy(data.script!)}>
                  <Copy className="h-3.5 w-3.5" /> Copiar script
                </Button>
                <textarea readOnly value={data.script} rows={6} className="w-full rounded-xl bg-surface-muted p-2 font-mono text-[11px]" aria-label="Script para Gmail" />
                <p className="text-xs text-ink-3">El script tiene una clave privada: no lo compartas.</p>
              </>
            )}
            {error && <p className="text-xs text-bad">{error}</p>}
          </div>
        </Dialog>
      )}
    </Card>
  );
}
