import api from './axios';

export const createGroup = async () => {
  const response = await api.post('/groups');
  return response.data;
};

export const joinGroup = async (groupCode) => {
  const response = await api.post('/groups/join', { group_code: groupCode });
  return response.data;
};

export const getMyGroup = async () => {
  const response = await api.get('/groups/my');
  return response.data;
};

export const leaveGroup = async () => {
  const response = await api.delete('/groups/leave');
  return response.data;
};

export const getDiscoverableGroups = async () => {
  const response = await api.get('/groups/discover');
  return response.data;
};

export const getUngroupedStudents = async () => {
  const response = await api.get('/groups/students-without-groups');
  return response.data;
};

export const sendJoinRequest = async (groupId) => {
  const response = await api.post('/groups/requests', { groupId });
  return response.data;
};

export const cancelJoinRequest = async (requestId) => {
  const response = await api.delete(`/groups/requests/${requestId}`);
  return response.data;
};

export const resolveJoinRequest = async (requestId, action) => {
  const response = await api.post(`/groups/requests/${requestId}/resolve`, { action });
  return response.data;
};

export const sendInvitation = async (studentId) => {
  const response = await api.post('/groups/invitations', { studentId });
  return response.data;
};

export const cancelInvitation = async (invitationId) => {
  const response = await api.delete(`/groups/invitations/${invitationId}`);
  return response.data;
};

export const resolveInvitation = async (invitationId, action) => {
  const response = await api.post(`/groups/invitations/${invitationId}/resolve`, { action });
  return response.data;
};

export const getPendingReqsAndInvites = async () => {
  const response = await api.get('/groups/pending');
  return response.data;
};
