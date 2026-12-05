import { useSimStore } from './store';

/** «9 дней 6 часов» */
function lifetimeWord(ticks: number): string {
  const days = Math.floor(ticks / 24);
  const hours = ticks % 24;
  const parts = [];
  if (days > 0) parts.push(`${days} ${plural(days, 'день', 'дня', 'дней')}`);
  if (hours > 0 || days === 0) parts.push(`${hours} ${plural(hours, 'час', 'часа', 'часов')}`);
  return parts.join(' ');
}

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** True when the world had hommi and none is alive. */
export function useAllDead(): boolean {
  return useSimStore((s) => {
    const h = s.snapshot?.hommi;
    return !!h && h.length > 0 && h.every((x) => x.dead !== null);
  });
}

/** The summary shown when the last hommi has died. */
export function EndBanner() {
  const snapshot = useSimStore((s) => s.snapshot);
  const allDead = useAllDead();
  if (!snapshot || !allDead) return null;

  // The world lived until the last death (the tick it happened in counts).
  const lived = Math.max(...snapshot.hommi.map((h) => h.dead!.tick)) + 1;
  const causes = new Map<string, number>();
  for (const h of snapshot.hommi) causes.set(h.dead!.cause, (causes.get(h.dead!.cause) ?? 0) + 1);
  return (
    <section className="ended" role="status">
      <b>Все хомми умерли.</b> Мир прожил {lifetimeWord(lived)}.{' '}
      {[...causes].map(([cause, n]) => `Умерли ${cause}: ${n}`).join(' · ')}.
    </section>
  );
}
