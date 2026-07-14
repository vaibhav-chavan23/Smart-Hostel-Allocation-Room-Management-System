const groupsRepository = require('./groups.repository');
const AppError = require('../../utils/AppError');
const prisma = require('../../config/prisma');

const generateGroupCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

const createGroup = async (studentId) => {
  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  if (membership) {
    throw new AppError('You are already a member of a group', 422, 'BUSINESS_RULE_ERROR');
  }

  // Generate unique group code
  let groupCode = generateGroupCode();
  let isUnique = false;
  let attempts = 0;
  while (!isUnique && attempts < 10) {
    const existing = await groupsRepository.findGroupByCode(groupCode);
    if (!existing) {
      isUnique = true;
    } else {
      groupCode = generateGroupCode();
    }
    attempts++;
  }

  const group = await groupsRepository.createGroup({ groupCode, leaderId: studentId });
  return groupsRepository.getGroupWithMembers(group.id);
};

const joinGroup = async (studentId, groupCode) => {
  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  if (membership) {
    throw new AppError('You are already a member of a group', 422, 'BUSINESS_RULE_ERROR');
  }

  const group = await groupsRepository.findGroupByCode(groupCode);
  if (!group) {
    throw new AppError('Group not found', 404, 'NOT_FOUND');
  }

  if (group.status !== 'FORMING') {
    throw new AppError('This group is no longer accepting members', 422, 'BUSINESS_RULE_ERROR');
  }

  const count = group._count.members;
  if (count >= 4) {
    throw new AppError('Group is already full', 422, 'BUSINESS_RULE_ERROR');
  }

  await groupsRepository.addMember({ groupId: group.id, studentId });

  const newCount = count + 1;
  if (newCount === 4) {
    const groupWithMembers = await groupsRepository.getGroupWithMembers(group.id);
    const members = groupWithMembers.members;

    // Recalculate leader: highest CGPA, tiebreak by studentId asc
    members.sort((a, b) => {
      const cgpaA = parseFloat(a.student.cgpa);
      const cgpaB = parseFloat(b.student.cgpa);
      if (cgpaB !== cgpaA) {
        return cgpaB - cgpaA;
      }
      return a.studentId - b.studentId;
    });

    const newLeaderId = members[0].studentId;
    await prisma.group.update({
      where: { id: group.id },
      data: {
        leaderId: newLeaderId,
        status: 'READY'
      }
    });
  }

  return groupsRepository.getGroupWithMembers(group.id);
};

const getMyGroup = async (studentId) => {
  const group = await groupsRepository.getGroupByStudentId(studentId);
  if (!group) {
    throw new AppError('You are not in a group', 404, 'NOT_FOUND');
  }
  return group;
};

const leaveGroup = async (studentId) => {
  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  if (!membership) {
    throw new AppError('You are not in any group', 404, 'NOT_FOUND');
  }

  const group = membership.group;
  if (group.status !== 'FORMING' && group.status !== 'READY') {
    throw new AppError('Cannot leave group: Group is locked or allocated', 422, 'BUSINESS_RULE_ERROR');
  }

  const groupId = group.id;

  await prisma.$transaction(async (tx) => {
    // Remove group membership
    await tx.groupMember.delete({
      where: {
        groupId_studentId: {
          groupId,
          studentId
        }
      }
    });

    // Cancel any pending requests or invitations for this student
    await tx.joinRequest.deleteMany({
      where: { studentId, status: 'PENDING' }
    });
    await tx.groupInvitation.deleteMany({
      where: { studentId, status: 'PENDING' }
    });

    const memberCount = await tx.groupMember.count({
      where: { groupId }
    });

    if (memberCount === 0) {
      // If group is empty, delete it
      await tx.group.delete({
        where: { id: groupId }
      });
    } else {
      // If group still has members, ensure status is FORMING
      await tx.group.update({
        where: { id: groupId },
        data: { status: 'FORMING' }
      });

      // Recalculate leader if the leader left
      if (group.leaderId === studentId) {
        const remainingMembers = await tx.groupMember.findMany({
          where: { groupId },
          include: { student: true }
        });

        remainingMembers.sort((a, b) => {
          const cgpaA = parseFloat(a.student.cgpa);
          const cgpaB = parseFloat(b.student.cgpa);
          if (cgpaB !== cgpaA) return cgpaB - cgpaA;
          return a.studentId - b.studentId;
        });

        const newLeaderId = remainingMembers[0].studentId;
        await tx.group.update({
          where: { id: groupId },
          data: { leaderId: newLeaderId }
        });
      }
    }
  });

  return { message: 'Successfully left the group' };
};

const getDiscoverableGroups = async (studentId) => {
  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  if (membership) {
    return [];
  }

  const openGroups = await groupsRepository.getDiscoverableGroups();
  const pendingRequests = await prisma.joinRequest.findMany({
    where: { studentId, status: 'PENDING' }
  });
  const pendingGroupIds = new Set(pendingRequests.map(r => r.groupId));

  return openGroups.map(group => ({
    id: group.id,
    groupCode: group.groupCode,
    memberCount: group._count.members,
    members: group.members.map(m => ({
      name: m.student.name,
      cgpa: m.student.cgpa
    })),
    isPending: pendingGroupIds.has(group.id)
  }));
};

const getUngroupedStudents = async (studentId) => {
  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  if (!membership) {
    throw new AppError('You are not in a group', 422, 'BUSINESS_RULE_ERROR');
  }
  const groupId = membership.groupId;

  const students = await groupsRepository.getUngroupedStudents();
  
  const pendingInvites = await prisma.groupInvitation.findMany({
    where: { groupId, status: 'PENDING' }
  });
  const invitedStudentIds = new Set(pendingInvites.map(i => i.studentId));

  return students
    .filter(s => s.id !== studentId)
    .map(s => ({
      ...s,
      isInvited: invitedStudentIds.has(s.id)
    }));
};

const sendJoinRequest = async (studentId, groupId) => {
  const groupIntId = parseInt(groupId);
  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  if (membership) {
    throw new AppError('You are already a member of a group', 422, 'BUSINESS_RULE_ERROR');
  }

  const pendingRequest = await prisma.joinRequest.findFirst({
    where: { studentId, status: 'PENDING' }
  });
  if (pendingRequest) {
    throw new AppError('You already have a pending join request. Cancel it first.', 422, 'BUSINESS_RULE_ERROR');
  }

  const pendingInvite = await prisma.groupInvitation.findFirst({
    where: { studentId, status: 'PENDING' }
  });
  if (pendingInvite) {
    throw new AppError('You have pending group invitations. Resolve them first.', 422, 'BUSINESS_RULE_ERROR');
  }

  const group = await prisma.group.findUnique({
    where: { id: groupIntId },
    include: {
      _count: {
        select: { members: true }
      }
    }
  });

  if (!group) {
    throw new AppError('Group not found', 404, 'NOT_FOUND');
  }

  if (group.status !== 'FORMING' || group._count.members >= 4) {
    throw new AppError('This group is not accepting members', 422, 'BUSINESS_RULE_ERROR');
  }

  return groupsRepository.createJoinRequest(groupIntId, studentId);
};

const cancelJoinRequest = async (studentId, requestId) => {
  const reqId = parseInt(requestId);
  const request = await prisma.joinRequest.findUnique({
    where: { id: reqId }
  });

  if (!request) {
    throw new AppError('Request not found', 404, 'NOT_FOUND');
  }

  if (request.studentId !== studentId) {
    throw new AppError('Unauthorized', 403, 'UNAUTHORIZED');
  }

  if (request.status !== 'PENDING') {
    throw new AppError('Request is already resolved', 422, 'BUSINESS_RULE_ERROR');
  }

  await groupsRepository.deleteJoinRequest(reqId);
  return { success: true };
};

const resolveJoinRequest = async (studentId, requestId, action) => {
  const reqId = parseInt(requestId);
  const request = await prisma.joinRequest.findUnique({
    where: { id: reqId },
    include: { group: true }
  });

  if (!request || request.status !== 'PENDING') {
    throw new AppError('Request not found or already resolved', 404, 'NOT_FOUND');
  }

  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  if (!membership || membership.groupId !== request.groupId) {
    throw new AppError('You are not a member of the target group', 403, 'UNAUTHORIZED');
  }

  const groupId = request.groupId;
  const applicantId = request.studentId;

  if (action === 'reject') {
    await prisma.joinRequest.update({
      where: { id: reqId },
      data: { status: 'REJECTED' }
    });
    return { success: true };
  }

  if (action !== 'accept') {
    throw new AppError('Invalid action', 400, 'BAD_REQUEST');
  }

  await prisma.$transaction(async (tx) => {
    const applicantMembership = await tx.groupMember.findFirst({
      where: { studentId: applicantId }
    });
    if (applicantMembership) {
      throw new AppError('Applicant is already in a group', 422, 'BUSINESS_RULE_ERROR');
    }

    const count = await tx.groupMember.count({
      where: { groupId }
    });
    if (count >= 4) {
      throw new AppError('Group is already full', 422, 'BUSINESS_RULE_ERROR');
    }

    await tx.groupMember.create({
      data: {
        groupId,
        studentId: applicantId
      }
    });

    await tx.joinRequest.update({
      where: { id: reqId },
      data: { status: 'ACCEPTED' }
    });

    await tx.joinRequest.deleteMany({
      where: {
        studentId: applicantId,
        status: 'PENDING'
      }
    });

    await tx.groupInvitation.deleteMany({
      where: {
        studentId: applicantId,
        status: 'PENDING'
      }
    });

    const newCount = count + 1;
    if (newCount === 4) {
      const groupMembers = await tx.groupMember.findMany({
        where: { groupId },
        include: { student: true }
      });

      groupMembers.sort((a, b) => {
        const cgpaA = parseFloat(a.student.cgpa);
        const cgpaB = parseFloat(b.student.cgpa);
        if (cgpaB !== cgpaA) return cgpaB - cgpaA;
        return a.studentId - b.studentId;
      });

      const newLeaderId = groupMembers[0].studentId;

      await tx.group.update({
        where: { id: groupId },
        data: {
          leaderId: newLeaderId,
          status: 'READY'
        }
      });

      await tx.joinRequest.deleteMany({
        where: {
          groupId,
          status: 'PENDING'
        }
      });

      await tx.groupInvitation.deleteMany({
        where: {
          groupId,
          status: 'PENDING'
        }
      });
    }
  });

  return { success: true };
};

const sendInvitation = async (studentId, targetStudentId) => {
  const targetId = parseInt(targetStudentId);
  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  if (!membership) {
    throw new AppError('You are not in a group', 422, 'BUSINESS_RULE_ERROR');
  }
  const groupId = membership.groupId;

  const targetMembership = await groupsRepository.findMembershipByStudentId(targetId);
  if (targetMembership) {
    throw new AppError('Student is already in a group', 422, 'BUSINESS_RULE_ERROR');
  }

  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: {
      _count: {
        select: { members: true }
      }
    }
  });

  if (group.status !== 'FORMING' || group._count.members >= 4) {
    throw new AppError('Group is not accepting members', 422, 'BUSINESS_RULE_ERROR');
  }

  const existingInvitation = await groupsRepository.findPendingInvitationByGroupAndStudent(groupId, targetId);
  if (existingInvitation) {
    throw new AppError('Invitation already sent to this student', 422, 'BUSINESS_RULE_ERROR');
  }

  return groupsRepository.createInvitation(groupId, targetId);
};

const cancelInvitation = async (studentId, invitationId) => {
  const inviteId = parseInt(invitationId);
  const invitation = await prisma.groupInvitation.findUnique({
    where: { id: inviteId }
  });

  if (!invitation) {
    throw new AppError('Invitation not found', 404, 'NOT_FOUND');
  }

  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  if (!membership || membership.groupId !== invitation.groupId) {
    throw new AppError('Unauthorized', 403, 'UNAUTHORIZED');
  }

  if (invitation.status !== 'PENDING') {
    throw new AppError('Invitation is already resolved', 422, 'BUSINESS_RULE_ERROR');
  }

  await groupsRepository.deleteInvitation(inviteId);
  return { success: true };
};

const resolveInvitation = async (studentId, invitationId, action) => {
  const inviteId = parseInt(invitationId);
  const invitation = await prisma.groupInvitation.findUnique({
    where: { id: inviteId },
    include: { group: true }
  });

  if (!invitation || invitation.status !== 'PENDING') {
    throw new AppError('Invitation not found or already resolved', 404, 'NOT_FOUND');
  }

  if (invitation.studentId !== studentId) {
    throw new AppError('Unauthorized', 403, 'UNAUTHORIZED');
  }

  const groupId = invitation.groupId;

  if (action === 'reject') {
    await prisma.groupInvitation.update({
      where: { id: inviteId },
      data: { status: 'REJECTED' }
    });
    return { success: true };
  }

  if (action !== 'accept') {
    throw new AppError('Invalid action', 400, 'BAD_REQUEST');
  }

  await prisma.$transaction(async (tx) => {
    const membership = await tx.groupMember.findFirst({
      where: { studentId }
    });
    if (membership) {
      throw new AppError('You are already in a group', 422, 'BUSINESS_RULE_ERROR');
    }

    const count = await tx.groupMember.count({
      where: { groupId }
    });
    if (count >= 4) {
      throw new AppError('Group is already full', 422, 'BUSINESS_RULE_ERROR');
    }

    await tx.groupMember.create({
      data: {
        groupId,
        studentId
      }
    });

    await tx.groupInvitation.update({
      where: { id: inviteId },
      data: { status: 'ACCEPTED' }
    });

    await tx.joinRequest.deleteMany({
      where: {
        studentId,
        status: 'PENDING'
      }
    });

    await tx.groupInvitation.deleteMany({
      where: {
        studentId,
        status: 'PENDING'
      }
    });

    const newCount = count + 1;
    if (newCount === 4) {
      const groupMembers = await tx.groupMember.findMany({
        where: { groupId },
        include: { student: true }
      });

      groupMembers.sort((a, b) => {
        const cgpaA = parseFloat(a.student.cgpa);
        const cgpaB = parseFloat(b.student.cgpa);
        if (cgpaB !== cgpaA) return cgpaB - cgpaA;
        return a.studentId - b.studentId;
      });

      const newLeaderId = groupMembers[0].studentId;

      await tx.group.update({
        where: { id: groupId },
        data: {
          leaderId: newLeaderId,
          status: 'READY'
        }
      });

      await tx.joinRequest.deleteMany({
        where: {
          groupId,
          status: 'PENDING'
        }
      });

      await tx.groupInvitation.deleteMany({
        where: {
          groupId,
          status: 'PENDING'
        }
      });
    }
  });

  return { success: true };
};

const getPendingReqsAndInvites = async (studentId) => {
  const membership = await groupsRepository.findMembershipByStudentId(studentId);
  
  const outgoingRequests = await prisma.joinRequest.findMany({
    where: { studentId, status: 'PENDING' },
    include: {
      group: {
        include: {
          members: {
            include: { student: true }
          }
        }
      }
    }
  });

  const incomingInvitations = await prisma.groupInvitation.findMany({
    where: { studentId, status: 'PENDING' },
    include: {
      group: {
        include: {
          members: {
            include: { student: true }
          }
        }
      }
    }
  });

  let incomingRequests = [];
  let outgoingInvitations = [];

  if (membership) {
    const groupId = membership.groupId;
    incomingRequests = await prisma.joinRequest.findMany({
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

    outgoingInvitations = await prisma.groupInvitation.findMany({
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
  }

  return {
    outgoingRequests,
    incomingInvitations,
    incomingRequests,
    outgoingInvitations
  };
};

module.exports = {
  createGroup,
  joinGroup,
  getMyGroup,
  leaveGroup,
  getDiscoverableGroups,
  getUngroupedStudents,
  sendJoinRequest,
  cancelJoinRequest,
  resolveJoinRequest,
  sendInvitation,
  cancelInvitation,
  resolveInvitation,
  getPendingReqsAndInvites
};
