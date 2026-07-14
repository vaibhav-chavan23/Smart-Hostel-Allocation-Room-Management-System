const prisma = require('../../config/prisma');

const findMembershipByStudentId = async (studentId) => {
  return prisma.groupMember.findFirst({
    where: { studentId },
    include: { group: true }
  });
};

const createGroup = async ({ groupCode, leaderId }) => {
  return prisma.$transaction(async (tx) => {
    const group = await tx.group.create({
      data: {
        groupCode,
        leaderId,
        status: 'FORMING'
      }
    });

    await tx.groupMember.create({
      data: {
        groupId: group.id,
        studentId: leaderId
      }
    });

    return group;
  });
};

const findGroupByCode = async (groupCode) => {
  return prisma.group.findUnique({
    where: { groupCode },
    include: {
      _count: {
        select: { members: true }
      }
    }
  });
};

const addMember = async ({ groupId, studentId }) => {
  return prisma.groupMember.create({
    data: {
      groupId,
      studentId
    }
  });
};

const getGroupWithMembers = async (groupId) => {
  return prisma.group.findUnique({
    where: { id: groupId },
    include: {
      members: {
        include: {
          student: {
            select: {
              id: true,
              name: true,
              email: true,
              cgpa: true,
              branch: true,
              role: true
            }
          }
        }
      }
    }
  });
};

const getGroupByStudentId = async (studentId) => {
  const membership = await prisma.groupMember.findFirst({
    where: { studentId }
  });
  if (!membership) return null;
  return getGroupWithMembers(membership.groupId);
};

const removeMember = async ({ groupId, studentId }) => {
  return prisma.$transaction(async (tx) => {
    await tx.groupMember.delete({
      where: {
        groupId_studentId: {
          groupId,
          studentId
        }
      }
    });

    const memberCount = await tx.groupMember.count({
      where: { groupId }
    });

    if (memberCount === 0) {
      await tx.group.delete({
        where: { id: groupId }
      });
      return { groupDeleted: true };
    }

    const group = await tx.group.findUnique({
      where: { id: groupId }
    });

    if (group.leaderId === studentId) {
      const remainingMembers = await tx.groupMember.findMany({
        where: { groupId },
        include: {
          student: true
        }
      });

      // Sort by CGPA desc, studentId asc
      remainingMembers.sort((a, b) => {
        const cgpaA = parseFloat(a.student.cgpa);
        const cgpaB = parseFloat(b.student.cgpa);
        if (cgpaB !== cgpaA) {
          return cgpaB - cgpaA;
        }
        return a.studentId - b.studentId;
      });

      const newLeaderId = remainingMembers[0].studentId;
      await tx.group.update({
        where: { id: groupId },
        data: { leaderId: newLeaderId }
      });

      return { groupDeleted: false, newLeaderId };
    }

    return { groupDeleted: false };
  });
};

const updateGroupStatus = async (groupId, status) => {
  return prisma.group.update({
    where: { id: groupId },
    data: { status }
  });
};

const getMemberCount = async (groupId) => {
  return prisma.groupMember.count({
    where: { groupId }
  });
};

const updateLeader = async (groupId, leaderId) => {
  return prisma.group.update({
    where: { id: groupId },
    data: { leaderId }
  });
};

const getDiscoverableGroups = async () => {
  return prisma.group.findMany({
    where: {
      status: 'FORMING'
    },
    include: {
      members: {
        include: {
          student: {
            select: {
              name: true,
              cgpa: true
            }
          }
        }
      },
      _count: {
        select: { members: true }
      }
    }
  });
};

const getUngroupedStudents = async () => {
  return prisma.student.findMany({
    where: {
      role: 'student',
      memberships: {
        none: {}
      }
    },
    select: {
      id: true,
      name: true,
      cgpa: true,
      branch: true
    }
  });
};

const createJoinRequest = async (groupId, studentId) => {
  return prisma.joinRequest.create({
    data: {
      groupId,
      studentId,
      status: 'PENDING'
    }
  });
};

const findPendingRequestByStudentId = async (studentId) => {
  return prisma.joinRequest.findFirst({
    where: {
      studentId,
      status: 'PENDING'
    }
  });
};

const findPendingRequestById = async (id) => {
  return prisma.joinRequest.findUnique({
    where: { id },
    include: { group: true }
  });
};

const deleteJoinRequest = async (id) => {
  return prisma.joinRequest.delete({
    where: { id }
  });
};

const getPendingRequestsByGroupId = async (groupId) => {
  return prisma.joinRequest.findMany({
    where: { groupId, status: 'PENDING' },
    include: {
      student: {
        select: {
          id: true,
          name: true,
          cgpa: true,
          branch: true
        }
      }
    }
  });
};

const getPendingRequestsByStudentId = async (studentId) => {
  return prisma.joinRequest.findMany({
    where: { studentId, status: 'PENDING' },
    include: {
      group: {
        select: {
          id: true,
          groupCode: true
        }
      }
    }
  });
};

const createInvitation = async (groupId, studentId) => {
  return prisma.groupInvitation.create({
    data: {
      groupId,
      studentId,
      status: 'PENDING'
    }
  });
};

const findPendingInvitationByGroupAndStudent = async (groupId, studentId) => {
  return prisma.groupInvitation.findFirst({
    where: {
      groupId,
      studentId,
      status: 'PENDING'
    }
  });
};

const findPendingInvitationById = async (id) => {
  return prisma.groupInvitation.findUnique({
    where: { id },
    include: { group: true }
  });
};

const deleteInvitation = async (id) => {
  return prisma.groupInvitation.delete({
    where: { id }
  });
};

const getPendingInvitationsByGroupId = async (groupId) => {
  return prisma.groupInvitation.findMany({
    where: { groupId, status: 'PENDING' },
    include: {
      student: {
        select: {
          id: true,
          name: true,
          cgpa: true,
          branch: true
        }
      }
    }
  });
};

const getPendingInvitationsByStudentId = async (studentId) => {
  return prisma.groupInvitation.findMany({
    where: { studentId, status: 'PENDING' },
    include: {
      group: {
        select: {
          id: true,
          groupCode: true
        }
      }
    }
  });
};

module.exports = {
  findMembershipByStudentId,
  createGroup,
  findGroupByCode,
  addMember,
  getGroupWithMembers,
  getGroupByStudentId,
  removeMember,
  updateGroupStatus,
  getMemberCount,
  updateLeader,
  getDiscoverableGroups,
  getUngroupedStudents,
  createJoinRequest,
  findPendingRequestByStudentId,
  findPendingRequestById,
  deleteJoinRequest,
  getPendingRequestsByGroupId,
  getPendingRequestsByStudentId,
  createInvitation,
  findPendingInvitationByGroupAndStudent,
  findPendingInvitationById,
  deleteInvitation,
  getPendingInvitationsByGroupId,
  getPendingInvitationsByStudentId
};
