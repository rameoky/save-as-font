/**
 * Cross-platform tactile haptic feedback utility:
 * 1. Android / Chromium / supported browsers: Vibration API (`navigator.vibrate`)
 * 2. iOS Safari 18+: native Taptic Engine via hidden `<input type="checkbox" switch>` gesture toggle
 */

let iosSwitchLabel: HTMLLabelElement | null = null;

function ensureIosHapticSwitch(): HTMLLabelElement | null {
  if (typeof document === 'undefined') return null;
  if (iosSwitchLabel && document.body.contains(iosSwitchLabel)) {
    return iosSwitchLabel;
  }

  const id = 'saf-haptic-switch';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.setAttribute('switch', '');
  input.setAttribute('aria-hidden', 'true');
  input.tabIndex = -1;
  input.style.cssText =
    'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';

  const label = document.createElement('label');
  label.htmlFor = id;
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText =
    'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';

  document.body.appendChild(input);
  document.body.appendChild(label);
  iosSwitchLabel = label;
  return label;
}

export function triggerHaptic(kind: 'chapter' | 'item' = 'chapter'): void {
  if (typeof window === 'undefined') return;

  // 1. Standard Web Vibration API (Android / supported devices)
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      const pattern = kind === 'chapter' ? 14 : 8;
      if (navigator.vibrate(pattern)) {
        return;
      }
    } catch {
      // Ignore blocked vibration outside gesture
    }
  }

  // 2. iOS Safari 18+ Taptic Engine fallback via native switch control
  const isTouchApple =
    typeof navigator !== 'undefined' &&
    (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  if (isTouchApple) {
    try {
      const label = ensureIosHapticSwitch();
      label?.click();
    } catch {
      // Ignore if synthetic click is disallowed
    }
  }
}
