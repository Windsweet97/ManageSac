export function Brand() {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden
        className="brand-mark h-8 w-8 bg-[url('/mark.svg')] bg-contain bg-no-repeat"
      />
      <span className="text-xl font-semibold tracking-[-0.035em]">ManageSac</span>
    </span>
  );
}
