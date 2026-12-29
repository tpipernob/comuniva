import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SegmentedNavTabs, SegmentedTabs } from './segmented-tabs';

describe('SegmentedNavTabs', () => {
  it('uses a responsive 2-column grid on mobile when rendering 4 or more items', () => {
    render(
      <MemoryRouter initialEntries={['/kids']}>
        <SegmentedNavTabs
          ariaLabel="Seções do Ministério Infantil"
          className="lg:hidden"
          items={[
            { to: '/kids', label: 'Check-in', end: true },
            { to: '/kids/schedules', label: 'Escalas' },
            { to: '/kids/team', label: 'Equipe e Salas' },
            { to: '/kids/alerts', label: 'Central de Avisos' },
          ]}
        />
      </MemoryRouter>,
    );

    const nav = screen.getByRole('navigation', { name: 'Seções do Ministério Infantil' });
    expect(nav).toHaveClass('grid', 'grid-cols-2', 'sm:flex', 'lg:hidden', 'max-w-full');
    expect(screen.getByRole('link', { name: 'Central de Avisos' })).toHaveClass('min-w-0');
  });

  it('keeps a single scrollable row when rendering up to 3 items', () => {
    render(
      <MemoryRouter initialEntries={['/worship/schedules']}>
        <SegmentedNavTabs
          ariaLabel="Seções do Ministério de Louvor"
          className="lg:hidden"
          items={[
            { to: '/worship/schedules', label: 'Escalas' },
            { to: '/worship/repertoire', label: 'Repertório' },
            { to: '/worship/team', label: 'Equipe' },
          ]}
        />
      </MemoryRouter>,
    );

    const nav = screen.getByRole('navigation', { name: 'Seções do Ministério de Louvor' });
    expect(nav).toHaveClass('flex', 'overflow-x-auto', 'no-scrollbar', 'lg:hidden');
    expect(nav).not.toHaveClass('grid-cols-2');
  });
});

describe('SegmentedTabs', () => {
  it('switches to a 2-column mobile grid for 4 or more tabs and keeps overflow safe', () => {
    render(
      <SegmentedTabs
        ariaLabel="Abas de teste"
        activeId="a"
        onChange={vi.fn()}
        items={[
          { id: 'a', label: 'Check-in' },
          { id: 'b', label: 'Escalas' },
          { id: 'c', label: 'Equipe e Salas' },
          { id: 'd', label: 'Central de Avisos' },
        ]}
      />,
    );

    const tablist = screen.getByRole('tablist', { name: 'Abas de teste' });
    expect(tablist).toHaveClass('grid', 'grid-cols-2', 'sm:flex', 'max-w-full');
  });
});
