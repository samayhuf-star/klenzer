export type SimpleContact = {
  id: string;
  name: string;
  phones: string[];
  emails: string[];
};

export type DuplicateContactGroup = {
  id: string;
  reason: 'phone' | 'email' | 'name';
  contacts: SimpleContact[];
};

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D+/g, '');
  if (digits.length < 7) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeName(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Pure duplicate contact detector using Union-Find across normalized phones, emails, and exact full names.
 */
export function findDuplicateContacts(contacts: SimpleContact[]): DuplicateContactGroup[] {
  const n = contacts.length;
  if (n < 2) return [];

  const parent = Array.from({ length: n }, (_, i) => i);
  const reasonByRoot = new Map<number, 'phone' | 'email' | 'name'>();

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };

  const union = (a: number, b: number, reason: 'phone' | 'email' | 'name') => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    parent[rb] = ra;
    if (!reasonByRoot.has(ra) || reason === 'phone') {
      reasonByRoot.set(ra, reason);
    }
  };

  const byPhone = new Map<string, number>();
  const byEmail = new Map<string, number>();
  const byName = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const c = contacts[i];
    for (const p of c.phones) {
      const key = normalizePhone(p);
      if (!key) continue;
      const prev = byPhone.get(key);
      if (prev !== undefined) union(prev, i, 'phone');
      else byPhone.set(key, i);
    }
    for (const e of c.emails) {
      const key = normalizeEmail(e);
      if (!key) continue;
      const prev = byEmail.get(key);
      if (prev !== undefined) union(prev, i, 'email');
      else byEmail.set(key, i);
    }
    const nameKey = normalizeName(c.name);
    if (nameKey && nameKey.length >= 2) {
      const prev = byName.get(nameKey);
      if (prev !== undefined) union(prev, i, 'name');
      else byName.set(nameKey, i);
    }
  }

  const buckets = new Map<number, SimpleContact[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const list = buckets.get(r);
    if (list) list.push(contacts[i]);
    else buckets.set(r, [contacts[i]]);
  }

  const groups: DuplicateContactGroup[] = [];
  for (const [root, list] of buckets.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort(
      (a, b) =>
        b.phones.length + b.emails.length - (a.phones.length + a.emails.length) ||
        b.name.length - a.name.length,
    );
    groups.push({
      id: sorted[0].id,
      reason: reasonByRoot.get(root) ?? 'name',
      contacts: sorted,
    });
  }

  return groups.sort((a, b) => b.contacts.length - a.contacts.length);
}

export function duplicateContactsExtraCount(groups: DuplicateContactGroup[]): number {
  return groups.reduce((sum, g) => sum + Math.max(0, g.contacts.length - 1), 0);
}
