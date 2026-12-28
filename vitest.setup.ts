import '@testing-library/jest-dom';
import { beforeAll, vi } from 'vitest';

// A test file with "@vitest-environment node" has no page: it needs none of this.
if (typeof window !== 'undefined') {
  // Loaded here and not in the hook: the hook has a time limit, and a busy PC needs longer to load it.
  const { preloadResponsiveSheet } = await import('@/components/ui/ResponsiveSheet');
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
}

// The holiday looks follow the date. The tests must see the same page every day.
process.env.NEXT_PUBLIC_SEASON = 'off';
