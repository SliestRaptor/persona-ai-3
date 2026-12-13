// 9.0.0: whether the +18 mode is on right now. The settings set the getter; the data layer and the
// screens only read it, so turning the mode off hides everything of it at once. Off in tests unless set.

let get: () => boolean = () => false;

export function setAdultSwitch(fn: () => boolean): void {
  get = fn;
}

export function adultActive(): boolean {
  try {
    return get();
  } catch {
    return false;
  }
}
