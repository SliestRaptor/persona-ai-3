<script lang="ts">
  // Weather and ambience drawn behind the conversation (rain, snow, fireflies...). One canvas, one
  // animation loop, a particle count scaled to the screen area. It stops while the tab is hidden
  // and never runs with "reduce motion" on (the parent does not mount it then).
  import { onMount } from 'svelte';
  import type { Effect } from '../servicos/backdrop';

  let { effect, theme }: { effect: Effect; theme: 'escuro' | 'claro' } = $props();

  let canvas: HTMLCanvasElement | undefined = $state();

  interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    phase: number;
    spin: number;
  }

  /** Particles per million pixels of screen, per effect. */
  const DENSITY: Record<Effect, number> = { nenhum: 0, chuva: 110, tempestade: 190, neve: 70, neblina: 3, vagalumes: 14, brasas: 26, petalas: 16, poeira: 40, estrelas: 60 };
  const MAX_PARTICLES = 520;

  onMount(() => {
    const ctx = canvas!.getContext('2d')!;
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let current: Effect = 'nenhum';
    let frame = 0;
    let last = performance.now();
    let flash = 0;
    let nextFlash = performance.now() + 4000;

    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    function spawn(e: Effect, anywhere: boolean): Particle {
      const p: Particle = { x: rand(0, width), y: anywhere ? rand(0, height) : 0, vx: 0, vy: 0, size: 1, phase: rand(0, Math.PI * 2), spin: rand(-1, 1) };
      switch (e) {
        case 'chuva':
        case 'tempestade': {
          const heavy = e === 'tempestade';
          p.vy = rand(900, 1300) * (heavy ? 1.25 : 1);
          p.vx = heavy ? -260 : -90;
          p.size = rand(10, heavy ? 26 : 20);
          if (!anywhere) p.y = rand(-40, 0);
          break;
        }
        case 'neve':
          p.vy = rand(30, 80);
          p.vx = rand(-15, 15);
          p.size = rand(1.2, 3.4);
          if (!anywhere) p.y = -5;
          break;
        case 'neblina':
          p.vx = rand(8, 22) * (Math.random() < 0.5 ? -1 : 1);
          p.size = rand(Math.max(width, height) * 0.25, Math.max(width, height) * 0.45);
          p.y = rand(height * 0.3, height);
          break;
        case 'vagalumes':
          p.vx = rand(-18, 18);
          p.vy = rand(-14, 14);
          p.size = rand(1.6, 3);
          p.y = rand(height * 0.3, height);
          break;
        case 'brasas':
          p.vy = -rand(30, 75);
          p.vx = rand(-12, 12);
          p.size = rand(1, 2.6);
          p.y = anywhere ? rand(0, height) : height + 5;
          break;
        case 'petalas':
          p.vy = rand(35, 70);
          p.vx = rand(15, 45);
          p.size = rand(4, 7);
          if (!anywhere) {
            p.y = -10;
            p.x = rand(-width * 0.2, width);
          }
          break;
        case 'poeira':
          p.vx = rand(4, 14);
          p.vy = rand(-4, 4);
          p.size = rand(0.6, 1.6);
          break;
        case 'estrelas':
          p.y = rand(0, height * 0.6);
          p.size = rand(0.5, 1.6);
          break;
      }
      return p;
    }

    function reset(e: Effect) {
      current = e;
      const area = (width * height) / 1_000_000;
      const count = Math.min(MAX_PARTICLES, Math.round(DENSITY[e] * area));
      particles = Array.from({ length: count }, () => spawn(e, true));
    }

    function resize() {
      const rect = canvas!.getBoundingClientRect();
      // One canvas pixel per screen pixel: sharp enough for soft particles, and cheap on a 3440px screen.
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas!.width = width;
      canvas!.height = height;
      reset(current);
    }

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      const light = theme === 'claro';
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (effect !== current) reset(effect);
      ctx.clearRect(0, 0, width, height);
      if (current === 'nenhum') return;
      const t = now / 1000;

      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const out = p.y > height + 30 || p.y < -60 || p.x < -width * 0.3 || p.x > width * 1.3;
        if (out && current !== 'neblina' && current !== 'estrelas') Object.assign(p, spawn(current, false));
      }

      switch (current) {
        case 'chuva':
        case 'tempestade': {
          ctx.strokeStyle = light ? 'rgba(60, 80, 110, 0.28)' : 'rgba(190, 210, 235, 0.26)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (const p of particles) {
            const k = p.size / Math.hypot(p.vx, p.vy);
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - p.vx * k, p.y - p.vy * k);
          }
          ctx.stroke();
          if (current === 'tempestade') {
            if (now > nextFlash) {
              flash = 1;
              nextFlash = now + rand(5000, 13000);
            }
            if (flash > 0) {
              ctx.fillStyle = `rgba(230, 235, 255, ${0.16 * flash})`;
              ctx.fillRect(0, 0, width, height);
              flash = Math.max(0, flash - dt * 4);
            }
          }
          break;
        }
        case 'neve':
          ctx.fillStyle = light ? 'rgba(120, 140, 170, 0.5)' : 'rgba(240, 246, 255, 0.75)';
          ctx.beginPath();
          for (const p of particles) {
            const x = p.x + Math.sin(t + p.phase) * 12;
            ctx.moveTo(x + p.size, p.y);
            ctx.arc(x, p.y, p.size, 0, Math.PI * 2);
          }
          ctx.fill();
          break;
        case 'neblina':
          for (const p of particles) {
            if (p.x < -p.size) p.x = width + p.size;
            if (p.x > width + p.size) p.x = -p.size;
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
            const c = light ? '255, 255, 255' : '200, 205, 220';
            g.addColorStop(0, `rgba(${c}, ${light ? 0.32 : 0.07})`);
            g.addColorStop(1, `rgba(${c}, 0)`);
            ctx.fillStyle = g;
            ctx.fillRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
          }
          break;
        case 'vagalumes':
          for (const p of particles) {
            p.vx += Math.sin(t * 0.7 + p.phase) * 6 * dt;
            p.vy += Math.cos(t * 0.6 + p.phase) * 6 * dt;
            if (p.x < 0 || p.x > width) p.vx *= -1;
            if (p.y < height * 0.2 || p.y > height) p.vy *= -1;
            const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.6 + p.phase));
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 6);
            g.addColorStop(0, `rgba(220, 255, 140, ${0.85 * a})`);
            g.addColorStop(1, 'rgba(220, 255, 140, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(p.x - p.size * 6, p.y - p.size * 6, p.size * 12, p.size * 12);
          }
          break;
        case 'brasas':
          for (const p of particles) {
            const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + p.phase));
            ctx.fillStyle = `rgba(255, ${140 + Math.round(60 * a)}, 60, ${0.8 * a})`;
            ctx.fillRect(p.x + Math.sin(t * 2 + p.phase) * 6, p.y, p.size, p.size);
          }
          break;
        case 'petalas':
          ctx.fillStyle = light ? 'rgba(214, 96, 128, 0.55)' : 'rgba(255, 170, 190, 0.6)';
          for (const p of particles) {
            ctx.save();
            ctx.translate(p.x + Math.sin(t + p.phase) * 20, p.y);
            ctx.rotate(t * p.spin + p.phase);
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          break;
        case 'poeira':
          ctx.fillStyle = light ? 'rgba(140, 110, 70, 0.35)' : 'rgba(255, 230, 190, 0.35)';
          for (const p of particles) {
            if (p.x > width) p.x = 0;
            if (p.y < 0 || p.y > height) p.vy *= -1;
            ctx.fillRect(p.x, p.y, p.size, p.size);
          }
          break;
        case 'estrelas':
          for (const p of particles) {
            const a = 0.25 + 0.75 * Math.abs(Math.sin(t * 0.8 + p.phase));
            ctx.fillStyle = light ? `rgba(90, 90, 140, ${0.35 * a})` : `rgba(255, 255, 255, ${0.8 * a})`;
            ctx.fillRect(p.x, p.y, p.size, p.size);
          }
          break;
      }
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas!);
    resize();

    function onVisibility() {
      cancelAnimationFrame(frame);
      if (document.visibilityState === 'visible') {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });
</script>

<canvas class="efeitos" bind:this={canvas} aria-hidden="true"></canvas>

<style>
  .efeitos {
    position: absolute;
    z-index: 1;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
</style>
