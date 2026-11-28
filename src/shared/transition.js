export const KEY_ARRIVE = 'vibe:arrive';
export const KEY_RETURN = 'vibe:return';

export function initWork(slug) {
  playArrival();
  wireBackLinks(slug);
}

function playArrival() {
  let raw;
  try {
    raw = sessionStorage.getItem(KEY_ARRIVE);
    sessionStorage.removeItem(KEY_ARRIVE);
  } catch {
    return;
  }
  if (!raw) return;

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return;
  }
  if (!data || Date.now() - data.t > 6000) return;

  const accent = data.accent || '#7fb2ff';
  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9999;pointer-events:none;opacity:1;' +
    `background:radial-gradient(circle at 50% 50%,#fff 0%,${accent} 35%,#000 85%);`;
  document.body.appendChild(overlay);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anim = overlay.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: reduce ? 250 : 1100,
    easing: 'ease-out',
    fill: 'forwards',
  });
  anim.onfinish = () => overlay.remove();
}

function wireBackLinks(slug) {
  const links = document.querySelectorAll('a[data-back]');
  if (!links.length) return;

  links.forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      try {
        sessionStorage.setItem(KEY_RETURN, JSON.stringify({ slug, t: Date.now() }));
      } catch {
        // ignore storage errors
      }
      const overlay = document.createElement('div');
      overlay.style.cssText =
        'position:fixed;inset:0;z-index:9999;pointer-events:none;background:#000;opacity:0;';
      document.body.appendChild(overlay);
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const anim = overlay.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: reduce ? 120 : 350,
        easing: 'ease-in',
        fill: 'forwards',
      });
      anim.onfinish = () => {
        location.href = a.href;
      };
    });
  });
}
