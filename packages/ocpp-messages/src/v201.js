// OCPP 2.0.1 / 2.1 message helpers and payload validators (JSON-WS framing).
// OCPP 2.x keeps the same [MessageTypeId, UniqueId, Action|Payload] envelope as 1.6J,
// but the message set, status codes and device-model semantics differ. These validators
// are intentionally strict on the fields the CSMS depends on, and permissive on optional
// fields a conforming charge point may include.
'use strict';

const BOOT_REASONS = [
  'ApplicationReset',
  'FirmwareUpdate',
  'LocalReset',
  'PowerUp',
  'RemoteReset',
  'ScheduledReset',
  'Triggered',
  'Unknown',
  'Watchdog',
];
const REGISTRATION_STATUS = ['Accepted', 'Pending', 'Rejected'];
const TRANSACTION_EVENTS = ['Started', 'Updated', 'Ended'];
const STOP_REASONS = [
  'DeAuthorized',
  'EmergencyStop',
  'EnergyLimitReached',
  'EVDisconnected',
  'GroundFault',
  'ImmediateReset',
  'Local',
  'LocalOutOfCredit',
  'MasterPass',
  'Other',
  'OvercurrentFault',
  'PowerLoss',
  'PowerQuality',
  'Reboot',
  'Remote',
  'SOCLimitReached',
  'StoppedByEV',
  'TimeLimitReached',
  'Timeout',
];
const CONNECTOR_STATUS = ['Available', 'Occupied', 'Reserved', 'Unavailable', 'Faulted'];
const CHARGING_STATES = [
  'Charging',
  'EVConnected',
  'SuspendedEV',
  'SuspendedEVSE',
  'Idle',
  'Faulted',
  'Unavailable',
  'Reserved',
];
const ID_TOKEN_TYPES = [
  'Central',
  'eMAID',
  'ISO14443',
  'ISO15693',
  'KeyCode',
  'Local',
  'MacAddress',
  'NoAuthorization',
];
const MEASURANDS = [
  'Energy.Active.Import.Register',
  'Energy.Active.Export.Register',
  'Power.Active.Import',
  'Power.Active.Export',
  'SoC',
  'Voltage',
  'Current.Import',
  'Current.Export',
  'Temperature',
  'Frequency',
];
const SECURITY_EVENTS = [
  'FirmwareSignatureVerified',
  'FirmwareSignatureVerificationFailed',
  'InvalidCentralSystemCertificate',
  'InvalidChargePointCertificate',
  'InvalidFirmwareSignature',
  'InvalidTLSCipherSuite',
  'InvalidTLSVersion',
  'MemoryBackupRestored',
  'SettingSystemTime',
  'StartupOfTheDevice',
  'SuccessfulCentralSystemCertificateUpdate',
  'TamperingDetectionActivated',
  'TooManyCertificates',
  'UnsecureConnectionUsed',
  'UnknownRootCertificate',
];
const REPORT_BASES = ['ConfigurationInventory', 'FullInventory', 'MonitoringInventory'];
const SET_VARIABLE_STATUS = ['Accepted', 'Rejected', 'RebootRequired', 'UnknownComponent', 'UnknownVariable'];

function isObj(v) {
  return v != null && typeof v === 'object' && !Array.isArray(v);
}
function req(cond, message) {
  if (!cond) {
    const e = new Error(message);
    e.code = 'FORMATION_VIOLATION';
    throw e;
  }
}
function reqStr(obj, key, max = 255) {
  req(isObj(obj), `${key}: payload must be an object`);
  req(
    typeof obj[key] === 'string' && obj[key].length > 0 && obj[key].length <= max,
    `${key} must be a non-empty string`
  );
  return obj[key];
}
function isoTime(v, key) {
  req(typeof v === 'string' && Number.isFinite(Date.parse(v)), `${key} must be an ISO-8601 timestamp`);
  return v;
}
function intRange(v, key, min, max) {
  const n = Number(v);
  req(Number.isInteger(n) && n >= min && n <= max, `${key} must be an integer ${min}..${max}`);
  return n;
}

function validateBootNotification(p) {
  req(isObj(p), 'BootNotification payload must be an object');
  req(isObj(p.chargingStation), 'chargingStation must be an object');
  reqStr(p.chargingStation, 'model');
  reqStr(p.chargingStation, 'vendor');
  if (p.reason !== undefined) req(BOOT_REASONS.includes(p.reason), 'reason must be a known BootReasonEnum');
  return {
    chargingStation: {
      model: p.chargingStation.model,
      vendor: p.chargingStation.vendor,
      serialNumber: p.chargingStation.serialNumber || null,
      firmwareVersion: p.chargingStation.firmwareVersion || null,
    },
    reason: p.reason || 'PowerUp',
  };
}

function validateHeartbeat(_p) {
  return {};
}

function validateStatusNotification(p) {
  req(isObj(p), 'StatusNotification payload must be an object');
  const connectorId = intRange(p.connectorId, 'connectorId', 0, 65535);
  req(connectorId !== 0, 'connectorId 0 is the charge point, not a connector');
  req(CONNECTOR_STATUS.includes(p.connectorStatus), 'connectorStatus must be a known ConnectorStatusEnum');
  if (p.timestamp !== undefined) isoTime(p.timestamp, 'timestamp');
  return {
    connectorId,
    connectorStatus: p.connectorStatus,
    evseId: p.evseId != null ? intRange(p.evseId, 'evseId', 1, 65535) : 1,
    timestamp: p.timestamp || new Date().toISOString(),
  };
}

function validateTransactionEvent(p) {
  req(isObj(p), 'TransactionEvent payload must be an object');
  req(TRANSACTION_EVENTS.includes(p.eventType), 'eventType must be Started, Updated or Ended');
  isoTime(p.timestamp, 'timestamp');
  reqStr(p, 'transactionId', 64);
  if (p.seqNo !== undefined) intRange(p.seqNo, 'seqNo', 0, 2147483647);
  req(isObj(p.idToken), 'idToken is required');
  reqStr(p.idToken, 'id', 64);
  if (p.idToken.type !== undefined) req(ID_TOKEN_TYPES.includes(p.idToken.type), 'idToken.type is not supported');
  if (p.evse !== undefined) {
    req(isObj(p.evse) && Number.isInteger(Number(p.evse.id)), 'evse.id must be an integer');
  }
  if (p.chargingState !== undefined)
    req(CHARGING_STATES.includes(p.chargingState), 'chargingState must be a known ChargingStateEnum');
  if (p.stopReason !== undefined) req(STOP_REASONS.includes(p.stopReason), 'stopReason must be a known StopReason');
  if (p.meterValue !== undefined) {
    req(Array.isArray(p.meterValue), 'meterValue must be an array');
    p.meterValue.forEach((mv, i) => validateMeterValueEntry(mv, `meterValue[${i}]`));
  }
  return {
    eventType: p.eventType,
    timestamp: p.timestamp,
    transactionId: String(p.transactionId),
    seqNo: p.seqNo != null ? Number(p.seqNo) : null,
    idToken: { id: p.idToken.id, type: p.idToken.type || 'ISO14443' },
    evse: p.evse
      ? { id: Number(p.evse.id), connectorId: p.evse.connectorId != null ? Number(p.evse.connectorId) : 1 }
      : null,
    chargingState: p.chargingState || null,
    stopReason: p.stopReason || null,
    meterValue: Array.isArray(p.meterValue) ? p.meterValue : [],
  };
}

function validateMeterValueEntry(mv, label = 'meterValue') {
  req(isObj(mv), `${label} must be an object`);
  isoTime(mv.timestamp, `${label}.timestamp`);
  req(Array.isArray(mv.sampledValue) && mv.sampledValue.length > 0, `${label}.sampledValue must be a non-empty array`);
  for (const sv of mv.sampledValue) {
    req(isObj(sv), `${label}.sampledValue[] must be an object`);
    req(typeof sv.value === 'number' || typeof sv.value === 'string', `${label}.sampledValue[].value is required`);
    if (sv.measurand !== undefined) req(MEASURANDS.includes(sv.measurand), `unsupported measurand ${sv.measurand}`);
  }
  return mv;
}

function validateMeterValues(p) {
  req(isObj(p), 'MeterValues payload must be an object');
  intRange(p.evseId, 'evseId', 1, 65535);
  req(Array.isArray(p.meterValue) && p.meterValue.length > 0, 'meterValue must be a non-empty array');
  p.meterValue.forEach((mv, i) => validateMeterValueEntry(mv, `meterValue[${i}]`));
  if (p.transactionId !== undefined) reqStr(p, 'transactionId', 64);
  return p;
}

function validateSecurityEventNotification(p) {
  req(isObj(p), 'SecurityEventNotification payload must be an object');
  if (p.type !== undefined) req(SECURITY_EVENTS.includes(p.type), 'unknown SecurityEvent type');
  reqStr(p, 'type', 64);
  isoTime(p.timestamp, 'timestamp');
  if (p.techInfo !== undefined) req(typeof p.techInfo === 'string' && p.techInfo.length <= 512, 'techInfo ≤512 chars');
  return p;
}

function validateAuthorize(p) {
  req(isObj(p), 'Authorize payload must be an object');
  req(isObj(p.idToken), 'idToken is required');
  reqStr(p.idToken, 'id', 64);
  if (p.idToken.type !== undefined) req(ID_TOKEN_TYPES.includes(p.idToken.type), 'idToken.type is not supported');
  return { idToken: { id: p.idToken.id, type: p.idToken.type || 'ISO14443' } };
}

function validateNotifyEvent(p) {
  req(isObj(p), 'NotifyEvent payload must be an object');
  req(Number.isFinite(Number(p.generatedAt)) || Number.isFinite(Date.parse(p.generatedAt)), 'generatedAt required');
  req(Array.isArray(p.eventData), 'eventData must be an array');
  return p;
}

function validateFirmwareStatusNotification(p) {
  req(isObj(p), 'FirmwareStatusNotification payload must be an object');
  const statuses = [
    'Downloaded',
    'DownloadFailed',
    'Downloading',
    'Idle',
    'InstallationFailed',
    'Installing',
    'InstallRebooting',
    'Installed',
    'InstallVerificationFailed',
    'InvalidSignature',
    'SignatureVerified',
  ];
  req(statuses.includes(p.status), 'status must be a known FirmwareStatusEnum');
  return p;
}

function validateDiagnosticsStatusNotification(p) {
  req(isObj(p), 'DiagnosticsStatusNotification payload must be an object');
  req(
    ['Idle', 'Uploaded', 'UploadFailed', 'Uploading'].includes(p.status),
    'status must be a known DiagnosticsStatusEnum'
  );
  return p;
}

function validateNotifyReport(p) {
  req(isObj(p), 'NotifyReport payload must be an object');
  isoTime(p.generatedAt, 'generatedAt');
  reqStr(p, 'requestId', 64);
  req(Array.isArray(p.reportData), 'reportData must be an array');
  return p;
}

function validateSetVariables(p) {
  req(isObj(p), 'SetVariables payload must be an object');
  req(Array.isArray(p.setVariableData) && p.setVariableData.length > 0, 'setVariableData must be non-empty');
  return p;
}

function validateGetVariables(p) {
  req(isObj(p), 'GetVariables payload must be an object');
  req(Array.isArray(p.getVariableData) && p.getVariableData.length > 0, 'getVariableData must be non-empty');
  return p;
}

function validateSetChargingProfile(p) {
  req(isObj(p), 'SetChargingProfile payload must be an object');
  intRange(p.evseId, 'evseId', 1, 65535);
  req(isObj(p.chargingProfile), 'chargingProfile is required');
  reqStr(p.chargingProfile, 'id', 64);
  return p;
}

function validateClearChargingProfile(p) {
  req(isObj(p), 'ClearChargingProfile payload must be an object');
  return p;
}

function validateRequestStartTransaction(p) {
  req(isObj(p), 'RequestStartTransaction payload must be an object');
  reqStr(p, 'idToken');
  req(isObj(p.idToken), 'idToken must be an object');
  reqStr(p.idToken, 'id', 64);
  req(isObj(p.idToken), 'idToken must be an object');
  return p;
}

function validateRequestStopTransaction(p) {
  req(isObj(p), 'RequestStopTransaction payload must be an object');
  reqStr(p, 'transactionId', 64);
  return p;
}

// Registered inbound (CP -> CSMS) payload validators keyed by OCPP 2.x action name.
const VALIDATORS = {
  BootNotification: validateBootNotification,
  Heartbeat: validateHeartbeat,
  StatusNotification: validateStatusNotification,
  TransactionEvent: validateTransactionEvent,
  MeterValues: validateMeterValues,
  SecurityEventNotification: validateSecurityEventNotification,
  Authorize: validateAuthorize,
  NotifyEvent: validateNotifyEvent,
  FirmwareStatusNotification: validateFirmwareStatusNotification,
  DiagnosticsStatusNotification: validateDiagnosticsStatusNotification,
  NotifyReport: validateNotifyReport,
  SetVariables: validateSetVariables,
  GetVariables: validateGetVariables,
  SetChargingProfile: validateSetChargingProfile,
  ClearChargingProfile: validateClearChargingProfile,
  RequestStartTransaction: validateRequestStartTransaction,
  RequestStopTransaction: validateRequestStopTransaction,
};

function validate(action, payload) {
  const v = VALIDATORS[action];
  if (!v) {
    const e = new Error(`${action}: no OCPP 2.x validator`);
    e.code = 'NOT_IMPLEMENTED';
    throw e;
  }
  return v(payload || {});
}

module.exports = {
  VALIDATORS,
  validate,
  validateBootNotification,
  validateHeartbeat,
  validateStatusNotification,
  validateTransactionEvent,
  validateMeterValues,
  validateSecurityEventNotification,
  validateAuthorize,
  validateNotifyEvent,
  validateFirmwareStatusNotification,
  validateDiagnosticsStatusNotification,
  validateNotifyReport,
  validateSetVariables,
  validateGetVariables,
  validateSetChargingProfile,
  validateClearChargingProfile,
  validateRequestStartTransaction,
  validateRequestStopTransaction,
  BOOT_REASONS,
  REGISTRATION_STATUS,
  TRANSACTION_EVENTS,
  STOP_REASONS,
  CONNECTOR_STATUS,
  CHARGING_STATES,
  ID_TOKEN_TYPES,
  MEASURANDS,
  SECURITY_EVENTS,
  REPORT_BASES,
  SET_VARIABLE_STATUS,
};
