const prisma = require('../../config/prisma');

const getAllRoomsGroupedByHostel = async () => {
  return prisma.hostel.findMany({
    include: {
      rooms: {
        orderBy: {
          roomNumber: 'asc'
        }
      }
    }
  });
};

module.exports = {
  getAllRoomsGroupedByHostel
};
