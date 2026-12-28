const $ = id => document.getElementById(id);

// ការរក្សាទុកក្នុងទូរស័ព្ទ
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

function show(id, text, good) {
  $(id).textContent = text;
  $(id).className = 'out ' + (good === true ? 'ok' : good === false ? 'bad' : '');
}

let lastPlace = null;
const MAX_ACCURACY = 100; // ម៉ែត្រ៖ លើសពីនេះ មិនយកជាការ

function distance(a, b) {
  const R = 6371000, rad = x => x * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('ទូរស័ព្ទនេះអានទីតាំងមិនបាន'));
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) }),
      e => reject(new Error(['', 'អ្នកមិនបានអនុញ្ញាតឲ្យអានទីតាំង', 'រកទីតាំងមិនឃើញ', 'រកទីតាំងយូរពេក'][e.code] || e.message)),
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
  });
}

async function geo(setSchool) {
  show('geoOut', 'កំពុងរកទីតាំង...');
  try {
    const here = await locate();
    if (here.acc > MAX_ACCURACY) {
      lastPlace = null;
      return show('geoOut', `ទីតាំងមិនច្បាស់ (ភាពសុក្រឹត ${here.acc} ម)។\nសូមប្រើទូរស័ព្ទ បើក GPS ហើយឈរនៅកន្លែងចំហ រួចសាកម្ដងទៀត។`, false);
    }
    if (setSchool) store('school', here);
    const saved = load('school', null);
    const school = saved && saved.acc <= MAX_ACCURACY ? saved : null;
    if (!school) return show('geoOut', `រកឃើញទីតាំង (ភាពសុក្រឹត ${here.acc} ម)។\nមិនទាន់កំណត់ទីតាំងសាលាទេ។`);
    const d = distance(school, here), radius = Number($('radius').value) || 150;
    lastPlace = { distance: d, accuracy: here.acc };
    show('geoOut', `${setSchool ? 'បានកំណត់ទីតាំងសាលា។\n' : ''}ចម្ងាយពីសាលា៖ ${d} ម\nភាពសុក្រឹត៖ ${here.acc} ម\n` +
      (d <= radius ? 'នៅក្នុងបរិវេណ' : 'នៅក្រៅបរិវេណ'), d <= radius);
  } catch (e) { show('geoOut', e.message, false); }
}

function refresh(message) {
  const n = load('queue', []).length;
  show('net', navigator.onLine ? 'ស្ថានភាព៖ មានបណ្ដាញ' : 'ស្ថានភាព៖ គ្មានបណ្ដាញ', navigator.onLine);
  show('queueOut', (message ? message + '\n' : '') + `មិនទាន់ផ្ញើ៖ ${n}`, n === 0 ? true : undefined);
}

let sending = false;
async function send() {
  const url = load('url', '');
  if (sending) return;
  if (!url) return refresh('សូមដាក់ Web app URL ក្នុងចំណុចទី១ សិន');
  sending = true;
  let note = '';
  try {
    for (const item of load('queue', [])) {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(item) });
      const out = await res.json();
      if (!out.ok) throw new Error(out.message);
      store('queue', load('queue', []).filter(q => q.id !== item.id));
      note = 'ផ្ញើរួច';
    }
  } catch (e) {
    note = 'ផ្ញើមិនទាន់បាន នឹងសាកម្ដងទៀត (' + e.message + ')';
  }
  sending = false;
  refresh(note);
}

$('url').value = load('url', '');
$('url').onchange = () => store('url', $('url').value.trim());

$('ping').onclick = async () => {
  store('url', $('url').value.trim());
  show('pingOut', 'កំពុងភ្ជាប់...');
  try {
    const out = await (await fetch(load('url', ''))).json();
    show('pingOut', out.message, out.ok);
  } catch (e) { show('pingOut', 'ភ្ជាប់មិនបាន សូមពិនិត្យ URL និងការកំណត់ "Anyone"', false); }
};

$('setSchool').onclick = () => geo(true);
$('check').onclick = () => geo(false);

$('save').onclick = () => {
  const queue = load('queue', []);
  queue.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    note: $('note').value.trim() || 'សាកល្បង',
    phoneTime: new Date().toLocaleString('en-GB'),
    wasOffline: navigator.onLine ? 'ទេ' : 'បាទ',
    ...(lastPlace || {})
  });
  if (!store('queue', queue)) return show('queueOut', 'រក្សាទុកក្នុងទូរស័ព្ទមិនបាន', false);
  $('note').value = '';
  refresh('បានរក្សាទុកក្នុងទូរស័ព្ទ');
  if (navigator.onLine) send();
};

$('send').onclick = send;
window.addEventListener('online', () => { refresh(); send(); });
window.addEventListener('offline', () => refresh());
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
refresh();
if (navigator.onLine && load('queue', []).length) send();
