// Runs the local field workflow checks against a temporary test setup.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createServer as smtpServer } from 'node:net';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const artifacts = resolve(
  process.env.FIELD_TEST_ARTIFACTS || join(tmpdir(), 'intex-field-audit')
);
await mkdir(artifacts, { recursive: true });
const require = createRequire(root + '/package.json');
require('dotenv').config({ path: root + '/.env', quiet: true });
const pg = require('pg');
const Fastify = require('fastify');
const fastifyStatic = require('@fastify/static');
const { fastifyTRPCPlugin } = require('@trpc/server/adapters/fastify');
const { createTRPCClient, httpLink } = require('@trpc/client');
const superjson = require('superjson').default;
const {
  S3Client,
  CreateBucketCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
  DeleteBucketCommand,
} = require('@aws-sdk/client-s3');
const { chromium } = require('playwright');
const { expect } = require('@playwright/test');
expect.configure({ timeout: 15000 });

class FieldApiSmokeComplete extends Error {}

const originalUrl = new URL(process.env.DATABASE_URL);
assert.equal(originalUrl.hostname, 'db');
assert.ok(
  new URL(process.env.STORAGE_ENDPOINT).hostname === 'file',
  'Tests require the local file store'
);
const original = new pg.Client({ connectionString: originalUrl.href });
await original.connect();
const schema = 'field_workflow_test_' + randomUUID().replaceAll('-', '');
const bucket = 'field-test-' + randomUUID();
const mail = [];
let mailUnavailable = false;
const smtp = smtpServer(socket => {
  socket.write('220 localhost test SMTP\r\n');
  let pending = '';
  let data = false;
  let message = '';
  socket.on('data', chunk => {
    pending += chunk.toString();
    while (pending.includes('\r\n')) {
      const end = pending.indexOf('\r\n');
      const line = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (data) {
        if (line === '.') {
          data = false;
          mail.push(message);
          message = '';
          socket.write('250 queued locally\r\n');
        } else message += line + '\r\n';
        continue;
      }
      if (/^EHLO|^HELO/.test(line))
        socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');
      else if (/^AUTH/.test(line)) socket.write('235 authenticated\r\n');
      else if (line === 'DATA') {
        if (mailUnavailable) socket.write('451 SMTP unavailable\r\n');
        else {
          data = true;
          socket.write('354 send message\r\n');
        }
      } else if (line === 'QUIT') socket.end('221 bye\r\n');
      else socket.write('250 OK\r\n');
    }
  });
});
await new Promise(resolve => smtp.listen(0, '127.0.0.1', resolve));
const testUrl = new URL(originalUrl);
testUrl.searchParams.set('options', '-c search_path=' + schema + ',pg_catalog');
process.env.DATABASE_URL = testUrl.href;
process.env.ENVIRONMENT = 'dev';
process.env.STORAGE_BUCKET = bucket;
process.env.EMAIL_HOST = '127.0.0.1';
process.env.EMAIL_PORT = String(smtp.address().port);
process.env.EMAIL_USER = 'test@srca.example';
process.env.EMAIL_PASSWORD = 'local-test-only';
process.env.SELF_URL = 'http://127.0.0.1:4399';
process.env.NG_ALLOWED_HOSTS = '127.0.0.1';
process.env.APP_NAME = 'SRCA Field Test';
for (const key of Object.keys(process.env))
  if (key.startsWith('COGNITO_')) delete process.env[key];
const s3 = new S3Client({
  endpoint: process.env.STORAGE_ENDPOINT,
  region: process.env.STORAGE_REGION,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.STORAGE_ACCESS_KEY,
    secretAccessKey: process.env.STORAGE_SECRET_KEY,
  },
});
let app;
let browser;
let database;
let origin;
const ids = {
  staff: randomUUID(),
  other: randomUUID(),
  admin: randomUUID(),
  project: randomUUID(),
  location: randomUUID(),
  employee: randomUUID(),
  thumbnail: randomUUID(),
};

try {
  await original.query('CREATE SCHEMA ' + schema);
  await original.query('SET search_path TO ' + schema + ',pg_catalog');
  const migrations = (await readdir(root + '/drizzle')).sort();
  for (const dir of migrations) {
    const sql = await readFile(
      root + '/drizzle/' + dir + '/migration.sql',
      'utf8'
    );
    for (const statement of sql.split('--> statement-breakpoint'))
      if (statement.trim()) await original.query(statement);
  }
  await original.query(
    `INSERT INTO "user" (id,updated_at,cognito_sub,roles,first_name,last_name) VALUES
    ($1,now(),'test-staff',ARRAY['field_operator']::role[],'Field','Tester'),
    ($2,now(),'test-other',ARRAY['field_operator']::role[],'Other','Tester'),
    ($3,now(),'test-admin',ARRAY['admin']::role[],'Admin','Tester')`,
    [ids.staff, ids.other, ids.admin]
  );
  await original.query(
    "INSERT INTO location(id,updated_at,name,address,latitude,longitude) VALUES($1,now(),'Honiara','Fixture site','-9.44','160.01')",
    [ids.location]
  );
  // Projects require a thumbnail photo record.
  await original.query(
    "INSERT INTO photo(file_key,updated_at,consent_given,alt_text) VALUES($1,now(),true,'Fixture thumbnail')",
    [ids.thumbnail]
  );
  await original.query(
    "INSERT INTO project(id,updated_at,name,pillar,description,location_id,thumbnail_file_key) VALUES($1,now(),'Field acceptance project','education','Synthetic acceptance fixture',$2,$3)",
    [ids.project, ids.location, ids.thumbnail]
  );
  await original.query(
    "INSERT INTO benefitted_employee(id,updated_at,first_name,last_name) VALUES($1,now(),'Roster','Employee')",
    [ids.employee]
  );
  await original.query(
    'INSERT INTO project_employee(employee_id,project_id) VALUES($1,$2)',
    [ids.employee, ids.project]
  );
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));

  const { appRouter } = await import(root + '/src/server/api/api.routes.ts');
  const { createContext } = await import(root + '/src/server/api/trpc.ts');
  const { createDevProxyAccessToken } = await import(
    root + '/src/server/services/system/auth/auth.ts'
  );
  const { customEndpoints } = await import(
    root + '/src/server/config/custom-endpoints.ts'
  );
  const { sessionHandler } = await import(
    root + '/src/server/endpoints/auth/session/session.ts'
  );
  database = (await import(root + '/src/db/index.ts')).default;
  app = Fastify();
  app.register(fastifyTRPCPlugin, {
    prefix: '/api',
    trpcOptions: { router: appRouter, createContext },
  });
  app.register(customEndpoints);
  app.get('/sys/auth-config', () => ({ mode: 'dev-proxy' }));
  app.get('/auth/session', sessionHandler);
  app.register(fastifyStatic, {
    root: root + '/dist/browser',
    index: false,
    wildcard: false,
    preCompressed: true,
  });
  const mainFile = (await readdir(root + '/dist/browser')).find(
    name => name.startsWith('main-') && name.endsWith('.js')
  );
  for (const path of ['/field', '/field/']) {
    app.get(path, async (_request, reply) => {
      if (mainFile)
        reply.header(
          'Link',
          `</${mainFile}>; rel=modulepreload; fetchpriority=high, </sys/auth-config>; rel=preload; as=fetch; crossorigin`
        );
      return reply
        .header('Cache-Control', 'no-cache')
        .sendFile('index.csr.html', { cacheControl: false });
    });
  }
  app.get('/*', async (_request, reply) =>
    reply
      .type('text/html')
      .send(await readFile(root + '/dist/browser/index.csr.html'))
  );
  await app.listen({ port: 4399, host: '127.0.0.1' });
  origin = 'http://127.0.0.1:4399';
  const shell = await fetch(origin + '/field', {
    headers: { 'Accept-Encoding': 'br' },
  });
  assert.equal(shell.headers.get('content-encoding'), 'br');
  assert.match(shell.headers.get('link'), /rel=modulepreload/);
  await shell.arrayBuffer();
  const token = await createDevProxyAccessToken('test-staff');
  const otherToken = await createDevProxyAccessToken('test-other');
  const adminToken = await createDevProxyAccessToken('test-admin');
  const client = auth =>
    createTRPCClient({
      links: [
        httpLink({
          url: origin + '/api',
          transformer: superjson,
          headers: () => (auth ? { Authorization: 'Bearer ' + auth } : {}),
        }),
      ],
    });
  const staff = client(token),
    other = client(otherToken),
    admin = client(adminToken),
    publicApi = client();

  await assert.rejects(publicApi.field.listProjects.query({}));
  assert.equal((await staff.field.listProjects.query({})).length, 1);
  assert.equal((await staff.field.listEmployees.query(ids.project)).length, 1);
  const emptyResults = await publicApi.public.fieldResults.query({});
  assert.equal(emptyResults.totals.projects, 0);

  if (process.env.FIELD_API_SMOKE === '1') {
    await assert.rejects(
      staff.field.submitReport.mutate({ id: randomUUID() }),
      error => error?.data?.code === 'BAD_REQUEST'
    );
    const reportId = randomUUID();
    const photoId = randomUUID();
    const image = Buffer.from([255, 216, 255]);
    const digest = createHash('sha256').update(image).digest('hex');
    const uploaded = await fetch(
      `${origin}/api/field-photos/${reportId}/${photoId}/${digest}`,
      {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'image/jpeg',
        },
        body: image,
      }
    );
    assert.equal(uploaded.status, 204);
    await staff.field.submitReport.mutate({
      id: reportId,
      recordedBy: ids.staff,
      projectId: ids.project,
      entryType: 'business_metrics',
      date: '2026-12-03',
      latitude: -9.44,
      longitude: 160.01,
      peopleServed: null,
      workedMinutes: 75,
      revenueCents: 1234,
      employees: [
        { id: ids.employee, firstName: 'Roster', lastName: 'Employee' },
      ],
      representativeName: 'API smoke representative',
      representativeEmail: '',
      consentDate: '2026-12-03',
      note: 'Offline reconnect API smoke test',
      photos: [
        {
          id: photoId,
          name: 'Smoke photo.jpg',
          altText: 'A smoke test photo',
          digest,
          size: image.length,
        },
      ],
      consents: [
        {
          id: randomUUID(),
          photoId,
          name: 'Smoke test subject',
          consentDate: '2026-12-03',
          isMinor: false,
          guardianName: '',
          withdrawalEmail: '',
        },
        {
          id: randomUUID(),
          photoId,
          name: 'Second smoke test subject',
          consentDate: '2026-12-03',
          isMinor: false,
          guardianName: '',
          withdrawalEmail: '',
        },
      ],
    });
    const receipt = await staff.field.reportReceipt.query(reportId);
    assert.equal(receipt?.id, reportId);
    const saved = await staff.field.getReport.query(reportId);
    assert.equal(saved.photos.length, 1);
    assert.equal(saved.report.workedMinutes, 75);
    assert.equal(saved.report.monthly_revenue, 1234);
    assert.equal(saved.employees.length, 1);
    assert.deepEqual(
      new Set(
        saved.consents
          .filter(consent => consent.scope === 'photo')
          .map(consent => consent.subjectName)
      ),
      new Set(['Smoke test subject', 'Second smoke test subject'])
    );
    assert.equal(
      (await staff.field.listReports.query({})).some(
        report => report.id === reportId
      ),
      true
    );
    console.log(
      'FIELD PHOTO UPLOAD, REPORT SUBMISSION, RECEIPT, AND READBACK API SMOKE PASSED.'
    );
    throw new FieldApiSmokeComplete();
  }

  browser = await chromium.launch();
  if (!process.env.FIELD_PERFORMANCE_ONLY) {
    const context = await browser.newContext({
      viewport: { width: 360, height: 800 },
      isMobile: true,
      hasTouch: true,
      geolocation: { latitude: -9.44, longitude: 160.01 },
      permissions: ['geolocation'],
    });
    await context.route('https://**', route => route.abort());
    await context.addInitScript(
      ({ token }) => {
        if (!localStorage.getItem('dev_proxy_access_token')) {
          localStorage.setItem('dev_proxy_access_token', token);
          localStorage.setItem(
            'dev_proxy_access_expires',
            String(Date.now() + 3_600_000)
          );
        }
      },
      { token }
    );
    const page = await context.newPage();
    page.on('pageerror', error => console.error('PAGE ERROR', error.message));
    await page.goto(origin + '/field', { waitUntil: 'domcontentloaded' });
    await expect(page.getByLabel('Project or business')).toBeVisible({
      timeout: 30000,
    });
    await expect(
      page.getByLabel('Reporting date', { exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByLabel('Date consent was given', { exact: true })
    ).toHaveCount(0);
    await expect(page.getByLabel('Latitude', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Longitude', { exact: true })).toHaveCount(0);
    await expect(page.locator('#public-cookie-consent')).toHaveCount(0);
    await expect(page.locator('#public-font-ibm')).toHaveCount(0);
    await expect(page.locator('html')).toHaveClass(/field-app/);
    await page.getByLabel('Project or business').selectOption(ids.project);
    await page.getByLabel('Report type').selectOption('business_metrics');
    await expect(
      page.getByText('Roster Employee', { exact: true })
    ).toBeVisible();
    const skipServiceWorker = process.env.FIELD_SKIP_SERVICE_WORKER === '1';
    if (!skipServiceWorker) {
      await page.waitForFunction(
        () => navigator.serviceWorker.controller?.state === 'activated'
      );
    }
    await context.setOffline(true);
    if (!skipServiceWorker)
      await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(
      page.getByText('You’re offline. You can save drafts on this device.')
    ).toBeVisible();
    for (let index = 0; index < 10; index++) {
      await page.getByLabel('Project or business').selectOption(ids.project);
      await page.getByLabel('Report type').selectOption('business_metrics');
      await page
        .getByRole('checkbox', { name: 'Roster Employee', exact: true })
        .check();
      await page.getByLabel('Hours worked', { exact: true }).fill('1.25');
      await page.getByLabel('Monthly revenue (USD)').fill('12.34');
      await page
        .getByRole('button', { name: 'Use current location', exact: true })
        .click();
      await expect(
        page.getByText('Location saved to this report.', { exact: true })
      ).toBeVisible();
      await page
        .getByLabel('Group representative’s name')
        .fill('Fixture representative');
      await page
        .getByLabel('Representative’s email (optional)')
        .fill('representative@example.test');
      await page
        .getByLabel('Notes', { exact: true })
        .fill('Offline report ' + (index + 1));
      await page
        .locator('input[type=file]')
        .setInputFiles(root + '/public/field-assets/icon-192.png');
      await expect(page.getByLabel('Photo description')).toBeVisible();
      const previewUrl = await page.locator('.photo img').getAttribute('src');
      await page
        .getByLabel('Photo description')
        .fill('A community project test photo');
      assert.ok(previewUrl);
      await expect(page.locator('.photo img')).toHaveAttribute(
        'src',
        previewUrl
      );
      await page.getByRole('button', { name: 'Record photo consent' }).click();
      await page
        .getByLabel('Person’s name', { exact: true })
        .fill('Fixture subject');
      await page.getByLabel('This person is a child').check();
      await page
        .getByLabel('Guardian’s name', { exact: true })
        .fill('Fixture guardian');
      await page
        .getByLabel('Guardian’s email (optional)')
        .fill('guardian@example.test');
      await page
        .getByRole('button', { name: 'Add another person', exact: true })
        .click();
      await page
        .getByLabel('Person’s name', { exact: true })
        .nth(1)
        .fill('Fixture second subject');
      await page
        .getByRole('button', { name: 'Submit for review', exact: true })
        .click();
      await expect(
        page.getByRole('heading', { name: 'Waiting to upload', exact: true })
      ).toBeVisible();
      await expect(page.getByLabel('Notes', { exact: true })).toHaveValue('');
    }
    const readLocal = () =>
      page.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const request = indexedDB.open('intex-field', 1);
            request.onsuccess = () => {
              const db = request.result;
              const transaction = db.transaction('drafts', 'readonly');
              const query = transaction.objectStore('drafts').getAll();
              transaction.oncomplete = () => {
                db.close();
                resolve(query.result);
              };
            };
            request.onerror = () => reject(request.error);
          })
      );
    let local = await readLocal();
    assert.equal(
      local.filter(item => item.submissionState === 'queued').length,
      10
    );
    assert.ok(
      local.every(
        item =>
          item.report?.latitude === -9.44 &&
          item.report?.longitude === 160.01 &&
          /^\d{4}-\d{2}-\d{2}$/.test(item.report.date) &&
          /^\d{4}-\d{2}-\d{2}$/.test(item.report.consentDate) &&
          item.report.consents.every(consent =>
            /^\d{4}-\d{2}-\d{2}$/.test(consent.consentDate)
          )
      )
    );
    if (!skipServiceWorker)
      await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: 'Waiting to upload' })
    ).toBeVisible();
    console.log(
      'TEN REPORTS WITH PHOTOS QUEUED AND REOPENED IN AIRPLANE MODE.'
    );

    // Lose one successful response, then fail one upload to force a durable retry.
    let lostResponse = false;
    let failedUpload = false;
    await context.route('**/api/field.submitReport**', async route => {
      if (!lostResponse) {
        lostResponse = true;
        await route.fetch();
        await route.abort('failed');
      } else await route.continue();
    });
    await context.route('**/api/field-photos/**', async route => {
      if (!failedUpload && route.request().method() === 'PUT') {
        failedUpload = true;
        await route.abort('failed');
      } else await route.continue();
    });
    await context.setOffline(false);
    await expect
      .poll(
        async () =>
          Number(
            (await original.query('SELECT count(*) AS n FROM field_entry'))
              .rows[0].n
          ),
        { timeout: 60000 }
      )
      .toBeGreaterThan(0);
    await expect(
      page.getByRole('button', { name: 'Retry upload', exact: true })
    ).toBeEnabled({ timeout: 30000 });
    await page
      .getByRole('button', { name: 'Retry upload', exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await readLocal()).filter(item => item.submissionState === 'queued')
            .length,
        { timeout: 60000 }
      )
      .toBe(0);
    const reports = await staff.field.listReports.query({});
    assert.equal(reports.length, 10);
    assert.equal(new Set(reports.map(report => report.id)).size, 10);
    assert.ok(reports.every(report => report.status === 'pending'));
    assert.equal(
      Number(
        (await original.query('SELECT count(*) AS n FROM field_entry_photo'))
          .rows[0].n
      ),
      10
    );
    assert.equal(
      Number(
        (await original.query('SELECT count(*) AS n FROM field_consent'))
          .rows[0].n
      ),
      30
    );
    console.log(
      'RECONNECTED: ALL TEN REPORTS REACHED POSTGRESQL ONCE WITH PHOTOS AND CONSENT DESPITE INTERRUPTED UPLOAD AND LOST RESPONSE.'
    );

    const first = reports[0];
    const details = await staff.field.getReport.query(first.id);
    assert.equal(details.report.workedMinutes, 75);
    assert.equal(details.report.monthly_revenue, 1234);
    assert.equal(
      details.consents.filter(consent => consent.scope === 'photo').length,
      2
    );
    assert.deepEqual(
      new Set(
        details.consents
          .filter(consent => consent.scope === 'photo')
          .map(consent => consent.subjectName)
      ),
      new Set(['Fixture subject', 'Fixture second subject'])
    );
    await assert.rejects(other.field.getReport.query(first.id));
    assert.equal((await other.field.listReports.query({})).length, 0);
    assert.equal(
      (await admin.field.getReport.query(first.id)).photos.length,
      1
    );
    const fileKey = details.photos[0].fileKey;
    assert.equal((await fetch(origin + '/work-photos/' + fileKey)).status, 404);
    assert.equal((await fetch(origin + '/api/files/' + fileKey)).status, 404);
    assert.equal(
      (
        await fetch(origin + '/api/field-photos/' + first.id + '/' + fileKey, {
          headers: { Authorization: 'Bearer ' + otherToken },
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(origin + '/api/field-photos/' + first.id + '/' + fileKey, {
          headers: { Authorization: 'Bearer ' + adminToken },
        })
      ).status,
      200
    );
    assert.equal(
      (await publicApi.public.fieldResults.query({})).totals.projects,
      0
    );
    console.log(
      'PENDING REPORTS STAY PRIVATE; ONLY THEIR AUTHOR AND ADMIN CAN LOAD THE DETAILS AND PHOTOS.'
    );

    await page.locator('.report-history summary').click();
    await page
      .getByRole('button', { name: 'View report', exact: true })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toContainText('USD 12.34');
    await page.getByRole('button', { name: 'View photo', exact: true }).click();
    await expect(
      page.getByRole('dialog').getByAltText('A community project test photo')
    ).toBeVisible();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.locator('.report-history summary').click();
    await original.query(
      "UPDATE field_entry SET review_status='approved', reviewer_id=$1 WHERE id=$2",
      [ids.admin, first.id]
    );
    assert.equal((await fetch(origin + '/work-photos/' + fileKey)).status, 200);
    const approved = await publicApi.public.fieldResults.query({});
    assert.equal(approved.totals.projects, 1);
    assert.equal(approved.totals.employees, 1);
    assert.ok(approved.totals.asOf);
    const mapBeforeOlderUpload = await publicApi.ourWork.impactMap.query({});
    assert.equal(mapBeforeOlderUpload.length, 1);
    const olderReport = reports[3];
    await original.query(
      "UPDATE field_entry SET review_status='approved', date_of_entry='2020-01-01', created_at=now() + interval '1 day' WHERE id=$1",
      [olderReport.id]
    );
    await original.query(
      'UPDATE location SET latitude=$1,longitude=$2 WHERE id=(SELECT location_id FROM field_entry WHERE id=$3)',
      ['-8.75', '159.5', olderReport.id]
    );
    const mapAfterOlderUpload = await publicApi.ourWork.impactMap.query({});
    assert.equal(mapAfterOlderUpload.length, 1);
    assert.equal(mapAfterOlderUpload[0].latitude, -9.44);
    assert.equal(mapAfterOlderUpload[0].longitude, 160.01);
    await original.query(
      "UPDATE field_entry SET review_status='pending' WHERE id=$1",
      [olderReport.id]
    );
    console.log(
      'THE PUBLIC MAP USES ONE PIN PER PROJECT AND THE LATEST APPROVED REPORTING DATE, EVEN WHEN AN OLDER VISIT UPLOADS LATER.'
    );
    const pillar = await publicApi.ourWork.pillar.query('education');
    assert.equal(pillar.results.hours, 1.25);
    console.log(
      'ADMIN APPROVAL EXPOSES THE PHOTO AND APPROVED PUBLIC TOTALS WITH THE REPORTING DATE.'
    );

    await publicApi.public.requestConsentWithdrawal.mutate({
      email: 'guardian@example.test',
    });
    assert.equal(mail.length, 1);
    await publicApi.public.requestConsentWithdrawal.mutate({
      email: 'guardian@example.test',
    });
    assert.equal(mail.length, 1);
    const decodedMail = mail[0]
      .replace(/=\r\n/g, '')
      .replace(/=([A-Fa-f0-9]{2})/g, (_match, code) =>
        String.fromCharCode(parseInt(code, 16))
      );
    const tokens = [...decodedMail.matchAll(/#([a-f0-9]{64})/g)].map(
      match => match[1]
    );
    assert.equal(tokens.length, 10);
    // Identify the token for this report using the stored hash, without logging private links.
    let selectedToken;
    for (const token of tokens) {
      const hash = createHash('sha256').update(token).digest('hex');
      const record = await original.query(
        'SELECT consent_id FROM field_consent_withdrawal WHERE token_hash=$1',
        [hash]
      );
      if (
        record.rows.some(row =>
          details.consents.some(consent => consent.id === row.consent_id)
        )
      )
        selectedToken = token;
    }
    assert.ok(selectedToken);
    const withdrawalPage = await context.newPage();
    await withdrawalPage.goto(origin + '/consent-withdrawal#' + selectedToken);
    await withdrawalPage
      .getByRole('button', { name: 'Withdraw my consent', exact: true })
      .click();
    await expect(withdrawalPage.getByRole('status')).toContainText(
      'Your consent has been withdrawn'
    );
    assert.equal(new URL(withdrawalPage.url()).hash, '');
    await expect(withdrawalPage.locator('#public-cookie-consent')).toHaveCount(
      1
    );
    await expect(withdrawalPage.locator('#public-font-ibm')).toHaveCount(1);
    await withdrawalPage.setViewportSize({ width: 1440, height: 1000 });
    const fieldNavigation = withdrawalPage.waitForRequest(
      request =>
        request.isNavigationRequest() && request.url() === origin + '/field'
    );
    await withdrawalPage
      .getByRole('link', { name: 'Field reports', exact: true })
      .click();
    await fieldNavigation;
    await expect(
      withdrawalPage.getByRole('heading', {
        name: 'Field reports',
        exact: true,
      })
    ).toBeVisible();
    await expect(withdrawalPage.locator('#public-cookie-consent')).toHaveCount(
      0
    );
    await expect(withdrawalPage.locator('#public-font-ibm')).toHaveCount(0);
    await withdrawalPage.close();
    await publicApi.public.confirmConsentWithdrawal.mutate({
      token: selectedToken,
    });
    await publicApi.public.confirmConsentWithdrawal.mutate({
      token: selectedToken,
    });
    assert.equal((await fetch(origin + '/work-photos/' + fileKey)).status, 404);
    assert.equal((await fetch(origin + '/api/files/' + fileKey)).status, 404);
    console.log(
      'EMAIL-CONFIRMED WITHDRAWAL IS IDEMPOTENT AND REMOVES THE PUBLIC PHOTO. EMAILS WERE CAPTURED LOCALLY.'
    );

    // A second browser can correct a returned report after local drafts are absent.
    const returned = reports[1];
    await original.query(
      "UPDATE field_entry SET review_status='rejected',reviewer_id=$1 WHERE id=$2",
      [ids.admin, returned.id]
    );
    const fresh = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    await fresh.route('https://**', route => route.abort());
    await fresh.addInitScript(
      ({ token }) => {
        localStorage.setItem('dev_proxy_access_token', token);
        localStorage.setItem(
          'dev_proxy_access_expires',
          String(Date.now() + 3600000)
        );
      },
      { token }
    );
    const correctionPage = await fresh.newPage();
    await correctionPage.goto(origin + '/field');
    await correctionPage.locator('.report-history summary').click();
    await correctionPage
      .getByRole('button', { name: 'Correct and resubmit', exact: true })
      .click();
    await expect(
      correctionPage.getByLabel('Notes', { exact: true })
    ).toHaveValue(returned.note);
    await correctionPage
      .getByLabel('Notes', { exact: true })
      .fill('Corrected on a second phone');
    await correctionPage
      .getByRole('button', { name: 'Submit for review', exact: true })
      .click();
    await expect
      .poll(
        async () =>
          Number(
            (
              await original.query(
                'SELECT count(*) AS n FROM field_entry WHERE replaces_entry_id=$1',
                [returned.id]
              )
            ).rows[0].n
          ),
        { timeout: 30000 }
      )
      .toBe(1);
    await fresh.close();
    console.log(
      'RETURNED REPORTS LOAD ON A SECOND DEVICE WITH PHOTOS AND CAN BE CORRECTED AND RESUBMITTED.'
    );
    const returnedCorrection = (
      await original.query(
        'SELECT id FROM field_entry WHERE replaces_entry_id=$1 ORDER BY created_at',
        [returned.id]
      )
    ).rows[0];
    await original.query(
      "UPDATE field_entry SET review_status='approved' WHERE id=$1",
      [returned.id]
    );
    await original.query(
      "UPDATE field_entry SET review_status='rejected' WHERE id=$1",
      [returnedCorrection.id]
    );
    const correctedAgain = {
      id: randomUUID(),
      recordedBy: ids.staff,
      replacesEntryId: returnedCorrection.id,
      projectId: ids.project,
      entryType: 'business_metrics',
      date: '2026-12-02',
      latitude: -9.44,
      longitude: 160.01,
      peopleServed: null,
      workedMinutes: 75,
      revenueCents: 1234,
      employees: [
        { id: ids.employee, firstName: 'Roster', lastName: 'Employee' },
      ],
      representativeName: 'Fixture representative',
      representativeEmail: '',
      consentDate: '2026-12-02',
      note: 'A correction returned twice',
      photos: [],
      consents: [],
    };
    await staff.field.submitReport.mutate(correctedAgain);
    const storedCorrection = (
      await original.query(
        'SELECT replaces_entry_id FROM field_entry WHERE id=$1',
        [correctedAgain.id]
      )
    ).rows[0];
    assert.equal(storedCorrection.replaces_entry_id, returned.id);
    await assert.rejects(
      staff.field.submitReport.mutate({ ...correctedAgain, id: randomUUID() })
    );
    await original.query(
      "UPDATE field_entry SET review_status='approved' WHERE id=$1",
      [correctedAgain.id]
    );
    await assert.rejects(
      staff.field.submitReport.mutate({ ...correctedAgain, id: randomUUID() })
    );
    const returnedPhoto = (await staff.field.getReport.query(returned.id))
      .photos[0].fileKey;
    assert.equal(
      (await fetch(origin + '/work-photos/' + returnedPhoto)).status,
      404
    );
    assert.equal(
      (await staff.field.listReports.query({})).find(
        report => report.id === returnedCorrection.id
      ).canCorrect,
      false
    );
    console.log(
      'REPEATED RETURNS KEEP THE ORIGINAL PUBLICATION LINK AND PREVENT COMPETING OR STALE RESUBMISSIONS.'
    );

    // Record a numeric people-served count offline and online.
    await context.unroute('**/api/field.submitReport**');
    await context.unroute('**/api/field-photos/**');
    await context.setOffline(true);
    await expect(
      page.getByText('You’re offline. You can save drafts on this device.')
    ).toBeVisible();
    await page.getByLabel('Project or business').selectOption(ids.project);
    await page.getByLabel('Report type').selectOption('people_served');
    await page.getByLabel('Number of people served').fill('3');
    const finishSimpleReport = async note => {
      await page
        .getByRole('button', { name: 'Use current location', exact: true })
        .click();
      await expect(
        page.getByText('Location saved to this report.', { exact: true })
      ).toBeVisible();
      await page
        .getByLabel('Group representative’s name')
        .fill('Participant group representative');
      await page.getByLabel('Notes', { exact: true }).fill(note);
      await page
        .getByRole('button', { name: 'Submit for review', exact: true })
        .click();
      await expect(page.getByLabel('Notes', { exact: true })).toHaveValue('');
    };
    await finishSimpleReport('First people-served report');
    await context.setOffline(false);
    await expect
      .poll(
        async () =>
          Number(
            (
              await original.query(
                "SELECT count(*) AS n FROM field_entry WHERE note='First people-served report' AND people_served=3"
              )
            ).rows[0].n
          ),
        { timeout: 30000 }
      )
      .toBe(1);
    await page.getByLabel('Project or business').selectOption(ids.project);
    await page.getByLabel('Report type').selectOption('people_served');
    await page.getByLabel('Number of people served').fill('2');
    await finishSimpleReport('Second people-served report');
    await expect
      .poll(
        async () =>
          Number(
            (
              await original.query(
                "SELECT count(*) AS n FROM field_entry WHERE note='Second people-served report' AND people_served=2"
              )
            ).rows[0].n
          ),
        { timeout: 30000 }
      )
      .toBe(1);
    await original.query(
      "UPDATE field_entry SET review_status='approved', reviewer_id=$1 WHERE note IN ('First people-served report','Second people-served report')",
      [ids.admin]
    );
    assert.equal(
      (await publicApi.public.fieldResults.query({})).totals.people,
      5
    );
    assert.equal(
      (await publicApi.ourWork.pillar.query('education')).results.peopleServed,
      5
    );
    console.log(
      'OFFLINE AND ONLINE PEOPLE-SERVED COUNTS ARE INCLUDED IN APPROVED TOTALS.'
    );

    await context.setOffline(true);
    await page.getByLabel('Project or business').selectOption(ids.project);
    await page.getByLabel('Report type').selectOption('business_metrics');
    await page.getByText('Add an employee for review', { exact: true }).click();
    await page.getByLabel('First name', { exact: true }).fill('Proposed');
    await page.getByLabel('Last name', { exact: true }).fill('Employee');
    await page
      .getByRole('button', { name: 'Add to this report', exact: true })
      .click();
    await expect(
      page.getByRole('checkbox', { name: 'Proposed Employee', exact: true })
    ).toBeChecked();
    await page.getByLabel('Hours worked', { exact: true }).fill('0.25');
    await page.getByLabel('Monthly revenue (USD)').fill('0.01');
    await finishSimpleReport('Proposed employee report');
    await context.setOffline(false);
    await expect
      .poll(
        async () =>
          Number(
            (
              await original.query(
                "SELECT count(*) AS n FROM field_entry WHERE note='Proposed employee report'"
              )
            ).rows[0].n
          ),
        { timeout: 30000 }
      )
      .toBe(1);
    assert.equal(
      (await staff.field.listEmployees.query(ids.project)).length,
      1
    );
    assert.equal(
      (await publicApi.public.fieldResults.query({})).totals.employees,
      1
    );
    const proposed = (
      await original.query(
        "SELECT * FROM field_entry WHERE note='Proposed employee report'"
      )
    ).rows[0];
    const proposedDetails = await admin.field.getReport.query(proposed.id);
    assert.equal(proposedDetails.employees[0].firstName, 'Proposed');
    assert.equal(proposedDetails.report.workedMinutes, 15);
    assert.equal(proposedDetails.report.monthly_revenue, 1);
    console.log(
      'OFFLINE EMPLOYEE PROPOSALS REACH ADMIN REVIEW AND STAY OUT OF THE APPROVED PROJECT ROSTER.'
    );

    // A permanent validation failure returns to drafts while another queue item succeeds.
    await context.setOffline(true);
    await page.getByLabel('Project or business').selectOption(ids.project);
    await page.getByLabel('Report type').selectOption('visit');
    await finishSimpleReport('Valid report behind invalid item');
    await page.getByLabel('Project or business').selectOption(ids.project);
    await page.getByLabel('Report type').selectOption('people_served');
    await finishSimpleReport('Invalid people-served report');
    await context.setOffline(false);
    await expect
      .poll(
        async () =>
          Number(
            (
              await original.query(
                "SELECT count(*) AS n FROM field_entry WHERE note='Valid report behind invalid item'"
              )
            ).rows[0].n
          ),
        { timeout: 30000 }
      )
      .toBe(1);
    await expect
      .poll(
        async () =>
          (await readLocal()).some(
            item =>
              item.values.note === 'Invalid people-served report' &&
              item.submissionState === 'draft'
          ),
        { timeout: 30000 }
      )
      .toBe(true);
    assert.ok(
      (await readLocal())
        .filter(item => item.submissionState === 'submitted')
        .every(item => item.photos.length === 0)
    );
    console.log(
      'INVALID REPORTS RETURN TO EDITABLE DRAFTS WITHOUT BLOCKING OTHER REPORTS; CONFIRMED UPLOADS RELEASE LOCAL PHOTO STORAGE.'
    );

    // Previously published entries and their images remain public until a correction is approved.
    const publicSource = reports[2];
    await original.query(
      "UPDATE field_entry SET review_status='approved' WHERE id=$1",
      [publicSource.id]
    );
    const sourceDetails = await staff.field.getReport.query(publicSource.id);
    const sourcePhoto = sourceDetails.photos[0].fileKey;
    const correction = (
      await original.query(
        'SELECT id FROM field_entry WHERE replaces_entry_id=$1 ORDER BY created_at',
        [returned.id]
      )
    ).rows[0];
    await original.query(
      'UPDATE field_entry SET replaces_entry_id=$1 WHERE id=$2',
      [publicSource.id, correction.id]
    );
    assert.equal(
      (await fetch(origin + '/work-photos/' + sourcePhoto)).status,
      200
    );
    await original.query(
      "UPDATE field_entry SET review_status='approved' WHERE id=$1",
      [correction.id]
    );
    assert.equal(
      (await fetch(origin + '/work-photos/' + sourcePhoto)).status,
      404
    );
    console.log(
      'PENDING CORRECTIONS PRESERVE THE PUBLISHED ENTRY; APPROVAL REPLACES ITS PUBLIC CONTENT.'
    );

    // Check both a compact phone and desktop for overflow and automated accessibility issues.
    for (const width of [320, 360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth
        ),
        false,
        'Horizontal overflow at ' + width
      );
    }
    await page.setViewportSize({ width: 360, height: 800 });
    if (process.env.FIELD_AXE_SCRIPT) {
      const axe = await readFile(process.env.FIELD_AXE_SCRIPT, 'utf8');
      await page.addScriptTag({ content: axe });
      const accessibility = await page.evaluate(() =>
        axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        })
      );
      assert.deepEqual(
        accessibility.violations.map(item => ({
          id: item.id,
          nodes: item.nodes.map(node => node.target),
        })),
        []
      );
      console.log('AUTOMATED WCAG ACCESSIBILITY CHECKS PASSED.');
    }
    await page.screenshot({
      path: join(artifacts, 'mobile.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({
      path: join(artifacts, 'desktop.png'),
      fullPage: true,
    });
    console.log('RESPONSIVE OVERFLOW CHECKS PASSED. Screenshots:', artifacts);
    await context.close();
  }
  const cold = await browser.newContext({
    viewport: { width: 360, height: 800 },
    serviceWorkers: 'block',
  });
  await cold.route('https://**', route => route.abort());
  await cold.addInitScript(
    ({ token }) => {
      localStorage.setItem('dev_proxy_access_token', token);
      localStorage.setItem(
        'dev_proxy_access_expires',
        String(Date.now() + 3600000)
      );
    },
    { token }
  );
  await cold.addInitScript(() => {
    let formReady = false;
    let projectReady = false;
    const observer = new MutationObserver(() => {
      const fields = [...document.querySelectorAll('mat-form-field')];
      const reportType = fields
        .find(
          field =>
            field.querySelector('mat-label')?.textContent?.trim() ===
            'Report type'
        )
        ?.querySelector('select');
      const project = fields
        .find(
          field =>
            field.querySelector('mat-label')?.textContent?.trim() ===
            'Project or business'
        )
        ?.querySelector('select');
      if (!formReady && reportType?.getBoundingClientRect().height) {
        formReady = true;
        requestAnimationFrame(() => performance.mark('field-form-readable'));
      }
      if (!projectReady && project?.options.length > 1) {
        projectReady = true;
        requestAnimationFrame(() => performance.mark('field-project-ready'));
      }
      if (formReady && projectReady) observer.disconnect();
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  const coldPage = await cold.newPage();
  const cdp = await cold.newCDPSession(coldPage);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 400,
    downloadThroughput: 50 * 1024,
    uploadThroughput: 50 * 1024,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await coldPage.goto(origin + '/field', {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  await expect(coldPage.getByLabel('Report type', { exact: true })).toBeVisible(
    {
      timeout: 60000,
    }
  );
  await expect(
    coldPage.getByLabel('Project or business').locator('option')
  ).toHaveCount(2, { timeout: 60000 });
  await coldPage.waitForFunction(
    () => performance.getEntriesByName('field-project-ready').length > 0
  );
  const readableMs = await coldPage.evaluate(() =>
    Math.round(performance.getEntriesByName('field-form-readable')[0].startTime)
  );
  const usableMs = await coldPage.evaluate(() =>
    Math.round(performance.getEntriesByName('field-project-ready')[0].startTime)
  );
  const transferBytes = await coldPage.evaluate(() =>
    [
      ...performance.getEntriesByType('resource'),
      ...performance.getEntriesByType('navigation'),
    ].reduce((sum, item) => sum + item.transferSize, 0)
  );
  const resources = await coldPage.evaluate(() =>
    performance.getEntriesByType('resource').map(item => ({
      origin: new URL(item.name).origin,
      file: new URL(item.name).pathname.split('/').at(-1),
      startedMs: Math.round(item.startTime),
      durationMs: Math.round(item.duration),
      encodedBytes: item.encodedBodySize,
      transferBytes: item.transferSize,
    }))
  );
  assert.ok(
    resources.every(resource => resource.origin === origin),
    'The field app must not request external fonts or scripts'
  );
  console.log('COLD LOAD RESOURCE TIMING:', JSON.stringify(resources));
  console.log(
    'COLD LOAD AT 400 MS LATENCY, 400 KBPS AND 6X CPU SLOWDOWN:',
    JSON.stringify({ readableMs, usableMs, transferBytes })
  );
  assert.ok(
    transferBytes < 1_000_000,
    'Cold field load must remain below 1 MB'
  );
  await cold.close();
  if (readableMs > 5000)
    console.log(
      'OPEN PERFORMANCE ITEM: the five-second cold-load target is not met.'
    );
  console.log(
    process.env.FIELD_PERFORMANCE_ONLY
      ? 'FIELD COLD-LOAD CHECK COMPLETED.'
      : 'FIELD FUNCTIONAL ACCEPTANCE TEST PASSED.'
  );
} catch (error) {
  if (!(error instanceof FieldApiSmokeComplete)) throw error;
} finally {
  await browser?.close();
  await app?.close();
  if (database?.$client?.end) await database.$client.end();
  smtp.close();
  const objects = await s3
    .send(new ListObjectsV2Command({ Bucket: bucket }))
    .catch(() => undefined);
  if (objects?.Contents?.length)
    await s3.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: objects.Contents.map(item => ({ Key: item.Key })) },
      })
    );
  await s3.send(new DeleteBucketCommand({ Bucket: bucket })).catch(() => {});
  await original.query('SET search_path TO public');
  await original.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
  await original.end();
  s3.destroy();
}
