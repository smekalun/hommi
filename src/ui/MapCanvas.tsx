import { useEffect, useRef, useState } from 'react';
import type { WorldInfo, WorldSnapshot } from '../shared/protocol';
import { ACTION_CATEGORIES } from '../sim/content/actionCategories';
import { hourOfTick, isNight } from '../sim/engine/time';
import { totalCapacity, totalFood } from './foodView';
import { categoryOf, dotColor, isAsleep } from './hommiView';
import { useSimStore } from './store';

const PADDING = 28;
const MIN_RADIUS = 6;
const MAX_RADIUS = 16;
const PALE = [228, 236, 221];
const GREEN = [46, 125, 50];
const DAY_BG = '#ffffff';
const NIGHT_BG = '#dfe3ee';
const DOT_R = 3.5;
/** More hommi than this in a location → a count badge instead of dots. */
const MAX_DOTS = 12;
const BADGE_R = 10;

interface Dot {
  id: number;
  x: number;
  y: number;
}

interface Badge {
  location: number;
  x: number;
  y: number;
  /** Hommi ids in the location. */
  ids: number[];
}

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
  const maxCap = Math.max(...world.locations.map(totalCapacity), 1);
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

/**
 * Where to draw hommi: dots around a location's circle, or a badge when there are too many; hommi on
 * the road — on the road, at the share of it already walked.
 */
function hommiMarks(world: WorldInfo, snapshot: WorldSnapshot, lay: Layout) {
  const byLocation = new Map<number, number[]>();
  const dots: Dot[] = [];
  snapshot.hommi.forEach((h, id) => {
    if (h.dead) return; // the dead are not on the map
    if (h.travel) {
      const a = world.locations[h.location];
      const b = world.locations[h.travel.to];
      if (!a || !b) return;
      const k = h.travel.done / Math.max(1, h.travel.total);
      const [x, y] = lay.toScreen(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
      dots.push({ id, x, y });
      return;
    }
    const list = byLocation.get(h.location);
    if (list) list.push(id);
    else byLocation.set(h.location, [id]);
  });
  const badges: Badge[] = [];
  for (const [locId, ids] of byLocation) {
    const loc = world.locations[locId];
    if (!loc) continue;
    const [cx, cy] = lay.toScreen(loc.x, loc.y);
    const r = lay.radius(totalCapacity(loc));
    if (ids.length > MAX_DOTS) {
      const off = r * 0.7 + BADGE_R * 0.6;
      badges.push({ location: locId, x: cx + off, y: cy - off, ids });
      continue;
    }
    const ring = Math.max(r + DOT_R + 2, (ids.length * (2 * DOT_R + 2)) / (2 * Math.PI));
    const step = (2 * Math.PI) / Math.max(ids.length, 6);
    ids.forEach((id, i) => {
      const a = -Math.PI / 2 + i * step;
      dots.push({ id, x: cx + ring * Math.cos(a), y: cy + ring * Math.sin(a) });
    });
  }
  return { dots, badges };
}

function fillColor(fill: number): string {
  const t = Math.min(Math.max(fill, 0), 1);
  const c = PALE.map((p, i) => Math.round(p + (GREEN[i]! - p) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/**
 * Schematic map: locations as circles (size — capacity, colour — fill), roads as lines, hommi as dots
 * coloured by action category (hollow — asleep). Darker background at night.
 */
export function MapCanvas() {
  const world = useSimStore((s) => s.world);
  const snapshot = useSimStore((s) => s.snapshot);
  const selected = useSimStore((s) => s.selectedLocation);
  const selectLocation = useSimStore((s) => s.selectLocation);
  const selectedHommi = useSimStore((s) => s.selectedHommi);
  const selectHommi = useSimStore((s) => s.selectHommi);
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
    ctx.fillStyle = isNight(hourOfTick(snapshot?.tick ?? 0)) ? NIGHT_BG : DAY_BG;
    ctx.fillRect(0, 0, width, height);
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
      const r = lay.radius(totalCapacity(l));
      const food = totalFood(snapshot, l.id);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = fillColor(food / totalCapacity(l));
      ctx.fill();
      ctx.lineWidth = l.id === selected ? 3 : 1;
      ctx.strokeStyle = l.id === selected ? '#222' : '#7b8a74';
      ctx.stroke();
    }

    if (snapshot) {
      const { dots, badges } = hommiMarks(world, snapshot, lay);
      for (const d of dots) {
        const h = snapshot.hommi[d.id]!;
        const color = dotColor(h);
        ctx.beginPath();
        ctx.arc(d.x, d.y, DOT_R, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = color;
        if (isAsleep(h)) {
          ctx.fillStyle = '#fff';
          ctx.fill();
        } else {
          ctx.fillStyle = color;
          ctx.fill();
        }
        ctx.stroke();
        if (d.id === selectedHommi) {
          ctx.beginPath();
          ctx.arc(d.x, d.y, DOT_R + 3, 0, Math.PI * 2);
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#222';
          ctx.stroke();
        }
      }
      for (const b of badges) drawBadge(ctx, b, snapshot);
    }

    const sel = selected !== null ? world.locations[selected] : undefined;
    if (sel) {
      const [x, y] = lay.toScreen(sel.x, sel.y);
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      const ty = y + lay.radius(totalCapacity(sel)) + 4;
      ctx.strokeText(sel.name, x, ty);
      ctx.fillStyle = '#222';
      ctx.fillText(sel.name, x, ty);
    }
  }, [world, snapshot, selected, selectedHommi, width, height]);

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!world) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const lay = layoutOf(world, width, height);
    if (snapshot) {
      const { dots, badges } = hommiMarks(world, snapshot, lay);
      for (const d of dots) {
        if (Math.hypot(px - d.x, py - d.y) <= DOT_R + 3) {
          selectHommi(d.id);
          return;
        }
      }
      for (const b of badges) {
        if (Math.hypot(px - b.x, py - b.y) <= BADGE_R + 2) {
          selectLocation(b.location);
          return;
        }
      }
    }
    let best: number | null = null;
    let bestD = Infinity;
    for (const l of world.locations) {
      const [x, y] = lay.toScreen(l.x, l.y);
      const d = Math.hypot(px - x, py - y);
      if (d <= lay.radius(totalCapacity(l)) + 6 && d < bestD) {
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

/** Count badge: a pie of action categories (asleep — pale) with the number of hommi on top. */
function drawBadge(ctx: CanvasRenderingContext2D, b: Badge, snapshot: WorldSnapshot) {
  const slices: { color: string; asleep: boolean; n: number }[] = [];
  for (const c of ACTION_CATEGORIES) {
    for (const asleep of [false, true]) {
      const n = b.ids.filter((id) => {
        const h = snapshot.hommi[id]!;
        return categoryOf(h)?.id === c.id && isAsleep(h) === asleep;
      }).length;
      if (n > 0) slices.push({ color: c.color, asleep, n });
    }
  }
  const unknown = b.ids.length - slices.reduce((s, x) => s + x.n, 0);
  if (unknown > 0) slices.push({ color: '#999', asleep: false, n: unknown });

  let a = -Math.PI / 2;
  for (const s of slices) {
    const da = (2 * Math.PI * s.n) / b.ids.length;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.arc(b.x, b.y, BADGE_R, a, a + da);
    ctx.closePath();
    ctx.globalAlpha = s.asleep ? 0.45 : 1;
    ctx.fillStyle = s.color;
    ctx.fill();
    ctx.globalAlpha = 1;
    a += da;
  }
  ctx.beginPath();
  ctx.arc(b.x, b.y, BADGE_R, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#555';
  ctx.stroke();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.strokeText(String(b.ids.length), b.x, b.y);
  ctx.fillStyle = '#fff';
  ctx.fillText(String(b.ids.length), b.x, b.y);
}
