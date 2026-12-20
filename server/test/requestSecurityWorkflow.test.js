import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateRequestMatch,
  getEmergencyRequestById,
  getRequestAttachmentUrl,
  listEmergencyRequests,
  updateRequestStatus,
} from '../src/controllers/requestController.js';
import { storageService } from '../src/services/cloud/storageService.js';
import { authorize } from '../src/middleware/auth.js';
import { ROLES } from '../src/config/constants.js';
import {
  processCenterAllocationDecision,
  processVolunteerAssignmentDecision,
} from '../src/services/coordinationService.js';
import { EmergencyRequest } from '../src/models/EmergencyRequest.js';
import { Assignment } from '../src/models/Assignment.js';
import { VolunteerProfile } from '../src/models/VolunteerProfile.js';
import { ResourceCenter } from '../src/models/ResourceCenter.js';
import { ResourceInventory } from '../src/models/ResourceInventory.js';
import { User } from '../src/models/User.js';
import { Notification } from '../src/models/Notification.js';
import { ActivityLog } from '../src/models/ActivityLog.js';

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function createMockApp() {
  return {
    get() {
      return null;
    },
  };
}

test('PATCH status middleware and controller reject volunteer and provider roles with HTTP 403', async (t) => {
  const statusGuard = authorize(ROLES.ADMIN, ROLES.CITIZEN);

  for (const role of ['volunteer', 'provider']) {
    await t.test(`blocks ${role} via authorize middleware and updateRequestStatus controller`, async (st) => {
      let dbReadCalled = false;
      st.mock.method(EmergencyRequest, 'findById', async () => {
        dbReadCalled = true;
        return null;
      });

      const req = {
        params: { id: 'req-1' },
        user: { _id: `${role}-1`, role, name: `Test ${role}` },
        body: { status: 'resolved' },
        app: createMockApp(),
      };

      let middlewareErr = null;
      statusGuard(req, createMockRes(), (err) => {
        middlewareErr = err;
      });
      assert.ok(middlewareErr);
      assert.equal(middlewareErr.statusCode, 403);

      let controllerErr = null;
      await updateRequestStatus(req, createMockRes(), (err) => {
        controllerErr = err;
      });
      assert.ok(controllerErr);
      assert.equal(controllerErr.statusCode, 403);
      assert.equal(dbReadCalled, false);
    });
  }
});

test('citizen cannot update another citizen request via updateRequestStatus', async (t) => {
  t.mock.method(EmergencyRequest, 'findById', async () => ({
    _id: 'req-foreign',
    citizenId: 'citizen-owner',
    status: 'matched',
    statusTimeline: [],
  }));

  let mutated = false;
  t.mock.method(EmergencyRequest, 'findOneAndUpdate', async () => {
    mutated = true;
    return null;
  });

  const req = {
    params: { id: 'req-foreign' },
    user: { _id: 'citizen-attacker', role: 'citizen', name: 'Other Citizen' },
    body: { status: 'cancelled' },
    app: createMockApp(),
  };

  let forwardedError = null;
  await updateRequestStatus(req, createMockRes(), (err) => {
    forwardedError = err;
  });

  assert.ok(forwardedError);
  assert.equal(forwardedError.statusCode, 403);
  assert.equal(mutated, false);
});

test('citizen cannot run matching on another user request via evaluateRequestMatch', async (t) => {
  let saveCalled = false;
  t.mock.method(EmergencyRequest, 'findById', async () => ({
    _id: 'req-other-match',
    citizenId: 'citizen-owner',
    status: 'submitted',
    location: { coordinates: [-93.265, 44.9778] },
    statusTimeline: [],
    async save() {
      saveCalled = true;
      return this;
    },
  }));

  let centerQueried = false;
  t.mock.method(ResourceCenter, 'find', () => {
    centerQueried = true;
    return { lean: async () => [] };
  });

  const req = {
    params: { id: 'req-other-match' },
    user: { _id: 'citizen-attacker', role: 'citizen', name: 'Other Citizen' },
  };

  let forwardedError = null;
  await evaluateRequestMatch(req, createMockRes(), (err) => {
    forwardedError = err;
  });

  assert.ok(forwardedError);
  assert.equal(forwardedError.statusCode, 403);
  assert.equal(centerQueried, false);
  assert.equal(saveCalled, false);
});

test('admin can trigger matching and update request status cleanly', async (t) => {
  let saved = false;
  const reqDoc = {
    _id: 'req-admin-1',
    referenceCode: 'FL-ADMIN-1',
    citizenId: 'citizen-1',
    status: 'matched',
    urgency: 'critical',
    resolvedAt: null,
    resolvedBy: null,
    resolutionNotes: '',
    statusTimeline: [{ status: 'matched' }],
    async save() {
      saved = true;
      return this;
    },
  };

  t.mock.method(EmergencyRequest, 'findById', async () => reqDoc);
  t.mock.method(Assignment, 'find', async () => []);
  t.mock.method(Notification, 'create', async (doc) => ({ ...doc, toObject: () => doc }));
  t.mock.method(ActivityLog, 'create', async (doc) => doc);

  const req = {
    params: { id: 'req-admin-1' },
    user: { _id: 'admin-1', role: 'admin', name: 'Jordan Mercer' },
    body: { status: 'escalated', notes: 'Winter storm escalation by EOC.' },
    app: createMockApp(),
  };
  const res = createMockRes();
  let forwardedError = null;

  await updateRequestStatus(req, res, (err) => {
    forwardedError = err;
  });

  assert.equal(forwardedError, null);
  assert.equal(saved, true);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.request.status, 'escalated');
  assert.equal(res.body.request.escalationReason, 'Winter storm escalation by EOC.');
  assert.equal(res.body.request.statusTimeline.length, 2);
});

test('volunteer assignment workflow accept -> start -> complete updates request and restores availability', async (t) => {
  const volunteerProfile = {
    _id: 'vol-prof-1',
    userId: 'vol-user-1',
    availabilityStatus: 'assigned',
    activeAssignmentId: 'assign-wf-1',
    completedCount: 4,
    lastActiveAt: new Date(),
    async save() {
      return this;
    },
  };

  const assignment = {
    _id: 'assign-wf-1',
    requestId: 'req-wf-1',
    volunteerId: 'vol-prof-1',
    centerId: 'center-1',
    status: 'pending',
    acceptedAt: null,
    startedAt: null,
    completedAt: null,
    progressNotes: '',
    async save() {
      return this;
    },
  };

  const reqDoc = {
    _id: 'req-wf-1',
    referenceCode: 'FL-VOL-WF',
    citizenId: 'citizen-1',
    status: 'assigned',
    resolvedAt: null,
    resolvedBy: null,
    resolutionNotes: '',
    statusTimeline: [{ status: 'assigned' }],
    async save() {
      return this;
    },
  };

  t.mock.method(VolunteerProfile, 'findOne', async () => volunteerProfile);
  t.mock.method(Assignment, 'findById', async () => assignment);
  t.mock.method(EmergencyRequest, 'findById', async () => reqDoc);
  t.mock.method(User, 'find', () => ({
    select: async () => [{ _id: 'admin-1' }],
  }));
  t.mock.method(Notification, 'create', async (doc) => ({ ...doc, toObject: () => doc }));
  t.mock.method(ActivityLog, 'create', async (doc) => doc);

  const volunteerUser = { _id: 'vol-user-1', role: 'volunteer', name: 'Elena Rostova' };

  await processVolunteerAssignmentDecision({
    assignmentId: 'assign-wf-1',
    volunteerUser,
    action: 'accept',
  });
  assert.equal(assignment.status, 'accepted');
  assert.equal(reqDoc.status, 'accepted');
  assert.equal(volunteerProfile.availabilityStatus, 'busy');

  await processVolunteerAssignmentDecision({
    assignmentId: 'assign-wf-1',
    volunteerUser,
    action: 'start',
    notes: 'En route with thermal kits.',
  });
  assert.equal(assignment.status, 'in_progress');
  assert.equal(reqDoc.status, 'in_progress');

  await processVolunteerAssignmentDecision({
    assignmentId: 'assign-wf-1',
    volunteerUser,
    action: 'complete',
    notes: 'Delivered safely.',
  });
  assert.equal(assignment.status, 'completed');
  assert.equal(reqDoc.status, 'resolved');
  assert.equal(volunteerProfile.availabilityStatus, 'available');
  assert.equal(volunteerProfile.activeAssignmentId, null);
  assert.equal(volunteerProfile.completedCount, 5);
  assert.deepEqual(
    reqDoc.statusTimeline.map((e) => e.status),
    ['assigned', 'accepted', 'in_progress', 'resolved']
  );
});

test('provider allocation accept and reject decisions work and release capacity on reject', async (t) => {
  const providerUser = { _id: 'provider-1', role: 'provider', name: 'North Star Relief' };
  const centerDoc = {
    _id: 'center-prov-1',
    name: 'North Loop Warming Hub',
    ownerId: 'provider-1',
    location: { coordinates: [-93.2772, 44.9862] },
  };
  const reqDoc = {
    _id: 'req-prov-1',
    referenceCode: 'FL-PROV-1',
    citizenId: 'citizen-1',
    category: 'emergency_shelter',
    peopleCount: 2,
    urgency: 'high',
    status: 'assigned',
    assignedCenterId: 'center-prov-1',
    centerAllocationStatus: 'pending',
    reservedCapacity: { beds: 2 },
    location: { coordinates: [-93.254, 44.974] },
    statusTimeline: [{ status: 'assigned' }],
    async save() {
      return this;
    },
  };

  t.mock.method(ResourceCenter, 'findById', async () => centerDoc);
  t.mock.method(EmergencyRequest, 'findById', async () => reqDoc);
  t.mock.method(Notification, 'create', async (doc) => ({ ...doc, toObject: () => doc }));
  t.mock.method(ActivityLog, 'create', async (doc) => doc);

  await processCenterAllocationDecision({
    centerId: 'center-prov-1',
    requestId: 'req-prov-1',
    providerUser,
    decision: 'accept',
  });
  assert.equal(reqDoc.centerAllocationStatus, 'accepted');

  t.mock.method(EmergencyRequest, 'findOneAndUpdate', async () => ({
    ...reqDoc,
    reservedCapacity: { beds: 2 },
  }));
  t.mock.method(Assignment, 'findOne', async () => null);
  const inventoryReleaseCalls = [];
  t.mock.method(ResourceInventory, 'findOneAndUpdate', async (filter, update) => {
    inventoryReleaseCalls.push({ filter, update });
    return { bedsAvailable: 12, bedsReserved: 0 };
  });
  t.mock.method(ResourceCenter, 'findOneAndUpdate', async () => null);
  t.mock.method(ResourceCenter, 'find', () => ({ lean: async () => [] }));
  t.mock.method(ResourceInventory, 'find', () => ({ lean: async () => [] }));
  t.mock.method(VolunteerProfile, 'find', () => ({
    select: () => ({ lean: async () => [] }),
  }));
  t.mock.method(User, 'find', () => ({ select: async () => [{ _id: 'admin-1' }] }));

  await processCenterAllocationDecision({
    centerId: 'center-prov-1',
    requestId: 'req-prov-1',
    providerUser,
    decision: 'reject',
    reason: 'Power outage at facility.',
  });

  assert.equal(reqDoc.centerAllocationStatus, 'rejected');
  assert.equal(reqDoc.assignedCenterId, null);
  assert.equal(inventoryReleaseCalls.length, 1);
  assert.equal(inventoryReleaseCalls[0].update.$inc.bedsAvailable, 2);
  assert.equal(inventoryReleaseCalls[0].update.$inc.bedsReserved, -2);
});

test('listEmergencyRequests escapes regex metacharacters in search queries safely', async (t) => {
  let capturedFilter = null;

  const queryChain = {
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    populate() { return this; },
    async lean() { return []; },
  };

  t.mock.method(EmergencyRequest, 'find', (filter) => {
    capturedFilter = filter;
    return queryChain;
  });
  t.mock.method(EmergencyRequest, 'countDocuments', async () => 0);

  const req = {
    user: { _id: 'admin-1', role: 'admin' },
    query: { search: '.*(a+)+[FL-24001]\\$' },
  };
  const res = createMockRes();
  let forwardedError = null;

  await listEmergencyRequests(req, res, (err) => {
    forwardedError = err;
  });

  assert.equal(forwardedError, null);
  assert.equal(res.statusCode, 200);
  const regex = capturedFilter.$and[0].$or[0].referenceCode;
  assert.ok(regex instanceof RegExp);
  assert.equal(regex.test('FL-99999'), false);
  assert.equal(regex.test('.*(a+)+[FL-24001]\\$'), true);
});

function mockFindByIdChain(resultDoc) {
  const chain = {
    populate() {
      return this;
    },
    select() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(resultDoc).then(resolve, reject);
    },
  };
  return chain;
}

test('GET /api/requests/:id blocks unrelated provider and strips citizen email for authorized provider', async (t) => {
  const baseRequest = {
    _id: 'req-priv-1',
    referenceCode: 'FL-PRIV-1',
    status: 'assigned',
    citizenId: {
      _id: 'citizen-owner-1',
      name: 'Clara Citizen',
      email: 'clara@example.com',
      phone: '555-0101',
      city: 'Minneapolis',
    },
    contactName: 'Clara Citizen',
    contactPhone: '555-0101',
    recommendedCenterId: { _id: 'center-a' },
    assignedCenterId: { _id: 'center-a' },
    assignedVolunteerId: null,
    toObject() {
      return {
        ...this,
        citizenId: { ...this.citizenId },
      };
    },
  };

  t.mock.method(EmergencyRequest, 'findById', () => mockFindByIdChain(baseRequest));
  t.mock.method(Assignment, 'findOne', () => ({ select: async () => null }));

  // Unrelated provider must receive HTTP 403
  t.mock.method(ResourceCenter, 'find', () => ({
    select: async () => [{ _id: 'center-other' }],
  }));
  const forbiddenRes = createMockRes();
  let forbiddenErr = null;
  await getEmergencyRequestById(
    { params: { id: 'req-priv-1' }, user: { _id: 'provider-other', role: 'provider' } },
    forbiddenRes,
    (err) => {
      forbiddenErr = err;
    }
  );
  assert.equal(forbiddenErr?.statusCode, 403);

  // Authorized center owner succeeds and never receives citizenId.email
  t.mock.method(ResourceCenter, 'find', () => ({
    select: async () => [{ _id: 'center-a' }],
  }));
  const okRes = createMockRes();
  let okErr = null;
  await getEmergencyRequestById(
    { params: { id: 'req-priv-1' }, user: { _id: 'provider-owner', role: 'provider' } },
    okRes,
    (err) => {
      okErr = err;
    }
  );
  assert.equal(okErr, null);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.request.citizenId.name, 'Clara Citizen');
  assert.equal(okRes.body.request.citizenId.email, undefined);
});

test('GET /api/requests/:id blocks unrelated volunteer on assigned request and redacts unassigned preview PII', async (t) => {
  const assignedToSomeoneElse = {
    _id: 'req-vol-priv-1',
    status: 'assigned',
    citizenId: {
      _id: 'citizen-1',
      name: 'Sam Resident',
      email: 'sam@example.com',
      phone: '555-0199',
    },
    contactName: 'Sam Resident',
    contactPhone: '555-0199',
    assignedVolunteerId: { _id: 'vol-profile-other' },
    toObject() {
      return { ...this, citizenId: { ...this.citizenId } };
    },
  };

  t.mock.method(VolunteerProfile, 'findOne', () => ({
    select: async () => ({ _id: 'vol-profile-me' }),
  }));
  t.mock.method(Assignment, 'findOne', () => ({ select: async () => null }));
  t.mock.method(EmergencyRequest, 'findById', () => mockFindByIdChain(assignedToSomeoneElse));

  let errOther = null;
  await getEmergencyRequestById(
    { params: { id: 'req-vol-priv-1' }, user: { _id: 'vol-user-me', role: 'volunteer' } },
    createMockRes(),
    (err) => {
      errOther = err;
    }
  );
  assert.equal(errOther?.statusCode, 403);

  const openUnassigned = {
    _id: 'req-vol-open-1',
    status: 'matched',
    citizenId: {
      _id: 'citizen-1',
      name: 'Sam Resident',
      email: 'sam@example.com',
      phone: '555-0199',
    },
    contactName: 'Sam Resident',
    contactPhone: '555-0199',
    assignedVolunteerId: null,
    toObject() {
      return { ...this, citizenId: { ...this.citizenId } };
    },
  };
  t.mock.method(EmergencyRequest, 'findById', () => mockFindByIdChain(openUnassigned));

  const previewRes = createMockRes();
  let errOpen = null;
  await getEmergencyRequestById(
    { params: { id: 'req-vol-open-1' }, user: { _id: 'vol-user-me', role: 'volunteer' } },
    previewRes,
    (err) => {
      errOpen = err;
    }
  );
  assert.equal(errOpen, null);
  assert.equal(previewRes.statusCode, 200);
  assert.equal(previewRes.body.request.citizenId, undefined);
  assert.equal(previewRes.body.request.contactPhone, 'Visible after claiming assignment');
});

test('GET /api/requests/:id/attachment restricts evidence URLs to owner, admin, matched provider, or assigned volunteer', async (t) => {
  const doc = {
    _id: 'req-att-1',
    citizenId: 'citizen-owner',
    attachmentKey: 'attachments/sample.png',
    assignedCenterId: 'center-a',
    recommendedCenterId: 'center-a',
    assignedVolunteerId: 'vol-profile-assigned',
    status: 'assigned',
  };

  t.mock.method(EmergencyRequest, 'findById', () => mockFindByIdChain(doc));
  t.mock.method(ResourceCenter, 'find', () => ({ select: async () => [{ _id: 'center-other' }] }));
  t.mock.method(Assignment, 'findOne', () => ({ select: async () => null }));
  t.mock.method(VolunteerProfile, 'findOne', () => ({ select: async () => ({ _id: 'vol-profile-other' }) }));
  t.mock.method(storageService, 'getReadUrl', async (key) => `/uploads/${key}`);

  let providerDeniedErr = null;
  await getRequestAttachmentUrl(
    { params: { id: 'req-att-1' }, user: { _id: 'provider-other', role: 'provider' } },
    createMockRes(),
    (err) => {
      providerDeniedErr = err;
    }
  );
  assert.equal(providerDeniedErr?.statusCode, 403);

  let volunteerDeniedErr = null;
  await getRequestAttachmentUrl(
    { params: { id: 'req-att-1' }, user: { _id: 'vol-other', role: 'volunteer' } },
    createMockRes(),
    (err) => {
      volunteerDeniedErr = err;
    }
  );
  assert.equal(volunteerDeniedErr?.statusCode, 403);

  t.mock.method(VolunteerProfile, 'findOne', () => ({
    select: async () => ({ _id: 'vol-profile-assigned' }),
  }));
  const okRes = createMockRes();
  let okErr = null;
  await getRequestAttachmentUrl(
    { params: { id: 'req-att-1' }, user: { _id: 'vol-assigned', role: 'volunteer' } },
    okRes,
    (err) => {
      okErr = err;
    }
  );
  assert.equal(okErr, null);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.url, '/uploads/attachments/sample.png');
});
