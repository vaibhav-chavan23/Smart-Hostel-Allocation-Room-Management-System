const prisma = require('../../config/prisma');

const getEligibleGroups = async () => {
  const groups = await prisma.group.findMany({
    where: { status: 'PREFERENCES_SUBMITTED' },
    include: {
      leader: true
    }
  });

  // Sort by leader CGPA DESC, then group.id ASC
  groups.sort((a, b) => {
    const cgpaA = parseFloat(a.leader.cgpa);
    const cgpaB = parseFloat(b.leader.cgpa);
    if (cgpaB !== cgpaA) {
      return cgpaB - cgpaA;
    }
    return a.id - b.id;
  });

  return groups;
};

const getPreferencesForGroup = async (groupId) => {
  return prisma.roomPreference.findMany({
    where: { groupId },
    orderBy: { preferenceOrder: 'asc' },
    include: {
      room: true
    }
  });
};

const isRoomAvailable = async (roomId) => {
  const room = await prisma.room.findUnique({
    where: { id: roomId }
  });
  return room ? room.status === 'available' : false;
};

const allocateRoom = async ({ groupId, roomId }, tx = prisma) => {
  await tx.allocation.create({
    data: {
      groupId,
      roomId,
      allocatedBy: 'system'
    }
  });

  await tx.room.update({
    where: { id: roomId },
    data: { status: 'allocated' }
  });

  await tx.group.update({
    where: { id: groupId },
    data: { status: 'ALLOCATED' }
  });
};

const addToWaitingList = async (groupId, position, tx = prisma) => {
  await tx.waitingList.create({
    data: {
      groupId,
      position
    }
  });

  await tx.group.update({
    where: { id: groupId },
    data: { status: 'WAITING' }
  });
};

const getMaxWaitingPosition = async (tx = prisma) => {
  const result = await tx.waitingList.aggregate({
    _max: {
      position: true
    }
  });
  return result._max.position || 0;
};

const getAllocationByGroupId = async (groupId) => {
  return prisma.allocation.findUnique({
    where: { groupId },
    include: {
      room: {
        include: {
          hostel: true
        }
      }
    }
  });
};

const getWaitingPositionByGroupId = async (groupId) => {
  return prisma.waitingList.findUnique({
    where: { groupId }
  });
};

const getAllAllocations = async () => {
  return prisma.allocation.findMany({
    include: {
      group: {
        include: {
          leader: {
            select: {
              name: true,
              email: true,
              cgpa: true,
              branch: true
            }
          }
        }
      },
      room: {
        include: {
          hostel: true
        }
      }
    }
  });
};

const logActivity = async (eventType, description, tx = prisma) => {
  return tx.activityLog.create({
    data: {
      eventType,
      description
    }
  });
};

module.exports = {
  getEligibleGroups,
  getPreferencesForGroup,
  isRoomAvailable,
  allocateRoom,
  addToWaitingList,
  getMaxWaitingPosition,
  getAllocationByGroupId,
  getWaitingPositionByGroupId,
  getAllAllocations,
  logActivity
};
