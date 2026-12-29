/** Copies text inside a tap. host: element of the panel, for the fallback. Returns whether it worked. */
export async function copyText(text, host) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    // Older WebKit or no clipboard permission: the selection copy still works inside a tap.
    const t = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    t.style.cssText = 'position:fixed;opacity:0';
    host.appendChild(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* reported by the caller */ }
    t.remove();
    return ok;
  }
}
