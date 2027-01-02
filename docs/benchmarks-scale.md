# VoltHub Scalability Benchmark Receipts

**Methodology:** `bench/scale-bench.js <N>` injects N OCPP 1.6J charge points into the local store, connects them concurrently in bounded waves (`BENCH_CONCURRENCY`), sends `BootNotification`, and measures time-to-boot latency, boot throughput, heartbeat burst throughput, error rate, and RSS memory on the local host. Run each size in a separate process.

**Environment:** Windows host, Node v26.15.1 (repo target matrix: Node 20/22), in-process local store (no external Oracle/TimescaleDB container).

## Verified Results

| Chargers (target) | Connected | Errors | Boot p50 | Boot p95 | Boot p99 | Boot throughput | Heartbeat burst           | Error rate | RSS MB   | Status                                                                |
| ----------------- | --------- | ------ | -------- | -------- | -------- | --------------- | ------------------------- | ---------- | -------- | --------------------------------------------------------------------- |
| 100               | 100       | 0      | 85 ms    | 92 ms    | 93 ms    | 1,030.9 /s      | 20,000 msg/s (100 msgs)   | 0%         | 104.2 MB | **MEASURED** (`bench/scale-bench.js 100`)                             |
| 1,000             | 1,000     | 0      | 25 ms    | 519 ms   | 615 ms   | 1,639.3 /s      | 20,000 msg/s (100 msgs)   | 0%         | 130.5 MB | **MEASURED** (`BENCH_CONCURRENCY=50 node bench/scale-bench.js 1000`)  |
| 5,000             | 5,000     | 0      | 25 ms    | 34 ms    | 2,656 ms | 1,883.2 /s      | 16,666.7 msg/s (100 msgs) | 0%         | 191.1 MB | **MEASURED** (`BENCH_CONCURRENCY=50 node bench/scale-bench.js 5000`)  |
| 10,000            | 10,000    | 0      | 28 ms    | 45 ms    | 108 ms   | 1,640.4 /s      | 14,285.7 msg/s (100 msgs) | 0%         | 243.8 MB | **MEASURED** (`BENCH_CONCURRENCY=50 node bench/scale-bench.js 10000`) |

> These are test-target measurements on an in-process dev host, not claims of production capacity. For 5,000–10,000 chargers, run with distributed load generators (e.g., k6 WebSocket / multiple simulator containers) and durable Oracle+TimescaleDB engines.
