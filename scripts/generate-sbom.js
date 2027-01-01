'use strict';
// Simple dependency manifest inventory generator (CycloneDX-like) for SBOM readiness.
const fs = require('fs');
const path = require('path');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const apiPkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'apps', 'api', 'package.json'), 'utf8'));
const webPkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'apps', 'web', 'package.json'), 'utf8'));
const components = [];
const add = (source, deps = {}) => {
  for (const [name, version] of Object.entries(deps)) {
    components.push({ type: 'library', name, version, source });
  }
};
add('root-dev', pkg.devDependencies);
add('apps/api', apiPkg.dependencies);
add('apps/web', webPkg.dependencies);
add('apps/web-dev', webPkg.devDependencies);
const sbom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.4',
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: { type: 'application', name: pkg.name, version: pkg.version },
    note: 'Generated from package.json manifests; run npm audit / license-checker for full transitive tree.',
  },
  components,
};
fs.mkdirSync(path.join(__dirname, '..', 'docs', 'legal'), { recursive: true });
const out = path.join(__dirname, '..', 'docs', 'legal', 'sbom.json');
fs.writeFileSync(out, JSON.stringify(sbom, null, 2) + '\n');
console.log(`SBOM written: ${out} (${components.length} direct components)`);
