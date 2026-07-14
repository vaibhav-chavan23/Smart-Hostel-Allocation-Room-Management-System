const prisma = require('../../config/prisma');
const allocationsRepository = require('./allocations.repository');
const groupsRepository = require('../groups/groups.repository');
const AppError = require('../../utils/AppError');

const runAllocation = async () => {
  const eligibleGroups = await allocationsRepository.getEligibleGroups();
  
  let allocatedCount = 0;
  let waitingCount = 0;
  const allocatedRoomIds = new Set();

  await prisma.$transaction(async (tx) => {
    let maxWaitingPos = await allocationsRepository.getMaxWaitingPosition(tx);

    for (const group of eligibleGroups) {
      const preferences = await tx.roomPreference.findMany({
        where: { groupId: group.id },
        orderBy: { preferenceOrder: 'asc' },
        include: { room: true }
      });

      let allocated = false;
      for (const pref of preferences) {
        const room = pref.room;
        const freshRoom = await tx.room.findUnique({
          where: { id: room.id }
        });

        if (freshRoom && freshRoom.status === 'available' && !allocatedRoomIds.has(freshRoom.id)) {
          await tx.allocation.create({
            data: {
              groupId: group.id,
              roomId: freshRoom.id,
              allocatedBy: 'system'
            }
          });

          await tx.room.update({
            where: { id: freshRoom.id },
            data: { status: 'allocated' }
          });

          await tx.group.update({
            where: { id: group.id },
            data: { status: 'ALLOCATED' }
          });

          allocatedRoomIds.add(freshRoom.id);
          
          await tx.activityLog.create({
            data: {
              eventType: 'ALLOCATION',
              description: `Group [${group.groupCode}] Allocated Room [${freshRoom.roomNumber}]`
            }
          });

          allocatedCount++;
          allocated = true;
          break;
        }
      }

      if (!allocated) {
        maxWaitingPos++;
        await tx.waitingList.create({
          data: {
            groupId: group.id,
            position: maxWaitingPos
          }
        });

        await tx.group.update({
          where: { id: group.id },
          data: { status: 'WAITING' }
        });

        await tx.activityLog.create({
          data: {
            eventType: 'WAITING_LIST',
            description: `Group [${group.groupCode}] Added to Waiting List`
          }
        });

        waitingCount++;
      }
    }

    await tx.activityLog.create({
      data: {
        eventType: 'ALLOCATION_RUN',
        description: `Allocation Run Completed. Allocated: ${allocatedCount}, Waiting: ${waitingCount}`
      }
    });
  }, {
    timeout: 60000
  });

  return { allocatedCount, waitingCount };
};

const getMyResult = async (studentId) => {
  const group = await groupsRepository.getGroupByStudentId(studentId);
  if (!group) {
    throw new AppError('You are not in a group', 404, 'NOT_FOUND');
  }

  if (group.status === 'ALLOCATED') {
    const allocation = await allocationsRepository.getAllocationByGroupId(group.id);
    const vacateRequest = await prisma.vacateRequest.findFirst({
      where: { groupId: group.id },
      orderBy: { requestedAt: 'desc' }
    });
    return {
      status: 'ALLOCATED',
      allocation,
      vacateRequest
    };
  }

  if (group.status === 'WAITING') {
    const waitingEntry = await allocationsRepository.getWaitingPositionByGroupId(group.id);
    return {
      status: 'WAITING',
      position: waitingEntry ? waitingEntry.position : null
    };
  }

  return null;
};

const generateGroupCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

const mergeAndAutoAllocate = async () => {
  // 1. Ensure all groups of 4 who submitted preferences are already allocated
  const preferencesSubmittedCount = await prisma.group.count({
    where: { status: 'PREFERENCES_SUBMITTED' }
  });

  if (preferencesSubmittedCount > 0) {
    throw new AppError(
      'Standard allocation has not been completed. Please run standard allocation first to allot rooms to groups who submitted preferences.',
      422,
      'BUSINESS_RULE_ERROR'
    );
  }

  let FormedGroupsCount = 0;
  let allocatedCount = 0;
  let waitingCount = 0;

  await prisma.$transaction(async (tx) => {
    // 2. Disband all incomplete groups (status FORMING or READY)
    const incompleteGroups = await tx.group.findMany({
      where: {
        status: { in: ['FORMING', 'READY'] }
      }
    });
    
    const incompleteGroupIds = incompleteGroups.map(g => g.id);
    if (incompleteGroupIds.length > 0) {
      await tx.groupMember.deleteMany({
        where: {
          groupId: { in: incompleteGroupIds }
        }
      });
      await tx.group.deleteMany({
        where: {
          id: { in: incompleteGroupIds }
        }
      });
    }

    // 3. Find all students who do not belong to any group
    const ungroupedStudents = await tx.student.findMany({
      where: {
        role: 'student',
        memberships: {
          none: {}
        }
      }
    });

    if (ungroupedStudents.length < 4) {
      throw new AppError(
        `Not enough ungrouped students to form a group of 4 (only ${ungroupedStudents.length} available).`,
        422,
        'BUSINESS_RULE_ERROR'
      );
    }

    // Shuffle students
    const shuffleArray = (array) => {
      const arr = [...array];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };

    const shuffledStudents = shuffleArray(ungroupedStudents);

    // 4. Fetch and shuffle available rooms
    const availableRooms = await tx.room.findMany({
      where: { status: 'available' },
      include: { hostel: true }
    });
    const shuffledRooms = shuffleArray(availableRooms);

    let maxWaitingPos = await allocationsRepository.getMaxWaitingPosition(tx);

    // 5. Partition students into groups of 4
    for (let i = 0; i < shuffledStudents.length - 3; i += 4) {
      const groupStudents = shuffledStudents.slice(i, i + 4);

      // Elect leader: highest CGPA, tiebreak lower student ID
      groupStudents.sort((a, b) => {
        const cgpaA = parseFloat(a.cgpa);
        const cgpaB = parseFloat(b.cgpa);
        if (cgpaB !== cgpaA) return cgpaB - cgpaA;
        return a.id - b.id;
      });

      const leaderId = groupStudents[0].id;

      // Generate unique group code
      let groupCode = generateGroupCode();
      let isUnique = false;
      while (!isUnique) {
        const existing = await tx.group.findUnique({ where: { groupCode } });
        if (!existing) {
          isUnique = true;
        } else {
          groupCode = generateGroupCode();
        }
      }

      // Create group
      const group = await tx.group.create({
        data: {
          groupCode,
          leaderId,
          status: 'FORMING'
        }
      });

      // Create group members
      for (const stud of groupStudents) {
        await tx.groupMember.create({
          data: {
            groupId: group.id,
            studentId: stud.id
          }
        });
      }

      // Allocate room or add to waitlist
      if (shuffledRooms.length > 0) {
        const room = shuffledRooms.pop();

        await tx.allocation.create({
          data: {
            groupId: group.id,
            roomId: room.id,
            allocatedBy: 'system'
          }
        });

        await tx.room.update({
          where: { id: room.id },
          data: { status: 'allocated' }
        });

        await tx.group.update({
          where: { id: group.id },
          data: { status: 'ALLOCATED' }
        });

        await tx.activityLog.create({
          data: {
            eventType: 'MERGE_ALLOCATE',
            description: `Randomly Formed Group [${groupCode}] Allocated Room [${room.roomNumber}]`
          }
        });

        allocatedCount++;
      } else {
        maxWaitingPos++;
        await tx.waitingList.create({
          data: {
            groupId: group.id,
            position: maxWaitingPos
          }
        });

        await tx.group.update({
          where: { id: group.id },
          data: { status: 'WAITING' }
        });

        await tx.activityLog.create({
          data: {
            eventType: 'MERGE_WAITING',
            description: `Randomly Formed Group [${groupCode}] Added to Waiting List`
          }
        });

        waitingCount++;
      }

      FormedGroupsCount++;
    }

    await tx.activityLog.create({
      data: {
        eventType: 'MERGE_RUN',
        description: `Merge & Auto-allocate Run Completed. Formed: ${FormedGroupsCount} groups. Allocated: ${allocatedCount}, Waiting: ${waitingCount}`
      }
    });
  }, {
    timeout: 60000
  });

  return { FormedGroupsCount, allocatedCount, waitingCount };
};

module.exports = {
  runAllocation,
  getMyResult,
  mergeAndAutoAllocate
};

