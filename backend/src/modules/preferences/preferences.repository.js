const prisma = require('../../config/prisma');

const findPreferencesByGroupId = async (groupId) => {
  return prisma.roomPreference.findMany({
    where: { groupId },
    orderBy: {
      preferenceOrder: 'asc'
    },
    include: {
      room: {
        include: {
          hostel: true
        }
      }
    }
  });
};

const findRoomsByIds = async (ids) => {
  return prisma.room.findMany({
    where: {
      id: { in: ids }
    }
  });
};

const createPreferences = async (groupId, roomIds) => {
  return prisma.$transaction(async (tx) => {
    await tx.roomPreference.deleteMany({
      where: { groupId }
    });

    const data = roomIds.map((roomId, index) => ({
      groupId,
      roomId,
      preferenceOrder: index + 1
    }));

    await tx.roomPreference.createMany({
      data
    });

    await tx.group.update({
      where: { id: groupId },
      data: {
        status: 'PREFERENCES_SUBMITTED'
      }
    });
  });
};

module.exports = {
  findPreferencesByGroupId,
  findRoomsByIds,
  createPreferences
};
