import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { storageService } from '../src/services/cloud/storageService.js';
import { User } from '../src/models/User.js';
import { EmergencyRequest } from '../src/models/EmergencyRequest.js';
import { ResourceCenter } from '../src/models/ResourceCenter.js';
import { VolunteerProfile } from '../src/models/VolunteerProfile.js';
import { Assignment } from '../src/models/Assignment.js';

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function signToken(id, role) {
  return jwt.sign({ sub: id, role }, env.jwtSecret, { expiresIn: '1h' });
}

function mockSelectChain(resultDoc) {
  return {
    select() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(resultDoc).then(resolve, reject);
    },
  };
}

async function startTestServer(t) {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const { port } = server.address();
  return `http://127.0.0.1:${port}`;
}

test('private attachments cannot be accessed via /uploads or unauthenticated API calls', async (t) => {
  const uploaded = await storageService.uploadFile({
    buffer: VALID_PNG_BYTES,
    originalName: 'frostbite-window.png',
    mimeType: 'image/png',
    folder: 'requests',
  });
  t.after(async () => {
    await storageService.deleteFile(uploaded.key);
  });

  assert.equal(uploaded.url, null);
  assert.ok(uploaded.key.startsWith('requests/'));

  const baseUrl = await startTestServer(t);
  const requestId = '65f100000000000000000001';

  // Legacy /uploads static path must be disabled (404)
  const staticRes = await fetch(`${baseUrl}/uploads/${uploaded.key}`);
  assert.equal(staticRes.status, 404);

  // Authenticated endpoint requires valid Bearer JWT (401 without token)
  const metaNoAuth = await fetch(`${baseUrl}/api/requests/${requestId}/attachment`);
  assert.equal(metaNoAuth.status, 401);

  const downloadNoAuth = await fetch(`${baseUrl}/api/requests/${requestId}/attachment?download=1`);
  assert.equal(downloadNoAuth.status, 401);
});

test('private attachments enforce citizen, provider, volunteer, and admin authorization over HTTP', async (t) => {
  const uploaded = await storageService.uploadFile({
    buffer: VALID_PNG_BYTES,
    originalName: 'meter-freezing.png',
    mimeType: 'image/png',
    folder: 'requests',
  });
  t.after(async () => {
    await storageService.deleteFile(uploaded.key);
  });

  const users = new Map([
    ['citizen-owner', { _id: 'citizen-owner', role: 'citizen', isActive: true }],
    ['citizen-other', { _id: 'citizen-other', role: 'citizen', isActive: true }],
    ['provider-allowed', { _id: 'provider-allowed', role: 'provider', isActive: true }],
    ['provider-other', { _id: 'provider-other', role: 'provider', isActive: true }],
    ['vol-assigned', { _id: 'vol-assigned', role: 'volunteer', isActive: true }],
    ['vol-other', { _id: 'vol-other', role: 'volunteer', isActive: true }],
    ['admin-eoc', { _id: 'admin-eoc', role: 'admin', isActive: true }],
  ]);

  const requestId = '65f100000000000000000002';
  const requestDoc = {
    _id: requestId,
    citizenId: 'citizen-owner',
    attachmentKey: uploaded.key,
    attachmentMetadata: { provider: 'local', mimeType: 'image/png' },
    assignedCenterId: 'center-assigned',
    recommendedCenterId: 'center-assigned',
    assignedVolunteerId: 'vol-profile-assigned',
    status: 'assigned',
  };

  t.mock.method(User, 'findById', async (id) => users.get(String(id)) || null);
  t.mock.method(EmergencyRequest, 'findById', () => mockSelectChain(requestDoc));
  t.mock.method(Assignment, 'findOne', () => ({ select: async () => null }));
  t.mock.method(ResourceCenter, 'find', (filter) => ({
    select: async () =>
      filter?.ownerId === 'provider-allowed'
        ? [{ _id: 'center-assigned' }]
        : [{ _id: 'center-unrelated' }],
  }));
  t.mock.method(VolunteerProfile, 'findOne', (filter) => ({
    select: async () =>
      filter?.userId === 'vol-assigned'
        ? { _id: 'vol-profile-assigned' }
        : { _id: 'vol-profile-other' },
  }));

  const baseUrl = await startTestServer(t);

  // Unauthorized roles must receive HTTP 403 on both metadata and binary download
  for (const deniedUserId of ['citizen-other', 'provider-other', 'vol-other']) {
    const token = signToken(deniedUserId, users.get(deniedUserId).role);
    const metaRes = await fetch(`${baseUrl}/api/requests/${requestId}/attachment`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(metaRes.status, 403, `${deniedUserId} meta check`);

    const dlRes = await fetch(`${baseUrl}/api/requests/${requestId}/attachment?download=1`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dlRes.status, 403, `${deniedUserId} download check`);
  }

  // Authorized roles receive metadata URL and exact binary image bytes with private headers
  for (const allowedUserId of ['citizen-owner', 'provider-allowed', 'vol-assigned', 'admin-eoc']) {
    const token = signToken(allowedUserId, users.get(allowedUserId).role);
    const metaRes = await fetch(`${baseUrl}/api/requests/${requestId}/attachment`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(metaRes.status, 200, `${allowedUserId} meta check`);
    const metaJson = await metaRes.json();
    assert.equal(metaJson.url, `/api/requests/${requestId}/attachment?download=1`);

    const dlRes = await fetch(`${baseUrl}${metaJson.url}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dlRes.status, 200, `${allowedUserId} download check`);
    assert.equal(dlRes.headers.get('content-type'), 'image/png');
    assert.equal(dlRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(dlRes.headers.get('x-content-type-options'), 'nosniff');
    const bodyBytes = Buffer.from(await dlRes.arrayBuffer());
    assert.deepEqual(bodyBytes, VALID_PNG_BYTES);
  }
});

test('missing files, missing attachment keys, path traversal, invalid IDs, and unsupported uploads return proper 4xx responses', async (t) => {
  const adminUser = { _id: 'admin-eoc', role: 'admin', isActive: true };
  const citizenUser = { _id: 'citizen-1', role: 'citizen', isActive: true };
  t.mock.method(User, 'findById', async (id) =>
    id === 'admin-eoc' ? adminUser : citizenUser
  );

  const baseUrl = await startTestServer(t);
  const adminToken = signToken('admin-eoc', 'admin');
  const citizenToken = signToken('citizen-1', 'citizen');

  // 1. Invalid ObjectId / CastError -> HTTP 400
  t.mock.method(EmergencyRequest, 'findById', () => ({
    async select() {
      const err = new Error('Cast to ObjectId failed');
      err.name = 'CastError';
      err.path = '_id';
      throw err;
    },
  }));
  const badIdRes = await fetch(`${baseUrl}/api/requests/not-a-valid-id/attachment`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(badIdRes.status, 400);

  // 2. Request has no attachmentKey -> HTTP 404
  t.mock.method(EmergencyRequest, 'findById', () =>
    mockSelectChain({ _id: '65f100000000000000000010', citizenId: 'citizen-1', attachmentKey: null })
  );
  const noAttachmentRes = await fetch(
    `${baseUrl}/api/requests/65f100000000000000000010/attachment`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(noAttachmentRes.status, 404);

  // 3. Attachment file missing on disk -> HTTP 404
  t.mock.method(EmergencyRequest, 'findById', () =>
    mockSelectChain({
      _id: '65f100000000000000000011',
      citizenId: 'citizen-1',
      attachmentKey: 'requests/does-not-exist.png',
      attachmentMetadata: { provider: 'local', mimeType: 'image/png' },
    })
  );
  const missingFileRes = await fetch(
    `${baseUrl}/api/requests/65f100000000000000000011/attachment?download=1`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(missingFileRes.status, 404);

  // 4. Path traversal attachmentKey -> HTTP 400
  t.mock.method(EmergencyRequest, 'findById', () =>
    mockSelectChain({
      _id: '65f100000000000000000012',
      citizenId: 'citizen-1',
      attachmentKey: '../../package.json',
    })
  );
  const traversalRes = await fetch(
    `${baseUrl}/api/requests/65f100000000000000000012/attachment?download=1`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(traversalRes.status, 400);

  // 5. Unsupported MIME file upload -> HTTP 400
  const txtForm = new FormData();
  txtForm.append('category', 'emergency_shelter');
  txtForm.append('peopleCount', '1');
  txtForm.append('urgency', 'high');
  txtForm.append('address', '1100 S 6th St, Minneapolis, MN');
  txtForm.append('city', 'Minneapolis');
  txtForm.append('region', 'Metro Core');
  txtForm.append('lat', '44.974');
  txtForm.append('lng', '-93.254');
  txtForm.append('description', 'Need warming shelter assistance tonight.');
  txtForm.append('contactName', 'Citizen One');
  txtForm.append('contactPhone', '612-555-0100');
  txtForm.append('attachment', new Blob(['plain text'], { type: 'text/plain' }), 'notes.txt');

  const badMimeRes = await fetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${citizenToken}` },
    body: txtForm,
  });
  assert.equal(badMimeRes.status, 400);
  const badMimeJson = await badMimeRes.json();
  assert.match(badMimeJson.message, /JPEG, PNG, and WebP/i);

  // 6. Spoofed PNG upload with invalid file signature -> HTTP 400
  const spoofForm = new FormData();
  spoofForm.append('category', 'emergency_shelter');
  spoofForm.append('peopleCount', '1');
  spoofForm.append('urgency', 'high');
  spoofForm.append('address', '1100 S 6th St, Minneapolis, MN');
  spoofForm.append('city', 'Minneapolis');
  spoofForm.append('region', 'Metro Core');
  spoofForm.append('lat', '44.974');
  spoofForm.append('lng', '-93.254');
  spoofForm.append('description', 'Need warming shelter assistance tonight.');
  spoofForm.append('contactName', 'Citizen One');
  spoofForm.append('contactPhone', '612-555-0100');
  spoofForm.append(
    'attachment',
    new Blob(['not actually png bytes'], { type: 'image/png' }),
    'fake.png'
  );

  const spoofRes = await fetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${citizenToken}` },
    body: spoofForm,
  });
  assert.equal(spoofRes.status, 400);
});

test('S3 attachment URL retrieval preserves presigned URL and download redirect behavior', async (t) => {
  const adminUser = { _id: 'admin-eoc', role: 'admin', isActive: true };
  t.mock.method(User, 'findById', async () => adminUser);
  t.mock.method(EmergencyRequest, 'findById', () =>
    mockSelectChain({
      _id: '65f100000000000000000020',
      citizenId: 'citizen-1',
      attachmentKey: 'requests/s3-object-key.png',
      attachmentMetadata: { provider: 's3', mimeType: 'image/png' },
    })
  );

  const origProviderName = storageService.providerName;
  storageService.providerName = 's3';
  t.after(() => {
    storageService.providerName = origProviderName;
  });

  t.mock.method(
    storageService,
    'getReadUrl',
    async () => 'https://example-bucket.s3.amazonaws.com/requests/s3-object-key.png?X-Amz-Signature=demo'
  );

  const baseUrl = await startTestServer(t);
  const adminToken = signToken('admin-eoc', 'admin');

  const metaRes = await fetch(
    `${baseUrl}/api/requests/65f100000000000000000020/attachment`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(metaRes.status, 200);
  const metaJson = await metaRes.json();
  assert.equal(metaJson.provider, 's3');
  assert.match(metaJson.url, /^https:\/\/example-bucket\.s3\.amazonaws\.com/);

  const redirectRes = await fetch(
    `${baseUrl}/api/requests/65f100000000000000000020/attachment?download=1`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
      redirect: 'manual',
    }
  );
  assert.equal(redirectRes.status, 302);
  assert.match(
    redirectRes.headers.get('location') || '',
    /^https:\/\/example-bucket\.s3\.amazonaws\.com/
  );
});
