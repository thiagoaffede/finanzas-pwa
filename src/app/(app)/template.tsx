/**
 * Se vuelve a montar en cada cambio de sección: la página nueva entra desde la derecha
 * (en la compu, solo aparece). Con "Reducir movimiento" no se mueve.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
