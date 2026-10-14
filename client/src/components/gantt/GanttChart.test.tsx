import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildSeedFixture } from '../../test/fixtures';
import { GanttChart } from './GanttChart';
import { ZOOM_DAY_WIDTH, buildTaskRows, computeRange } from './timeline';

function renderChart(zoom: 'day' | 'week' | 'month' = 'day') {
  const fixture = buildSeedFixture();
  const rows = buildTaskRows(fixture.tasks, new Set());
  const range = computeRange(fixture.project, fixture.tasks, zoom);

  const utils = render(
    <GanttChart
      range={range}
      zoom={zoom}
      rows={rows}
      dependencies={fixture.dependencies}
      holidays={new Set(fixture.holidays.map((holiday) => holiday.date))}
      weekendDays={fixture.project.weekendDays}
      criticalIds={new Set()}
      highlightCritical={false}
      scrollRef={createRef<HTMLDivElement>()}
      onScroll={vi.fn()}
      onOpenTask={vi.fn()}
      onBarPointerDown={vi.fn()}
      dragging={false}
    />,
  );

  return { fixture, rows, range, ...utils };
}

describe('GanttChart', () => {
  it('menggambar bar untuk setiap tugas daun dari data seed', () => {
    const { fixture } = renderChart();

    for (const key of ['t11', 't12', 't21', 't31', 't41', 't52']) {
      expect(screen.getByTestId(`gantt-bar-${fixture.idByKey[key]}`)).toBeInTheDocument();
    }
  });

  it('menggambar bar gaya bracket untuk tugas induk', () => {
    const { fixture } = renderChart();
    expect(screen.getByTestId(`gantt-summary-${fixture.idByKey.g1}`)).toBeInTheDocument();
    expect(screen.getByTestId(`gantt-summary-${fixture.idByKey.g3}`)).toBeInTheDocument();
    // Tugas induk tidak memakai bar yang bisa di-drag.
    expect(screen.queryByTestId(`gantt-bar-${fixture.idByKey.g1}`)).not.toBeInTheDocument();
  });

  it('menggambar panah dependensi FS dan SS', () => {
    const { fixture } = renderChart();

    const fsArrow = screen.getByTestId(
      `gantt-dependency-${fixture.dependencyIdByPair['t11->t12']}`,
    );
    const ssArrow = screen.getByTestId(
      `gantt-dependency-${fixture.dependencyIdByPair['t12->t21']}`,
    );

    expect(fsArrow).toBeInTheDocument();
    expect(ssArrow).toBeInTheDocument();
    expect(fsArrow.getAttribute('d')).toMatch(/^M .* H .* V .* H /);
    expect(ssArrow.getAttribute('d')).toMatch(/^M .* H .* V .* H /);
    // FS dimulai dari ujung kanan predecessor, SS dari ujung kiri.
    const startX = (element: Element) => Number(element.getAttribute('d')?.split(' ')[1] ?? '0');
    expect(startX(fsArrow)).toBeGreaterThan(startX(ssArrow));
  });

  it('melebar sesuai durasi hari kerja pada zoom Hari', () => {
    const { fixture } = renderChart('day');
    const bar = screen.getByTestId(`gantt-bar-${fixture.idByKey.t11}`);
    const rect = bar.querySelector('rect');
    // Tugas 1.1 berdurasi 3 hari kerja.
    expect(Number(rect?.getAttribute('width'))).toBeCloseTo(3 * ZOOM_DAY_WIDTH.day, 5);
  });

  it('menggeser posisi bar sesuai tanggal mulai yang dihitung', () => {
    const { fixture } = renderChart('day');
    const firstBar = screen.getByTestId(`gantt-bar-${fixture.idByKey.t11}`);
    const laterBar = screen.getByTestId(`gantt-bar-${fixture.idByKey.t41}`);
    const x = (element: Element) => Number(element.querySelector('rect')?.getAttribute('x') ?? '0');
    expect(x(laterBar)).toBeGreaterThan(x(firstBar));
  });

  it('menampilkan lapisan progres pada bar', () => {
    const { fixture } = renderChart();
    const bar = screen.getByTestId(`gantt-bar-${fixture.idByKey.t12}`);
    const rects = bar.querySelectorAll('rect');
    // rect bar + rect progres + handle resize
    expect(rects.length).toBeGreaterThanOrEqual(3);
    expect(Number(rects[1].getAttribute('width'))).toBeGreaterThan(0);
  });
});
