import { useEffect, useRef, useState } from 'react';
import type { WorldInfo } from '../shared/protocol';
import { useSimStore } from './store';

const PADDING = 28;
const MIN_RADIUS = 6;
const MAX_RADIUS = 16;
const PALE = [228, 236, 221];
const GREEN = [46, 125, 50];

interface Layout {
  scale: number;
  toScreen: (x: number, y: number) => [number, number];
  radius: (capacity: number) => number;
}

function layoutOf(world: WorldInfo, width: number, height: number): Layout {
  const scale = Math.min(
    (width - 2 * PADDING) / world.mapWidth,
    (height - 2 * PADDING) / world.mapHeight,
  );
  const offX = (width - scale * world.mapWidth) / 2;
  const offY = (height - scale * world.mapHeight) / 2;
  const maxCap = Math.max(...world.locations.map((l) => l.capacity), 1);
  // Denser worlds get smaller circles so they do not overlap.
  const density = Math.min(1, Math.sqrt(20 / Math.max(world.locations.length, 1)));
  const maxR = Math.max(MIN_RADIUS + 3, MAX_RADIUS * density);
  return {
    scale,
    toScreen: (x, y) => [offX + x * scale, offY + y * scale],
    radius: (c) =>
      MIN_RADIUS * Math.max(density, 0.7) + (maxR - MIN_RADIUS) * Math.sqrt(c / maxCap),
  };
}

function fillColor(fill: number): string {
  const t = Math.min(Math.max(fill, 0), 1);
  const c = PALE.map((p, i) => Math.round(p + (GREEN[i]! - p) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/** Schematic map: locations as circles (size — capacity, colour — fill), roads as lines. */
export function MapCanvas() {
  const world = useSimStore((s) => s.world);
  const snapshot = useSimStore((s) => s.snapshot);
  const selected = useSimStore((s) => s.selectedLocation);
  const selectLocation = useSimStore((s) => s.selectLocation);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(300, Math.floor(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const height = world ? Math.round((width * world.mapHeight) / world.mapWidth) : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !world) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const lay = layoutOf(world, width, height);

    ctx.strokeStyle = '#b9b6ad';
    ctx.lineWidth = 1.5;
    for (const l of world.locations) {
      const [x1, y1] = lay.toScreen(l.x, l.y);
      for (const n of l.neighbors) {
        if (n.id < l.id) continue;
        const m = world.locations[n.id]!;
        const [x2, y2] = lay.toScreen(m.x, m.y);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }

    for (const l of world.locations) {
      const [x, y] = lay.toScreen(l.x, l.y);
      const r = lay.radius(l.capacity);
      const food = snapshot?.food[l.id] ?? 0;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = fillColor(food / l.capacity);
      ctx.fill();
      ctx.lineWidth = l.id === selected ? 3 : 1;
      ctx.strokeStyle = l.id === selected ? '#222' : '#7b8a74';
      ctx.stroke();
    }

    const sel = selected !== null ? world.locations[selected] : undefined;
    if (sel) {
      const [x, y] = lay.toScreen(sel.x, sel.y);
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      const ty = y + lay.radius(sel.capacity) + 4;
      ctx.strokeText(sel.name, x, ty);
      ctx.fillStyle = '#222';
      ctx.fillText(sel.name, x, ty);
    }
  }, [world, snapshot, selected, width, height]);

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!world) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const lay = layoutOf(world, width, height);
    let best: number | null = null;
    let bestD = Infinity;
    for (const l of world.locations) {
      const [x, y] = lay.toScreen(l.x, l.y);
      const d = Math.hypot(px - x, py - y);
      if (d <= lay.radius(l.capacity) + 6 && d < bestD) {
        best = l.id;
        bestD = d;
      }
    }
    selectLocation(best);
  };

  return (
    <div ref={wrapRef} className="map-wrap">
      {world && (
        <canvas
          ref={canvasRef}
          style={{ width, height }}
          onClick={onClick}
          aria-label="Карта мира"
        />
      )}
    </div>
  );
}
