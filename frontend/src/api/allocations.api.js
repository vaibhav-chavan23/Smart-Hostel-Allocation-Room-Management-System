import api from './axios';

export const getMyResult = async () => {
  const response = await api.get('/allocations/result');
  return response.data;
};

export const runAllocation = async () => {
  const response = await api.post('/allocations/run');
  return response.data;
};

export const getAllAllocations = async () => {
  const response = await api.get('/allocations');
  return response.data;
};
