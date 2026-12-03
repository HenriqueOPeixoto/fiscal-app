export function SkeletonRows({ rows = 6, cols }: { rows?: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r}>
          {Array.from({ length: cols }).map((_, c) => (
            <td key={c} className="px-4 py-3.5">
              <div className="h-3 bg-slate-800 rounded animate-pulse" style={{ width: `${50 + ((r + c) * 17) % 45}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

export function SkeletonList({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-slate-800">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="px-5 py-4 flex items-center gap-4">
          <div className="h-3 w-16 bg-slate-800 rounded animate-pulse" />
          <div className="h-3 flex-1 bg-slate-800 rounded animate-pulse" />
          <div className="h-3 w-24 bg-slate-800 rounded animate-pulse" />
        </div>
      ))}
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="p-8 text-center">
      <p className="text-sm text-red-400">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 text-xs text-slate-400 hover:text-white underline">
          Tentar novamente
        </button>
      )}
    </div>
  )
}
