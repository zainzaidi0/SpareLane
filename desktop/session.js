'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { allocate, settle } = require('../engine');
const { Bridge } = require('./bridge');
const Check = require('./check');
const { Transfer } = require('./transfer');
const { extras, record, schedule, months } = require('./metrics');
const names = ['Focus', 'Backup', 'Media'];
const initial = () => ({
  ...extras(),
  cap: 60,
  limits: [0, 0, 0],
  wallet: [0, 0, 0],
  days: {},
  history: [],
});
const sum = (xs) => xs.reduce((x, y) => x + y, 0);
class Session {
  constructor(dir, create = (url, folder) => new Transfer(url, folder)) {
    this.dir = dir;
    this.folder = path.join(dir, 'Downloads');
    this.file = path.join(dir, 'state.json');
    this.create = create;
    this.saved = initial();
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (fs.existsSync(this.file)) {
      const v = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (
        !Number.isInteger(v.cap) ||
        v.cap < 3 ||
        v.cap > 1000 ||
        !Array.isArray(v.wallet) ||
        v.wallet.length !== 3 ||
        !v.wallet.every((n) => Number.isFinite(n) && n >= 0 && n <= 500) ||
        !Array.isArray(v.limits) ||
        v.limits.length !== 3 ||
        !v.limits.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000) ||
        !Array.isArray(v.history) ||
        !v.days
      )
        throw Error(
          'Invalid state.json. Keep a backup and rename it before starting.',
        );
      this.saved = { ...extras(), ...v };
      if (v.ledger && !v.format && !fs.existsSync(this.file + '.v04'))
        fs.copyFileSync(
          this.file,
          this.file + '.v04',
          fs.constants.COPYFILE_EXCL,
        );
      if (
        !Array.isArray(this.saved.queue) ||
        !Array.isArray(this.saved.ledger) ||
        !Array.isArray(this.saved.boosts) ||
        ![-1, 0, 1, 2].includes(this.saved.automatic)
      )
        throw Error('Invalid saved schedule or report.');
      if (!v.ledger && !fs.existsSync(this.file + '.v03'))
        fs.copyFileSync(
          this.file,
          this.file + '.v03',
          fs.constants.COPYFILE_EXCL,
        );
    }
    this.saved.format = 5;
    this.practice = false;
    this.error = '';
    this.reset();
  }
  reset() {
    this.jobs = [null, null, null];
    this.priority = -1;
    this.until = 0;
    this.current = null;
    this.after = null;
    this.cooldown = 0;
    this.ordinary = [0, 0, 0];
    this.nextDue = 0;
    this.autoReady = 0;
    this.rates = [0, 0, 0];
    this.baseline = [0, 0, 0];
    this.last = this.sampled = performance.now();
  }
  get data() {
    return this.practice ? this.sandbox : this.saved;
  }
  save() {
    try {
      const temp = this.file + '.tmp';
      fs.writeFileSync(temp, JSON.stringify(this.saved), { mode: 0o600 });
      fs.renameSync(temp, this.file);
      this.error = '';
    } catch {
      this.error =
        'Could not save your wallet. Check disk space and folder access.';
    }
  }
  allocation(priority = this.priority) {
    const { cap, limits } = this.data;
    return allocate(
      cap,
      this.jobs.map((job, i) =>
        job?.state === 'Running' ? limits[i] || cap : 0,
      ),
      priority,
    );
  }
  can(i) {
    if (this.jobs[i]?.state !== 'Running')
      return 'Start a download in this group.';
    if (this.data.wallet[i] < 0.01)
      return 'Lend bandwidth to earn credits first.';
    if (this.allocation(i)[i] <= this.allocation(-1)[i] + 0.001)
      return 'Priority cannot add speed with this demand.';
    return '';
  }
  begin(i, now, mode) {
    this.after = null;
    this.priority = i;
    this.until = now + 30000;
    this.current = {
      at: Date.now(),
      lane: names[i],
      file: this.jobs[i].name,
      mode,
      before: this.ordinary[i] || null,
      bytes: 0,
      seconds: 0,
      spent: 0,
      rate: null,
    };
  }
  end(now, reason) {
    if (this.current) {
      const entry = { ...this.current, reason, after: null };
      this.data.boosts.unshift(entry);
      this.after = {
        entry,
        lane: this.priority,
        job: this.jobs[this.priority],
        end: now,
      };
      this.data.boosts.length = Math.min(150, this.data.boosts.length);
      this.cooldown = now + 60000;
    }
    this.current = null;
    this.priority = -1;
    this.autoReady = 0;
  }
  due(now) {
    if ((this.check && !this.check.done) || this.practice || now < this.nextDue)
      return;
    this.nextDue = now + 1000;
    const clock = Date.now();
    for (const q of [...this.saved.queue]) {
      if (q.at > clock || this.jobs[q.lane]) continue;
      this.saved.queue = this.saved.queue.filter((x) => x.id !== q.id);
      this.save();
      if (this.error) {
        this.saved.queue.unshift(q);
        break;
      }
      try {
        const job = this.create(q.url, this.folder);
        this.jobs[q.lane] = job;
        job.start();
      } catch {
        this.saved.history.unshift({
          name: 'Scheduled download',
          bytes: 0,
          lane: names[q.lane],
          at: new Date().toISOString(),
          state: 'Could not start',
        });
        this.save();
      }
    }
  }
  sample(now) {
    const dt = (now - this.sampled) / 1000;
    if (dt < 0.001) return;
    const counts = this.jobs.map((j, i) =>
      Math.max(0, (j?.bytes || 0) - this.baseline[i]),
    );
    const rates = counts.map((b) => (b * 8) / 1e6 / dt);
    this.rates = rates;
    const { cap, wallet, days } = this.data;
    const next = settle(cap, rates, wallet, dt, this.priority);
    this.data.wallet = next;
    const stamp = Date.now();
    const i = this.priority;
    if (this.current && i >= 0) {
      const b = this.current;
      b.seconds += dt;
      b.bytes += counts[i];
      b.spent += Math.max(0, wallet[i] - next[i]);
      b.rate = (b.bytes * 8) / 1e6 / b.seconds;
    } else if (dt >= 0.15) {
      this.ordinary = rates.slice();
      if (this.after) {
        const a = this.after;
        if (
          a.job &&
          a.job === this.jobs[a.lane] &&
          a.job.state === 'Running' &&
          now - a.end < 2000
        )
          a.entry.after = rates[a.lane];
        this.after = null;
      }
    }
    const day = new Date().toISOString().slice(0, 10);
    if (sum(counts) > 0) {
      const entry = (days[day] ??= { bytes: 0, earned: 0, spent: 0 });
      entry.bytes += sum(counts);
      next.forEach((v, i) => {
        record(
          this.data,
          i,
          v - wallet[i],
          stamp,
          this.jobs[i]?.name || 'Idle group',
        );
        entry.earned += Math.max(v - wallet[i], 0);
        entry.spent += Math.max(wallet[i] - v, 0);
      });
      for (const date of Object.keys(days).sort().slice(0, -400))
        delete days[date];
    }
    this.baseline = this.jobs.map((j) => j?.bytes || 0);
    this.sampled = now;
    if (i >= 0 && (now >= this.until || this.can(i)))
      this.end(
        now,
        now >= this.until
          ? 'Timer'
          : next[i] < 0.01
            ? 'Wallet used'
            : 'Demand changed',
      );
    const a = this.data.automatic;
    if (
      a >= 0 &&
      this.priority < 0 &&
      now >= this.cooldown &&
      !this.can(a) &&
      next[a] >= 5 &&
      rates[a] > 0
    ) {
      if (!this.autoReady) this.autoReady = now;
      if (now - this.autoReady >= 2000) this.begin(a, now, 'Auto');
    } else this.autoReady = 0;
  }
  tick(now = performance.now()) {
    this.due(now);
    const elapsed = Math.max(0, Math.min(100, now - this.last));
    this.last = now;
    const limits = this.allocation();
    this.jobs.forEach((j, i) => {
      if (j?.state === 'Running') j.activeMs = (j.activeMs || 0) + elapsed;
      j?.grant(limits[i], elapsed);
    });
    const completed = this.jobs.some((j) => j?.done);
    if (
      now - this.sampled >= 500 ||
      completed ||
      (this.priority >= 0 && now >= this.until)
    )
      this.sample(now);
    if (completed) {
      this.jobs.forEach((j, i) => {
        if (!j?.done) return;
        this.data.history.unshift({
          name: j.name,
          lane: names[i],
          state: j.state,
          bytes: j.bytes,
          at: new Date().toISOString(),
          activeSeconds: j.activeMs / 1000 || 0,
          avgMbps: j.activeMs ? (j.bytes * 8) / j.activeMs / 1000 : null,
          sha256: j.digest || '',
        });
        this.data.history.length = Math.min(100, this.data.history.length);
        this.jobs[i] = null;
        this.rates[i] = this.baseline[i] = 0;
        this.ordinary[i] = 0;
      });
      if (!this.practice) this.save();
    }
  }
  action({ type, lane: i, value, url, at, host, label }) {
    const now = performance.now();
    this.sample(now);
    const d = this.data;
    if (type === 'stopCheck') {
      this.check?.stop();
      return;
    }
    if (
      this.check &&
      !this.check.done &&
      ['check', 'practice', 'add', 'connectApp'].includes(type)
    )
      throw Error('A check is already running.');
    if (type === 'check' && !this.practice) {
      if (!['local', 'internet'].includes(value)) throw Error('Choose a test.');
      if (this.jobs.some(Boolean))
        throw Error('Finish transfers and disconnect apps before the check.');
      this.check = new Check(value === 'internet');
      this.check.run();
      return;
    }
    if (type === 'practice') {
      if (!this.practice && this.jobs.some(Boolean))
        throw Error('Finish or cancel active downloads first.');
      this.practice = !this.practice;
      this.reset();
      if (this.practice) {
        this.sandbox = { ...initial(), wallet: [120, 0, 0] };
        this.jobs = [0, 1, null].map((x, k) =>
          x === null
            ? null
            : {
                name: ['Project footage', 'Archive copy'][k],
                state: 'Running',
                size: 0,
                bytes: 0,
                grant(rate, ms) {
                  this.bytes += Math.floor(rate * ms * 125);
                },
                pause() {
                  this.state = this.state === 'Running' ? 'Paused' : 'Running';
                },
              },
        );
      }
      return;
    }
    if (type === 'automatic') {
      if (![-1, 0, 1, 2].includes(value)) throw Error('Choose a group.');
      if (this.current?.mode === 'Auto') this.end(now, 'Automation changed');
      this.autoReady = 0;
      d.automatic = value;
    } else if (type === 'unschedule' && !this.practice) {
      d.queue = d.queue.filter((x) => x.id !== value);
    } else if (type === 'cap') {
      if (!Number.isInteger(value) || value < 3 || value > 1000)
        throw Error('Set a whole number from 3 to 1000 Mbps.');
      d.cap = value;
      this.end(now, 'Pool changed');
    } else {
      if (!Number.isInteger(i) || i < 0 || i > 2)
        throw Error('Select a group.');
      const job = this.jobs[i];
      if (type === 'connectApp' && !this.practice && !job) {
        this.jobs[i] = new Bridge(label, host);
        this.jobs[i].start();
      } else if (type === 'schedule' && !this.practice) {
        schedule(d, i, url, at);
      } else if (type === 'limit') {
        if (!Number.isInteger(value) || value < 0 || value > 1000)
          throw Error('Choose 0 to 1000 Mbps.');
        d.limits[i] = value;
        this.end(now, 'Limit changed');
      } else if (type === 'add' && !this.practice && !job) {
        this.jobs[i] = this.create(url, this.folder);
        this.jobs[i].start();
      } else if (
        type === 'pause' &&
        job &&
        !(job instanceof Bridge) &&
        ['Running', 'Paused'].includes(job.state)
      ) {
        job.pause();
        this.end(now, 'Paused');
      } else if (type === 'cancel' && job && !this.practice) {
        job.stop();
        this.tick(performance.now());
      } else if (type === 'boost') {
        if (this.priority === i) {
          this.end(now, 'Stopped');
          if (!this.practice) this.save();
          return;
        }
        if (this.priority >= 0) throw Error('End the current boost first.');
        const reason = this.can(i);
        if (reason) throw Error(reason);
        this.begin(i, now, 'Manual');
      } else throw Error('Action unavailable. Check the current transfer.');
    }
    if (!this.practice) this.save();
  }
  view() {
    const targets = this.allocation();
    return {
      ...this.data,
      check: this.check?.view(),
      queue: this.data.queue.map(({ id, at, lane, url }) => ({
        id,
        at,
        lane,
        host: new URL(url).hostname,
      })),
      months: months(this.data.days),
      current: this.current,
      cooldown: Math.max(
        0,
        Math.ceil((this.cooldown - performance.now()) / 1000),
      ),
      ledger: this.data.ledger.slice(0, 40),
      boosts: this.data.boosts.slice(0, 20),
      practice: this.practice,
      error: this.error,
      priority: this.priority,
      remaining:
        this.priority < 0
          ? 0
          : Math.max(0, Math.ceil((this.until - performance.now()) / 1000)),
      folder: this.folder,
      group: names.map((name, i) => {
        const job = this.jobs[i];
        return {
          name,
          rate: this.rates[i],
          target: targets[i],
          fair: this.allocation(-1)[i],
          boosted: this.allocation(i)[i],
          reason: this.can(i),
          job: job
            ? {
                name: job.name,
                bytes: job.bytes,
                size: job.size,
                state: job.state,
                average: job.activeMs
                  ? (job.bytes * 8) / job.activeMs / 1000
                  : null,
                app: job instanceof Bridge ? job.details() : null,
              }
            : null,
        };
      }),
    };
  }
  close() {
    this.check?.stop();
    this.nextDue = Infinity;
    if (!this.practice) {
      for (const job of this.jobs) job?.stop('Stopped on exit');
      this.tick();
      this.sample(performance.now());
    }
    this.save();
  }
}
module.exports = { Session };
