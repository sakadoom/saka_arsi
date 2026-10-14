import { useMemo, useState } from 'react';
import type { AnalysisResponse } from '../../api/projects';
import { Button } from '../ui';

type PertData = AnalysisResponse['pert'];

interface PertChartProps {
  pert: PertData;
}

const CRITICAL = '#dc2626';
const NORMAL = '#94a3b8';

export function PertChart({ pert }: PertChartProps) {
  const [scale, setScale] = useState(1);

  const layout = useMemo(() => {
    const nodeWidth = 200 * scale;
    const nodeHeight = 104 * scale;
    const columnGap = 72 * scale;
    const rowGap = 26 * scale;

    const byColumn = new Map<number, PertData['nodes']>();
    for (const node of pert.nodes) {
      const list = byColumn.get(node.column) ?? [];
      list.push(node);
      byColumn.set(node.column, list);
    }

    const positions = new Map<string, { x: number; y: number; node: PertData['nodes'][number] }>();
    let maxRows = 0;

    for (const [column, nodes] of [...byColumn.entries()].sort((a, b) => a[0] - b[0])) {
      const sorted = [...nodes].sort((a, b) => a.es - b.es || a.name.localeCompare(b.name));
      maxRows = Math.max(maxRows, sorted.length);
      sorted.forEach((node, index) => {
        positions.set(node.id, {
          x: column * (nodeWidth + columnGap),
          y: index * (nodeHeight + rowGap),
          node,
        });
      });
    }

    const columnCount = Math.max(1, pert.columnCount);
    const width = columnCount * (nodeWidth + columnGap) - columnGap + 24;
    const height = Math.max(1, maxRows) * (nodeHeight + rowGap) - rowGap + 24;

    return { positions, width, height, nodeWidth, nodeHeight };
  }, [pert, scale]);

  if (pert.nodes.length === 0) {
    return <p className="text-xs text-slate-500">Belum ada tugas daun untuk digambar sebagai jaringan PERT.</p>;
  }

  const { positions, width, height, nodeWidth, nodeHeight } = layout;

  const edgePath = (fromId: string, toId: string) => {
    const from = positions.get(fromId);
    const to = positions.get(toId);
    if (!from || !to) return null;
    const startX = from.x + nodeWidth;
    const startY = from.y + nodeHeight / 2;
    const endX = to.x;
    const endY = to.y + nodeHeight / 2;
    const elbow = endX > startX + 20 ? startX + (endX - startX) / 2 : startX + 16;
    return `M ${startX} ${startY} H ${elbow} V ${endY} H ${endX}`;
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setScale((value) => Math.max(0.6, Number((value - 0.1).toFixed(2))))}>
          Perkecil
        </Button>
        <span className="text-xs tabular-nums text-slate-500">{Math.round(scale * 100)}%</span>
        <Button variant="secondary" size="sm" onClick={() => setScale((value) => Math.min(1.8, Number((value + 0.1).toFixed(2))))}>
          Perbesar
        </Button>
        <span className="ml-2 flex items-center gap-1.5 text-[11px] text-slate-500">
          <span className="inline-block h-2.5 w-3 rounded-sm border border-red-600" /> Jalur kritis
        </span>
      </div>

      <div className="overflow-auto rounded-lg border border-slate-200 bg-white" data-testid="pert-scroll">
        <svg width={width} height={height} role="img" aria-label="Diagram PERT">
          <defs>
            <marker id="pert-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={NORMAL} />
            </marker>
            <marker id="pert-arrow-critical" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={CRITICAL} />
            </marker>
          </defs>

          {pert.edges.map((edge) => {
            const path = edgePath(edge.from, edge.to);
            if (!path) return null;
            return (
              <path
                key={edge.id}
                d={path}
                fill="none"
                stroke={edge.isCritical ? CRITICAL : NORMAL}
                strokeWidth={edge.isCritical ? 1.8 : 1.3}
                markerEnd={edge.isCritical ? 'url(#pert-arrow-critical)' : 'url(#pert-arrow)'}
                data-testid={`pert-edge-${edge.id}`}
              >
                <title>{`${edge.type}${edge.lagDays !== 0 ? ` lag ${edge.lagDays}` : ''}`}</title>
              </path>
            );
          })}

          {pert.nodes.map((node) => {
            const position = positions.get(node.id);
            if (!position) return null;
            const stroke = node.isCritical ? CRITICAL : '#cbd5e1';
            const fontSize = 10 * scale;
            return (
              <g
                key={node.id}
                transform={`translate(${position.x}, ${position.y})`}
                data-testid={`pert-node-${node.id}`}
                data-critical={node.isCritical ? 'true' : 'false'}
              >
                <rect
                  width={nodeWidth}
                  height={nodeHeight}
                  rx={6}
                  fill={node.isCritical ? '#fef2f2' : '#ffffff'}
                  stroke={stroke}
                  strokeWidth={node.isCritical ? 2 : 1.2}
                />
                <rect width={nodeWidth} height={22 * scale} rx={6} fill={node.isCritical ? CRITICAL : '#f1f5f9'} />
                <text x={8} y={15 * scale} fontSize={fontSize} fill={node.isCritical ? '#ffffff' : '#0f172a'} fontWeight={600}>
                  {node.name.length > 26 ? `${node.name.slice(0, 24)}…` : node.name}
                </text>
                <text x={8} y={38 * scale} fontSize={fontSize} fill="#475569">
                  Durasi: {node.durationDays} hari
                </text>
                <text x={8} y={52 * scale} fontSize={fontSize} fill="#475569">
                  ES/EF: {node.es} / {node.ef}
                </text>
                <text x={8} y={66 * scale} fontSize={fontSize} fill="#475569">
                  LS/LF: {node.ls} / {node.lf}
                </text>
                <text x={8} y={80 * scale} fontSize={fontSize} fill={node.isCritical ? CRITICAL : '#475569'}>
                  Slack: {node.slack}
                  {node.expectedTime !== null ? `  te: ${node.expectedTime}` : ''}
                </text>
                {node.variance !== null ? (
                  <text x={8} y={94 * scale} fontSize={fontSize} fill="#64748b">
                    Variansi: {node.variance.toFixed(3)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
