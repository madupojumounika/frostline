import test from 'node:test';
import assert from 'node:assert/strict';
import { updateRequestStatus } from '../src/controllers/requestController.js';
import { hasReservedCapacity, releaseCenterCapacity } from '../src/services/coordinationService.js';
import { EmergencyRequest } from '../src/models/EmergencyRequest.js';
import { Assignment } from '../src/models/Assignment.js';
import { VolunteerProfile } from '../src/models/VolunteerProfile.js';
import { ResourceInventory } from '../src/models/ResourceInventory.js';
import { ResourceCenter } from '../src/models/ResourceCenter.js';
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

test('hasReservedCapacity and releaseCenterCapacity ignore empty reservations', async (t) => {
  assert.equal(hasReservedCapacity({}), false);
  assert.equal(hasReservedCapacity({ beds: 0, blankets: 0 }), false);
  assert.equal(hasReservedCapacity({ beds: 2 }), true);

  let inventoryTouched = false;
  t.mock.method(ResourceInventory, 'findOneAndUpdate', async () => {
    inventoryTouched = true;
    return {};
  });

  const result = await releaseCenterCapacity('center-1', {});
  assert.equal(result, null);
  assert.equal(inventoryTouched, false);
});

test('citizen cancellation releases centre capacity once when centre was assigned without an Assignment document', async (t) => {
  const initialRequest = {
    _id: 'req-no-assign',
    referenceCode: 'FL-TEST-1',
    citizenId: 'citizen-1',
    status: 'matched',
    assignedCenterId: 'center-1',
    reservedCapacity: {
      beds: 2,
      blankets: 3,
      clothing: 0,
      foodPacks: 0,
      waterUnits: 0,
      heatingUnits: 0,
      medicalKits: 0,
    },
    statusTimeline: [{ status: 'matched' }],
  };

  let findByIdCalls = 0;
  t.mock.method(EmergencyRequest, 'findById', async () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) return initialRequest;
    return {
      ...initialRequest,
      status: 'cancelled',
      reservedCapacity: {},
      statusTimeline: [{ status: 'matched' }, { status: 'cancelled' }],
    };
  });

  t.mock.method(EmergencyRequest, 'findOneAndUpdate', async (filter, update) => {
    assert.equal(filter._id, 'req-no-assign');
    assert.deepEqual(filter.status, { $nin: ['resolved', 'cancelled'] });
    assert.equal(update.$set.status, 'cancelled');
    assert.deepEqual(update.$set.reservedCapacity, {});
    return initialRequest;
  });

  t.mock.method(Assignment, 'find', async () => []);

  const inventoryReleaseCalls = [];
  t.mock.method(ResourceInventory, 'findOneAndUpdate', async (filter, update) => {
    inventoryReleaseCalls.push({ filter, update });
    return { bedsAvailable: 12, bedsReserved: 0 };
  });
  t.mock.method(ResourceCenter, 'findOneAndUpdate', async () => null);
  t.mock.method(Notification, 'create', async (doc) => ({ ...doc, toObject: () => doc }));
  t.mock.method(ActivityLog, 'create', async (doc) => doc);

  const req = {
    params: { id: 'req-no-assign' },
    user: { _id: 'citizen-1', role: 'citizen', name: 'Maya Lin' },
    body: { status: 'cancelled', notes: 'No longer needed.' },
    app: createMockApp(),
  };
  const res = createMockRes();
  let forwardedError = null;

  await updateRequestStatus(req, res, (err) => {
    forwardedError = err;
  });

  assert.equal(forwardedError, null);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.request.status, 'cancelled');
  assert.equal(inventoryReleaseCalls.length, 1);
  assert.equal(inventoryReleaseCalls[0].filter.centerId, 'center-1');
  assert.deepEqual(inventoryReleaseCalls[0].filter.bedsReserved, { $gte: 2 });
  assert.deepEqual(inventoryReleaseCalls[0].filter.blanketsReserved, { $gte: 3 });
  assert.equal(inventoryReleaseCalls[0].update.$inc.bedsAvailable, 2);
  assert.equal(inventoryReleaseCalls[0].update.$inc.bedsReserved, -2);
  assert.equal(inventoryReleaseCalls[0].update.$inc.blanketsAvailable, 3);
  assert.equal(inventoryReleaseCalls[0].update.$inc.blanketsReserved, -3);
});

test('citizen cancellation cancels active Assignment, frees volunteer, and releases centre capacity once', async (t) => {
  const initialRequest = {
    _id: 'req-with-assign',
    referenceCode: 'FL-TEST-2',
    citizenId: 'citizen-1',
    status: 'assigned',
    assignedCenterId: 'center-2',
    reservedCapacity: {
      beds: 2,
      blankets: 0,
      clothing: 0,
      foodPacks: 2,
      waterUnits: 0,
      heatingUnits: 0,
      medicalKits: 0,
    },
    statusTimeline: [{ status: 'assigned' }],
  };

  const activeAssignment = {
    _id: 'assign-1',
    requestId: 'req-with-assign',
    volunteerId: 'vol-1',
    centerId: 'center-2',
    status: 'pending',
    reservedCapacity: {
      beds: 2,
      blankets: 0,
      clothing: 0,
      foodPacks: 2,
      waterUnits: 0,
      heatingUnits: 0,
      medicalKits: 0,
    },
  };

  let findByIdCalls = 0;
  t.mock.method(EmergencyRequest, 'findById', async () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) return initialRequest;
    return {
      ...initialRequest,
      status: 'cancelled',
      reservedCapacity: {},
      statusTimeline: [{ status: 'assigned' }, { status: 'cancelled' }],
    };
  });

  t.mock.method(EmergencyRequest, 'findOneAndUpdate', async () => initialRequest);
  t.mock.method(Assignment, 'find', async () => [activeAssignment]);

  const cancelledAssignments = [];
  t.mock.method(Assignment, 'findOneAndUpdate', async (filter, update) => {
    cancelledAssignments.push({ filter, update });
    return activeAssignment;
  });

  const freedVolunteers = [];
  t.mock.method(VolunteerProfile, 'findOneAndUpdate', async (filter, update) => {
    freedVolunteers.push({ filter, update });
    return { _id: 'vol-1', availabilityStatus: 'available', activeAssignmentId: null };
  });

  const inventoryReleaseCalls = [];
  t.mock.method(ResourceInventory, 'findOneAndUpdate', async (filter, update) => {
    inventoryReleaseCalls.push({ filter, update });
    return { bedsAvailable: 10, bedsReserved: 0 };
  });
  t.mock.method(ResourceCenter, 'findOneAndUpdate', async () => null);
  t.mock.method(Notification, 'create', async (doc) => ({ ...doc, toObject: () => doc }));
  t.mock.method(ActivityLog, 'create', async (doc) => doc);

  const req = {
    params: { id: 'req-with-assign' },
    user: { _id: 'citizen-1', role: 'citizen', name: 'Maya Lin' },
    body: { status: 'cancelled', notes: 'Resolved privately.' },
    app: createMockApp(),
  };
  const res = createMockRes();
  let forwardedError = null;

  await updateRequestStatus(req, res, (err) => {
    forwardedError = err;
  });

  assert.equal(forwardedError, null);
  assert.equal(res.body.request.status, 'cancelled');
  assert.equal(cancelledAssignments.length, 1);
  assert.equal(cancelledAssignments[0].update.$set.status, 'cancelled');
  assert.deepEqual(cancelledAssignments[0].update.$set.reservedCapacity, {});
  assert.equal(freedVolunteers.length, 1);
  assert.equal(freedVolunteers[0].update.$set.availabilityStatus, 'available');
  assert.equal(freedVolunteers[0].update.$set.activeAssignmentId, null);
  assert.equal(inventoryReleaseCalls.length, 1);
  assert.equal(inventoryReleaseCalls[0].update.$inc.bedsAvailable, 2);
  assert.equal(inventoryReleaseCalls[0].update.$inc.foodPacksAvailable, 2);
});

test('concurrent cancellation attempts reject the duplicate and release capacity only once', async (t) => {
  const initialRequest = {
    _id: 'req-race',
    referenceCode: 'FL-TEST-RACE',
    citizenId: 'citizen-1',
    status: 'matched',
    assignedCenterId: 'center-3',
    reservedCapacity: { beds: 1 },
    statusTimeline: [{ status: 'matched' }],
  };

  t.mock.method(EmergencyRequest, 'findById', async () => initialRequest);

  let atomicAttempts = 0;
  t.mock.method(EmergencyRequest, 'findOneAndUpdate', async () => {
    atomicAttempts += 1;
    if (atomicAttempts === 1) return initialRequest;
    return null;
  });

  t.mock.method(Assignment, 'find', async () => []);

  let releaseCount = 0;
  t.mock.method(ResourceInventory, 'findOneAndUpdate', async () => {
    releaseCount += 1;
    return { bedsAvailable: 5, bedsReserved: 0 };
  });
  t.mock.method(ResourceCenter, 'findOneAndUpdate', async () => null);
  t.mock.method(Notification, 'create', async (doc) => ({ ...doc, toObject: () => doc }));
  t.mock.method(ActivityLog, 'create', async (doc) => doc);

  const req = {
    params: { id: 'req-race' },
    user: { _id: 'citizen-1', role: 'citizen', name: 'Maya Lin' },
    body: { status: 'cancelled' },
    app: createMockApp(),
  };

  const errors = [];
  await Promise.all([
    updateRequestStatus(req, createMockRes(), (err) => errors.push(err)),
    updateRequestStatus(req, createMockRes(), (err) => errors.push(err)),
  ]);

  assert.equal(releaseCount, 1);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].statusCode, 409);
});

test('duplicate or unauthorized cancellation is rejected without releasing capacity', async (t) => {
  for (const terminalStatus of ['cancelled', 'resolved']) {
    await t.test(`rejects cancelling already ${terminalStatus} request`, async (st) => {
      st.mock.method(EmergencyRequest, 'findById', async () => ({
        _id: 'req-terminal',
        citizenId: 'citizen-1',
        status: terminalStatus,
        assignedCenterId: 'center-1',
        reservedCapacity: { beds: 2 },
      }));

      let releaseCalled = false;
      st.mock.method(ResourceInventory, 'findOneAndUpdate', async () => {
        releaseCalled = true;
        return {};
      });

      const req = {
        params: { id: 'req-terminal' },
        user: { _id: 'citizen-1', role: 'citizen', name: 'Maya Lin' },
        body: { status: 'cancelled' },
        app: createMockApp(),
      };
      let forwardedError = null;
      await updateRequestStatus(req, createMockRes(), (err) => {
        forwardedError = err;
      });

      assert.ok(forwardedError);
      assert.equal(forwardedError.statusCode, 409);
      assert.equal(releaseCalled, false);
    });
  }

  await t.test('rejects citizen cancelling another user request with HTTP 403', async (st) => {
    st.mock.method(EmergencyRequest, 'findById', async () => ({
      _id: 'req-other',
      citizenId: 'citizen-owner',
      status: 'matched',
      assignedCenterId: 'center-1',
      reservedCapacity: { beds: 1 },
    }));

    let releaseCalled = false;
    st.mock.method(ResourceInventory, 'findOneAndUpdate', async () => {
      releaseCalled = true;
      return {};
    });

    const req = {
      params: { id: 'req-other' },
      user: { _id: 'citizen-other', role: 'citizen', name: 'Other User' },
      body: { status: 'cancelled' },
      app: createMockApp(),
    };
    let forwardedError = null;
    await updateRequestStatus(req, createMockRes(), (err) => {
      forwardedError = err;
    });

    assert.ok(forwardedError);
    assert.equal(forwardedError.statusCode, 403);
    assert.equal(releaseCalled, false);
  });

  await t.test('citizen confirming resolution completes assignment without releasing capacity', async (st) => {
    let saved = false;
    const reqDoc = {
      _id: 'req-resolve',
      referenceCode: 'FL-TEST-RES',
      citizenId: 'citizen-1',
      status: 'in_progress',
      assignedCenterId: 'center-1',
      reservedCapacity: { beds: 1 },
      statusTimeline: [{ status: 'in_progress' }],
      async save() {
        saved = true;
        return this;
      },
    };
    const assignmentDoc = {
      _id: 'assign-res',
      volunteerId: 'vol-1',
      status: 'in_progress',
      async save() {
        return this;
      },
    };

    st.mock.method(EmergencyRequest, 'findById', async () => reqDoc);
    st.mock.method(Assignment, 'find', async () => [assignmentDoc]);
    st.mock.method(VolunteerProfile, 'findOneAndUpdate', async () => ({
      _id: 'vol-1',
      availabilityStatus: 'available',
    }));

    let releaseCalled = false;
    st.mock.method(ResourceInventory, 'findOneAndUpdate', async () => {
      releaseCalled = true;
      return {};
    });
    st.mock.method(Notification, 'create', async (doc) => ({ ...doc, toObject: () => doc }));
    st.mock.method(ActivityLog, 'create', async (doc) => doc);

    const req = {
      params: { id: 'req-resolve' },
      user: { _id: 'citizen-1', role: 'citizen', name: 'Maya Lin' },
      body: { status: 'resolved', confirmedByCitizen: true, notes: 'Help received.' },
      app: createMockApp(),
    };
    const res = createMockRes();
    let forwardedError = null;
    await updateRequestStatus(req, res, (err) => {
      forwardedError = err;
    });

    assert.equal(forwardedError, null);
    assert.equal(saved, true);
    assert.equal(res.body.request.status, 'resolved');
    assert.equal(res.body.request.resolutionConfirmedByCitizen, true);
    assert.equal(assignmentDoc.status, 'completed');
    assert.equal(releaseCalled, false);
  });
});
