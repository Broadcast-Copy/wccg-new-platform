const KEY = "wccg_device";

/** Random id kept in this browser, so one listener's requests count once. */
export function getDeviceId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return "";
  }
}
