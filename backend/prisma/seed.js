const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // 1. Seed Admin User
  const adminEmail = 'admin@hostel.com';
  const existingAdmin = await prisma.student.findUnique({
    where: { email: adminEmail }
  });

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash('admin1234', 10);
    await prisma.student.create({
      data: {
        name: 'Admin',
        email: adminEmail,
        passwordHash,
        cgpa: 10.0,
        branch: 'Admin',
        role: 'admin'
      }
    });
    console.log('Admin user created successfully.');
  } else {
    console.log('Admin user already exists.');
  }

  // 2. Seed Hostels and Rooms
  const hostelsToSeed = [
    { name: 'Boys Hostel A', gender: 'male' },
    { name: 'Boys Hostel B', gender: 'male' },
    { name: 'Boys Hostel C', gender: 'male' }
  ];

  for (const h of hostelsToSeed) {
    let hostel = await prisma.hostel.findUnique({
      where: { name: h.name }
    });

    if (!hostel) {
      hostel = await prisma.hostel.create({
        data: h
      });
      console.log(`Created hostel: ${hostel.name}`);
    } else {
      console.log(`Hostel already exists: ${hostel.name}`);
    }

    for (let rNum = 101; rNum <= 110; rNum++) {
      const roomNumberString = rNum.toString();
      
      const existingRoom = await prisma.room.findUnique({
        where: {
          hostelId_roomNumber: {
            hostelId: hostel.id,
            roomNumber: roomNumberString
          }
        }
      });

      if (!existingRoom) {
        await prisma.room.create({
          data: {
            hostelId: hostel.id,
            roomNumber: roomNumberString,
            capacity: 4,
            status: 'available'
          }
        });
      }
    }
    console.log(`Seeded rooms 101-110 for ${hostel.name}`);
  }

  console.log('Database seeding completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
