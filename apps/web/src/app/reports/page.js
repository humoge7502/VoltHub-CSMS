'use client';
import { useState } from 'react';
import { PageHead, inr } from '../../lib/ui';
import { entApi, errText, downloadFile, toCsv } from '../../lib/enterprise';

export default function ReportsPage() {
  const [f, setF] = useState({
    baseline_kwh: '12000',
    optimised_kwh: '10200',
    tariff_inr_per_kwh: '9',
    hardware_cost_inr: '250000',
    discount_rate: '0',
    period_months: '12',
  });
  const [roi, setRoi] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const j = await entApi('/roi', {
        method: 'POST',
        body: JSON.stringify({
          baseline_kwh: Number(f.baseline_kwh),
          optimised_kwh: Number(f.optimised_kwh),
          tariff_inr_per_kwh: Number(f.tariff_inr_per_kwh),
          hardware_cost_inr: Number(f.hardware_cost_inr),
          discount_rate: Number(f.discount_rate),
          period_months: Number(f.period_months),
        }),
      });
      setRoi(j.roi);
    } catch (ex) {
      setErr(errText(ex));
    } finally {
      setBusy(false);
    }
  };

  const exportJson = () => {
    if (!roi) return;
    downloadFile('volthub-roi-report.json', JSON.stringify(roi, null, 2), 'application/json');
  };
  const exportCsv = () => {
    if (!roi) return;
    const rows = [
      ['field', 'value'],
      ['baseline_kwh', roi.inputs?.baseline_kwh],
      ['optimised_kwh', roi.inputs?.optimised_kwh],
      ['baseline_cost_inr', roi.inputs?.baseline_cost_inr],
      ['optimised_cost_inr', roi.inputs?.optimised_cost_inr],
      ['monthly_net_inr', roi.savings?.monthly_net_inr],
      ['total_period_net_inr', roi.savings?.total_period_net_inr],
      ['npv_inr', roi.savings?.npv_inr],
      ['payback_months', roi.payback_months ?? ''],
      ['roi_percent', roi.roi_percent ?? ''],
      ['verified', roi.verified],
    ];
    downloadFile('volthub-roi-report.csv', toCsv(rows), 'text/csv');
  };

  const field = (k, label, step = 'any') => (
    <label className="f" style={{ flex: '1 1 180px' }}>
      {label}
      <input type="number" step={step} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );

  return (
    <div className="wrap">
      <PageHead
        eyebrow="ENTERPRISE · PLANNING ESTIMATE · NOT A BILLED LEDGER VALUE"
        title="Reports"
        lede="Transparent ROI planning from the inputs you supply. Only one benefit stream is counted (the energy-cost delta); the API fixes extra benefit at 0 to prevent double-counting."
      />
      <section className="card">
        <div className="sec-h" style={{ marginBottom: 'var(--sp-3)' }}>
          <h2 style={{ fontSize: '1rem' }}>ROI calculator</h2>
          <p>POST /roi · transparent assumption block returned with every result</p>
        </div>
        <form className="fieldrow" onSubmit={run} style={{ alignItems: 'end' }}>
          {field('baseline_kwh', 'Baseline kWh / month')}
          {field('optimised_kwh', 'Optimised kWh / month')}
          {field('tariff_inr_per_kwh', 'Tariff (₹/kWh)')}
          {field('hardware_cost_inr', 'Hardware cost (₹)')}
          {field('discount_rate', 'Discount rate (%)')}
          {field('period_months', 'Period (months)', '1')}
          <button className="btn pri" type="submit" disabled={busy}>
            {busy ? 'Calculating…' : 'Calculate ROI'}
          </button>
        </form>
        {err && (
          <p className="err" role="alert" style={{ marginTop: 'var(--sp-2)' }}>
            {err}
          </p>
        )}
      </section>

      {roi && (
        <section className="sec">
          <div className="sec-h">
            <h2>Before / after</h2>
            <p>{roi.note}</p>
          </div>
          <div className="grid cards">
            <div className="card kpi">
              <div className="micro">Baseline cost</div>
              <div className="v num">{inr(roi.inputs?.baseline_cost_inr)}</div>
              <div className="micro">{roi.inputs?.baseline_kwh} kWh</div>
            </div>
            <div className="card kpi">
              <div className="micro">Optimised cost</div>
              <div className="v num">{inr(roi.inputs?.optimised_cost_inr)}</div>
              <div className="micro">{roi.inputs?.optimised_kwh} kWh</div>
            </div>
            <div className="card kpi">
              <div className="micro">Monthly net saving</div>
              <div className="v num">{inr(roi.savings?.monthly_net_inr)}</div>
              <div className="micro">single benefit stream</div>
            </div>
            <div className="card kpi">
              <div className="micro">Payback</div>
              <div className="v num">{roi.payback_months != null ? `${roi.payback_months} mo` : '—'}</div>
              <div className="micro">ROI {roi.roi_percent != null ? `${roi.roi_percent}%` : 'n/a'}</div>
            </div>
          </div>
          <dl className="kv" style={{ marginTop: 'var(--sp-4)', maxWidth: 560 }}>
            <dt>Total period net</dt>
            <dd className="num">{inr(roi.savings?.total_period_net_inr)}</dd>
            <dt>NPV</dt>
            <dd className="num">{inr(roi.savings?.npv_inr)}</dd>
            <dt>Double-counting guard</dt>
            <dd style={{ fontFamily: 'inherit' }}>{roi.assumptions?.double_counting_guard}</dd>
            <dt>Verified</dt>
            <dd>{String(roi.verified)}</dd>
          </dl>
          <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-4)', flexWrap: 'wrap' }}>
            <button className="btn" type="button" onClick={exportJson}>
              Export JSON
            </button>
            <button className="btn" type="button" onClick={exportCsv}>
              Export CSV
            </button>
          </div>
          <p className="micro" style={{ marginTop: 'var(--sp-3)' }}>
            Exports are generated in your browser from the last response. No file is uploaded anywhere.
          </p>
        </section>
      )}
    </div>
  );
}
