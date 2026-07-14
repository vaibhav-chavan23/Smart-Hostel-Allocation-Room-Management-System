const prisma = require('../../config/prisma');

const createRequest = async ({ groupId, requestedBy, reason }) => {
  return prisma.vacateRequest.create({
    data: {
      groupId,
      requestedBy,
      reason,
      status: 'pending'
    }
  });
};

const findPendingRequests = async () => {
  return prisma.vacateRequest.findMany({
    where: { status: 'pending' },
    include: {
      group: {
        include: {
          allocation: {
            include: {
              room: {
                include: {
                  hostel: true
                }
              }
            }
          }
        }
      },
      student: {
        select: {
          id: true,
          name: true,
          email: true,
          branch: true,
          cgpa: true
        }
      }
    }
  });
};

const findRequestById = async (id) => {
  return prisma.vacateRequest.findUnique({
    where: { id },
    include: {
      group: {
        include: {
          allocation: {
            include: {
              room: {
                include: {
                  hostel: true
                }
              }
            }
          }
        }
      }
    }
  });
};

const approveRequest = async (id, tx = prisma) => {
  return tx.vacateRequest.update({
    where: { id },
    data: {
      status: 'approved',
      resolvedAt: new Date()
    }
  });
};

const rejectRequest = async (id, tx = prisma) => {
  return tx.vacateRequest.update({
    where: { id },
    data: {
      status: 'rejected',
      resolvedAt: new Date()
    }
  });
};

const getFirstWaitingGroup = async (tx = prisma) => {
  return tx.waitingList.findFirst({
    orderBy: { position: 'asc' },
    include: {
      group: true
    }
  });
};

const removeFromWaitingList = async (groupId, tx = prisma) => {
  return tx.waitingList.delete({
    where: { groupId }
  });
};

const decrementWaitingPositions = async (afterPosition, tx = prisma) => {
  return tx.waitingList.updateMany({
    where: {
      position: { gt: afterPosition }
    },
    data: {
      position: {
        decrement: 1
      }
    }
  });
};

const freeRoom = async (roomId, tx = prisma) => {
  return tx.room.update({
    where: { id: roomId },
    data: { status: 'available' }
  });
};

const deleteAllocation = async (groupId, tx = prisma) => {
  return tx.allocation.delete({
    where: { groupId }
  });
};

const updateGroupStatus = async (groupId, status, tx = prisma) => {
  return tx.group.update({
    where: { id: groupId },
    data: { status }
  });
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

const logActivity = async (eventType, description, tx = prisma) => {
  return tx.activityLog.create({
    data: {
      eventType,
      description
    }
  });
};

module.exports = {
  createRequest,
  findPendingRequests,
  findRequestById,
  approveRequest,
  rejectRequest,
  getFirstWaitingGroup,
  removeFromWaitingList,
  decrementWaitingPositions,
  freeRoom,
  deleteAllocation,
  updateGroupStatus,
  allocateRoom,
  logActivity
};
