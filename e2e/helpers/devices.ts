import { test, type TestInfo } from '@playwright/test';

type Device = 'iphone' | 'pixel' | 'iphone-reduced' | 'desktop';

/**
 * Leaves out devices on which a test would prove the same again: it checks logic, and neither the test nor the code
 * behind it does something else there. One WebKit (iphone) and one Chromium (pixel) always stay.
 */
export function sameElsewhere(testInfo: TestInfo, ...devices: Exclude<Device, 'iphone' | 'pixel'>[]) {
  test.skip((devices as string[]).includes(testInfo.project.name), 'proves the same as on the iphone and the pixel');
}
