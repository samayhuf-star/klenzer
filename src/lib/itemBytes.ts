/** Pure size helpers, free of native imports so they can be tested. */
type Sized = { id: string; size: number; cloudBytes?: number };

/** Everything an item takes up: on this device, or in iCloud when the original is only there. */
export const fullBytes = (i: Pick<Sized, 'size' | 'cloudBytes'>) => i.size + (i.cloudBytes ?? 0);
export const sumFull = (items: Sized[]) => items.reduce((n, i) => n + fullBytes(i), 0);

/** One entry per photo: a Live Photo can also sit in a duplicate set and must not be counted twice. */
export const uniqueById = <T extends Sized>(items: T[]): T[] => [...new Map(items.map((i) => [i.id, i])).values()];
