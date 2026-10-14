import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { computePert, createCalendar } from 'shared';
import { buildSeedFixture } from '../../test/fixtures';
import { PertChart } from './PertChart';

function buildPert() {
  const fixture = buildSeedFixture();
  const calendar = createCalendar(
    fixture.project.weekendDays,
    fixture.holidays.map((holiday) => holiday.date),
  );
  return {
    fixture,
    pert: computePert({
      tasks: fixture.tasks,
      dependencies: fixture.dependencies,
      calendar,
      projectStartDate: fixture.project.startDate,
    }),
  };
}

describe('PertChart', () => {
  it('menggambar satu node untuk setiap tugas daun', () => {
    const { fixture, pert } = buildPert();
    render(<PertChart pert={pert} />);

    expect(pert.nodes).toHaveLength(12);
    expect(screen.getByTestId(`pert-node-${fixture.idByKey.t11}`)).toBeInTheDocument();
    // Tugas induk tidak muncul pada jaringan PERT.
    expect(screen.queryByTestId(`pert-node-${fixture.idByKey.g1}`)).not.toBeInTheDocument();
  });

  it('menandai node kritis dengan warna merah', () => {
    const { pert } = buildPert();
    render(<PertChart pert={pert} />);

    const criticalIds = pert.nodes.filter((node) => node.isCritical).map((node) => node.id);
    expect(criticalIds.length).toBeGreaterThan(0);

    for (const id of criticalIds) {
      const node = screen.getByTestId(`pert-node-${id}`);
      expect(node).toHaveAttribute('data-critical', 'true');
      const bodyRect = node.querySelectorAll('rect')[0];
      expect(bodyRect.getAttribute('fill')).toBe('#fef2f2');
      expect(bodyRect.getAttribute('stroke')).toBe('#dc2626');
    }
  });

  it('tidak menandai node non-kritis sebagai kritis', () => {
    const { pert } = buildPert();
    render(<PertChart pert={pert} />);

    const nonCritical = pert.nodes.filter((node) => !node.isCritical);
    expect(nonCritical.length).toBeGreaterThan(0);

    for (const node of nonCritical) {
      const element = screen.getByTestId(`pert-node-${node.id}`);
      expect(element).toHaveAttribute('data-critical', 'false');
      expect(element.querySelectorAll('rect')[0].getAttribute('stroke')).toBe('#cbd5e1');
    }
  });

  it('menempatkan node pada kolom sesuai kedalaman jalur terpanjang', () => {
    const { fixture, pert } = buildPert();
    const columnOf = (key: string) =>
      pert.nodes.find((node) => node.id === fixture.idByKey[key])?.column;

    // 1.1 kickoff -> 1.2 spesifikasi -> 2.1 riset
    expect(columnOf('t11')).toBe(0);
    expect(columnOf('t12')).toBe(1);
    expect(columnOf('t21')).toBe(2);
    expect(pert.columnCount).toBeGreaterThanOrEqual(3);
  });

  it('menggambar panah dependensi antar node', () => {
    const { pert } = buildPert();
    render(<PertChart pert={pert} />);

    expect(pert.edges.length).toBe(13);
    for (const edge of pert.edges) {
      expect(screen.getByTestId(`pert-edge-${edge.id}`)).toBeInTheDocument();
    }
  });
});
