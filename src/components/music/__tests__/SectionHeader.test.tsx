import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { SectionHeader } from '../SectionHeader';

describe('SectionHeader', () => {
  it('renders title with heading token', () => {
    render(<SectionHeader title="Daily Birthday Mix" />);
    const heading = screen.getByRole('heading', { name: /Daily Birthday Mix/i });
    expect(heading).toBeDefined();
    expect(heading.className).toContain('text-heading');
  });

  it('renders optional subtitle and actions', () => {
    render(
      <SectionHeader
        title="Your top vibes"
        subtitle="Based on your top artists' genres"
        actions={<button>Play Vibe</button>}
      />
    );
    expect(screen.getByText("Based on your top artists' genres")).toBeDefined();
    expect(screen.getByRole('button', { name: 'Play Vibe' })).toBeDefined();
  });

  it('renders custom sticker element when sticker ReactNode is provided', () => {
    render(
      <SectionHeader title="Top tracks" sticker={<span data-testid="custom-icon">♪</span>} />
    );
    expect(screen.getByTestId('custom-icon')).toBeDefined();
  });

  it('aligns subtitle with title left edge alongside sticker', () => {
    render(
      <SectionHeader
        title="Daily Mix"
        sticker={<span>♪</span>}
        subtitle="Dynamic blend of your recent listens"
      />
    );
    const heading = screen.getByRole('heading', { name: /Daily Mix/i });
    const subtitle = screen.getByText('Dynamic blend of your recent listens');
    expect(heading.parentElement).toBe(subtitle.parentElement);
  });
});
