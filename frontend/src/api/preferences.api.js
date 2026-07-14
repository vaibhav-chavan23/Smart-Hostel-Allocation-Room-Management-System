import api from './axios';

export const submitPreferences = async (roomIds) => {
  const response = await api.post('/preferences', { room_ids: roomIds });
  return response.data;
};

export const getMyPreferences = async () => {
  const response = await api.get('/preferences/my');
  return response.data;
};
