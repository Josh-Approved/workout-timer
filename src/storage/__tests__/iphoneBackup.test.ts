import { readFileSync } from 'fs';
import { join } from 'path';

// AsyncStorage on iOS excludes its folder from iCloud and computer backups unless this key is false, so without it a new or restored iPhone starts with no timers.
test('timers are included in iPhone backups (RCTAsyncStorageExcludeFromBackup is false)', () => {
  const raw = readFileSync(join(__dirname, '../../../app.json'), 'utf8');
  const infoPlist = JSON.parse(raw).expo.ios.infoPlist;
  expect(infoPlist.RCTAsyncStorageExcludeFromBackup).toBe(false);
});
