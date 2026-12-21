export function TakeoutAvatar({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={
        large
          ? 'grid aspect-square w-full place-content-center rounded-xl bg-primary-light text-5xl font-semibold text-primary-dark'
          : 'grid h-11 w-11 shrink-0 place-content-center rounded-full bg-primary-light font-semibold text-primary-dark'
      }
    >
      {Array.from(name.trim())[0]?.toUpperCase() ?? '？'}
    </span>
  );
}
