import React, { useRef, useState, useLayoutEffect, useEffect, useMemo } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import { visibleTree } from './data/reading-tree';

const col = 205,
  box = 163;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function ReadingCanvas({
  active,
  expanded,
  onSelect,
  layout = visibleTree,
  fitWhole = false,
}) {
  const row = fitWhole ? 40 : 58,
    boxHeight = fitWhole ? 32 : 44;
  const point = (entry) => ({ x: 96 + entry.depth * col, y: 32 + entry.row * row });
  const minZoom = fitWhole ? 0.14 : 0.58;
  const clampZoom = (k) => Math.max(minZoom, Math.min(2.3, k));
  const host = useRef(null),
    world = useRef(null),
    last = useRef(null),
    anim = useRef(null);
  const previousLayout = useRef(null);
  const [size, setSize] = useState({ width: 600, height: 440 });
  const [camera, setCamera] = useState({ x: 0, y: 0, k: 1 });
  const cameraRef = useRef(camera);
  const points = useRef(new Map()),
    pinch = useRef(null),
    moving = useRef(false),
    blockClick = useRef(false);
  const scene = useMemo(() => layout(expanded), [layout, expanded]);
  function move(next) {
    cameraRef.current = next;
    setCamera(next);
  }
  function stopMotion() {
    if (!anim.current) return;
    const matrix = new DOMMatrix(getComputedStyle(world.current).transform);
    anim.current.cancel();
    anim.current = null;
    move({ x: matrix.e, y: matrix.f, k: matrix.a });
  }
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  function frame(animate, keepOnCollapse = false) {
    const focus = scene.nodes.find((e) => e.node.id === active.id) || scene.nodes[0];
    const center = point(focus);
    const children = scene.edges.filter(([a]) => a === focus).map(([, b]) => b);
    const parent = scene.edges.find(([, b]) => b === focus)?.[0];
    const neighbors = children.length ? children : parent ? [parent] : [];
    const relevant = (fitWhole && focus.depth === 0 ? scene.nodes : [focus, ...neighbors]).map(point);
    const xs = relevant.map((p) => p.x),
      ys = relevant.map((p) => p.y);
    if (parent && children.length && size.width >= 575) {
      const upstream = point(parent);
      if (upstream.y >= Math.min(...ys) - row && upstream.y <= Math.max(...ys) + row) xs.push(upstream.x);
    }
    const left = Math.min(...xs) - box / 2,
      right = Math.max(...xs) + box / 2;
    const top = Math.min(...ys) - boxHeight / 2,
      bottom = Math.max(...ys) + boxHeight / 2;
    const minimumScale = fitWhole && focus.depth === 0 ? minZoom : size.width < 355 ? 0.72 : 0.8;
    const k = Math.max(
      minimumScale,
      Math.min(1.08, (size.width - 34) / (right - left), (size.height - 44) / (bottom - top)),
    );
    const midX = (left + right) / 2,
      midY = (top + bottom) / 2;
    let x = size.width / 2 - midX * k;
    if (!fitWhole && size.width < 355 && children.length) x = 14 - (center.x - box / 2) * k;
    stopMotion();
    const start = cameraRef.current;
    let next = { x, y: size.height / 2 - midY * k, k };
    const before = previousLayout.current;
    if (keepOnCollapse && before?.expanded.has(active.id) && !expanded.has(active.id)) {
      const oldFocus = before.scene.nodes.find((entry) => entry.node.id === active.id);
      if (oldFocus) {
        const old = point(oldFocus);
        next = {
          x: start.x + (old.x - center.x) * start.k,
          y: start.y + (old.y - center.y) * start.k,
          k: start.k,
        };
      }
    }
    move(next);
    if (animate && !reduced() && world.current.animate) {
      const transform = (c) => 'translate(' + c.x + 'px,' + c.y + 'px) scale(' + c.k + ')';
      const player = world.current.animate(
        [{ transform: transform(start) }, { transform: transform(next) }],
        { duration: 370, easing: 'cubic-bezier(.22,.7,.2,1)' },
      );
      anim.current = player;
      player.onfinish = () => {
        if (anim.current === player) anim.current = null;
      };
    }
    last.current = active.id;
    previousLayout.current = { scene, expanded };
  }
  useLayoutEffect(() => {
    frame(!!last.current, true);
  }, [scene, active.id, size.width, size.height]);
  useEffect(
    () => () => {
      anim.current?.cancel();
    },
    [],
  );

  function zoomAt(factor, x, y) {
    stopMotion();
    const c = cameraRef.current,
      k = clampZoom(c.k * factor);
    move({ k, x: x - ((x - c.x) * k) / c.k, y: y - ((y - c.y) * k) / c.k });
  }
  useEffect(() => {
    const el = host.current;
    function wheel(e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.012), e.clientX - rect.left, e.clientY - rect.top);
    }
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  function pointerDown(e) {
    if (e.button !== 0) return;
    stopMotion();
    if (!points.current.size) {
      moving.current = false;
      blockClick.current = false;
    }
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
    if (points.current.size === 2) {
      const [a, b] = [...points.current.values()];
      pinch.current = {
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      };
      moving.current = true;
    }
  }
  function pointerMove(e) {
    const p = points.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (!moving.current && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 5) return;
    moving.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    p.x = e.clientX;
    p.y = e.clientY;
    if (points.current.size === 2 && pinch.current) {
      const [a, b] = [...points.current.values()],
        mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        rect = host.current.getBoundingClientRect();
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        last = pinch.current,
        c = cameraRef.current;
      const k = clampZoom((c.k * distance) / last.distance);
      move({
        k,
        x: mid.x - rect.left - ((last.x - rect.left - c.x) * k) / c.k,
        y: mid.y - rect.top - ((last.y - rect.top - c.y) * k) / c.k,
      });
      pinch.current = { ...mid, distance };
    } else {
      const c = cameraRef.current;
      move({ ...c, x: c.x + dx, y: c.y + dy });
    }
  }
  function end(e) {
    if (!points.current.has(e.pointerId)) return;
    points.current.delete(e.pointerId);
    if (points.current.size < 2) pinch.current = null;
    if (!points.current.size) {
      blockClick.current = moving.current;
      moving.current = false;
    }
  }

  return (
    <div className="km-canvas-shell">
      <div
        className="km-canvas tree-field"
        ref={host}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) end(e);
        }}
        onClickCapture={(e) => {
          if (blockClick.current && e.detail !== 0) {
            e.preventDefault();
            e.stopPropagation();
            blockClick.current = false;
          }
        }}
      >
        <svg width="100%" height="100%" aria-label="从课程向右展开的思维导图">
          <g
            ref={world}
            style={{
              transform: 'translate(' + camera.x + 'px,' + camera.y + 'px) scale(' + camera.k + ')',
            }}
          >
            {scene.edges.map(([a, b]) => {
              const from = point(a),
                to = point(b),
                x = from.x + box / 2,
                end = to.x - box / 2,
                mid = (x + end) / 2;
              return (
                <path
                  key={b.node.id}
                  className={'km-edge tree-edge ' + b.node.tone}
                  d={
                    'M' +
                    x +
                    ' ' +
                    from.y +
                    ' C' +
                    mid +
                    ' ' +
                    from.y +
                    ' ' +
                    mid +
                    ' ' +
                    to.y +
                    ' ' +
                    end +
                    ' ' +
                    to.y
                  }
                />
              );
            })}
            {scene.nodes.map((e) => {
              const n = e.node,
                { x, y } = point(e),
                branch = n.children.length > 0;
              const label = n.name === '模型、视图与控制器' ? 'MVC · 三种职责' : n.name;
              const title =
                Array.from(label).length > 18 ? Array.from(label).slice(0, 17).join('') + '…' : label;
              const glyphs = Array.from(title),
                split = glyphs.length > 10;
              const pivot = glyphs.findIndex(
                (ch, i) => i >= glyphs.length - 10 && i >= 3 && i <= 9 && ' ·、：'.includes(ch),
              );
              const cut = pivot > 0 ? pivot : Math.ceil(glyphs.length / 2);
              const lines = split
                ? [glyphs.slice(0, cut).join('').trim(), glyphs.slice(cut).join('').trim()]
                : [title];
              return (
                <g
                  key={n.id}
                  className={
                    'km-node rt-node ' +
                    n.tone +
                    (n.id === active.id ? ' current' : '') +
                    (branch ? '' : ' rt-leaf')
                  }
                  role="button"
                  tabIndex="0"
                  aria-label={n.name}
                  aria-expanded={branch ? expanded.has(n.id) : undefined}
                  aria-current={n.id === active.id ? 'true' : undefined}
                  onClick={() => onSelect(n)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(n);
                    }
                  }}
                  style={{ transform: 'translate(' + x + 'px,' + y + 'px)' }}
                >
                  <title>{n.name}</title>
                  <rect x={-box / 2} y={-boxHeight / 2} width={box} height={boxHeight} rx={9} />
                  <text className="km-node-title" textAnchor="middle">
                    {lines.map((l, i) => (
                      <tspan key={i} x={branch ? -8 : 0} y={split ? -2 + i * 15 : 5}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                  {branch && (
                    <text className="rt-sign" aria-hidden="true" x={box / 2 - 16} y={5} textAnchor="middle">
                      {expanded.has(n.id) ? '−' : '+'}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      <div className="km-canvas-foot">
        <span>拖动平移 · 点分支展开或收起</span>
        <div className="km-actions">
          <button
            aria-label="缩小地图"
            disabled={camera.k <= minZoom}
            onClick={() => zoomAt(0.8, size.width / 2, size.height / 2)}
          >
            <Minus size={15} />
          </button>
          <button aria-label="定位当前分支" onClick={() => frame(true)}>
            <Maximize size={15} />
          </button>
          <button
            aria-label="放大地图"
            disabled={camera.k >= 2.3}
            onClick={() => zoomAt(1.25, size.width / 2, size.height / 2)}
          >
            <Plus size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
