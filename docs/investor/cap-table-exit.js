'use strict';
// Editable fully-diluted cap table & exit proceeds sensitivity model.
// Run: node docs/investor/cap-table-exit.js
const scenarios = [
  {
    name: 'Solo bootstrap -> acquisition',
    founder0: 1.0,
    rounds: [],
    exitEV: [1_500_000, 3_000_000, 5_000_000, 10_000_000],
  },
  {
    name: 'Pre-seed 15% + Seed 20%',
    founder0: 1.0,
    rounds: [0.15, 0.2],
    exitEV: [3_000_000, 5_000_000, 10_000_000, 20_000_000],
  },
  {
    name: 'Pre-seed 20% + Seed 25% + seriesA 20%',
    founder0: 1.0,
    rounds: [0.2, 0.25, 0.2],
    exitEV: [10_000_000, 20_000_000, 40_000_000, 60_000_000],
  },
];
for (const s of scenarios) {
  let own = s.founder0;
  for (const r of s.rounds) own *= 1 - r;
  own *= 1 - 0.1; // ESOP 10%
  console.log(`\n=== ${s.name} ===`);
  console.log(`Fully-diluted founder ownership after ESOP+rounds: ${(own * 100).toFixed(1)}%`);
  for (const ev of s.exitEV) {
    const equityValue = ev; // assume debt-free cash-free, 100% equity deal
    const grossFounder = equityValue * own;
    const netAfterEscrow10Tax20 = grossFounder * 0.9 * 0.8; // illustrative escrow & tax only, not legal/tax advice
    console.log(
      `  EV $${ev.toLocaleString()} -> gross founder $${Math.round(grossFounder).toLocaleString()} | illustrates >= $1M? ${grossFounder >= 1_000_000 ? 'YES' : 'NO'} | net (illustrative escrow 10%, tax 20%) $${Math.round(netAfterEscrow10Tax20).toLocaleString()}`
    );
  }
}
console.log(
  '\nNote: Assumes clean cap table, no liquidation preferences, debt-free cash-free 100% share sale. Requires legal/tax counsel.'
);
