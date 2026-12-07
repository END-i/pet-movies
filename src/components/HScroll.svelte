<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tr } from '../lib/i18n';
  import type { LocaleMode } from '../lib/preferences';

  // A horizontal row with arrows and faded edges, so it is clear there is more to the side
  // (owner, 07.12.2026: "Рекомендуємо" did not look scrollable). Swipe still works.
  let {
    locale,
    children,
    centerCurrent = false,
    class: className = ''
  }: {
    locale: LocaleMode;
    children: Snippet;
    /** Scroll so the `aria-current="page"` tile is in the middle (series lists). */
    centerCurrent?: boolean;
    class?: string;
  } = $props();

  let row: HTMLElement | undefined = $state();
  let canBack = $state(false);
  let canForward = $state(false);

  function update() {
    if (!row) return;
    // A pixel of slack: scroll positions are fractional on high-density screens.
    canBack = row.scrollLeft > 1;
    canForward = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
  }

  function step(direction: 1 | -1) {
    if (!row) return;
    // Most of a screen per tap, so the last tile seen stays as an anchor.
    row.scrollBy({ left: direction * Math.max(row.clientWidth * 0.8, 120), behavior: 'smooth' });
  }

  function watch(node: HTMLElement) {
    if (centerCurrent) {
      const current = node.querySelector<HTMLElement>('[aria-current="page"]');
      if (current) {
        node.scrollLeft = current.offsetLeft - (node.clientWidth - current.clientWidth) / 2;
      }
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }
</script>

<div class="h-wrap {className}" class:fade-start={canBack} class:fade-end={canForward}>
  <div class="h-scroll" bind:this={row} use:watch onscroll={update}>
    {@render children()}
  </div>
  {#if canBack}
    <button
      type="button"
      class="arrow back"
      aria-label={tr(locale, 'Прокрутити назад', 'Scroll back')}
      onclick={() => step(-1)}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"
        ><path d="M15 5l-7 7 7 7" /></svg
      >
    </button>
  {/if}
  {#if canForward}
    <button
      type="button"
      class="arrow forward"
      aria-label={tr(locale, 'Прокрутити далі', 'Scroll forward')}
      onclick={() => step(1)}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"
        ><path d="M9 5l7 7-7 7" /></svg
      >
    </button>
  {/if}
</div>

<style>
  .h-wrap {
    position: relative;
  }

  /* Faded edge where the row goes on: the cut tile reads as "more this way". */
  .h-wrap.fade-end .h-scroll {
    mask-image: linear-gradient(to right, #000 calc(100% - 40px), transparent);
  }

  .h-wrap.fade-start .h-scroll {
    mask-image: linear-gradient(to left, #000 calc(100% - 40px), transparent);
  }

  .h-wrap.fade-start.fade-end .h-scroll {
    mask-image: linear-gradient(
      to right,
      transparent,
      #000 40px,
      #000 calc(100% - 40px),
      transparent
    );
  }

  .arrow {
    position: absolute;
    /* On the posters, not on the titles under them. */
    top: 34%;
    transform: translateY(-50%);
    z-index: 2;
    width: 40px;
    height: 40px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--shadow);
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .arrow svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .arrow.back {
    left: 4px;
  }

  .arrow.forward {
    right: 4px;
  }

  .arrow:hover {
    border-color: var(--primary);
  }
</style>
