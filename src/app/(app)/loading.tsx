/** Mientras carga una sección: placeholders que brillan con la forma de la página, en vez de quedar en blanco. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando" className="space-y-5">
      <div className="space-y-2 px-1">
        <div className="skeleton h-3 w-28" />
        <div className="skeleton h-8 w-48" />
      </div>
      <div className="glass space-y-4 rounded-card p-5">
        <div className="skeleton h-4 w-40" />
        <div className="skeleton h-11 w-56" />
        <div className="skeleton h-2 w-full rounded-full" />
        <div className="grid grid-cols-2 gap-4 pt-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton h-5 w-24" />
            </div>
          ))}
        </div>
      </div>
      <div className="glass rounded-card p-5">
        <div className="skeleton mb-4 h-4 w-36" />
        <ul className="space-y-3.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="flex items-center gap-3">
              <div className="skeleton h-[30px] w-[30px] shrink-0 rounded-[8px]" />
              <div className="flex-1 space-y-1.5">
                <div className="skeleton h-3.5" style={{ width: `${70 - i * 8}%` }} />
                <div className="skeleton h-2.5 w-24" />
              </div>
              <div className="skeleton h-4 w-16" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
