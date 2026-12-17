'use strict';
const $ = (id) => document.getElementById(id);
const key = 'sparelane-key';
if (location.hash.length > 1)
  sessionStorage.setItem(key, location.hash.slice(1));
history.replaceState(null, '', '/');
const token = sessionStorage.getItem(key) || '';
const f = (v) => String(+v.toFixed(2));
const size = (b) => (b >= 1e9 ? f(b / 1e9) + ' GB' : f(b / 1e6) + ' MB');
const set = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};
let previousMode,
  state,
  past = false,
  apps = false,
  busy = false,
  modal,
  samples = [],
  lastGraph = 0,
  alertUntil = 0;
function alertUser(msg) {
  set('notice', msg);
  $('notice').hidden = false;
  alertUntil = Date.now() + 5000;
}
async function api(data) {
  const options = { headers: { 'X-SpareLane': token } };
  if (data) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const res = await fetch(data ? '/action' : '/state', options);
  const result = await res.json();
  if (!res.ok) throw Error(result.error || 'Request failed.');
  return result;
}
async function refresh() {
  if (busy) return;
  busy = true;
  try {
    state = await api();
    set('connection', 'Connected');
    render();
    if (Date.now() > alertUntil) {
      $('notice').hidden = !state.error;
      if (state.error) set('notice', state.error);
    }
  } catch (e) {
    set('connection', 'Offline');
    alertUser(
      e.message === 'Failed to fetch'
        ? 'Dashboard stopped. Reopen the launcher.'
        : e.message,
    );
  } finally {
    busy = false;
  }
}
async function act(payload) {
  try {
    await api(payload);
    await refresh();
    return true;
  } catch (e) {
    if ($('form').open) set('formError', e.message);
    else alertUser(e.message);
    return false;
  }
}
function draw() {
  const canvas = $('chart'),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  ctx.strokeStyle = '#bce4cd24';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    const y = 4 + (i * (h - 8)) / 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  const max =
    Math.max(1, ...samples.flatMap((v) => [v?.down || 0, v?.up || 0])) * 1.12;
  ['down', 'up'].forEach((metric, j) => {
    ctx.strokeStyle = j ? '#afc2ff' : '#83efba';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let connected = false;
    samples.forEach((point, i) => {
      if (!point) {
        connected = false;
        return;
      }
      const width = state.practice ? 20 : 60;
      const x = (w * (width - samples.length + i)) / (width - 1),
        y = h - 5 - (point[metric] * (h - 10)) / max;
      if (connected) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      connected = true;
    });
    ctx.stroke();
  });
}
for (let i = 0; i < 3; i++) {
  const row = document.createElement('div');
  row.className = 'row';
  row.innerHTML =
    '<div class="file"><span class="pip"></span><div><b></b><small></small><small></small></div></div><div class="rate"><b></b> <span>Mbps</span></div><div class="wallet"><b></b> <span>MB</span></div><div><button class="limit"></button></div><div class="controls"><button class="new">＋ Add</button><button class="pause">Pause</button><button class="boost">Boost</button><button class="cancel" title="Cancel download" aria-label="Cancel download">×</button></div>';
  $('rows').append(row);
  row.querySelector('.limit').onclick = () => openForm('limit', i);
  row.querySelector('.new').onclick = () => openForm('add', i);
  row.querySelector('.pause').onclick = () => act({ type: 'pause', lane: i });
  row.querySelector('.boost').onclick = () => act({ type: 'boost', lane: i });
  row.querySelector('.cancel').onclick = () => {
    if (
      confirm(
        state.group[i].job?.app
          ? 'Disconnect this app and close its active transfers?'
          : 'Cancel this download and discard its partial file?',
      )
    )
      act({ type: 'cancel', lane: i });
  };
}
function render() {
  const s = state,
    practice = s.practice;
  if (practice) apps = false;
  $('overview').hidden = past || apps;
  $('appPanel').hidden = !apps;
  $('apps').disabled = practice;
  $('apps').setAttribute('aria-pressed', apps);
  if (apps) renderApps(s);
  $('history').hidden = !past;
  $('home').setAttribute('aria-pressed', !past && !apps);
  $('past').setAttribute('aria-pressed', past);
  set(
    'title',
    apps
      ? 'App downloads'
      : past
        ? 'Usage history'
        : practice
          ? 'Practice session'
          : 'Download manager',
  );
  set(
    'subtitle',
    apps
      ? 'Test a download limit or connect an app to a group wallet.'
      : past
        ? 'Managed downloads and wallet activity on this PC.'
        : 'Set a shared limit, earn credits and prioritize an urgent file.',
  );
  $('practiceNote').hidden = !practice;
  $('practice').hidden = apps || (past && !practice);
  set('practice', practice ? 'Exit practice' : 'Try practice');
  $('add').hidden = apps || past || practice;
  $('export').hidden = !past;
  $('add').disabled = s.group.every((g) => g.job);
  if (previousMode !== practice) {
    previousMode = practice;
    samples = [];
    lastGraph = 0;
  }
  const point = practice
    ? { down: s.group[0].rate, up: s.group[1].rate }
    : s.network;
  renderTools(s);
  const now = Date.now();
  if (now - lastGraph >= 950) {
    samples.push(point);
    if (samples.length > (practice ? 20 : 60)) samples.shift();
    lastGraph = now;
  }
  if (apps) return;
  if (past) {
    renderHistory();
    return;
  }
  set('rx', point ? f(point.down) : '—');
  set('tx', point ? f(point.up) : '—');
  set(
    'chartTitle',
    practice ? 'Simulated transfer rates' : 'PC network activity',
  );
  set('rxLabel', practice ? 'Focus' : '↓ Receive');
  set('txLabel', practice ? 'Backup' : '↑ Send');
  set('from', practice ? '20s ago' : '60s ago');
  set('mid', practice ? '10s ago' : '30s ago');
  $('chart').setAttribute(
    'aria-label',
    practice
      ? '20 seconds of simulated rates'
      : 'Last minute of receive and send rates',
  );
  $('location').hidden = practice;
  set(
    'monitor',
    practice
      ? 'Practice · 20s'
      : s.network
        ? 'Adapters · 60s'
        : 'Counters unavailable',
  );
  draw();
  set('cap', s.cap);
  set('base', f(s.cap / 3) + ' Mbps');
  set('folder', s.folder);
  const day = new Date().toISOString().slice(0, 10);
  set('today', size(s.days[day]?.bytes || 0));
  set('consumed', f(s.group.reduce((a, g) => a + g.rate, 0)));
  set(
    'priority',
    s.priority < 0
      ? 'Ordinary sharing'
      : s.group[s.priority].name + ' · ' + s.remaining + 's left',
  );
  s.group.forEach((g, i) => {
    const row = $('rows').children[i];
    const q = (sel) => row.querySelector(sel);
    $('usage').children[i].style.width =
      Math.min((g.rate / s.cap) * 100, 100) + '%';
    q('.pip').textContent = g.name[0];
    q('.file b').textContent = g.name;
    const job = g.job;
    q('small').textContent = job?.app
      ? job.name + ' · ' + job.app.connections + ' connected'
      : job?.name || 'Ready for a file';
    q('small').title = job?.name || '';
    q('small+small').textContent = job
      ? job.state +
        ' · ' +
        size(job.bytes) +
        (job.size
          ? ' / ' +
            size(job.size) +
            ' (' +
            Math.floor((100 * job.bytes) / job.size) +
            '%)'
          : '')
      : '';
    q('.rate b').textContent = f(g.rate);
    let sub = q('.rate small');
    if (!sub) sub = append(q('.rate'), 'small', '');
    sub.textContent = !job
      ? ''
      : s.priority === i
        ? 'Base target ' + f(g.fair)
        : 'Target ' + f(g.target);
    if (job?.average != null)
      sub.textContent = 'Avg ' + f(job.average) + ' Mbps';
    sub.title =
      'Current target ' +
      f(g.target) +
      ' Mbps. Target in Mbps before considering external bottlenecks';
    q('.wallet b').textContent = f(s.wallet[i]);
    q('.limit').textContent = s.limits[i] ? s.limits[i] + ' Mbps' : 'Auto';
    q('.limit').title = 'Edit ' + g.name + ' limit';
    q('.new').hidden = !!job || practice;
    q('.cancel').hidden = !job || practice;
    q('.pause').hidden = !job || !!job.app;
    q('.cancel').title = job?.app ? 'Disconnect app' : 'Cancel download';
    q('.cancel').setAttribute('aria-label', q('.cancel').title);
    q('.pause').disabled = job?.state === 'Connecting';
    q('.pause').textContent = job?.state === 'Paused' ? 'Resume' : 'Pause';
    const active = s.priority === i;
    q('.boost').textContent = active ? 'End boost' : 'Boost';
    q('.boost').disabled = !active && (s.priority >= 0 || !!g.reason);
    q('.boost').title = active
      ? 'Restore ordinary sharing'
      : s.priority >= 0
        ? 'Boost already active'
        : g.reason || 'Spend credits for up to 30 seconds';
    q('.boost').hidden = !job;
  });
  set(
    'clue',
    s.priority >= 0
      ? 'Before ' +
          (s.current?.before == null ? '—' : f(s.current.before)) +
          ' Mbps   ·   During ' +
          (s.current?.rate == null ? '—' : f(s.current.rate)) +
          ' Mbps   ·   ' +
          f(s.current?.spent || 0) +
          ' MB spent   ·   ' +
          s.current.mode
      : practice
        ? 'Try Boost on Focus and compare the rates. Pause Backup to see ordinary borrowing.'
        : s.group.some((g) => g.job)
          ? 'A boost needs credit, two competing downloads and spare capacity. Hover over Boost for details.'
          : s.history.length
            ? s.history[0].name + ' · ' + s.history[0].state
            : 'Start a large Backup file first. Focus and Media earn when Backup borrows their spare capacity.',
  );
}
function append(parent, tag, text) {
  const e = document.createElement(tag);
  e.textContent = text;
  parent.append(e);
  return e;
}
let historyKey;
function renderHistory() {
  const key = JSON.stringify([
    state.days,
    state.history,
    state.practice,
    state.boosts,
    state.ledger,
    $('month').value,
  ]);
  if (historyKey === key) return;
  historyKey = key;
  $('days').replaceChildren();
  $('events').replaceChildren();
  const dates = monthly();
  renderReports();
  if (!dates.length)
    append(append($('days'), 'tr', ''), 'td', 'No transfers yet').colSpan = 4;
  dates.forEach((day) => {
    const d = state.days[day],
      tr = append($('days'), 'tr', '');
    [day, size(d.bytes), f(d.earned) + ' MB', f(d.spent) + ' MB'].forEach((t) =>
      append(tr, 'td', t),
    );
  });
  if (!state.history.length)
    append(
      $('events'),
      'p',
      'Completed, cancelled and failed downloads will appear here.',
    );
  state.history.forEach((e) => {
    const row = append($('events'), 'div', '');
    row.className = 'event';
    const info = append(row, 'div', '');
    append(info, 'b', e.name);
    append(
      info,
      'small',
      new Date(e.at).toLocaleString() +
        ' · ' +
        e.lane +
        ' · ' +
        size(e.bytes) +
        (e.avgMbps ? ' · ' + f(e.avgMbps) + ' Mbps avg' : ''),
    );
    if (e.sha256) append(info, 'code', 'SHA-256 ' + e.sha256);
    append(row, 'span', e.state);
  });
}
function openForm(type, lane = 0) {
  if (!state) return;
  modal = { type, lane };
  const plan = type === 'schedule',
    add = type === 'add' || plan,
    cap = type === 'cap';
  set(
    'caption',
    plan
      ? 'Schedule a file'
      : add
        ? 'Add a download'
        : cap
          ? 'Shared speed limit'
          : state.group[lane].name + ' limit',
  );
  set(
    'explain',
    plan
      ? 'Use a public link without a query or fragment. The URL including its path is stored on this PC until started or removed. Do not schedule secret links.'
      : add
        ? 'Use a trusted public file link, up to 10 GB. Files save to ' +
          state.folder +
          '. No sign-in or private links.'
        : cap
          ? 'Shared by all three groups. Set 3–1000 Mbps. Saving ends an active boost.'
          : 'Use 0 for Auto or choose a ceiling up to 1000 Mbps. Saving ends an active boost.',
  );
  $('timeBox').hidden = !plan;
  $('startTime').disabled = !plan;
  $('startTime').required = plan;
  const dt = new Date(Date.now() + 3600000);
  $('startTime').value = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  $('choose').hidden = $('linkBox').hidden = !add;
  $('limitBox').hidden = add;
  $('number').disabled = add;
  $('url').disabled = !add;
  $('url').value = '';
  $('url').required = true;
  $('group').replaceChildren();
  state.group.forEach((g, i) => {
    if (plan || !g.job) $('group').add(new Option(g.name, i));
  });
  if (!state.group[lane].job) $('group').value = lane;
  $('number').min = cap ? 3 : 0;
  $('number').required = true;
  $('number').value = cap ? state.cap : state.limits[lane];
  set('submit', plan ? 'Save schedule' : add ? 'Start download' : 'Save limit');
  set('formError', '');
  $('form').showModal();
}
$('settings').onsubmit = async (e) => {
  e.preventDefault();
  const data =
    modal.type === 'schedule'
      ? {
          type: 'schedule',
          lane: +$('group').value,
          url: $('url').value.trim(),
          at: new Date($('startTime').value).getTime(),
        }
      : modal.type === 'add'
        ? { type: 'add', lane: +$('group').value, url: $('url').value.trim() }
        : { ...modal, value: +$('number').value };
  $('submit').disabled = true;
  if (await act(data)) {
    $('form').close();
    $('url').value = '';
  }
  $('submit').disabled = false;
};
$('edit').onclick = () => openForm('cap');
$('add').onclick = () => openForm('add');
$('practice').onclick = async () => {
  if (await act({ type: 'practice' })) {
    past = false;
    render();
  }
};
$('apps').onclick = () => {
  apps = true;
  past = false;
  if (state) render();
};
$('manage').onclick = () => $('home').click();
$('home').onclick = () => {
  apps = false;
  past = false;
  if (state) render();
};
$('past').onclick = () => {
  apps = false;
  past = true;
  if (state) render();
};
$('help').onclick = () => $('guide').showModal();
document
  .querySelectorAll('.close')
  .forEach((b) => (b.onclick = () => b.closest('dialog').close()));

$('auto').onchange = () => act({ type: 'automatic', value: +$('auto').value });
$('plan').onclick = () => openForm('schedule');
$('traffic').onclick = () => $('trafficGuide').showModal();
$('month').onchange = () => {
  historyKey = null;
  renderHistory();
};
let lastSchedule;
function renderTools(s) {
  if (document.activeElement !== $('auto')) $('auto').value = s.automatic;
  set(
    'autoNote',
    s.automatic === -1
      ? 'Manual priority only'
      : s.cooldown
        ? 'Waiting ' + s.cooldown + 's before next auto boost'
        : 'Needs 5 MB of credit and 2 seconds of eligible traffic',
  );
  $('plan').hidden = s.practice;
  $('upcoming').hidden = !s.queue.length;
  const sig = JSON.stringify(s.queue);
  if (sig === lastSchedule) return;
  lastSchedule = sig;
  $('waiting').replaceChildren();
  s.queue.forEach((x) => {
    const row = append($('waiting'), 'div', '');
    row.className = 'event';
    const info = append(row, 'div', '');
    append(info, 'b', x.host);
    append(
      info,
      'small',
      s.group[x.lane].name + ' · ' + new Date(x.at).toLocaleString(),
    );
    const button = append(row, 'button', 'Remove');
    button.onclick = () => act({ type: 'unschedule', value: x.id });
  });
}
function monthly() {
  const list = Object.keys(state.months).sort().reverse(),
    m = $('month'),
    keep = m.value;
  if ([...m.options].map((x) => x.value).join() !== list.join()) {
    m.replaceChildren();
    list.forEach((x) => m.add(new Option(x, x)));
    if (list.includes(keep)) m.value = keep;
  }
  m.hidden = !list.length;
  const v = state.months[m.value] || {
    bytes: 0,
    earned: 0,
    spent: 0,
    activeDays: 0,
  };
  set('volume', size(v.bytes));
  set('earned', f(v.earned) + ' MB');
  set('spent', f(v.spent) + ' MB');
  set('active', String(v.activeDays));
  return Object.keys(state.days)
    .filter((x) => x.startsWith(m.value))
    .sort()
    .reverse();
}
function table(id, rows, n) {
  const node = $(id);
  node.replaceChildren();
  if (!rows.length)
    append(append(node, 'tr', ''), 'td', 'No records yet').colSpan = n;
  rows.forEach((r) => {
    const tr = append(node, 'tr', '');
    r.forEach((v) => append(tr, 'td', v));
  });
}
const value = (v) => (v == null ? '—' : f(v));
function renderReports() {
  table(
    'boostRows',
    state.boosts.map((b) => [
      new Date(b.at).toLocaleString(),
      b.lane + ' · ' + b.mode,
      value(b.before),
      value(b.rate),
      value(b.after),
      f(b.seconds) + ' s',
      f(b.spent) + ' MB',
      b.reason,
    ]),
    8,
  );
  table(
    'ledgerRows',
    state.ledger.map((e) => [
      new Date(e.end).toLocaleString(),
      e.lane,
      e.file,
      (e.delta >= 0 ? '+' : '') + e.delta.toFixed(3) + ' MB',
      f(e.balance) + ' MB',
    ]),
    5,
  );
}
function cell(v) {
  if (v == null) return '';
  let t = String(typeof v === 'number' ? Number(v.toFixed(6)) : v);
  if (typeof v === 'string' && /^[=+@\-]/.test(t)) t = "'" + t;
  return '"' + t.replaceAll('"', '""') + '"';
}
async function download(kind) {
  try {
    const res = await fetch('/report', { headers: { 'X-SpareLane': token } });
    if (!res.ok) throw Error('Report unavailable. Reopen the dashboard.');
    const data = await res.json();
    const cols =
      kind === 'history'
        ? [
            'at',
            'lane',
            'name',
            'state',
            'bytes',
            'activeSeconds',
            'avgMbps',
            'sha256',
          ]
        : kind === 'ledger'
          ? ['start', 'end', 'lane', 'file', 'delta', 'balance']
          : [
              'at',
              'lane',
              'file',
              'mode',
              'before',
              'rate',
              'after',
              'seconds',
              'spent',
              'bytes',
              'reason',
            ];
    const csv =
      kind === 'usage'
        ? [
            'day_utc,bytes,earned_mb,spent_mb',
            ...Object.entries(data.days).map(([date, e]) =>
              [date, e.bytes, f(e.earned), f(e.spent)].join(','),
            ),
          ]
        : [
            kind === 'history'
              ? 'finished_utc,group,file,status,bytes,active_seconds,mean_mbps,sha256'
              : kind === 'ledger'
                ? 'start_utc,end_utc,group,file,delta_mb,balance_mb'
                : 'start_utc,group,file,mode,before_mbps,during_mbps,after_mbps,seconds,spent_mb,bytes,end_reason',
            ...data[kind].map((e) =>
              cols
                .map((k) =>
                  cell(
                    ['at', 'start', 'end'].includes(k)
                      ? new Date(e[k]).toISOString()
                      : e[k],
                  ),
                )
                .join(','),
            ),
          ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([csv.join('\r\n')], { type: 'text/csv' }),
    );
    a.download =
      'SpareLane-' + (state.practice ? 'practice-' : '') + kind + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch (err) {
    alertUser(err.message);
  }
}
$('export').onclick = () => download('usage');
$('fileCsv').onclick = () => download('history');
$('boostCsv').onclick = () => download('boosts');
$('ledgerCsv').onclick = () => download('ledger');
window.onresize = draw;
const rows = ['Before', 'Limited', 'Restored'].map((name, i) => {
  const row = append($('bars'), 'div', '');
  append(row, 'span', name);
  const track = append(row, 'div', '');
  const fill = append(track, 'i', '');
  const value = append(row, 'b', '—');
  append(row, 'small', (i === 1 ? '5' : '10') + ' Mbps cap');
  return { fill, value };
});
let inspected = -1,
  lastSlots = '';
function renderApps(s) {
  const c = s.check,
    running = c && !c.done;
  const blocked = s.group.some((g) => g.job);
  set('testMode', c?.live ? 'Cloudflare · HTTPS' : 'Local · Offline');
  $('runLocal').hidden = $('runOnline').hidden = !!running;
  $('runLocal').disabled = $('runOnline').disabled = blocked;
  $('stopTest').hidden = !running;
  $('startApp').disabled = running || s.group.every((g) => g.job);
  rows.forEach(({ fill, value }, i) => {
    const sample = c?.results[i];
    const progress = running && i === c.results.length;
    fill.style.width =
      Math.min(
        100,
        sample ? sample.mbps * 10 : progress ? c.progress * c.limit * 10 : 0,
      ) + '%';
    fill.classList.toggle('running', !!progress);
    value.textContent = sample
      ? f(sample.mbps) + ' Mbps'
      : progress
        ? Math.floor(c.progress * 100) + '%'
        : '—';
    value.title = sample ? f(sample.seconds) + ' seconds to transfer 3 MB' : '';
  });
  set(
    'testStatus',
    running
      ? c.status + ' · Measuring ' + c.limit + ' Mbps cap…'
      : blocked
        ? 'Finish active jobs and disconnect apps to run a check.'
        : c?.status === 'Complete'
          ? 'Complete · Averages include connection time.'
          : c?.status || 'Ready · The local check takes about 10 seconds.',
  );
  const current = JSON.stringify(
    s.group.map((g) => [
      g.job?.name,
      g.job?.app?.port,
      g.job?.app?.connections,
      g.job?.app?.host,
    ]),
  );
  if (
    inspected >= 0 &&
    s.group[inspected].job?.app?.password !== $('pass').value
  )
    $('details').close();
  if (current !== lastSlots) {
    lastSlots = current;
    const list = $('slotList'),
      lane = $('appLane'),
      keep = lane.value;
    lane.replaceChildren();
    list.replaceChildren();
    s.group.forEach((g, i) => {
      const job = g.job;
      if (!job) lane.add(new Option(g.name, i));
      if (!job?.app) return;
      const row = append(list, 'div', '');
      row.className = 'event';
      const info = append(row, 'div', '');
      append(info, 'b', job.name + ' · ' + g.name);
      append(
        info,
        'small',
        job.app.host + ' · ' + job.app.connections + ' connected',
      );
      const stats = append(row, 'div', '');
      stats.id = 'appStats' + i;
      const actions = append(row, 'div', '');
      actions.className = 'actions';
      const view = append(actions, 'button', 'Settings');
      view.disabled = !job.app.port;
      view.onclick = () => inspect(i);
      append(actions, 'button', 'Disconnect').onclick = () => {
        if (
          confirm(
            'Disconnect the app and close open transfers? Clear the proxy setting in your app first.',
          )
        )
          act({ type: 'cancel', lane: i });
      };
    });
    if (!list.children.length)
      append(
        list,
        'p',
        'No apps connected. Create a local proxy, then open Settings to copy its details.',
      );
    if ([...lane.options].some((o) => o.value === keep)) lane.value = keep;
    if (!lane.length) lane.add(new Option('All groups are busy', ''));
  }
  s.group.forEach((g, i) => {
    if (g.job?.app)
      set(
        'appStats' + i,
        f(g.rate) +
          ' Mbps live · ' +
          (g.job.average == null ? '—' : f(g.job.average)) +
          ' avg · ' +
          f(s.wallet[i]) +
          ' MB credit',
      );
  });
}
function inspect(i) {
  const job = state.group[i].job;
  if (!job?.app?.port) return;
  inspected = i;
  set('appName', job.name + ' · ' + state.group[i].name);
  set(
    'instructions',
    'Use this local HTTP proxy for HTTPS traffic to ' +
      job.app.host +
      ' on port 443. Keep its password private.',
  );
  $('proxyUrl').value = 'http://127.0.0.1:' + job.app.port;
  $('pass').value = job.app.password;
  $('copyTest').hidden = job.app.host !== 'speed.cloudflare.com';
  set(
    'copyNote',
    $('copyTest').hidden
      ? ''
      : 'Optional curl test uses 10 MB plus overhead from Cloudflare. The copied command includes a temporary password.',
  );
  $('details').showModal();
}
$('details').onclose = () => {
  inspected = -1;
  $('pass').value = '';
};
async function copyApp(command) {
  const address = $('proxyUrl').value,
    password = $('pass').value;
  try {
    await navigator.clipboard.writeText(
      command
        ? 'curl.exe -q --http1.1 --noproxy "" --proxy ' +
            address +
            ' --proxy-user lane:' +
            password +
            ' --fail -o NUL "https://speed.cloudflare.com/__down?bytes=10000000"'
        : password,
    );
    set(
      'copyNote',
      command
        ? 'Paste in Windows CMD. Keep the command private.'
        : 'Password copied. Clear the clipboard after setup.',
    );
  } catch {
    set(
      'copyNote',
      'Clipboard unavailable. Select the password and copy it manually.',
    );
    $('pass').type = 'text';
    $('pass').select();
  }
}
$('details').addEventListener('close', () => {
  $('pass').type = 'password';
});
$('copyTest').onclick = () => copyApp(true);
$('copyPass').onclick = () => copyApp(false);
$('connectForm').onsubmit = async (e) => {
  e.preventDefault();
  const lane = +$('appLane').value;
  if (
    await act({
      type: 'connectApp',
      lane,
      host: $('appHost').value.trim(),
      label: $('appLabel').value.trim(),
    })
  ) {
    await refresh();
    if (state.group[lane].job?.app?.port) inspect(lane);
  }
};
$('runLocal').onclick = () => act({ type: 'check', value: 'local' });
$('runOnline').onclick = () => {
  if (
    confirm(
      'Download 3 × 3 MB of test data from speed.cloudflare.com? Cloudflare sees your public IP. This separate check uses its own 10 / 5 / 10 Mbps limits regardless of your shared cap.',
    )
  )
    act({ type: 'check', value: 'internet' });
};
$('stopTest').onclick = () => act({ type: 'stopCheck' });

refresh();
setInterval(refresh, 750);
