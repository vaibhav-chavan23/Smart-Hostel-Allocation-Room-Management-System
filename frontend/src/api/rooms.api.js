import api from './axios';

export const getAllRooms = async () => {
  const response = await api.get('/rooms');
  return response.data;
};
