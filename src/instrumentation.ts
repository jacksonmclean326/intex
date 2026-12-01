// fhss-synced-file

import 'dotenv/config';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';

// --- Exporters ---
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';

// --- Metrics ---
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';

// --- Logs ---
import { BatchLogRecordProcessor } from '@opentelemetry/sdk-logs';

// --- Instrumentation ---
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { FastifyOtelInstrumentation } from '@fastify/otel';
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';

// --- Semantics ---
const SERVICE_NAME = process.env['APP_NAME'] ?? 'unknown';
const DEPLOYMENT_ENVIRONMENT = process.env['ENVIRONMENT'] ?? 'unknown';

const ATTR_DEPLOYMENT_ENVIRONMENT_NAME = 'deployment.environment.name';

// ---------------------------------------------------------------------------
// Shared resource
// ---------------------------------------------------------------------------
const resource = resourceFromAttributes({
  [ATTR_SERVICE_NAME]: SERVICE_NAME,
  [ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: DEPLOYMENT_ENVIRONMENT,
});

// ---------------------------------------------------------------------------
// Instrumentation list
// ---------------------------------------------------------------------------
const instrumentations = [
  new HttpInstrumentation({
    ignoreIncomingRequestHook: req => {
      return req.url?.startsWith('/sys/health') ?? false;
    },
  }),
  new FastifyOtelInstrumentation({
    registerOnInitialization: true,
    ignorePaths: ({ url }) => {
      return url.startsWith('/sys/health');
    },
  }),
  new RuntimeNodeInstrumentation(),
  new PgInstrumentation(),
];

// ---------------------------------------------------------------------------
// SDK
// ---------------------------------------------------------------------------
const sdk = new NodeSDK({
  resource,

  logRecordProcessors: [
    new BatchLogRecordProcessor({
      exporter: new OTLPLogExporter(),
    }),
  ],
  metricReaders: [
    new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter() }),
  ],
  traceExporter: new OTLPTraceExporter(),

  instrumentations,
});

// ---------------------------------------------------------------------------
// Start / shutdown
// ---------------------------------------------------------------------------
sdk.start();

['SIGINT', 'SIGTERM'].forEach(signal => {
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  process.on(signal, async () => {
    console.log('\nShutting down OTEL SDK...');
    try {
      await sdk.shutdown();
      console.log('SDK shut down successfully');
    } catch (err) {
      console.error('Error shutting down SDK', err);
    } finally {
      process.exit(0);
    }
  });
});
