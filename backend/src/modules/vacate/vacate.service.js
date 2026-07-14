const prisma = require('../../config/prisma');
const vacateRepository = require('./vacate.repository');
const groupsRepository = require('../groups/groups.repository');
const AppError = require('../../utils/AppError');

const submitVacateRequest = async (studentId, reason) => {
  const group = await groupsRepository.getGroupByStudentId(studentId);
  if (!group) {
    throw new AppError('You are not in a group', 404, 'NOT_FOUND');
  }

  if (group.status !== 'ALLOCATED') {
    throw new AppError('Only groups with allocated rooms can submit vacate requests', 422, 'BUSINESS_RULE_ERROR');
  }

  const existingRequest = await prisma.vacateRequest.findFirst({
    where: {
      groupId: group.id,
      status: 'pending'
    }
  });

  if (existingRequest) {
    throw new AppError('You already have a pending vacate request', 422, 'BUSINESS_RULE_ERROR');
  }

  return vacateRepository.createRequest({
    groupId: group.id,
    requestedBy: studentId,
    reason
  });
};

const approveVacateRequest = async (requestId) => {
  const request = await vacateRepository.findRequestById(requestId);
  if (!request) {
    throw new AppError('Vacate request not found', 404, 'NOT_FOUND');
  }

  if (request.status !== 'pending') {
    throw new AppError('Vacate request is not pending', 422, 'BUSINESS_RULE_ERROR');
  }

  const groupId = request.groupId;

  await prisma.$transaction(async (tx) => {
    const allocation = await tx.allocation.findUnique({
      where: { groupId }
    });

    if (!allocation) {
      throw new AppError('No room allocation found for this group', 404, 'NOT_FOUND');
    }

    const roomId = allocation.roomId;

    const room = await tx.room.findUnique({
      where: { id: roomId },
      include: { hostel: true }
    });

    await tx.allocation.delete({
      where: { groupId }
    });

    await tx.room.update({
      where: { id: roomId },
      data: { status: 'available' }
    });

    await tx.group.update({
      where: { id: groupId },
      data: { status: 'FORMING' }
    });

    const roomName = room ? `${room.hostel.name} - Room ${room.roomNumber}` : `Room ID ${roomId}`;
    await tx.activityLog.create({
      data: {
        eventType: 'VACATE_APPROVE',
        description: `Vacate Request Approved — Room [${roomName}] freed`
      }
    });

    const firstWaiting = await tx.waitingList.findFirst({
      orderBy: { position: 'asc' },
      include: { group: true }
    });

    if (firstWaiting) {
      const waitingGroupId = firstWaiting.groupId;
      const removedPosition = firstWaiting.position;

      await tx.allocation.create({
        data: {
          groupId: waitingGroupId,
          roomId,
          allocatedBy: 'system'
        }
      });

      await tx.room.update({
        where: { id: roomId },
        data: { status: 'allocated' }
      });

      await tx.group.update({
        where: { id: waitingGroupId },
        data: { status: 'ALLOCATED' }
      });

      await tx.waitingList.delete({
        where: { groupId: waitingGroupId }
      });

      await tx.waitingList.updateMany({
        where: {
          position: { gt: removedPosition }
        },
        data: {
          position: {
            decrement: 1
          }
        }
      });

      await tx.activityLog.create({
        data: {
          eventType: 'PROMOTION',
          description: `Waiting Group [${firstWaiting.group.groupCode}] Promoted to Room [${room ? room.roomNumber : roomId}]`
        }
      });
    }

    await tx.vacateRequest.update({
      where: { id: requestId },
      data: {
        status: 'approved',
        resolvedAt: new Date()
      }
    });
  }, {
    timeout: 30000
  });

  return { message: 'Vacate request approved successfully' };
};

const rejectVacateRequest = async (requestId) => {
  const request = await vacateRepository.findRequestById(requestId);
  if (!request) {
    throw new AppError('Vacate request not found', 404, 'NOT_FOUND');
  }

  if (request.status !== 'pending') {
    throw new AppError('Vacate request is not pending', 422, 'BUSINESS_RULE_ERROR');
  }

  await vacateRepository.rejectRequest(requestId);
  return { message: 'Vacate request rejected successfully' };
};

module.exports = {
  submitVacateRequest,
  approveVacateRequest,
  rejectVacateRequest
};
