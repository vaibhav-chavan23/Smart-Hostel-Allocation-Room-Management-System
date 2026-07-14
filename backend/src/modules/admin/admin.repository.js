const prisma = require('../../config/prisma');

const getAllStudents = async () => {
  const students = await prisma.student.findMany({
    where: {
      role: 'student'
    },
    include: {
      memberships: {
        include: {
          group: true
        }
      }
    }
  });

  return students.map(student => {
    const { passwordHash, memberships, ...rest } = student;
    const groupCode = (memberships && memberships.length > 0) ? memberships[0].group.groupCode : null;
    return {
      ...rest,
      groupCode
    };
  });
};

const getAllGroups = async () => {
  const groups = await prisma.group.findMany({
    include: {
      leader: {
        select: {
          name: true,
          cgpa: true
        }
      },
      _count: {
        select: {
          members: true
        }
      }
    }
  });

  return groups.map(g => ({
    id: g.id,
    groupCode: g.groupCode,
    leaderName: g.leader ? g.leader.name : null,
    leaderCgpa: g.leader ? g.leader.cgpa : null,
    memberCount: g._count.members,
    status: g.status,
    createdAt: g.createdAt
  }));
};

const getAllRooms = async () => {
  const rooms = await prisma.room.findMany({
    include: {
      hostel: {
        select: {
          name: true
        }
      }
    },
    orderBy: [
      { hostelId: 'asc' },
      { roomNumber: 'asc' }
    ]
  });

  return rooms.map(r => ({
    id: r.id,
    hostelName: r.hostel.name,
    roomNumber: r.roomNumber,
    capacity: r.capacity,
    status: r.status
  }));
};

const getWaitingList = async () => {
  const list = await prisma.waitingList.findMany({
    orderBy: { position: 'asc' },
    include: {
      group: {
        include: {
          leader: {
            select: {
              name: true,
              cgpa: true
            }
          }
        }
      }
    }
  });

  return list.map(w => ({
    id: w.id,
    position: w.position,
    groupCode: w.group.groupCode,
    leaderName: w.group.leader ? w.group.leader.name : null,
    leaderCgpa: w.group.leader ? w.group.leader.cgpa : null,
    addedAt: w.addedAt
  }));
};

const getStats = async () => {
  const totalStudents = await prisma.student.count({
    where: { role: 'student' }
  });

  const totalGroups = await prisma.group.count();
  const totalRooms = await prisma.room.count();
  const allocatedGroups = await prisma.group.count({
    where: { status: 'ALLOCATED' }
  });
  const waitingGroups = await prisma.group.count({
    where: { status: 'WAITING' }
  });

  return {
    totalStudents,
    totalGroups,
    totalRooms,
    allocatedGroups,
    waitingGroups
  };
};

const getRecentActivity = async () => {
  return prisma.activityLog.findMany({
    take: 20,
    orderBy: {
      createdAt: 'desc'
    }
  });
};

module.exports = {
  getAllStudents,
  getAllGroups,
  getAllRooms,
  getWaitingList,
  getStats,
  getRecentActivity
};
