-- CreateTable
CREATE TABLE "students" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(150) NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "cgpa" DECIMAL(3,2) NOT NULL,
    "branch" VARCHAR(50) NOT NULL,
    "role" VARCHAR(10) NOT NULL DEFAULT 'student',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "groups" (
    "id" SERIAL NOT NULL,
    "groupCode" VARCHAR(10) NOT NULL,
    "leaderId" INTEGER NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'FORMING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group_members" (
    "groupId" INTEGER NOT NULL,
    "studentId" INTEGER NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_members_pkey" PRIMARY KEY ("groupId","studentId")
);

-- CreateTable
CREATE TABLE "hostels" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "gender" VARCHAR(10) NOT NULL,

    CONSTRAINT "hostels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rooms" (
    "id" SERIAL NOT NULL,
    "hostelId" INTEGER NOT NULL,
    "roomNumber" VARCHAR(10) NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 4,
    "status" VARCHAR(20) NOT NULL DEFAULT 'available',

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_preferences" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "roomId" INTEGER NOT NULL,
    "preferenceOrder" INTEGER NOT NULL,

    CONSTRAINT "room_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "allocations" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "roomId" INTEGER NOT NULL,
    "allocatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "allocatedBy" VARCHAR(20) NOT NULL DEFAULT 'system',

    CONSTRAINT "allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waiting_list" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "waiting_list_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vacate_requests" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "requestedBy" INTEGER NOT NULL,
    "reason" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "vacate_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_log" (
    "id" SERIAL NOT NULL,
    "eventType" VARCHAR(50) NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "students_email_key" ON "students"("email");

-- CreateIndex
CREATE INDEX "idx_students_email" ON "students"("email");

-- CreateIndex
CREATE UNIQUE INDEX "groups_groupCode_key" ON "groups"("groupCode");

-- CreateIndex
CREATE INDEX "idx_group_members_student_id" ON "group_members"("studentId");

-- CreateIndex
CREATE INDEX "idx_group_members_group_id" ON "group_members"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "hostels_name_key" ON "hostels"("name");

-- CreateIndex
CREATE INDEX "idx_rooms_hostel_id" ON "rooms"("hostelId");

-- CreateIndex
CREATE INDEX "idx_rooms_status" ON "rooms"("status");

-- CreateIndex
CREATE UNIQUE INDEX "rooms_hostelId_roomNumber_key" ON "rooms"("hostelId", "roomNumber");

-- CreateIndex
CREATE INDEX "idx_preferences_group_id" ON "room_preferences"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "room_preferences_groupId_preferenceOrder_key" ON "room_preferences"("groupId", "preferenceOrder");

-- CreateIndex
CREATE UNIQUE INDEX "room_preferences_groupId_roomId_key" ON "room_preferences"("groupId", "roomId");

-- CreateIndex
CREATE UNIQUE INDEX "allocations_groupId_key" ON "allocations"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "allocations_roomId_key" ON "allocations"("roomId");

-- CreateIndex
CREATE UNIQUE INDEX "waiting_list_groupId_key" ON "waiting_list"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "waiting_list_position_key" ON "waiting_list"("position");

-- CreateIndex
CREATE INDEX "idx_waiting_list_position" ON "waiting_list"("position");

-- CreateIndex
CREATE INDEX "idx_vacate_requests_status" ON "vacate_requests"("status");

-- AddForeignKey
ALTER TABLE "groups" ADD CONSTRAINT "groups_leaderId_fkey" FOREIGN KEY ("leaderId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "hostels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_preferences" ADD CONSTRAINT "room_preferences_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_preferences" ADD CONSTRAINT "room_preferences_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waiting_list" ADD CONSTRAINT "waiting_list_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vacate_requests" ADD CONSTRAINT "vacate_requests_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vacate_requests" ADD CONSTRAINT "vacate_requests_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
