'use strict';
// Charger scale benchmark: simulates N OCPP 1.6J charge points against the in-process API/WS.
// Usage: node bench/scale-bench.js 100 [apiPort]
const WebSocket = require('ws');

function pct(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function runCount(n, port) {
  const { server, store } = require('../apps/api/src/server');
  if (!server.listening) await new Promise((r) => server.listen(port, r));
  // Ensure requested number of CPs exist in store (seed has 8)
  const cps = [...store.cps.values()];
  let nextId = Math.max(...cps.map((c) => Number(c.cp_id)), 0) + 1;
  const stationId = [...store.stations.keys()][0] || 1;
  while (store.cps.size < n) {
    const id = nextId++;
    const ocppId = `BENCH-CP-${id}`;
    store.cps.set(id, {
      cp_id: id,
      station_id: stationId,
      vendor: 'Bench',
      model: 'Bench-22kW',
      firmware_version: '1.0.0',
      status: 'OFFLINE',
      ocpp_identity: ocppId,
      auth_secret: `bench-secret-${id}`,
      last_seen_at: null,
    });
    store.cpsByOcpp.set(ocppId, id);
    store.connectors.set(`${id}:1`, {
      cp_id: id,
      connector_no: 1,
      status: 'AVAILABLE',
      standard_id: 1,
      max_power_kw: 22,
    });
  }
  const selected = [...store.cps.values()].slice(0, n);
  const latencies = [];
  let errors = 0;
  let connected = 0;

  const tStart = Date.now();
  const sockets = [];
  const concurrency = Number(process.env.BENCH_CONCURRENCY || 100);
  const connectOne = (cp) =>
    new Promise((resolve) => {
      const auth = 'Basic ' + Buffer.from(`${cp.ocpp_identity}:${cp.auth_secret}`).toString('base64');
      const ws = new WebSocket(`ws://localhost:${port}/ocpp/${encodeURIComponent(cp.ocpp_identity)}`, ['ocpp1.6'], {
        headers: { Authorization: auth },
      });
      let booted = false;
      const t0 = Date.now();
      const timer = setTimeout(() => {
        errors++;
        try {
          ws.close();
        } catch {}
        resolve();
      }, 15000);
      ws.on('open', () => {
        connected++;
        ws.send(
          JSON.stringify([
            2,
            'boot-' + cp.cp_id,
            'BootNotification',
            {
              chargePointVendor: 'Bench',
              chargePointModel: 'Bench-22kW',
              firmwareVersion: '1.0',
            },
          ])
        );
      });
      ws.on('message', () => {
        latencies.push(Date.now() - t0);
        if (!booted) {
          booted = true;
          clearTimeout(timer);
          sockets.push(ws);
          resolve();
        }
      });
      ws.on('error', () => {
        errors++;
        clearTimeout(timer);
        resolve();
      });
    });
  for (let i = 0; i < selected.length; i += concurrency) {
    const wave = selected.slice(i, i + concurrency);
    await Promise.all(wave.map(connectOne));
  }
  const elapsedMs = Date.now() - tStart;

  // Burst heartbeats from a sample of min(n, 100) sockets to measure message throughput
  const sample = sockets.slice(0, Math.min(sockets.length, 100));
  let hbReceived = 0;
  const hbStart = Date.now();
  const hbCount = Math.max(10, Math.floor(sample.length / 2));
  await new Promise((resolve) => {
    let done = 0;
    const step = () => {
      if (done >= hbCount) return resolve();
      for (const ws of sample) {
        if (ws.readyState === 1) {
          ws.once('message', () => {
            hbReceived++;
            if (++done >= hbCount) resolve();
          });
          ws.send(JSON.stringify([2, 'hb-' + ++done, 'Heartbeat', {}]));
        } else {
          errors++;
        }
      }
    };
    step();
    setTimeout(resolve, 5000);
  });
  const hbMs = Date.now() - hbStart;

  for (const ws of sockets) {
    try {
      ws.close();
    } catch {}
  }
  await new Promise((r) => setTimeout(r, 100));
  const sorted = [...latencies].sort((a, b) => a - b);
  const result = {
    chargers: n,
    connected,
    errors,
    boot_elapsed_ms: elapsedMs,
    boot_p50_ms: pct(sorted, 50),
    boot_p95_ms: pct(sorted, 95),
    boot_p99_ms: pct(sorted, 99),
    boot_throughput_per_s: +(n / Math.max(elapsedMs / 1000, 0.001)).toFixed(1),
    heartbeat_msgs: hbReceived,
    heartbeat_throughput_per_s: +(hbReceived / Math.max(hbMs / 1000, 0.001)).toFixed(1),
    error_rate: +(errors / Math.max(n, 1)).toFixed(4),
    memory_rss_mb: +(process.memoryUsage().rss / 1024 / 1024).toFixed(1),
    node: process.version,
  };
  return { result, server };
}

async function main() {
  process.env.RATE_LIMIT_OFF = '1';
  const sizes = process.argv
    .slice(2)
    .map(Number)
    .filter((x) => Number.isFinite(x) && x > 0);
  const list = sizes.length ? sizes : [100];
  const port = 4129;
  const results = [];
  let failed = false;
  for (const n of list) {
    const { result, server } = await runCount(n, port);
    results.push(result);
    console.log(JSON.stringify(result));
    // Gate, not just a report: CI runs this step to catch regressions in boot fan-out.
    // Any charger that failed to connect or errored is a red bench.
    if (result.errors > 0 || result.connected < n) {
      failed = true;
      console.error(`scale bench FAILED: ${result.connected}/${n} connected, ${result.errors} errors`);
    }
    await new Promise((r) => server.close(r));
    // isolate fresh process-per-size would be cleaner; here we only support single-size per process if needed
    if (list.length > 1) {
      console.error('Note: run each size in a separate process for clean memory baseline.');
      break;
    }
  }
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
