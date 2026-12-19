/**
 * Repeatable seed: wipes all tables, then creates
 *   1 admin, 10 riders (with locations), 5 stores (Nagpur), 200 orders in every status.
 * Run with:  npm run seed
 */
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/config/prisma.js';

const ADMIN = { name: 'Operations Admin', email: 'admin@beram.com', password: 'Admin@123' };
const RIDER_PASSWORD = 'Rider@123';

const STORES = [
  ['Fresh Basket Grocers', 'Dharampeth, Nagpur', 21.1383, 79.065],
  ['Spice Route Kitchen', 'Sitabuldi, Nagpur', 21.1466, 79.0849],
  ['Orange City Mart', 'Sadar, Nagpur', 21.1612, 79.0838],
  ['Zingaro Bites', 'Manish Nagar, Nagpur', 21.0998, 79.0668],
  ['Metro Daily Needs', 'Pratap Nagar, Nagpur', 21.121, 79.054],
];
const RIDER_NAMES = ['Rohan Deshmukh', 'Aarav Patil', 'Imran Sheikh', 'Sneha Kulkarni', 'Vikram Raut', 'Priya Joshi', 'Sagar Bhoyar', 'Neha Wankhede', 'Amit Thakre', 'Kavita Meshram'];
const CUSTOMERS = ['Ananya Sharma', 'Rahul Verma', 'Meera Iyer', 'Karan Gupta', 'Pooja Nair', 'Sanjay Bhosale', 'Divya Menon', 'Arjun Reddy', 'Fatima Khan', 'Nikhil Jain', 'Swati Pawar', 'Harsh Agrawal', 'Ritika Dubey', 'Yash Gawande', 'Tanvi Kale'];

// Nagpur bounding box used for random customer / rider positions
const rand = (min, max) => min + Math.random() * (max - min);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const round6 = (n) => Math.round(n * 1e6) / 1e6;
const point = () => ({ latitude: round6(rand(21.09, 21.17)), longitude: round6(rand(79.04, 79.11)) });
const minutes = (n) => n * 60 * 1000;
const amount = () => Math.round(rand(150, 2500) * 100) / 100;

export async function seedDatabase() {
  console.log('Seeding…');
  await prisma.$transaction([
    prisma.order.deleteMany(),
    prisma.riderLocation.deleteMany(),
    prisma.user.deleteMany(),
    prisma.store.deleteMany(),
  ]);
  await prisma.$executeRaw`ALTER SEQUENCE "Order_id_seq" RESTART WITH 1`;
  await prisma.$executeRaw`ALTER SEQUENCE "User_id_seq" RESTART WITH 1`;
  await prisma.$executeRaw`ALTER SEQUENCE "Store_id_seq" RESTART WITH 1`;

  const adminHash = await bcrypt.hash(ADMIN.password, 10);
  const riderHash = await bcrypt.hash(RIDER_PASSWORD, 10);
  await prisma.user.create({ data: { name: ADMIN.name, email: ADMIN.email, password: adminHash, role: 'ADMIN' } });

  const stores = [];
  for (const [name, address, latitude, longitude] of STORES) stores.push(await prisma.store.create({ data: { name, address, latitude, longitude } }));

  const riders = [];
  for (let i = 0; i < RIDER_NAMES.length; i++) {
    const pos = point();
    riders.push(
      await prisma.user.create({
        data: { name: RIDER_NAMES[i], email: `rider${i + 1}@beram.com`, password: riderHash, role: 'RIDER', location: { create: pos } },
        include: { location: true },
      })
    );
  }

  const now = Date.now();
  const base = () => ({ customerName: pick(CUSTOMERS), customerLatitude: point().latitude, customerLongitude: point().longitude, amount: amount() });
  const orders = [];

  // --- Delivered (120): spread over the last 7 days, timestamps strictly increasing ---
  for (let i = 0; i < 120; i++) {
    const store = pick(stores);
    const createdAt = new Date(now - rand(30, 7 * 24 * 60) * 60000);
    const acceptedAt = new Date(+createdAt + minutes(rand(0.3, 1.5)));
    const assignedAt = new Date(+acceptedAt + 1000);
    const pickedUpAt = new Date(+assignedAt + minutes(rand(5, 14)));
    const deliveredAt = new Date(+pickedUpAt + minutes(rand(8, 24)));
    orders.push({ ...base(), storeId: store.id, riderId: pick(riders).id, status: 'delivered', createdAt, acceptedAt, assignedAt, pickedUpAt, deliveredAt });
  }
  // --- Cancelled (50): auto-timeout (never accepted) or admin-cancelled after acceptance ---
  for (let i = 0; i < 50; i++) {
    const createdAt = new Date(now - rand(10, 7 * 24 * 60) * 60000);
    if (i % 3 === 0) {
      const acceptedAt = new Date(+createdAt + minutes(1));
      orders.push({ ...base(), storeId: pick(stores).id, status: 'cancelled', createdAt, acceptedAt, cancelledAt: new Date(+acceptedAt + minutes(rand(1, 4))), cancelReason: 'admin' });
    } else {
      orders.push({ ...base(), storeId: pick(stores).id, status: 'cancelled', createdAt, cancelledAt: new Date(+createdAt + minutes(2)), cancelReason: i % 3 === 1 ? 'auto_timeout' : 'admin' });
    }
  }

  // --- Active orders: 10 riders, max 2 each ---
  // riders[0..3] carry one picked_up order, riders[4..7] carry one rider_assigned order,
  // riders[0] and riders[4] carry a second rider_assigned order (2 active = at capacity).
  const activeSpecs = [
    ...[0, 1, 2, 3].map((r) => ({ r, status: 'picked_up' })),
    ...[4, 5, 6, 7].map((r) => ({ r, status: 'rider_assigned' })),
    { r: 0, status: 'rider_assigned' },
    { r: 4, status: 'rider_assigned' },
  ];
  const locationUpdates = [];
  for (const spec of activeSpecs) {
    const store = pick(stores);
    const rider = riders[spec.r];
    const assignedAt = new Date(now - minutes(rand(1, 5)) - (spec.status === 'picked_up' ? minutes(6) : 0));
    const acceptedAt = new Date(+assignedAt - 1000);
    const createdAt = new Date(+acceptedAt - minutes(1));
    const o = { ...base(), storeId: store.id, riderId: rider.id, status: spec.status, createdAt, acceptedAt, assignedAt };
    if (spec.status === 'picked_up') {
      o.pickedUpAt = new Date(+assignedAt + minutes(2));
      // a rider carrying food starts the simulation at the store they just left
      locationUpdates.push({ riderId: rider.id, latitude: store.latitude, longitude: store.longitude });
    }
    orders.push(o);
  }
  // --- Accepted (2): waiting for the dispatcher, which assigns the nearest free rider shortly after start ---
  for (let i = 0; i < 2; i++) {
    const createdAt = new Date(now - minutes(0.5));
    orders.push({ ...base(), storeId: pick(stores).id, status: 'accepted', createdAt, acceptedAt: new Date(now - 5000) });
  }
  // --- Placed (fills up to 200): fresh orders awaiting the admin. NOTE: they auto-cancel after 2 min. ---
  const placedCount = 200 - orders.length;
  for (let i = 0; i < placedCount; i++) orders.push({ ...base(), storeId: pick(stores).id, status: 'placed', createdAt: new Date(now - i * 1000) });

  // insert oldest first so ids roughly follow creation time
  orders.sort((a, b) => a.createdAt - b.createdAt);
  await prisma.$transaction([
    ...orders.map((data) => prisma.order.create({ data })),
    ...locationUpdates.map((l) => prisma.riderLocation.update({ where: { riderId: l.riderId }, data: { latitude: l.latitude, longitude: l.longitude } })),
  ]);

  const counts = await prisma.order.groupBy({ by: ['status'], _count: { _all: true } });
  console.log('Seeded:', { stores: stores.length, riders: riders.length, orders: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) });
  console.log(`\nAdmin  : ${ADMIN.email} / ${ADMIN.password}\nRiders : rider1@beram.com … rider10@beram.com / ${RIDER_PASSWORD}`);
}

// Run directly (`npm run seed`) → seed, then close the connection. Imported by the server → just export.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedDatabase()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
