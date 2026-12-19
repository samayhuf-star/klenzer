import fs from 'fs';
import path from 'path';

describe('withKlenzerWidgets plugin resource filter', () => {
  const pluginSrc = fs.readFileSync(path.join(__dirname, '../../plugins/withKlenzerWidgets.js'), 'utf8');

  it('never uses a loose Info.plist regex that would strip GoogleService-Info.plist', () => {
    expect(pluginSrc).not.toMatch(/\/Info\\\.plist/);
    expect(pluginSrc).toContain("comment === 'Info.plist in Resources'");
    expect(pluginSrc).toContain('GoogleService-Info.plist');
  });

  it('filters only exact widget Info.plist and KlenzerWidgets.entitlements comments', () => {
    const TARGET = 'KlenzerWidgets';
    const isStripped = (comment: string) =>
      comment === 'Info.plist in Resources' || comment === `${TARGET}.entitlements in Resources`;

    expect(isStripped('Info.plist in Resources')).toBe(true);
    expect(isStripped('KlenzerWidgets.entitlements in Resources')).toBe(true);
    expect(isStripped('GoogleService-Info.plist in Resources')).toBe(false);
    expect(isStripped('Expo.plist in Resources')).toBe(false);
    expect(isStripped('PrivacyInfo.xcprivacy in Resources')).toBe(false);
  });
});
