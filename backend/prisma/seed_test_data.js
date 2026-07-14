const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

const firstNames = [
  'Aarav', 'Vihaan', 'Vivaan', 'Kabir', 'Sai', 'Reyansh', 'Krishna', 'Ishaan', 'Atharv', 'Aditya',
  'Shaurya', 'Arjun', 'Aryan', 'Dhruv', 'Ritvik', 'Rohan', 'Sameer', 'Yash', 'Kunal', 'Amit',
  'Rahul', 'Vikas', 'Abhishek', 'Akash', 'Manish', 'Sanjay', 'Suresh', 'Ramesh', 'Anil', 'Sunil',
  'Rajesh', 'Harish', 'Maresh', 'Dinesh', 'Mahesh', 'Umesh', 'Rakesh', 'Vikram', 'Vijay', 'Ajay',
  'Dev', 'Raj', 'Karan', 'Sumit', 'Gaurav', 'Saurabh', 'Nitin', 'Alok', 'Piyush', 'Mayank'
];

const lastNames = [
  'Pawar', 'Chavan', 'Shinde', 'Thorat', 'More', 'Singh', 'Sharma', 'Patel', 'Verma', 'Gupta',
  'Kumar', 'Joshi', 'Mehta', 'Shah', 'Rao', 'Nair', 'Pillai', 'Iyer', 'Reddy', 'Chaudhary',
  'Prasad', 'Mishra', 'Trivedi', 'Pandey', 'Das', 'Bose', 'Mukherjee', 'Chatterjee', 'Sen', 'Dutta'
];

const branches = ['Computer Eng.', 'Information Tech.', 'Electronics Eng.', 'Mechanical Eng.', 'Civil Eng.'];

const generateGroupCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

async function main() {
  console.log('Resetting student and group data...');
  
  // Wipe existing tables (except hostels)
  await prisma.activityLog.deleteMany({});
  await prisma.vacateRequest.deleteMany({});
  await prisma.waitingList.deleteMany({});
  await prisma.allocation.deleteMany({});
  await prisma.roomPreference.deleteMany({});
  await prisma.joinRequest.deleteMany({});
  await prisma.groupInvitation.deleteMany({});
  await prisma.groupMember.deleteMany({});
  await prisma.group.deleteMany({});
  await prisma.student.deleteMany({});

  // Reset PostgreSQL auto-increment sequences to start from 1
  const sequences = [
    'students_id_seq',
    'groups_id_seq',
    'room_preferences_id_seq',
    'allocations_id_seq',
    'waiting_list_id_seq',
    'vacate_requests_id_seq',
    'activity_log_id_seq',
    'join_requests_id_seq',
    'group_invitations_id_seq'
  ];
  for (const seq of sequences) {
    try {
      await prisma.$executeRawUnsafe(`ALTER SEQUENCE "${seq}" RESTART WITH 1;`);
    } catch (err) {
      // Ignore sequence restart errors
    }
  }

  // Re-seed Admin User
  const adminEmail = 'admin@hostel.com';
  const adminPasswordHash = await bcrypt.hash('admin1234', 10);
  await prisma.student.create({
    data: {
      name: 'Admin',
      email: adminEmail,
      passwordHash: adminPasswordHash,
      cgpa: 10.0,
      branch: 'Admin',
      role: 'admin'
    }
  });
  console.log('Admin user recreated successfully.');

  // Re-enable rooms
  await prisma.room.updateMany({
    data: { status: 'available' }
  });

  // Purge old Girls Hostel A if it exists
  const girlsHostel = await prisma.hostel.findFirst({
    where: { name: 'Girls Hostel A' }
  });
  if (girlsHostel) {
    await prisma.room.deleteMany({
      where: { hostelId: girlsHostel.id }
    });
    await prisma.hostel.delete({
      where: { id: girlsHostel.id }
    });
    console.log('Purged old Girls Hostel A from database.');
  }

  const hostels = await prisma.hostel.findMany();
  const rooms = await prisma.room.findMany();

  if (hostels.length === 0 || rooms.length === 0) {
    console.error('Error: Please run "npx prisma db seed" first to seed hostels and rooms.');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash('student123', 10);
  const studentsToCreate = [];
  const credentialsList = [];

  // Generate 88 students
  console.log('Generating 88 student records with Indian names...');
  let nameIndex = 0;
  for (let i = 0; i < 88; i++) {
    const fName = firstNames[i % firstNames.length];
    const lName = lastNames[Math.floor(i / firstNames.length) % lastNames.length];
    const name = `${fName} ${lName} ${i + 1}`; // unique suffix
    const email = `${fName.toLowerCase()}.${lName.toLowerCase()}.${i + 1}@hostel.com`;
    
    // CGPA between 6.50 and 9.90
    const cgpa = parseFloat((6.5 + Math.random() * 3.4).toFixed(2));
    const branch = branches[i % branches.length];

    studentsToCreate.push({
      name,
      email,
      passwordHash,
      cgpa,
      branch,
      role: 'student'
    });

    credentialsList.push({ name, email, password: 'student123', cgpa });
  }

  // Batch insert students
  await prisma.student.createMany({
    data: studentsToCreate
  });

  // Fetch created students from DB to get their IDs
  const dbStudents = await prisma.student.findMany({
    where: { role: 'student' },
    orderBy: { id: 'asc' }
  });

  console.log('Forming complete and incomplete groups...');

  // 1. Create 16 Complete Groups of 4 (64 students)
  // These groups will submit room preferences
  let studentOffset = 0;
  for (let g = 0; g < 16; g++) {
    const groupStudents = dbStudents.slice(studentOffset, studentOffset + 4);
    studentOffset += 4;

    // Elect leader: highest CGPA, tiebreak lower ID
    const sorted = [...groupStudents].sort((a, b) => {
      const cgpaA = parseFloat(a.cgpa);
      const cgpaB = parseFloat(b.cgpa);
      if (cgpaB !== cgpaA) return cgpaB - cgpaA;
      return a.id - b.id;
    });
    const leaderId = sorted[0].id;
    const groupCode = generateGroupCode();

    const group = await prisma.group.create({
      data: {
        groupCode,
        leaderId,
        status: 'PREFERENCES_SUBMITTED'
      }
    });

    // Create memberships
    for (const s of groupStudents) {
      await prisma.groupMember.create({
        data: {
          groupId: group.id,
          studentId: s.id
        }
      });
    }

    // Assign 3 random preferences
    const shuffledRooms = [...rooms].sort(() => 0.5 - Math.random());
    const preferredRooms = shuffledRooms.slice(0, 3);
    for (let pIdx = 0; pIdx < preferredRooms.length; pIdx++) {
      await prisma.roomPreference.create({
        data: {
          groupId: group.id,
          roomId: preferredRooms[pIdx].id,
          preferenceOrder: pIdx + 1
        }
      });
    }
  }

  // 2. Create 4 incomplete groups of 3 (12 students, total offset reaches 64 + 12 = 76)
  for (let g = 0; g < 4; g++) {
    const groupStudents = dbStudents.slice(studentOffset, studentOffset + 3);
    studentOffset += 3;

    const leaderId = groupStudents[0].id;
    const groupCode = generateGroupCode();

    const group = await prisma.group.create({
      data: {
        groupCode,
        leaderId,
        status: 'FORMING'
      }
    });

    for (const s of groupStudents) {
      await prisma.groupMember.create({
        data: {
          groupId: group.id,
          studentId: s.id
        }
      });
    }
  }

  // 3. Create 3 incomplete groups of 2 (6 students, total offset reaches 76 + 6 = 82)
  for (let g = 0; g < 3; g++) {
    const groupStudents = dbStudents.slice(studentOffset, studentOffset + 2);
    studentOffset += 2;

    const leaderId = groupStudents[0].id;
    const groupCode = generateGroupCode();

    const group = await prisma.group.create({
      data: {
        groupCode,
        leaderId,
        status: 'FORMING'
      }
    });

    for (const s of groupStudents) {
      await prisma.groupMember.create({
        data: {
          groupId: group.id,
          studentId: s.id
        }
      });
    }
  }

  // The remaining 6 students (offset 82 to 88) will remain ungrouped in the database.
  console.log(`Ungrouped student IDs allocated starting from index ${studentOffset}`);

  console.log('\nSeeding completed successfully!');
  console.log('--------------------------------------------------');
  console.log(`Total students created: 88 (all password: "student123")`);
  console.log(`Complete Groups of 4 (PREFERENCES_SUBMITTED): 16`);
  console.log(`Incomplete Groups of 3 (FORMING): 4`);
  console.log(`Incomplete Groups of 2 (FORMING): 3`);
  console.log(`Ungrouped Students: 6`);
  console.log('--------------------------------------------------\n');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
