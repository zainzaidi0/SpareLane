'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const readline = require('node:readline');
// One continuous read-only process. Never interpolate UI values into this script.
const script = `
$ErrorActionPreference='Stop'
while ($true) {
  [long]$rx=0
  [long]$tx=0
  $count=0
  foreach ($nic in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if ($nic.OperationalStatus -eq 'Up' -and $nic.NetworkInterfaceType.ToString() -in @('Ethernet','Wireless80211','GigabitEthernet')) {
      try { $stats=$nic.GetIPStatistics() } catch {
        try { $stats=$nic.GetIPv4Statistics() } catch { continue }
      }
      $rx += $stats.BytesReceived
      $tx += $stats.BytesSent
      $count++
    }
  }
  [Console]::WriteLine("$count $rx $tx")
  Start-Sleep -Milliseconds 1000
}`;
function monitor() {
  let previous = null,
    value = null,
    child,
    interval;
  function accept(count, rx, tx) {
    const at = performance.now();
    const dt = previous ? (at - previous.at) / 1000 : 0;
    if (
      previous &&
      count &&
      count === previous.count &&
      dt > 0.25 &&
      dt < 5 &&
      rx >= previous.rx &&
      tx >= previous.tx
    ) {
      value = {
        down: ((rx - previous.rx) * 8) / 1e6 / dt,
        up: ((tx - previous.tx) * 8) / 1e6 / dt,
        at,
      };
    } else value = null;
    previous = { at, rx, tx, count };
  }
  if (process.platform === 'win32') {
    child = spawn(
      path.join(
        process.env.SystemRoot || 'C:\\Windows',
        'System32',
        'WindowsPowerShell',
        'v1.0',
        'powershell.exe',
      ),
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    child.on('error', () => {
      value = null;
    });
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      if (/^\d+ \d+ \d+$/.test(line)) accept(...line.split(' ').map(Number));
    });
  } else if (process.platform === 'linux') {
    interval = setInterval(() => {
      try {
        const rows = fs
          .readFileSync('/proc/net/dev', 'utf8')
          .trim()
          .split('\n')
          .slice(2)
          .map((x) => x.trim().split(/\s+/))
          .filter((x) => x[0] !== 'lo:');
        accept(
          rows.length,
          ...[1, 9].map((i) => rows.reduce((s, row) => s + Number(row[i]), 0)),
        );
      } catch {
        value = null;
      }
    }, 1000);
  }
  return {
    read: () => (value && performance.now() - value.at < 4000 ? value : null),
    close: () => {
      clearInterval(interval);
      child?.kill();
    },
  };
}
module.exports = monitor;
