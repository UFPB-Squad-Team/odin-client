export function MimirIcon({ size = 28, className = "" }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
    <circle cx="24" cy="24" r="18" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="24" cy="24" r="10" stroke="currentColor" strokeWidth="1.4" opacity=".55" />
    <circle cx="24" cy="24" r="3.8" fill="currentColor" />
    <path d="M24 1v7m0 32v7M1 24h7m32 0h7M7.7 7.7l5 5m22.6 22.6 5 5M7.7 40.3l5-5m22.6-22.6 5-5" stroke="currentColor" strokeWidth="1.4" opacity=".45" />
  </svg>;
}
