export function BrandLogo({
  className = "h-8 w-8",
}: {
  className?: string;
}) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] bg-white p-1 shadow-xs transition-colors dark:bg-[#111315] ${className}`}
      aria-hidden="true"
    >
      <img
        src="/brand/logo-transparent.png"
        alt="WasteVisor logo"
        width={32}
        height={32}
        className="block h-full w-full object-contain dark:hidden"
      />
      <img
        src="/brand/logo-white-transparent.png"
        alt="WasteVisor logo"
        width={32}
        height={32}
        className="hidden h-full w-full object-contain dark:block"
      />
    </span>
  );
}
