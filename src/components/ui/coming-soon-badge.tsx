export function ComingSoonBadge({
  label = "Coming Soon",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[10px] font-semibold leading-none text-gray-500 ${className}`}
    >
      {label}
    </span>
  );
}
