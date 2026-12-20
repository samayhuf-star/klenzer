import { duplicateContactsExtraCount, findDuplicateContacts, normalizeEmail, normalizeName, normalizePhone } from './contactsCore';

describe('Duplicate contact detection', () => {
  it('normalizes phones, emails, and names', () => {
    expect(normalizePhone('+1 (415) 555-1234')).toBe('4155551234');
    expect(normalizePhone('555-1234')).toBe('5551234');
    expect(normalizePhone('123')).toBe('');
    expect(normalizeEmail('  Samay@Krosz.com ')).toBe('samay@krosz.com');
    expect(normalizeName('  John   Doe  ')).toBe('john doe');
  });

  it('groups duplicate contacts by phone, email, or exact name', () => {
    const groups = findDuplicateContacts([
      { id: '1', name: 'Alex Smith', phones: ['+1 415-555-0199'], emails: ['alex@example.com'] },
      { id: '2', name: 'Alex S.', phones: ['(415) 555-0199'], emails: [] },
      { id: '3', name: 'Priya Patel', phones: [], emails: ['PRIYA@test.com'] },
      { id: '4', name: 'Priya P', phones: [], emails: ['priya@test.com'] },
      { id: '5', name: 'Unique Person', phones: ['9876543210'], emails: ['unique@test.com'] },
    ]);

    expect(groups).toHaveLength(2);
    expect(duplicateContactsExtraCount(groups)).toBe(2);
    expect(groups[0].contacts[0].id).toBe('1');
  });
});
