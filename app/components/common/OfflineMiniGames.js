"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';

const TEMPO_BEST_KEY = 'gs_offline_tempo_best_v1';
const SNAKE_BEST_KEY = 'gs_offline_snake_best_v1';
const MEMORY_BEST_KEY = 'gs_offline_memory_best_v1';

function readStoredBest(key) {
  if (typeof window === 'undefined') return 0;
  try {
    const val = Number(window.localStorage.getItem(key) || 0);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function writeStoredBest(key, val) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, String(Math.floor(val)));
  } catch {}
}

/** Draw a crisp flat single eighth note (♪) on canvas. */
function drawSingleNote(ctx, cx, bottomY, size, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  const rx = size * 0.24;
  const ry = size * 0.17;
  const headX = cx - size * 0.08;
  const headY = bottomY - ry - 1;

  // Note head (tilted oval)
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(-0.32);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Stem
  const stemX = headX + rx * 0.72;
  const stemTop = bottomY - size;
  ctx.lineWidth = Math.max(2.4, size * 0.095);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(stemX, headY);
  ctx.lineTo(stemX, stemTop);
  ctx.stroke();

  // Flag
  ctx.beginPath();
  ctx.moveTo(stemX, stemTop);
  ctx.quadraticCurveTo(stemX + size * 0.34, stemTop + size * 0.14, stemX + size * 0.22, stemTop + size * 0.44);
  ctx.stroke();
  ctx.restore();
}

/** Draw a crisp flat beamed double eighth note (♫) on canvas. */
function drawDoubleNote(ctx, cx, bottomY, size, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  const rx = size * 0.2;
  const ry = size * 0.14;
  const leftHeadX = cx - size * 0.28;
  const rightHeadX = cx + size * 0.22;
  const leftHeadY = bottomY - ry - 1;
  const rightHeadY = bottomY - ry - size * 0.08;

  // Note heads
  [
    [leftHeadX, leftHeadY],
    [rightHeadX, rightHeadY],
  ].forEach(([hx, hy]) => {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(-0.3);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Stems
  const lw = Math.max(2.2, size * 0.085);
  const leftStemX = leftHeadX + rx * 0.7;
  const rightStemX = rightHeadX + rx * 0.7;
  const leftTop = bottomY - size * 0.92;
  const rightTop = bottomY - size;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(leftStemX, leftHeadY);
  ctx.lineTo(leftStemX, leftTop);
  ctx.moveTo(rightStemX, rightHeadY);
  ctx.lineTo(rightStemX, rightTop);
  ctx.stroke();

  // Top beam
  ctx.beginPath();
  ctx.moveTo(leftStemX, leftTop);
  ctx.lineTo(rightStemX, rightTop);
  ctx.lineWidth = Math.max(3.6, size * 0.15);
  ctx.lineCap = 'butt';
  ctx.stroke();
  ctx.restore();
}

/** Draw a simple flat cloud shape (no gradients). */
function drawFlatCloud(ctx, x, y, scale, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 44 * scale, 10 * scale);
  ctx.beginPath();
  ctx.arc(x + 12 * scale, y, 9 * scale, Math.PI, 0);
  ctx.arc(x + 25 * scale, y - 2 * scale, 12 * scale, Math.PI, 0);
  ctx.arc(x + 36 * scale, y + 1 * scale, 7 * scale, Math.PI, 0);
  ctx.fill();
  ctx.restore();
}

/** Small crisp SVG icons for the offline game launcher. */
export function TempoRunIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2" y="10" width="3.5" height="9" rx="0.5" fill="#1ed760" />
      <rect x="7" y="5" width="3.5" height="14" rx="0.5" fill="#1ed760" />
      <rect x="12" y="8" width="3.5" height="11" rx="0.5" fill="#1ed760" />
      <path d="M18 16V7l3.5-1.2" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="17" cy="17" r="2" fill="#ffffff" />
      <line x1="1" y1="21" x2="23" y2="21" stroke="#525252" strokeWidth="1.5" />
    </svg>
  );
}

export function BeatSnakeIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2" y="14" width="4" height="4" fill="#1ed760" fillOpacity="0.45" />
      <rect x="7" y="14" width="4" height="4" fill="#1ed760" fillOpacity="0.72" />
      <rect x="12" y="14" width="4" height="4" fill="#1ed760" />
      <rect x="12" y="9" width="4" height="4" fill="#1ed760" />
      <path d="M19 8V4l2.5-.8" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="18" cy="8.5" r="1.8" fill="#ffffff" />
    </svg>
  );
}

/**
 * Full-screen minimalist Tempo Run game:
 * - Music note obstacles (♪ / ♫)
 * - Sliding sun / moon and flat drifting clouds (cycles day & night as score rises)
 * - No Jump button — tap anywhere on the screen or press Space / Up to start/jump/restart.
 */
export function TempoRunFullscreen({ onExit }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const stateRef = useRef({
    phase: 'idle', // 'idle' | 'running' | 'over'
    score: 0,
    best: 0,
    speed: 260,
    playerY: 0,
    playerVy: 0,
    grounded: true,
    obstacles: [],
    clouds: [
      { x: 90, y: 58, scale: 0.9, speed: 24 },
      { x: 310, y: 40, scale: 1.15, speed: 18 },
      { x: 520, y: 74, scale: 0.78, speed: 30 },
    ],
    stars: [
      { x: 56, y: 36, r: 1.4 },
      { x: 148, y: 64, r: 1.1 },
      { x: 244, y: 28, r: 1.6 },
      { x: 372, y: 52, r: 1.2 },
      { x: 472, y: 34, r: 1.5 },
      { x: 568, y: 68, r: 1.1 },
    ],
    orbX: 520,
    spawnTimer: 1.0,
    lastTs: 0,
    stride: 0,
  });

  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);

  useEffect(() => {
    const saved = readStoredBest(TEMPO_BEST_KEY);
    stateRef.current.best = saved;
    setBest(saved);
  }, []);

  const resetAndStart = useCallback(() => {
    const s = stateRef.current;
    s.phase = 'running';
    s.score = 0;
    s.speed = 260;
    s.playerY = 0;
    s.playerVy = 0;
    s.grounded = true;
    s.obstacles = [];
    s.spawnTimer = 0.85;
    s.lastTs = 0;
    s.stride = 0;
    setScore(0);
  }, []);

  const triggerJump = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'idle' || s.phase === 'over') {
      resetAndStart();
      return;
    }
    if (s.grounded) {
      s.playerVy = -465;
      s.grounded = false;
    }
  }, [resetAndStart]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        triggerJump();
      } else if (e.code === 'Escape') {
        onExit?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerJump, onExit]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const LOGIC_W = 600;
    const LOGIC_H = 300;
    const GROUND_Y = 236;
    const PLAYER_X = 76;
    const PLAYER_W = 22;
    const PLAYER_H = 28;
    const GRAVITY = 1360;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(LOGIC_W * dpr);
      canvas.height = Math.round(LOGIC_H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const draw = (s) => {
      ctx.fillStyle = '#121212';
      ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);

      // Cycle between day (sun) and night (crescent moon + stars) every ~80 points
      const isNight = Math.floor(s.score / 80) % 2 === 1;

      if (isNight) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        for (const st of s.stars) {
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Flat crescent moon
        ctx.fillStyle = '#e5e5e5';
        ctx.beginPath();
        ctx.arc(s.orbX, 58, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#121212';
        ctx.beginPath();
        ctx.arc(s.orbX + 7, 53, 14, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Flat matte sun with minimal ray ticks
        ctx.fillStyle = '#d4d4d4';
        ctx.beginPath();
        ctx.arc(s.orbX, 58, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(212,212,212,0.55)';
        ctx.lineWidth = 2;
        for (let r = 0; r < 8; r++) {
          const ang = (r * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(s.orbX + Math.cos(ang) * 18, 58 + Math.sin(ang) * 18);
          ctx.lineTo(s.orbX + Math.cos(ang) * 23, 58 + Math.sin(ang) * 23);
          ctx.stroke();
        }
      }

      // Drifting flat clouds
      const cloudColor = isNight ? '#222222' : '#2b2b2b';
      for (const cl of s.clouds) {
        drawFlatCloud(ctx, cl.x, cl.y, cl.scale, cloudColor);
      }

      // Beat tick marks scrolling beneath horizon
      ctx.fillStyle = '#262626';
      const spacing = 46;
      const offset = (s.stride * 0.65) % spacing;
      for (let x = -offset; x < LOGIC_W; x += spacing) {
        ctx.fillRect(Math.round(x), GROUND_Y + 9, 2, 5);
      }

      // Horizon hairline
      ctx.fillStyle = '#383838';
      ctx.fillRect(0, GROUND_Y, LOGIC_W, 1);

      // Incoming music note obstacles (♪ or ♫)
      for (const ob of s.obstacles) {
        if (ob.kind === 'double') {
          drawDoubleNote(ctx, ob.x + ob.w / 2, GROUND_Y, ob.size, '#f5f5f5');
        } else {
          drawSingleNote(ctx, ob.x + ob.w / 2, GROUND_Y, ob.size, '#e5e5e5');
        }
      }

      // Runner (GS Music green 3-bar equalizer glyph)
      const py = GROUND_Y - PLAYER_H + s.playerY;
      ctx.fillStyle = s.phase === 'over' ? '#f59e0b' : '#1ed760';
      const bob = s.phase === 'running' && s.grounded ? Math.sin(s.stride * 0.24) * 2.5 : 0;
      ctx.fillRect(PLAYER_X, Math.round(py + 6 + bob), 5, Math.round(PLAYER_H - 6 - bob));
      ctx.fillRect(PLAYER_X + 8, Math.round(py - bob * 0.5), 6, Math.round(PLAYER_H + bob * 0.5));
      ctx.fillRect(PLAYER_X + 17, Math.round(py + 4 - bob), 5, Math.round(PLAYER_H - 4 + bob));

      if (s.phase === 'idle') {
        ctx.fillStyle = '#737373';
        ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('TAP ANYWHERE TO START & JUMP', LOGIC_W / 2, 140);
      } else if (s.phase === 'over') {
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('OFF BEAT  —  TAP TO RETRY', LOGIC_W / 2, 140);
      }
    };

    const tick = (ts) => {
      const s = stateRef.current;
      if (!s.lastTs) s.lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - s.lastTs) / 1000));
      s.lastTs = ts;

      if (s.phase === 'running') {
        s.speed = Math.min(480, s.speed + dt * 9.5);
        s.stride += s.speed * dt;

        // Slide sun/moon & clouds
        s.orbX -= 16 * dt;
        if (s.orbX < -30) s.orbX = LOGIC_W + 30;
        for (const cl of s.clouds) {
          cl.x -= cl.speed * dt * (s.speed / 260);
          if (cl.x < -70) {
            cl.x = LOGIC_W + 25;
            cl.y = 32 + Math.random() * 54;
          }
        }
        for (const st of s.stars) {
          st.x -= 8 * dt;
          if (st.x < -4) st.x = LOGIC_W + 4;
        }

        const prevWhole = Math.floor(s.score);
        s.score += dt * 11;
        const currWhole = Math.floor(s.score);
        if (currWhole !== prevWhole) {
          setScore(currWhole);
        }

        // Jump physics
        s.playerVy += GRAVITY * dt;
        s.playerY += s.playerVy * dt;
        if (s.playerY >= 0) {
          s.playerY = 0;
          s.playerVy = 0;
          s.grounded = true;
        }

        // Spawn music note obstacles
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const isDouble = Math.random() > 0.5 && s.speed > 275;
          const size = isDouble ? 36 + Math.floor(Math.random() * 8) : 34 + Math.floor(Math.random() * 12);
          s.obstacles.push({
            x: LOGIC_W + 14,
            kind: isDouble ? 'double' : 'single',
            size,
            w: isDouble ? size * 0.72 : size * 0.48,
            h: size * 0.85,
          });
          const minGap = Math.max(0.7, 1.38 - (s.speed - 260) / 480);
          s.spawnTimer = minGap + Math.random() * 0.52;
        }

        // Move & check collisions
        const pLeft = PLAYER_X + 4;
        const pRight = PLAYER_X + PLAYER_W - 4;
        const pBottom = GROUND_Y + s.playerY - 3;

        for (let i = s.obstacles.length - 1; i >= 0; i -= 1) {
          const ob = s.obstacles[i];
          ob.x -= s.speed * dt;
          if (ob.x + ob.w < -24) {
            s.obstacles.splice(i, 1);
            continue;
          }
          if (
            pRight > ob.x + 4 &&
            pLeft < ob.x + ob.w - 4 &&
            pBottom > GROUND_Y - ob.h + 6
          ) {
            s.phase = 'over';
            const finalScore = Math.floor(s.score);
            setScore(finalScore);
            if (finalScore > s.best) {
              s.best = finalScore;
              setBest(finalScore);
              writeStoredBest(TEMPO_BEST_KEY, finalScore);
            }
            break;
          }
        }
      }

      draw(s);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[220] bg-[#121212] text-white flex flex-col select-none touch-manipulation"
      onPointerDown={(e) => {
        if (e.target.closest('button')) return;
        e.preventDefault();
        triggerJump();
      }}
    >
      <header className="w-full max-w-5xl mx-auto px-5 py-4 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-bold text-neutral-300 hover:text-white transition cursor-pointer"
        >
          <ArrowLeft size={18} />
          <span>Tempo Run</span>
        </button>

        <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
          <span>
            <span className="text-neutral-500 mr-1.5">SCORE</span>
            <span className="text-white font-bold">{String(score).padStart(4, '0')}</span>
          </span>
          <span>
            <span className="text-neutral-500 mr-1.5">BEST</span>
            <span className="text-[#1ed760] font-bold">{String(best).padStart(4, '0')}</span>
          </span>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center px-3 sm:px-6 cursor-pointer">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Tempo Run game. Tap anywhere or press Space to jump over music notes."
          className="w-full max-w-3xl h-auto block"
        />
      </div>
    </div>
  );
}

/**
 * Full-screen minimalist Beat Snake game:
 * - Fruit is a crisp music beat / eighth note icon (♪)
 * - Controlled purely by swiping/sliding anywhere on screen (plus Arrow/WASD keys on desktop)
 * - Zero directional buttons, zero gradients, zero card boxes.
 */
export function BeatSnakeFullscreen({ onExit }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const swipeStartRef = useRef(null);

  const COLS = 18;
  const ROWS = 18;

  const stateRef = useRef({
    phase: 'idle', // 'idle' | 'running' | 'over'
    snake: [
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
    ],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    food: { x: 13, y: 9 },
    score: 0,
    best: 0,
    accum: 0,
    lastTs: 0,
  });

  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);

  useEffect(() => {
    const saved = readStoredBest(SNAKE_BEST_KEY);
    stateRef.current.best = saved;
    setBest(saved);
  }, []);

  const placeFood = (snake) => {
    const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
    const open = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!occupied.has(`${x},${y}`)) open.push({ x, y });
      }
    }
    if (open.length === 0) return { x: 0, y: 0 };
    return open[Math.floor(Math.random() * open.length)];
  };

  const startOrRestart = useCallback(() => {
    const s = stateRef.current;
    const initSnake = [
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
    ];
    s.snake = initSnake;
    s.dir = { x: 1, y: 0 };
    s.nextDir = { x: 1, y: 0 };
    s.food = placeFood(initSnake);
    s.score = 0;
    s.accum = 0;
    s.lastTs = 0;
    s.phase = 'running';
    setScore(0);
  }, []);

  const setDirection = useCallback((nx, ny) => {
    const s = stateRef.current;
    if (s.phase !== 'running') return;
    // Prevent immediate 180-degree reversal
    if (nx === -s.dir.x && ny === -s.dir.y) return;
    s.nextDir = { x: nx, y: ny };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === 'Escape') {
        onExit?.();
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        if (stateRef.current.phase !== 'running') {
          e.preventDefault();
          startOrRestart();
        }
        return;
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        setDirection(0, -1);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        setDirection(0, 1);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        setDirection(-1, 0);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        setDirection(1, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExit, setDirection, startOrRestart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const LOGIC = 432; // 18 * 24
    const CELL = LOGIC / COLS;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(LOGIC * dpr);
      canvas.height = Math.round(LOGIC * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const draw = (s) => {
      ctx.fillStyle = '#121212';
      ctx.fillRect(0, 0, LOGIC, LOGIC);

      // Hairline board perimeter + subtle beat grid dots
      ctx.strokeStyle = '#2d2d2d';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, LOGIC - 1, LOGIC - 1);

      ctx.fillStyle = '#1f1f1f';
      for (let y = 1; y < ROWS; y++) {
        for (let x = 1; x < COLS; x++) {
          ctx.fillRect(x * CELL - 0.5, y * CELL - 0.5, 1.5, 1.5);
        }
      }

      // Music beat fruit (♪)
      drawSingleNote(
        ctx,
        s.food.x * CELL + CELL / 2,
        s.food.y * CELL + CELL - 3,
        CELL * 0.88,
        '#ffffff'
      );

      // Snake segments (matte #1ed760 tapering softly in opacity)
      s.snake.forEach((seg, idx) => {
        const alpha = idx === 0 ? 1 : Math.max(0.38, 1 - idx * 0.035);
        ctx.fillStyle =
          s.phase === 'over' && idx === 0
            ? '#f59e0b'
            : `rgba(30, 215, 96, ${alpha.toFixed(2)})`;
        ctx.fillRect(seg.x * CELL + 2, seg.y * CELL + 2, CELL - 4, CELL - 4);
      });

      if (s.phase === 'idle') {
        ctx.fillStyle = 'rgba(18,18,18,0.82)';
        ctx.fillRect(0, LOGIC / 2 - 28, LOGIC, 56);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TAP TO START  •  SWIPE TO TURN', LOGIC / 2, LOGIC / 2);
      } else if (s.phase === 'over') {
        ctx.fillStyle = 'rgba(18,18,18,0.84)';
        ctx.fillRect(0, LOGIC / 2 - 28, LOGIC, 56);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GAME OVER  •  TAP TO RETRY', LOGIC / 2, LOGIC / 2);
      }
    };

    const tick = (ts) => {
      const s = stateRef.current;
      if (!s.lastTs) s.lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - s.lastTs) / 1000));
      s.lastTs = ts;

      if (s.phase === 'running') {
        const stepInterval = Math.max(0.075, 0.145 - s.score * 0.003);
        s.accum += dt;
        while (s.accum >= stepInterval) {
          s.accum -= stepInterval;
          s.dir = s.nextDir;
          const head = s.snake[0];
          const nx = head.x + s.dir.x;
          const ny = head.y + s.dir.y;

          // Wall or self collision
          const hitWall = nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS;
          const hitSelf = s.snake.some((seg) => seg.x === nx && seg.y === ny);
          if (hitWall || hitSelf) {
            s.phase = 'over';
            if (s.score > s.best) {
              s.best = s.score;
              setBest(s.score);
              writeStoredBest(SNAKE_BEST_KEY, s.score);
            }
            break;
          }

          s.snake.unshift({ x: nx, y: ny });
          if (nx === s.food.x && ny === s.food.y) {
            s.score += 1;
            setScore(s.score);
            if (s.score > s.best) {
              s.best = s.score;
              setBest(s.score);
              writeStoredBest(SNAKE_BEST_KEY, s.score);
            }
            s.food = placeFood(s.snake);
          } else {
            s.snake.pop();
          }
        }
      }

      draw(s);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerDown = (e) => {
    if (e.target.closest('button')) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, swiped: false };
    if (stateRef.current.phase !== 'running') {
      startOrRestart();
    }
  };

  const handlePointerMove = (e) => {
    const start = swipeStartRef.current;
    if (!start || start.swiped) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const threshold = 24;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    start.swiped = true;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, swiped: false };
    if (Math.abs(dx) > Math.abs(dy)) {
      setDirection(dx > 0 ? 1 : -1, 0);
    } else {
      setDirection(0, dy > 0 ? 1 : -1);
    }
  };

  const handlePointerUp = () => {
    swipeStartRef.current = null;
  };

  return (
    <div
      className="fixed inset-0 z-[220] bg-[#121212] text-white flex flex-col select-none touch-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <header className="w-full max-w-5xl mx-auto px-5 py-4 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-bold text-neutral-300 hover:text-white transition cursor-pointer"
        >
          <ArrowLeft size={18} />
          <span>Beat Snake</span>
        </button>

        <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
          <span>
            <span className="text-neutral-500 mr-1.5">SCORE</span>
            <span className="text-white font-bold">{String(score).padStart(3, '0')}</span>
          </span>
          <span>
            <span className="text-neutral-500 mr-1.5">BEST</span>
            <span className="text-[#1ed760] font-bold">{String(best).padStart(3, '0')}</span>
          </span>
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-4">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Beat Snake game. Swipe on screen or use arrow keys to collect music notes."
          className="w-full max-w-[420px] aspect-square block"
        />
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-500">
          Swipe to steer
        </p>
      </div>
    </div>
  );
}

/** Minimal flat SVG icon for Memory Beat launcher. */
export function MemoryBeatIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="1.5" fill="#1ed760" />
      <rect x="13" y="3" width="8" height="8" rx="1.5" stroke="#e5e5e5" strokeWidth="1.8" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" stroke="#a3a3a3" strokeWidth="1.8" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" fill="#e5e5e5" />
    </svg>
  );
}

const PADS = [
  { id: 0, label: '01', note: 'C4', freq: 261.63, activeBg: '#1ed760', activeText: '#0a0a0a' },
  { id: 1, label: '02', note: 'E4', freq: 329.63, activeBg: '#ffffff', activeText: '#0a0a0a' },
  { id: 2, label: '03', note: 'G4', freq: 392.0, activeBg: '#525252', activeText: '#ffffff' },
  { id: 3, label: '04', note: 'B4', freq: 493.88, activeBg: '#a3a3a3', activeText: '#0a0a0a' },
];

/**
 * Full-screen minimalist 4-pad rhythm memory sequence game with Web Audio synth tones.
 * Works 100% offline with zero external audio files.
 */
export function MemoryBeatFullscreen({ onExit }) {
  const [phase, setPhase] = useState('idle'); // 'idle' | 'showing' | 'input' | 'over'
  const [round, setRound] = useState(0);
  const [best, setBest] = useState(0);
  const [activePad, setActivePad] = useState(null);
  const [soundOn, setSoundOn] = useState(true);

  const audioCtxRef = useRef(null);
  const seqRef = useRef([]);
  const inputIdxRef = useRef(0);
  const timersRef = useRef([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    setBest(readStoredBest(MEMORY_BEST_KEY));
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
      try {
        audioCtxRef.current?.close();
      } catch {}
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === 'Escape') {
        onExit?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExit]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  };

  const playTone = useCallback(
    (freq, durationSec = 0.24) => {
      if (!soundOn || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        let ctx = audioCtxRef.current;
        if (!ctx || ctx.state === 'closed') {
          ctx = new AudioCtx();
          audioCtxRef.current = ctx;
        }
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
      } catch {}
    },
    [soundOn]
  );

  const flashPad = useCallback(
    (padId, durationMs = 280) => {
      const pad = PADS[padId];
      if (!pad) return;
      setActivePad(padId);
      playTone(pad.freq, durationMs / 1000);
      const t = setTimeout(() => {
        if (mountedRef.current) setActivePad((curr) => (curr === padId ? null : curr));
      }, durationMs);
      timersRef.current.push(t);
    },
    [playTone]
  );

  const playSequence = useCallback(
    (seq) => {
      clearTimers();
      setPhase('showing');
      setActivePad(null);
      const stepMs = Math.max(360, 560 - seq.length * 18);

      seq.forEach((padId, idx) => {
        const t = setTimeout(() => {
          if (!mountedRef.current) return;
          flashPad(padId, Math.max(220, stepMs - 140));
        }, 320 + idx * stepMs);
        timersRef.current.push(t);
      });

      const doneTimer = setTimeout(() => {
        if (!mountedRef.current) return;
        inputIdxRef.current = 0;
        setPhase('input');
      }, 360 + seq.length * stepMs);
      timersRef.current.push(doneTimer);
    },
    [flashPad]
  );

  const startGame = useCallback(() => {
    clearTimers();
    const first = Math.floor(Math.random() * 4);
    seqRef.current = [first];
    inputIdxRef.current = 0;
    setRound(1);
    playSequence([first]);
  }, [playSequence]);

  const handlePadPress = (padId) => {
    if (phase !== 'input') return;
    flashPad(padId, 200);

    const seq = seqRef.current;
    const expected = seq[inputIdxRef.current];
    if (padId !== expected) {
      clearTimers();
      playTone(130.81, 0.35);
      const completed = Math.max(0, seq.length - 1);
      setBest((prev) => {
        if (completed > prev) {
          writeStoredBest(MEMORY_BEST_KEY, completed);
          return completed;
        }
        return prev;
      });
      setPhase('over');
      return;
    }

    inputIdxRef.current += 1;
    if (inputIdxRef.current >= seq.length) {
      const completed = seq.length;
      setBest((prev) => {
        if (completed > prev) {
          writeStoredBest(MEMORY_BEST_KEY, completed);
          return completed;
        }
        return prev;
      });
      const nextSeq = [...seq, Math.floor(Math.random() * 4)];
      seqRef.current = nextSeq;
      setRound(nextSeq.length);
      const pauseTimer = setTimeout(() => {
        if (mountedRef.current) playSequence(nextSeq);
      }, 520);
      timersRef.current.push(pauseTimer);
    }
  };

  const statusText =
    phase === 'idle'
      ? 'Watch the pattern, then repeat it.'
      : phase === 'showing'
        ? 'Listen and watch...'
        : phase === 'input'
          ? 'Your turn.'
          : `Missed on round ${round}.`;

  return (
    <div className="fixed inset-0 z-[220] bg-[#121212] text-white flex flex-col select-none">
      <header className="w-full max-w-5xl mx-auto px-5 py-4 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-bold text-neutral-300 hover:text-white transition cursor-pointer"
        >
          <ArrowLeft size={18} />
          <span>Memory Beat</span>
        </button>

        <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
          <span>
            <span className="text-neutral-500 mr-1.5">ROUND</span>
            <span className="text-white font-bold">{String(round).padStart(2, '0')}</span>
          </span>
          <span>
            <span className="text-neutral-500 mr-1.5">BEST</span>
            <span className="text-[#1ed760] font-bold">{String(best).padStart(2, '0')}</span>
          </span>
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center px-5 py-6 gap-6">
        <p
          className={`text-sm font-medium ${
            phase === 'over' ? 'text-amber-300' : phase === 'input' ? 'text-[#1ed760]' : 'text-neutral-400'
          }`}
        >
          {statusText}
        </p>

        <div className="grid grid-cols-2 gap-3 w-full max-w-md">
          {PADS.map((pad) => {
            const isActive = activePad === pad.id;
            return (
              <button
                key={pad.id}
                type="button"
                onClick={() => handlePadPress(pad.id)}
                disabled={phase !== 'input'}
                style={
                  isActive
                    ? { backgroundColor: pad.activeBg, color: pad.activeText, borderColor: pad.activeBg }
                    : undefined
                }
                className={`h-28 sm:h-36 rounded border text-left p-4 flex flex-col justify-between transition-colors duration-100 select-none ${
                  isActive
                    ? ''
                    : 'bg-[#1a1a1a] border-white/15 text-neutral-300 hover:border-white/35'
                } ${phase === 'input' ? 'cursor-pointer active:opacity-90' : 'cursor-default'}`}
                aria-label={`Pad ${pad.note}`}
              >
                <span className="font-mono text-xs opacity-70">{pad.label}</span>
                <span className="text-xl font-black tracking-tight">{pad.note}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between w-full max-w-md pt-1 text-xs">
          <button
            type="button"
            onClick={startGame}
            className="px-5 py-2.5 rounded bg-[#1ed760] hover:bg-[#1fdf64] text-[#0a0a0a] font-bold transition cursor-pointer"
          >
            {phase === 'idle' ? 'Start Game' : phase === 'over' ? 'Play Again' : 'Restart'}
          </button>

          <button
            type="button"
            onClick={() => setSoundOn((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-neutral-400 hover:text-white transition cursor-pointer"
            aria-label={soundOn ? 'Mute game tones' : 'Unmute game tones'}
          >
            {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{soundOn ? 'Sound On' : 'Muted'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
