const prisma = require('../../config/prisma');

const findByEmail = async (email) => {
  return prisma.student.findUnique({
    where: { email }
  });
};

const createStudent = async (data) => {
  return prisma.student.create({
    data
  });
};

const findById = async (id) => {
  return prisma.student.findUnique({
    where: { id }
  });
};

module.exports = {
  findByEmail,
  createStudent,
  findById
};
