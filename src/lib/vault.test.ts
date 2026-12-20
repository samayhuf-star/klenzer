import { hashPin, isValidPinFormat, parseVaultIndex, vaultTotalBytes, verifyPinRecord } from './vaultCore';

describe('Secret Vault PIN & metadata helpers', () => {
  it('validates 4-digit PIN format strictly', () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('0000')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('12345')).toBe(false);
    expect(isValidPinFormat('12ab')).toBe(false);
  });

  it('hashes and verifies salted PIN records deterministically', () => {
    const record = hashPin('4829', 'salt_abc');
    expect(record.startsWith('salt_abc:')).toBe(true);
    expect(record).not.toContain('4829');
    expect(verifyPinRecord('4829', record)).toBe(true);
    expect(verifyPinRecord('4828', record)).toBe(false);
    expect(verifyPinRecord('4829', null)).toBe(false);
  });

  it('parses vault index safely and sums total bytes', () => {
    expect(parseVaultIndex(null)).toEqual([]);
    expect(parseVaultIndex('not-json')).toEqual([]);
    const raw = JSON.stringify([
      { id: 'v1', filename: 'a.jpg', vaultUri: 'file:///a.jpg', mediaType: 'photo', size: 1500, addedAt: 10 },
      { id: 'v2', filename: 'b.mp4', vaultUri: 'file:///b.mp4', mediaType: 'video', size: 4500, addedAt: 20 },
      { bad: true },
    ]);
    const parsed = parseVaultIndex(raw);
    expect(parsed).toHaveLength(2);
    expect(vaultTotalBytes(parsed)).toBe(6000);
  });
});
