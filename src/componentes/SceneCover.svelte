<script lang="ts">
  // 8.1.0: the cover of a scene as the background of its conversation, blurred and under the theme's
  // background colour. How opaque that layer is comes from the picture itself: the brightest pixels
  // (the darkest, in the light theme) under it must keep 4.5:1 with the faintest text (--texto-3).
  import { coverDim, hexToRgb, percentilePixel, type Rgb } from '../servicos/backdrop';

  let { cover, theme }: { cover: string; theme: 'escuro' | 'claro' } = $props();

  let dim = $state(0.8);

  async function measure(src: string, t: 'escuro' | 'claro') {
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const side = 48;
      const canvas = document.createElement('canvas');
      canvas.width = side;
      canvas.height = side;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, side, side);
      const data = ctx.getImageData(0, 0, side, side).data;
      const css = getComputedStyle(document.documentElement);
      const overlay = hexToRgb(css.getPropertyValue('--fundo')) ?? (t === 'escuro' ? ([18, 13, 17] as Rgb) : ([251, 244, 234] as Rgb));
      const text = hexToRgb(css.getPropertyValue('--texto-3')) ?? (t === 'escuro' ? ([152, 137, 128] as Rgb) : ([111, 95, 88] as Rgb));
      dim = coverDim(percentilePixel(data, t === 'escuro' ? 0.9 : 0.1), overlay, text);
    } catch {
      dim = 0.85;
    }
  }

  $effect(() => {
    void measure(cover, theme);
  });
</script>

<div class="capa" aria-hidden="true" style:--dim={dim} data-dim={dim}>
  <img src={cover} alt="" />
</div>

<style>
  .capa {
    position: absolute;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
  }

  img {
    position: absolute;
    inset: -40px;
    width: calc(100% + 80px);
    height: calc(100% + 80px);
    object-fit: cover;
    filter: blur(14px) saturate(1.1);
  }

  .capa::after {
    content: '';
    position: absolute;
    inset: 0;
    background: color-mix(in srgb, var(--fundo) calc(var(--dim) * 100%), transparent);
  }
</style>
