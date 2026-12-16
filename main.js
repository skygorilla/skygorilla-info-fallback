/**
 * main.js — Whitelabel Fallback Engine
 * 
 * Architecture:
 * - Pure vanilla JS native renderer.
 * - Single Page App (SPA) logic for smooth transitions.
 * - Video continues looping uninterrupted during language swaps.
 */

'use strict';

const LOCALES = ['hr', 'en'];
const DEFAULT_LOCALE = 'hr';

const CONTEXTS = {
  maintenance: {
    video: 'maintenance',
    routes: { hr: '/hr/odrzavanje', en: '/en/maintenance', hr_alias: '/hr/maintenance' },
    i18n: {
      hr: { headline: 'Vraćamo se uskoro.', message: 'Sustav se osvježava. Hvala na strpljenju.' },
      en: { headline: 'We\'ll be back soon.', message: 'The system is refreshing. Thanks for your patience.' }
    }
  },
  comingSoon: {
    video: 'comingSoon',
    routes: { hr: '/hr/uskoro', en: '/en/coming-soon' },
    i18n: {
      hr: { headline: 'Uskoro smo tu.', message: 'Nova platforma se priprema. Hvala na strpljenju.' },
      en: { headline: 'We\'ll be here soon.', message: 'The new platform is being prepared. Thanks for your patience.' }
    }
  },
  outage: {
    video: 'outage',
    routes: { hr: '/hr/incident', en: '/en/outage' },
    i18n: {
      hr: { headline: 'Privremeno nedostupno.', message: 'Inženjeri rade na uspostavi usluge.' },
      en: { headline: 'Temporarily unavailable.', message: 'Engineers are investigating the issue.' }
    }
  },
  security: {
    video: 'security',
    routes: { hr: '/hr/sigurnost', en: '/en/security' },
    i18n: {
      hr: { headline: 'Pristup pauziran.', message: 'Površina je privremeno onemogućena dok se konfiguracija pregledava.' },
      en: { headline: 'Access paused.', message: 'Surface is temporarily disabled while configuration is reviewed.' }
    }
  },
  deploy: {
    video: 'deploy',
    routes: { hr: '/hr/azuriranje', en: '/en/deploy' },
    i18n: {
      hr: { headline: 'Sustav se ažurira.', message: 'Nova verzija se trenutno postavlja na poslužitelje.' },
      en: { headline: 'System is updating.', message: 'A new version is currently being deployed to the servers.' }
    }
  },
  contact: {
    video: 'contact',
    routes: { hr: '/hr/kontakt', en: '/en/contact' },
    i18n: {
      hr: { headline: 'Trebate pomoć?', message: 'Obratite nam se direktno.' },
      en: { headline: 'Need help?', message: 'Reach out to us directly.' }
    }
  },
  status: {
    video: 'default',
    routes: { hr: '/hr/status', en: '/en/status' },
    i18n: {
      hr: { headline: 'Pregled statusa Skygorilla.', message: 'Ovdje nema podataka o praćenju uživo.' },
      en: { headline: 'Skygorilla status overview.', message: 'No live monitoring data is shown here.' }
    }
  },
  default: {
    video: 'default',
    routes: { hr: '/hr/404', en: '/en/404' },
    i18n: {
      hr: { headline: 'Nešto je pošlo po zlu.', message: 'Oprostite, ne možemo pronaći stranicu koju tražite.' },
      en: { headline: 'Something went wrong.', message: 'Sorry, We can\'t find the page you\'re looking for.' }
    }
  }
};

// Retain the translated navigation paths and accept every existing bare and
// locale-prefixed hosting route. The requested path selects informational
// copy only; it is not proof of an actual incident or deployment.
const CONTEXT_ALIASES = Object.freeze({
  maintenance: 'maintenance', odrzavanje: 'maintenance',
  deploy: 'deploy', azuriranje: 'deploy',
  outage: 'outage', incident: 'outage',
  security: 'security', sigurnost: 'security',
  'coming-soon': 'comingSoon', uskoro: 'comingSoon',
  contact: 'contact', kontakt: 'contact',
  status: 'status', '404': 'default'
});

function detectContext(pathStr = window.location.pathname) {
  let locale = DEFAULT_LOCALE;
  if (typeof pathStr !== 'string') return { locale, key: 'default', ctx: CONTEXTS.default };
  if (!pathStr.startsWith('/')) pathStr = '/' + pathStr;
  // Strip a single trailing slash only; malformed nested paths remain unknown.
  if (pathStr.endsWith('/') && !pathStr.endsWith('//') && pathStr.length > 1) pathStr = pathStr.slice(0, -1);
  const parts = pathStr === '/' ? [] : pathStr.slice(1).split('/');
  if (LOCALES.includes(parts[0])) locale = parts.shift();
  const key = parts.length === 0 ? 'maintenance' :
    parts.length === 1 && Object.hasOwn(CONTEXT_ALIASES, parts[0])
      ? CONTEXT_ALIASES[parts[0]] : 'default';
  return { locale, key, ctx: CONTEXTS[key] };
}

// A single transition owns the fade and route update. A later navigation or
// browser history traversal invalidates both callbacks of an older transition.
let transitionTimer, fadeTimer, transitionGeneration = 0;
function transitionTo(url = null) {
  const generation = ++transitionGeneration;
  clearTimeout(transitionTimer);
  clearTimeout(fadeTimer);
  const elements = () => [
    document.getElementById('text-container'),
    document.querySelector('.wl-lang')
  ].filter(Boolean);
  for (const element of elements()) element.classList.add('fading');
  transitionTimer = setTimeout(() => {
    if (generation !== transitionGeneration) return;
    try {
      if (url !== null && window.location.pathname !== url) history.pushState(null, '', url);
      render();
    } finally {
      fadeTimer = setTimeout(() => {
        if (generation !== transitionGeneration) return;
        for (const element of elements()) element.classList.remove('fading');
      }, 50);
    }
  }, 300);
}

function handleNav(e, url) {
  if (typeof url !== 'string' || !Object.values(CONTEXTS).some(ctx =>
      ctx.routes.hr === url || ctx.routes.en === url)) return;
  e.preventDefault();
  transitionTo(url);
}

function render() {
  const { locale, ctx } = detectContext();
  const root = document.getElementById('app-root');
  
  document.documentElement.lang = locale;
  document.title = ctx.i18n[locale].headline;
  
  const existingLayout = root.querySelector('.wl-layout');
  const t = ctx.i18n[locale];
  const hrPath = ctx.routes['hr'];
  const enPath = ctx.routes['en'];
  const hrActive = locale === 'hr' ? 'active' : '';
  const enActive = locale === 'en' ? 'active' : '';
  
  if (!existingLayout) {
    // Initial Render
    root.innerHTML = `
      <div class="wl-layout">
        <img src="/assets/logo.png" alt="SkyGorilla" class="wl-logo" />
        <nav class="wl-lang">
          <a href="${hrPath}" class="${hrActive}" id="lang-btn-hr" aria-label="Switch to Croatian">HR</a>
          <span class="wl-lang-sep">|</span>
          <a href="${enPath}" class="${enActive}" id="lang-btn-en" aria-label="Switch to English">EN</a>
        </nav>
        <div class="wl-video-container">
          <video class="wl-video" id="wl-video" autoplay loop muted playsinline>
            <source src="/assets/${ctx.video}.webm" type="video/webm">
          </video>
        </div>
        <div id="text-container" class="wl-text-container">
          <h1 class="wl-headline" id="wl-headline">${t.headline}</h1>
          <p class="wl-message" id="wl-message">${t.message}</p>
        </div>
      </div>
    `;
  } else {
    // Targeted DOM updates for ultra-smooth transitions
    const btnHr = document.getElementById('lang-btn-hr');
    const btnEn = document.getElementById('lang-btn-en');
    
    btnHr.setAttribute('aria-label', locale === 'hr' ? 'Hrvatski' : 'Switch to Croatian');
    btnEn.setAttribute('aria-label', locale === 'en' ? 'English' : 'Prijeđi na engleski');
    btnHr.href = hrPath;
    btnHr.className = hrActive;
    
    btnEn.href = enPath;
    btnEn.className = enActive;
    
    document.getElementById('wl-headline').textContent = t.headline;
    document.getElementById('wl-message').textContent = t.message;
    
    const videoElem = document.getElementById('wl-video');
    const sourceElem = videoElem.querySelector('source');
    const newSrc = `/assets/${ctx.video}.webm`;
    
    // Only swap video if context completely changed
    if (sourceElem.getAttribute('src') !== newSrc) {
      sourceElem.setAttribute('src', newSrc);
      videoElem.load();
      videoElem.play().catch(() => {});
    }
  }
}

// History traversal wins over any pending click animation.
window.addEventListener('popstate', () => transitionTo());

// Bind once, including when the static fallback layout is already in the HTML.
let initialized = false;
function safeRender() {
  const root = document.getElementById('app-root');
  if (!root || initialized) return;

  try {
    render();
    root.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.('.wl-lang a');
      if (link && root.contains(link)) handleNav(event, link.getAttribute('href'));
    });
    initialized = true;
  } catch (error) {
    console.error('[SkyGorilla] Render error:', error);
  }
}

// Attempt 1: run immediately if DOM is ready
if (document.readyState !== 'loading') {
  safeRender();
} else {
  document.addEventListener('DOMContentLoaded', safeRender);
}
// Attempt 2: 300ms safety net (catches Rocket Loader / async injection delay)
setTimeout(safeRender, 300);
// Attempt 3: 1s final fallback
setTimeout(safeRender, 1000);
