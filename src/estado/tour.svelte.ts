// Which tour is open now (6.4.0). A screen asks for its tour when it opens; the tour waits a moment
// for the screen to finish drawing, and only starts if the person is still on that screen.
import { markTourSeen, resetTours, tourFor, type TourId } from '../servicos/tour';
import { rota } from './rota.svelte';

export const tour = $state<{ active: TourId | null }>({ active: null });

let pending: ReturnType<typeof setTimeout> | null = null;

export function requestTour(screen: string): void {
  if (tour.active || pending) return;
  const id = tourFor(screen);
  if (!id) return;
  pending = setTimeout(() => {
    pending = null;
    if (!tour.active && rota.atual.tela === screen && tourFor(screen) === id) tour.active = id;
  }, 700);
}

export function closeTour(): void {
  if (tour.active) markTourSeen(tour.active);
  tour.active = null;
}

/** "Ver o guia de novo" in the settings: everything shows again, starting at the home screen. */
export function restartTours(): void {
  resetTours();
  if (pending) clearTimeout(pending);
  pending = null;
  tour.active = null;
  location.hash = '#/';
  setTimeout(() => requestTour('lista'), 200);
}
