import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandMark } from './brand-mark';

describe('BrandMark', () => {
  it('renders decorative Option A monogram paths by default', () => {
    const { container } = render(<BrandMark />);
    const root = container.firstElementChild;
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root).not.toHaveAttribute('role');
    expect(root).toHaveClass('h-8', 'w-8', 'rounded-md');

    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('viewBox', '0 0 64 64');
    const paths = container.querySelectorAll('path');
    expect(paths).toHaveLength(2);
    expect(paths[0]).toHaveAttribute('d', 'M 45.01 20.29 A 17.5 17.5 0 1 0 45.01 43.71');
    expect(paths[1]).toHaveAttribute('d', 'M 32 21 V 43 M 24.5 29 H 39.5');
  });

  it('supports md and lg sizes', () => {
    const { container, rerender } = render(<BrandMark size="md" />);
    expect(container.firstElementChild).toHaveClass('h-10', 'w-10', 'rounded-lg');

    rerender(<BrandMark size="lg" />);
    expect(container.firstElementChild).toHaveClass('h-12', 'w-12', 'rounded-[14px]');
  });

  it('exposes role="img" and aria-label when label is provided', () => {
    render(<BrandMark label="Logotipo do Comuniva" />);
    const img = screen.getByRole('img', { name: 'Logotipo do Comuniva' });
    expect(img).toBeInTheDocument();
    expect(img).not.toHaveAttribute('aria-hidden');
  });
});
