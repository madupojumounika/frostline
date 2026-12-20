import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSchema } from '../src/validators/authValidators.js';
import { login, register } from '../src/controllers/authController.js';
import { User } from '../src/models/User.js';
import { VolunteerProfile } from '../src/models/VolunteerProfile.js';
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

test('registerSchema rejects role=admin on public signup', () => {
  const result = registerSchema.safeParse({
    name: 'Unauthorized Admin',
    email: 'rogue@frostline.demo',
    password: 'StrongPassword123',
    role: 'admin',
    phone: '612-555-0101',
    city: 'Minneapolis',
    region: 'Metro Core',
  });

  assert.equal(result.success, false);
});

test('register controller rejects role=admin with HTTP 403 and does not create a user', async (t) => {
  let userCreateCalled = false;
  t.mock.method(User, 'create', async () => {
    userCreateCalled = true;
    return {};
  });

  const req = {
    body: {
      name: 'Unauthorized Admin',
      email: 'rogue@frostline.demo',
      password: 'StrongPassword123',
      role: 'admin',
      phone: '612-555-0101',
      city: 'Minneapolis',
      region: 'Metro Core',
    },
  };
  const res = createMockRes();
  let forwardedError = null;

  await register(req, res, (err) => {
    forwardedError = err;
  });

  assert.ok(forwardedError);
  assert.equal(forwardedError.statusCode, 403);
  assert.equal(userCreateCalled, false);
  assert.equal(res.body, null);
});

test('registerSchema and register controller allow citizen, volunteer, and provider signup', async (t) => {
  for (const role of ['citizen', 'volunteer', 'provider']) {
    await t.test(`registers ${role} account`, async (st) => {
      const parsed = registerSchema.safeParse({
        name: `Test ${role}`,
        email: `${role}.test@frostline.demo`,
        password: 'StrongPassword123',
        role,
        phone: '612-555-0123',
        city: 'Minneapolis',
        region: 'Metro Core',
      });
      assert.equal(parsed.success, true);

      st.mock.method(User, 'findOne', async () => null);
      st.mock.method(User, 'hashPassword', async () => 'hashed-pw');
      st.mock.method(User, 'create', async (doc) => ({
        _id: `user-${role}`,
        ...doc,
        toSafeObject() {
          return { _id: this._id, name: doc.name, email: doc.email, role: doc.role };
        },
      }));

      let volunteerProfileCreated = false;
      st.mock.method(VolunteerProfile, 'create', async (doc) => {
        volunteerProfileCreated = true;
        return doc;
      });
      st.mock.method(ActivityLog, 'create', async (doc) => doc);

      const req = { body: parsed.data };
      const res = createMockRes();
      let forwardedError = null;

      await register(req, res, (err) => {
        forwardedError = err;
      });

      assert.equal(forwardedError, null);
      assert.equal(res.statusCode, 201);
      assert.equal(res.body.success, true);
      assert.ok(res.body.token);
      assert.equal(res.body.user.role, role);
      assert.equal(volunteerProfileCreated, role === 'volunteer');
    });
  }
});

test('login continues to authenticate seeded EOC admin accounts', async (t) => {
  const adminUser = {
    _id: 'admin-1',
    name: 'Jordan Mercer (EOC Lead)',
    email: 'admin@frostline.demo',
    role: 'admin',
    isActive: true,
    async comparePassword() {
      return true;
    },
    async save() {
      return this;
    },
    toSafeObject() {
      return {
        _id: this._id,
        name: this.name,
        email: this.email,
        role: this.role,
      };
    },
  };

  t.mock.method(User, 'findOne', () => ({
    select: async () => adminUser,
  }));

  const req = {
    body: {
      email: 'admin@frostline.demo',
      password: 'FrostlineDemo!2026',
    },
  };
  const res = createMockRes();
  let forwardedError = null;

  await login(req, res, (err) => {
    forwardedError = err;
  });

  assert.equal(forwardedError, null);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.ok(res.body.token);
  assert.equal(res.body.user.role, 'admin');
});
