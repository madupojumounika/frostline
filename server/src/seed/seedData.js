import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.js';
import { ResourceCenter } from '../models/ResourceCenter.js';
import { ResourceInventory } from '../models/ResourceInventory.js';
import { VolunteerProfile } from '../models/VolunteerProfile.js';
import { EmergencyRequest } from '../models/EmergencyRequest.js';
import { Assignment } from '../models/Assignment.js';
import { Notification } from '../models/Notification.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { OutboxEvent } from '../models/OutboxEvent.js';
import { evaluateMatchesForRequest } from '../services/matchingService.js';

async function seedDatabase() {
  await connectDatabase();
  console.log('[Frostline Seed] Connected to MongoDB. Clearing existing demo collections...');

  await Promise.all([
    User.deleteMany({}),
    ResourceCenter.deleteMany({}),
    ResourceInventory.deleteMany({}),
    VolunteerProfile.deleteMany({}),
    EmergencyRequest.deleteMany({}),
    Assignment.deleteMany({}),
    Notification.deleteMany({}),
    ActivityLog.deleteMany({}),
    OutboxEvent.deleteMany({}),
  ]);

  const demoPasswordHash = await User.hashPassword('FrostlineDemo!2026');

  const [citizen, citizen2, volunteer1User, volunteer2User, volunteer3User, provider1, provider2, admin] =
    await User.create([
      {
        name: 'Maya Lin',
        email: 'citizen@frostline.demo',
        passwordHash: demoPasswordHash,
        role: ROLES.CITIZEN,
        phone: '+1 (612) 555-0142',
        city: 'Minneapolis',
        region: 'Metro Core',
        onboardingCompleted: true,
      },
      {
        name: 'David Okafor',
        email: 'citizen2@frostline.demo',
        passwordHash: demoPasswordHash,
        role: ROLES.CITIZEN,
        phone: '+1 (651) 555-0188',
        city: 'Saint Paul',
        region: 'East Metro',
        onboardingCompleted: true,
      },
      {
        name: 'Elena Rostova',
        email: 'volunteer@frostline.demo',
        passwordHash: demoPasswordHash,
        role: ROLES.VOLUNTEER,
        phone: '+1 (612) 555-0193',
        city: 'Minneapolis',
        region: 'Metro Core',
        onboardingCompleted: true,
      },
      {
        name: 'Marcus Vance',
        email: 'volunteer2@frostline.demo',
        passwordHash: demoPasswordHash,
        role: ROLES.VOLUNTEER,
        phone: '+1 (612) 555-0175',
        city: 'Minneapolis',
        region: 'Metro North',
        onboardingCompleted: true,
      },
      {
        name: 'Priya Nair',
        email: 'volunteer3@frostline.demo',
        passwordHash: demoPasswordHash,
        role: ROLES.VOLUNTEER,
        phone: '+1 (651) 555-0164',
        city: 'Saint Paul',
        region: 'East Metro',
        onboardingCompleted: true,
      },
      {
        name: 'North Star Relief Operations',
        email: 'provider@frostline.demo',
        passwordHash: demoPasswordHash,
        role: ROLES.PROVIDER,
        phone: '+1 (612) 555-0110',
        city: 'Minneapolis',
        region: 'Metro Core',
        onboardingCompleted: true,
      },
      {
        name: 'Twin Cities Community Shelter Coalition',
        email: 'provider2@frostline.demo',
        passwordHash: demoPasswordHash,
        role: ROLES.PROVIDER,
        phone: '+1 (651) 555-0124',
        city: 'Saint Paul',
        region: 'East Metro',
        onboardingCompleted: true,
      },
      {
        name: 'Jordan Mercer (EOC Lead)',
        email: 'admin@frostline.demo',
        passwordHash: demoPasswordHash,
        role: ROLES.ADMIN,
        phone: '+1 (612) 555-0100',
        city: 'Minneapolis',
        region: 'Metro Core',
        onboardingCompleted: true,
      },
    ]);

  const now = new Date();
  const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000);

  const centers = await ResourceCenter.create([
    {
      ownerId: provider1._id,
      name: 'Cedar-Riverside Warming Annex [Simulated]',
      centerType: 'warming_center',
      description: 'Simulated downtown overflow warming annex — currently at full bed capacity.',
      address: '1420 S Washington Ave, Minneapolis, MN',
      city: 'Minneapolis',
      region: 'Metro Core',
      location: { type: 'Point', coordinates: [-93.2495, 44.9718] },
      operatingStatus: 'full',
      verificationStatus: 'verified',
      isApprovedByAdmin: true,
      isSimulated: true,
      contactPhone: '+1 (612) 555-0201',
      operatingHours: '24/7 Severe Cold Protocol',
      amenities: ['Heated Lobby', 'Hot Beverages', 'Charging Stations'],
      supportedCategories: ['emergency_shelter', 'blankets', 'food_water'],
      lastVerifiedAt: hoursAgo(1),
      lastUpdatedAt: hoursAgo(0.5),
      verifiedBy: admin._id,
    },
    {
      ownerId: provider1._id,
      name: 'North Loop Municipal Warming Hub [Simulated]',
      centerType: 'overnight_shelter',
      description: 'Simulated verified municipal warming shelter with heated cots, thermal blankets, and hot meals.',
      address: '718 N 3rd St, Minneapolis, MN',
      city: 'Minneapolis',
      region: 'Metro Core',
      location: { type: 'Point', coordinates: [-93.2772, 44.9862] },
      operatingStatus: 'open',
      verificationStatus: 'verified',
      isApprovedByAdmin: true,
      isSimulated: true,
      contactPhone: '+1 (612) 555-0214',
      operatingHours: '24/7 Emergency Operations',
      amenities: ['Heated Cots', 'ADA Accessible', 'Pet Kennels', 'Hot Meals', 'Medical Triage'],
      supportedCategories: [
        'emergency_shelter',
        'blankets',
        'warm_clothing',
        'food_water',
        'heating_assistance',
      ],
      lastVerifiedAt: hoursAgo(0.5),
      lastUpdatedAt: hoursAgo(0.3),
      verifiedBy: admin._id,
    },
    {
      ownerId: provider2._id,
      name: 'St. Paul Riverfront Relief Depot [Simulated]',
      centerType: 'supply_hub',
      description: 'Simulated regional cold-weather supply hub specializing in wool blankets, parkas, and emergency rations.',
      address: '215 Kellogg Blvd W, Saint Paul, MN',
      city: 'Saint Paul',
      region: 'East Metro',
      location: { type: 'Point', coordinates: [-93.0992, 44.9445] },
      operatingStatus: 'open',
      verificationStatus: 'verified',
      isApprovedByAdmin: true,
      isSimulated: true,
      contactPhone: '+1 (651) 555-0244',
      operatingHours: '06:00 - 23:00 (24/7 on-call dispatch)',
      amenities: ['Bulk Winter Gear', 'Blanket Distribution', 'Loading Bay'],
      supportedCategories: ['blankets', 'warm_clothing', 'food_water', 'heating_assistance'],
      lastVerifiedAt: hoursAgo(1.5),
      lastUpdatedAt: hoursAgo(1),
      verifiedBy: admin._id,
    },
    {
      ownerId: provider2._id,
      name: 'Powderhorn Community Hall [Simulated]',
      centerType: 'community_hall',
      description: 'Simulated neighborhood warming refuge; awaiting fresh inventory confirmation.',
      address: '3400 15th Ave S, Minneapolis, MN',
      city: 'Minneapolis',
      region: 'Metro South',
      location: { type: 'Point', coordinates: [-93.2528, 44.9408] },
      operatingStatus: 'limited',
      verificationStatus: 'unverified',
      isApprovedByAdmin: true,
      isSimulated: true,
      contactPhone: '+1 (612) 555-0277',
      operatingHours: '08:00 - 22:00',
      amenities: ['Warm Seating', 'Coat Rack', 'Family Space'],
      supportedCategories: ['emergency_shelter', 'warm_clothing', 'food_water'],
      lastVerifiedAt: null,
      lastUpdatedAt: hoursAgo(16),
    },
    {
      ownerId: provider1._id,
      name: 'Northeast Winter Medical & Heating Post [Simulated]',
      centerType: 'medical_post',
      description: 'Simulated cold-exposure first aid clinic, portable heater bank, and overnight warming beds.',
      address: '1908 Central Ave NE, Minneapolis, MN',
      city: 'Minneapolis',
      region: 'Metro North',
      location: { type: 'Point', coordinates: [-93.2471, 45.0074] },
      operatingStatus: 'open',
      verificationStatus: 'verified',
      isApprovedByAdmin: true,
      isSimulated: true,
      contactPhone: '+1 (612) 555-0299',
      operatingHours: '24/7 Clinical & Heating Response',
      amenities: ['Cold-Exposure Triage', 'Portable Heaters', 'Warming Beds'],
      supportedCategories: ['medical_assistance', 'heating_assistance', 'emergency_shelter'],
      lastVerifiedAt: hoursAgo(0.8),
      lastUpdatedAt: hoursAgo(0.4),
      verifiedBy: admin._id,
    },
  ]);

  const [cedarAnnex, northLoopHub, stPaulDepot, powderhornHall, neMedicalPost] = centers;

  await ResourceInventory.create([
    {
      centerId: cedarAnnex._id,
      bedsTotal: 25,
      bedsAvailable: 0,
      bedsReserved: 25,
      blanketsAvailable: 6,
      clothingAvailable: 4,
      foodPacksAvailable: 8,
      waterUnitsAvailable: 15,
      heatingUnitsAvailable: 1,
      medicalKitsAvailable: 2,
      lowStockThreshold: 10,
      lastUpdatedAt: hoursAgo(0.5),
      updatedBy: provider1._id,
    },
    {
      centerId: northLoopHub._id,
      bedsTotal: 45,
      bedsAvailable: 18,
      bedsReserved: 3,
      blanketsAvailable: 64,
      clothingAvailable: 38,
      foodPacksAvailable: 90,
      waterUnitsAvailable: 140,
      heatingUnitsAvailable: 12,
      medicalKitsAvailable: 14,
      lowStockThreshold: 10,
      lastUpdatedAt: hoursAgo(0.3),
      updatedBy: provider1._id,
    },
    {
      centerId: stPaulDepot._id,
      bedsTotal: 20,
      bedsAvailable: 11,
      bedsReserved: 0,
      blanketsAvailable: 120,
      clothingAvailable: 85,
      foodPacksAvailable: 110,
      waterUnitsAvailable: 200,
      heatingUnitsAvailable: 16,
      medicalKitsAvailable: 8,
      lowStockThreshold: 12,
      lastUpdatedAt: hoursAgo(1),
      updatedBy: provider2._id,
    },
    {
      centerId: powderhornHall._id,
      bedsTotal: 18,
      bedsAvailable: 7,
      bedsReserved: 0,
      blanketsAvailable: 9,
      clothingAvailable: 14,
      foodPacksAvailable: 9,
      waterUnitsAvailable: 22,
      heatingUnitsAvailable: 2,
      medicalKitsAvailable: 2,
      lowStockThreshold: 10,
      lastUpdatedAt: hoursAgo(16),
      updatedBy: provider2._id,
    },
    {
      centerId: neMedicalPost._id,
      bedsTotal: 16,
      bedsAvailable: 9,
      bedsReserved: 0,
      blanketsAvailable: 30,
      clothingAvailable: 18,
      foodPacksAvailable: 40,
      waterUnitsAvailable: 60,
      heatingUnitsAvailable: 22,
      medicalKitsAvailable: 28,
      lowStockThreshold: 8,
      lastUpdatedAt: hoursAgo(0.4),
      updatedBy: provider1._id,
    },
  ]);

  const [vol1, vol2, vol3] = await VolunteerProfile.create([
    {
      userId: volunteer1User._id,
      availabilityStatus: 'available',
      skills: ['Winter Transport', 'Shelter Check-in', 'First Aid'],
      vehicleType: 'awd_suv',
      maxDistanceKm: 25,
      currentLocation: { type: 'Point', coordinates: [-93.268, 44.978] },
      city: 'Minneapolis',
      region: 'Metro Core',
      phone: volunteer1User.phone,
      completedCount: 14,
      isSimulated: true,
    },
    {
      userId: volunteer2User._id,
      availabilityStatus: 'available',
      skills: ['Bulk Supply Delivery', 'Portable Heater Setup'],
      vehicleType: 'van',
      maxDistanceKm: 30,
      currentLocation: { type: 'Point', coordinates: [-93.255, 44.992] },
      city: 'Minneapolis',
      region: 'Metro North',
      phone: volunteer2User.phone,
      completedCount: 19,
      isSimulated: true,
    },
    {
      userId: volunteer3User._id,
      availabilityStatus: 'busy',
      skills: ['Multilingual Outreach', 'Cold Weather Supply Run'],
      vehicleType: 'sedan',
      maxDistanceKm: 20,
      currentLocation: { type: 'Point', coordinates: [-93.105, 44.95] },
      city: 'Saint Paul',
      region: 'East Metro',
      phone: volunteer3User.phone,
      completedCount: 11,
      isSimulated: true,
    },
  ]);

  const daysAgo = (d) => new Date(now.getTime() - d * 24 * 3600 * 1000);

  const reqData = [
    {
      referenceCode: 'FL-24001',
      citizenId: citizen._id,
      category: 'emergency_shelter',
      peopleCount: 2,
      urgency: 'critical',
      status: 'matched',
      location: {
        type: 'Point',
        coordinates: [-93.254, 44.974],
        address: '1100 S 6th St, Minneapolis (Simulated Location)',
        city: 'Minneapolis',
        region: 'Metro Core',
      },
      description: 'Elderly resident and caregiver experiencing furnace failure; indoor temp dropping rapidly.',
      requiredSupplies: { blankets: 2, foodPacks: 2 },
      contactName: citizen.name,
      contactPhone: citizen.phone,
      isSimulated: true,
      createdAt: hoursAgo(0.4),
      statusTimeline: [
        { status: 'submitted', actorId: citizen._id, at: hoursAgo(0.4), note: 'Citizen submitted emergency shelter request.' },
        { status: 'matched', actorId: citizen._id, at: hoursAgo(0.39), note: 'Matched to North Loop Municipal Warming Hub.' },
      ],
    },
    {
      referenceCode: 'FL-24002',
      citizenId: citizen2._id,
      category: 'heating_assistance',
      peopleCount: 3,
      urgency: 'critical',
      status: 'escalated',
      escalatedAt: hoursAgo(0.2),
      escalationReason: 'Unresolved critical request exceeded 30-minute SLA.',
      location: {
        type: 'Point',
        coordinates: [-93.241, 45.002],
        address: '1540 Quincy St NE, Minneapolis (Simulated Location)',
        city: 'Minneapolis',
        region: 'Metro North',
      },
      description: 'Power outage on residential block; family needs portable safe heating unit and thermal blankets.',
      requiredSupplies: { blankets: 4, heatingUnits: 1 },
      contactName: citizen2.name,
      contactPhone: citizen2.phone,
      isSimulated: true,
      createdAt: hoursAgo(1.2),
      statusTimeline: [
        { status: 'submitted', actorId: citizen2._id, at: hoursAgo(1.2), note: 'Citizen submitted critical heating request.' },
        { status: 'escalated', actorId: null, at: hoursAgo(0.2), note: 'Unresolved critical request exceeded 30-minute SLA.' },
      ],
    },
    {
      referenceCode: 'FL-24003',
      citizenId: citizen2._id,
      category: 'blankets',
      peopleCount: 4,
      urgency: 'high',
      status: 'in_progress',
      assignedCenterId: stPaulDepot._id,
      assignedVolunteerId: vol3._id,
      centerAllocationStatus: 'accepted',
      location: {
        type: 'Point',
        coordinates: [-93.112, 44.948],
        address: '420 Grand Ave, Saint Paul (Simulated Location)',
        city: 'Saint Paul',
        region: 'East Metro',
      },
      description: 'Requesting thermal wool blankets and winter coats for unhoused outreach encampment.',
      requiredSupplies: { blankets: 6, warmClothing: 4 },
      contactName: citizen2.name,
      contactPhone: citizen2.phone,
      isSimulated: true,
      createdAt: hoursAgo(2.5),
      statusTimeline: [
        { status: 'submitted', actorId: citizen2._id, at: hoursAgo(2.5), note: 'Citizen submitted blanket and clothing request.' },
        { status: 'assigned', actorId: admin._id, at: hoursAgo(2.4), note: 'Assigned St. Paul Riverfront Relief Depot and Priya Nair.' },
        { status: 'accepted', actorId: volunteer3User._id, at: hoursAgo(2.2), note: 'Volunteer accepted dispatch.' },
        { status: 'in_progress', actorId: volunteer3User._id, at: hoursAgo(1.8), note: 'En route with thermal blankets and coat kits.' },
      ],
    },
    {
      referenceCode: 'FL-24004',
      citizenId: citizen._id,
      category: 'food_water',
      peopleCount: 2,
      urgency: 'medium',
      status: 'resolved',
      assignedCenterId: northLoopHub._id,
      resolvedAt: daysAgo(1),
      resolvedBy: volunteer1User._id,
      resolutionNotes: 'Delivered 4 hot meal packs and bottled water.',
      location: {
        type: 'Point',
        coordinates: [-93.275, 44.985],
        address: '620 N 4th St, Minneapolis (Simulated Location)',
        city: 'Minneapolis',
        region: 'Metro Core',
      },
      description: 'Snowed-in household requesting emergency hot meals and drinking water.',
      requiredSupplies: { foodPacks: 4, waterUnits: 6 },
      contactName: citizen.name,
      contactPhone: citizen.phone,
      isSimulated: true,
      createdAt: daysAgo(1.2),
    },
    {
      referenceCode: 'FL-24005',
      citizenId: citizen2._id,
      category: 'warm_clothing',
      peopleCount: 3,
      urgency: 'high',
      status: 'resolved',
      assignedCenterId: stPaulDepot._id,
      resolvedAt: daysAgo(2),
      resolvedBy: volunteer2User._id,
      resolutionNotes: 'Provided 3 insulated winter coat kits and gloves.',
      location: {
        type: 'Point',
        coordinates: [-93.095, 44.947],
        address: '180 E 5th St, Saint Paul (Simulated Location)',
        city: 'Saint Paul',
        region: 'East Metro',
      },
      description: 'Family displaced after pipe burst needs insulated winter jackets and boots.',
      requiredSupplies: { warmClothing: 3 },
      contactName: citizen2.name,
      contactPhone: citizen2.phone,
      isSimulated: true,
      createdAt: daysAgo(2.3),
    },
    {
      referenceCode: 'FL-24006',
      citizenId: citizen._id,
      category: 'medical_assistance',
      peopleCount: 1,
      urgency: 'high',
      status: 'resolved',
      assignedCenterId: neMedicalPost._id,
      resolvedAt: daysAgo(3),
      resolvedBy: volunteer1User._id,
      resolutionNotes: 'Transported safely to Northeast Winter Medical Post for cold-exposure care.',
      location: {
        type: 'Point',
        coordinates: [-93.249, 45.004],
        address: '1700 Monroe St NE, Minneapolis (Simulated Location)',
        city: 'Minneapolis',
        region: 'Metro North',
      },
      description: 'Individual showing early mild frostnip symptoms needs warm evaluation and dry socks.',
      requiredSupplies: { medicalKits: 1, blankets: 1 },
      contactName: citizen.name,
      contactPhone: citizen.phone,
      isSimulated: true,
      createdAt: daysAgo(3.1),
    },
  ];

  const createdRequests = await EmergencyRequest.create(reqData);

  for (const r of createdRequests) {
    if (!r.recommendedCenterId) {
      const match = await evaluateMatchesForRequest(r);
      if (match.recommended) {
        r.recommendedCenterId = match.recommended.centerId;
        r.matchScore = match.recommended.matchScore;
        r.matchExplanation = match.recommended.reason;
        r.matchBreakdown = match.recommended.scoreBreakdown;
        r.alternativeCenters = match.alternatives;
        await r.save();
      }
    }
  }

  const inProgressReq = createdRequests.find((r) => r.referenceCode === 'FL-24003');
  const activeAssignment = await Assignment.create({
    requestId: inProgressReq._id,
    volunteerId: vol3._id,
    centerId: stPaulDepot._id,
    assignedBy: admin._id,
    status: 'in_progress',
    acceptedAt: hoursAgo(2.2),
    startedAt: hoursAgo(1.8),
    progressNotes: 'Picked up 6 wool blankets and 4 coat kits from St. Paul Riverfront Relief Depot.',
  });
  vol3.activeAssignmentId = activeAssignment._id;
  await vol3.save();

  await ActivityLog.create([
    {
      actorId: admin._id,
      actorRole: 'admin',
      actorName: admin.name,
      action: 'SYSTEM_SEEDED',
      entityType: 'system',
      summary: 'Initialized simulated Minneapolis–Saint Paul winter emergency coordination dataset.',
    },
    {
      actorId: citizen._id,
      actorRole: 'citizen',
      actorName: citizen.name,
      action: 'REQUEST_CREATED',
      entityType: 'request',
      entityId: createdRequests[0]._id,
      summary: 'Submitted critical shelter request FL-24001; Frostline matched North Loop Hub over full closer annex.',
    },
    {
      actorId: volunteer3User._id,
      actorRole: 'volunteer',
      actorName: volunteer3User.name,
      action: 'ASSISTANCE_IN_PROGRESS',
      entityType: 'assignment',
      entityId: activeAssignment._id,
      summary: 'Priya Nair dispatch en route with thermal blankets for FL-24003.',
    },
  ]);

  await Notification.create([
    {
      userId: admin._id,
      title: 'Escalation Alert: FL-24002',
      message: 'Critical heating request in Metro North exceeded SLA and requires dispatch.',
      type: 'escalation',
      relatedRequestId: createdRequests[1]._id,
    },
    {
      userId: citizen._id,
      title: 'Warming Center Matched: FL-24001',
      message: 'North Loop Municipal Warming Hub matched (18 beds available, verified stock).',
      type: 'match',
      relatedRequestId: createdRequests[0]._id,
    },
  ]);

  console.log('[Frostline Seed] Seed completed successfully.');
  console.log('Demo Accounts (Password: FrostlineDemo!2026):');
  console.log('  Citizen:   citizen@frostline.demo');
  console.log('  Volunteer: volunteer@frostline.demo');
  console.log('  Provider:  provider@frostline.demo');
  console.log('  Admin EOC: admin@frostline.demo');

  await mongoose.disconnect();
}

seedDatabase().catch((err) => {
  console.error('[Frostline Seed] Error:', err);
  process.exit(1);
});
