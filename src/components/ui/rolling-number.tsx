import { formatARS, formatUSD } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Un monto cuyos dígitos ruedan (como un contador) cuando cambia el valor, al estilo de iOS.
 * Se dibuja igual en el servidor; la animación es solo una transición de CSS, así que al cargar
 * no hay salto. Los dígitos se alinean desde la derecha para que las unidades rueden con las unidades.
 */
export function RollingNumber({
  cents,
  currency = "ARS",
  className,
  enter = false,
}: {
  cents: number;
  currency?: "ARS" | "USD";
  className?: string;
  /** Que ruede desde cero al aparecer: solo para el número principal de una pantalla. */
  enter?: boolean;
}) {
  const text = currency === "USD" ? formatUSD(cents) : formatARS(cents);
  const chars = [...text];
  return (
    <span className={cn("num", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="roll" data-enter={enter || undefined}>
        {chars.map((c, i) => {
          const pos = chars.length - i;
          if (!/\d/.test(c)) return <span key={`c${pos}${c}`}>{c}</span>;
          // De izquierda a derecha, cada dígito arranca apenas después que el anterior.
          const delay = `${Math.min(i * 35, 280)}ms`;
          return (
            <span
              key={`d${pos}`}
              className="roll-digit"
              style={{ transform: `translateY(${-Number(c) * 1.2}em)`, transitionDelay: delay, animationDelay: delay }}
            >
              {DIGITS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          );
        })}
      </span>
    </span>
  );
}
