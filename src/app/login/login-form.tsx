"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function LoginForm() {
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
    setLoading(false);
    if (!res.ok) {
      setError("Contraseña incorrecta.");
      return;
    }
    const next = params.get("next");
    window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  }

  return (
    <Card className="w-full max-w-sm p-7">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <span className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-paper shadow-[0_8px_20px_-8px_rgba(17,26,44,0.7)]">
          <Wallet className="h-6 w-6" strokeWidth={1.6} />
        </span>
        <h1 className="text-xl font-semibold tracking-tight">Mis Finanzas</h1>
        <p className="text-xs text-ink-3">Ingresá tu contraseña para continuar.</p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label htmlFor="password">Contraseña</Label>
          <Input id="password" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="text-xs text-bad">{error}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={!password || loading}>
          {loading ? "Entrando…" : "Entrar"}
        </Button>
      </form>
    </Card>
  );
}
