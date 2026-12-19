const baseUrl = process.env.FROSTLINE_API_URL || 'http://127.0.0.1:5000/api';

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${response.status} ${path}: ${body.message || 'request failed'}`);
  }
  return body;
}

async function main() {
  const health = await request('/health');
  const publicOverview = await request('/public/overview');

  const login = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'citizen@frostline.demo',
      password: 'FrostlineDemo!2026',
    }),
  });

  const authHeaders = { Authorization: `Bearer ${login.token}` };
  const created = await request('/requests', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      category: 'emergency_shelter',
      peopleCount: 1,
      urgency: 'high',
      address: 'Fictional submission test',
      city: 'Minneapolis',
      region: 'Metro Core',
      lat: 44.974,
      lng: -93.254,
      description: 'Fictional smoke-test request. No real emergency.',
      contactName: 'Smoke Test Citizen',
      contactPhone: '555-0100',
      requiredSupplies: {
        blankets: 1,
        warmClothing: 0,
        foodPacks: 1,
        waterUnits: 1,
        heatingUnits: 0,
        medicalKits: 0,
      },
    }),
  });

  await request(`/requests/${created.request._id}`, {
    headers: authHeaders,
  });

  await request(`/requests/${created.request._id}/status`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({ status: 'cancelled', notes: 'Fictional local smoke test cleanup.' }),
  });

  console.log(JSON.stringify({
    health: health.success,
    publicCenters: publicOverview.centers?.length || 0,
    login: Boolean(login.token),
    requestCreated: Boolean(created.request?._id),
    requestCancelledForCleanup: true,
  }));
}

main().catch((error) => {
  console.error(JSON.stringify({
    smokeTest: 'failed',
    error: error.message,
  }));
  process.exit(1);
});
