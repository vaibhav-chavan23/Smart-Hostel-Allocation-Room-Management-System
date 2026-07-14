import api from './axios';

export const getStats = async () => {
  const response = await api.get('/admin/stats');
  return response.data;
};

export const getActivity = async () => {
  const response = await api.get('/admin/activity');
  return response.data;
};

export const getStudents = async () => {
  const response = await api.get('/admin/students');
  return response.data;
};

export const getGroups = async () => {
  const response = await api.get('/admin/groups');
  return response.data;
};

export const getRooms = async () => {
  const response = await api.get('/admin/rooms');
  return response.data;
};

export const getWaitingList = async () => {
  const response = await api.get('/admin/waiting-list');
  return response.data;
};

export const getPendingRequests = async () => {
  const response = await api.get('/vacate-requests');
  return response.data;
};

export const approveRequest = async (id) => {
  const response = await api.patch(`/vacate-requests/${id}/approve`);
  return response.data;
};

export const rejectRequest = async (id) => {
  const response = await api.patch(`/vacate-requests/${id}/reject`);
  return response.data;
};

export const submitVacateRequest = async (reason) => {
  const response = await api.post('/vacate-requests', { reason });
  return response.data;
};

export const mergeAndAutoAllocate = async () => {
  const response = await api.post('/allocations/merge-allocate');
  return response.data;
};


