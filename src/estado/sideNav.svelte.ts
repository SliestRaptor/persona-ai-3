// What is folded on a computer screen: the side navigation (whole bar and each section) and the
// character panel beside the chat. Remembered per browser (a convenience: losing it only
// reopens everything).

const KEY = 'pai3-menu';

export type NavSection = 'menu' | 'conversas' | 'grupos' | 'personagens';

interface NavState {
  collapsed: boolean;
  closed: NavSection[];
  /** The character panel on the right of the chat. */
  panelCollapsed: boolean;
}

const EMPTY: NavState = { collapsed: false, closed: [], panelCollapsed: false };

function load(): NavState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<NavState> | null;
    return {
      collapsed: raw?.collapsed === true,
      closed: Array.isArray(raw?.closed) ? raw.closed.filter((s): s is NavSection => ['menu', 'conversas', 'grupos', 'personagens'].includes(s)) : [],
      panelCollapsed: raw?.panelCollapsed === true,
    };
  } catch {
    return { ...EMPTY };
  }
}

export const sideNav: NavState = $state(typeof localStorage === 'undefined' ? { ...EMPTY } : load());

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ collapsed: sideNav.collapsed, closed: sideNav.closed, panelCollapsed: sideNav.panelCollapsed }));
  } catch {
    // Private window or blocked storage: the choice just lasts until the page closes.
  }
}

export function toggleBar(): void {
  sideNav.collapsed = !sideNav.collapsed;
  save();
}

export function toggleSection(s: NavSection): void {
  sideNav.closed = sideNav.closed.includes(s) ? sideNav.closed.filter((x) => x !== s) : [...sideNav.closed, s];
  save();
}

export function togglePanel(): void {
  sideNav.panelCollapsed = !sideNav.panelCollapsed;
  save();
}

export const isOpen = (s: NavSection): boolean => !sideNav.closed.includes(s);
