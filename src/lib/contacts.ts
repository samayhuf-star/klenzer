import * as Contacts from 'expo-contacts';
import {
  DuplicateContactGroup,
  duplicateContactsExtraCount,
  findDuplicateContacts,
  normalizeEmail,
  normalizeName,
  normalizePhone,
  SimpleContact,
} from './contactsCore';

export {
  duplicateContactsExtraCount,
  findDuplicateContacts,
  normalizeEmail,
  normalizeName,
  normalizePhone,
};
export type { DuplicateContactGroup, SimpleContact };

export async function getContactsPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  try {
    const perm = await Contacts.getPermissionsAsync();
    if (perm.granted) return 'granted';
    return perm.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'undetermined';
  }
}

export async function requestContactsPermission(): Promise<boolean> {
  try {
    const perm = await Contacts.requestPermissionsAsync();
    return perm.granted;
  } catch {
    return false;
  }
}

export async function scanDuplicateContacts(): Promise<{ totalContacts: number; groups: DuplicateContactGroup[] }> {
  const { data } = await Contacts.getContactsAsync({
    fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails],
  });
  const simple: SimpleContact[] = data
    .filter((c): c is Contacts.ExistingContact => typeof c.id === 'string' && c.id.length > 0)
    .map((c) => ({
      id: c.id,
      name: c.name || [c.firstName, c.lastName].filter(Boolean).join(' ') || 'Unnamed Contact',
      phones: (c.phoneNumbers ?? []).map((p) => p.number ?? '').filter(Boolean),
      emails: (c.emails ?? []).map((e) => e.email ?? '').filter(Boolean),
    }));
  return {
    totalContacts: simple.length,
    groups: findDuplicateContacts(simple),
  };
}

/** Merge duplicate contacts into the primary contact (first in group) and delete the extras. */
export async function mergeDuplicateGroup(group: DuplicateContactGroup): Promise<number> {
  if (group.contacts.length < 2) return 0;
  const primary = group.contacts[0];
  const extras = group.contacts.slice(1);

  const primaryFull = await Contacts.getContactByIdAsync(primary.id, [
    Contacts.Fields.Name,
    Contacts.Fields.FirstName,
    Contacts.Fields.LastName,
    Contacts.Fields.PhoneNumbers,
    Contacts.Fields.Emails,
  ]);

  if (primaryFull && primaryFull.id) {
    const seenPhones = new Set(
      (primaryFull.phoneNumbers ?? []).map((p) => normalizePhone(p.number ?? '')).filter(Boolean),
    );
    const seenEmails = new Set(
      (primaryFull.emails ?? []).map((e) => normalizeEmail(e.email ?? '')).filter(Boolean),
    );
    const mergedPhones = [...(primaryFull.phoneNumbers ?? [])];
    const mergedEmails = [...(primaryFull.emails ?? [])];

    for (const extra of extras) {
      for (const p of extra.phones) {
        const key = normalizePhone(p);
        if (key && !seenPhones.has(key)) {
          seenPhones.add(key);
          mergedPhones.push({ label: 'mobile', number: p });
        }
      }
      for (const e of extra.emails) {
        const key = normalizeEmail(e);
        if (key && !seenEmails.has(key)) {
          seenEmails.add(key);
          mergedEmails.push({ label: 'home', email: e });
        }
      }
    }

    await Contacts.updateContactAsync({
      ...primaryFull,
      id: primaryFull.id,
      phoneNumbers: mergedPhones,
      emails: mergedEmails,
    });
  }

  let removed = 0;
  for (const extra of extras) {
    try {
      await Contacts.removeContactAsync(extra.id);
      removed++;
    } catch {}
  }
  return removed;
}
