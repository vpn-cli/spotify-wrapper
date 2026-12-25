import '@testing-library/jest-dom';
import { beforeAll, vi } from 'vitest';
import { preloadResponsiveSheet } from '@/components/ui/ResponsiveSheet';

beforeAll(async () => {
  await preloadResponsiveSheet();
});

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// The holiday looks follow the date. The tests must see the same page every day.
process.env.NEXT_PUBLIC_SEASON = 'off';
