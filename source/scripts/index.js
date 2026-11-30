/* global L */

const DESKTOP_MQ = window.matchMedia('(min-width: 961px)');

/* ---------- Toast ---------- */
let toastTimer = 0;

function showToast(message) {
  const toast = document.querySelector('.js-toast');
  if (!toast) {
    return;
  }
  toast.textContent = message;
  toast.classList.add('toast--visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('toast--visible'), 2400);
}

/* ---------- Copy coordinates ---------- */
function copyText(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'absolute';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      resolve();
    } catch (err) {
      reject(err);
    } finally {
      area.remove();
    }
  });
}

function initCopyCoords() {
  document.addEventListener('click', (evt) => {
    const btn = evt.target.closest('.js-copy');
    if (!btn) {
      return;
    }
    const { coords } = btn.dataset;
    copyText(coords)
      .then(() => showToast(`Координаты скопированы: ${coords}`))
      .catch(() => showToast('Не удалось скопировать — выделите координаты вручную'));
  });
}

/* ---------- Header background on scroll ---------- */
function initHeader() {
  const header = document.querySelector('.js-header');
  if (!header) {
    return;
  }
  const update = () => {
    header.classList.toggle('header--solid', window.scrollY > window.innerHeight * 0.6);
  };
  window.addEventListener('scroll', update, { passive: true });
  update();
}

/* ---------- Map + active stop ---------- */
function collectStops() {
  return [...document.querySelectorAll('.js-stop')].map((el) => ({
    el,
    n: Number(el.dataset.n),
    lat: Number.parseFloat(el.dataset.lat),
    lng: Number.parseFloat(el.dataset.lng),
    place: el.dataset.place,
    maybe: el.dataset.maybe === 'true',
  })).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function initMap(stops) {
  const mapEl = document.querySelector('.js-map');
  if (!mapEl) {
    return null;
  }
  if (typeof L === 'undefined') {
    mapEl.innerHTML = '<p class="route__fallback">Карта не загрузилась — проверьте подключение к интернету.</p>';
    return null;
  }

  // Колесо мыши не масштабирует карту, чтобы не мешать прокрутке страницы
  const map = L.map(mapEl, { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    className: 'map-tiles',
  }).addTo(map);

  const latlngs = stops.map((s) => [s.lat, s.lng]);
  L.polyline(latlngs, { color: '#8e1f2f', weight: 2.5, opacity: 0.75, dashArray: '6 7' }).addTo(map);

  const markers = new Map();
  stops.forEach((s) => {
    const marker = L.marker([s.lat, s.lng], {
      icon: L.divIcon({
        className: '',
        html: `<div class="pin${s.maybe ? ' pin--maybe' : ''}">${s.n}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      }),
      title: `${s.n}. ${s.place}`,
      keyboard: true,
    }).addTo(map);
    marker.bindTooltip(`${s.n}. ${escapeHtml(s.place)}`, { direction: 'top', offset: [0, -14] });
    marker.on('click', () => s.el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    markers.set(s.n, marker);
  });

  map.fitBounds(L.latLngBounds(latlngs), { padding: [24, 24] });
  if (map.getZoom() < 7 && DESKTOP_MQ.matches) {
    map.setZoom(7);
  }
  window.addEventListener('resize', () => map.invalidateSize());

  return { map, markers };
}

function initActiveStop(stops, mapApi) {
  let activeN = 0;

  const toggleMarker = (n, on) => {
    const el = mapApi?.markers.get(n)?.getElement();
    if (!el) {
      return;
    }
    el.classList.toggle('pin-front', on);
    el.firstElementChild?.classList.toggle('pin--active', on);
  };

  const setActive = (n) => {
    if (n === activeN) {
      return;
    }
    document.querySelector('.stop--active')?.classList.remove('stop--active');
    document.getElementById(`stop-${n}`)?.classList.add('stop--active');
    toggleMarker(activeN, false);
    toggleMarker(n, true);

    const marker = mapApi?.markers.get(n);
    if (marker && DESKTOP_MQ.matches && !mapApi.map.getBounds().pad(-0.15).contains(marker.getLatLng())) {
      mapApi.map.panTo(marker.getLatLng(), { animate: true });
    }
    activeN = n;
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        setActive(Number(entry.target.dataset.n));
      }
    });
  }, { rootMargin: '-45% 0px -50% 0px' });

  stops.forEach((s) => observer.observe(s.el));
}

/* ---------- Init ---------- */
initCopyCoords();
initHeader();

const routeStops = collectStops();
initActiveStop(routeStops, initMap(routeStops));
