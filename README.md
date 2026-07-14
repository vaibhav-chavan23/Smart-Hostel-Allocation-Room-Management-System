# Smart Hostel Allocation & Room Management System

This system automates the process of allocating hostel rooms to student groups based on their collective/leader CGPA. It supports student group formation, peer-to-peer requests/invitations, room preference selection, and real-time waitlist promotion when rooms are vacated.

---

## 🛠️ Technology Stack

- **Frontend:** React (SPA), React Router, Axios, Tailwind CSS v4, PostCSS
- **Backend:** Node.js, Express.js
- **Database:** PostgreSQL with Prisma ORM
- **Security:** JWT Authentication (7-day expiry), bcrypt (10 rounds), helmet, express-rate-limit, CORS

---

## 📂 Folder Structure

```
hostel-allocation/
├── README.md
├── student_accounts.md
├── backend/
│   ├── src/
│   │   ├── app.js
│   │   ├── index.js
│   │   ├── config/          # Prisma database client singleton
│   │   ├── middleware/      # Auth guards, role validation, error handlers
│   │   ├── modules/         # Modular backend domains (auth, groups, allocations, vacate, admin)
│   │   └── utils/           # Custom error handlers, jwt helpers, async wrappers
│   ├── prisma/
│   │   ├── schema.prisma    # Database schema (tables, mappings, indexes)
│   │   ├── seed.js          # Hostel and rooms seeding
│   │   └── seed_test_data.js# 88 student test data setup
│   └── package.json
└── frontend/
    ├── src/
    │   ├── api/             # Axios API client integrations
    │   ├── components/      # Common UI elements (Navbar, Button, Tables, Cards)
    │   ├── context/         # Auth session provider
    │   ├── hooks/           # useAuth and useGroup custom hooks
    │   ├── pages/           # Pages (LoginPage, RegisterPage, DashboardPage, GroupPage, etc.)
    │   └── routes/          # Protected and Admin route guards
    ├── index.html
    └── package.json
```

---

## 🔄 Complete System Workflow

The portal operates through four distinct phases:

### Phase 1: Authentication & Role Distribution
1. **User Registration:** Students register by providing their Name, Email, Password, CGPA, and Branch. 
2. **Access Control:** The system issues a JWT token. Routes are guarded by two middleware layers:
   - `authMiddleware`: Extracts and verifies the token.
   - `roleMiddleware`: Restricts endpoints based on roles (`student` vs `admin`).

---

### Phase 2: Group Formation & Discovery Workflow
Students must organize themselves into **groups of exactly 4** to become eligible for hostel room allocation. The system supports three equal-permission workflows for group formation:

```mermaid
graph TD
    A[Ungrouped Student] --> B(Create Group)
    A --> C(Browse Find Groups Page)
    A --> D(Receive Group Invitation)
    C -->|Send Join Request| E[Group Inbound Request Pool]
    D -->|Accept Invitation| F[Join Group]
    E -->|Group Member Accepts| F
    B -->|Generate Code| G[Incomplete Group: status FORMING]
    G -->|Invite Ungrouped Peer| H[Outbound Invitations]
    H -->|Student Accepts| F
    F -->|Count reaches 4| I[Group status: READY]
    I -->|Recalculate Leader by CGPA| J[Submit Room Preferences]
```

1. **Equal Permissions:** All members in a group have equal management permissions. Any member can invite peers, view/resolve incoming requests, and cancel sent invites.
2. **Join Requests:** Ungrouped students can browse open groups on the **Find Groups** page and send a request. Group members can view the requests pool and accept/reject them.
3. **Group Invitations:** Group members can browse the **Students Without Groups** tab and send invites. Recipients can accept/reject invites from their inbox.
4. **Leave Group:** A student can voluntarily leave their group before allocation. Leaving resets the group status back to `FORMING`, makes it discoverable, and triggers a leader re-election among the remaining members.
5. **Auto-Cleanup Rules:** When a student successfully joins a group:
   - All other pending outgoing requests or incoming invitations for that student are automatically deleted.
   - If the group count reaches **4**, the group status updates to `READY`, the leader is elected (highest CGPA member), and **all other pending requests to this group / invitations sent by this group are purged**.

---

### Phase 3: Room Preference Selection
1. Once a group is `READY` (4 members), members can view available rooms.
2. The group must submit an ordered list of room preferences (IDs).
3. Upon submission, the group's status changes to `PREFERENCES_SUBMITTED`.

---

### Phase 4: Room Allocation Algorithm
The administrator runs the allocation algorithm from the Admin Dashboard:

1. **Prioritization:** The system queries all groups with status `PREFERENCES_SUBMITTED` and sorts them by:
   - **Leader CGPA** (Descending)
   - **Group ID** (Ascending, as a deterministic tie-breaker)
2. **Sequence Processing:** The system iterates through the sorted groups inside a transaction:
   - It checks the group's room preferences in order.
   - The first preference that is currently `available` is allocated to them.
   - If a room is successfully allocated, the room status changes to `allocated` and the group status to `ALLOCATED`.
   - If all preferred rooms are already taken, the group status changes to `WAITING`, and they are placed on the `waiting_list` at `maxWaitingPosition + 1`.

---

### Phase 5: Vacate Request & Waitlist Promotion
If a student group leaves their room, a vacate request is processed:

```mermaid
sequenceDiagram
    participant Student as Student Group
    participant Admin as Admin Dashboard
    participant DB as Neon Database
    participant Waitlist as Top Waitlisted Group

    Student->>Admin: Submit Vacate Request (pending)
    Admin->>DB: Approve Request (Transaction Starts)
    DB->>DB: Delete Allocation record for vacating group
    DB->>DB: Update Group Status to FORMING (disbanded)
    DB->>DB: Fetch top group in waiting_list (position 1)
    alt Top Group Exists
        DB->>DB: Create Allocation record for Waitlisted Group
        DB->>DB: Update Waitlist Group Status to ALLOCATED
        DB->>DB: Delete Waitlist Group from waiting_list
        DB->>DB: Shift positions: position = position - 1 for all remaining
    else No Waitlist
        DB->>DB: Mark room status back to available
    end
    DB-->>Admin: Transaction Committed (Success)
```

---

## 💾 Core DBMS Concepts Applied

This project implements advanced DBMS patterns designed to showcase your relational database expertise during interviews:

### 1. ACID Transactions (LEC-12 & 13)
All multi-query business operations are wrapped in transaction blocks (`prisma.$transaction`) to guarantee data integrity:
- **Allocation Run:** Assigning rooms sequentially to 16+ groups involves hundreds of read/write queries. Wrapping them in a transaction ensures that either all allocations commit successfully, or the entire run rolls back (**Atomicity**). We configure a custom transaction `timeout: 60000` (60 seconds) to handle network latency to cloud databases.
- **Vacate & Promotion:** Removing a group, assigning the room to the first waitlisted group, and shifting the subsequent waitlist positions is fully atomic, preventing race conditions or corrupted queues.

### 2. Database Normalization (3NF) (LEC-11)
To prevent data redundancy and anomalies, the schema is designed in **Third Normal Form (3NF)**:
- **1NF:** Every column contains atomic values. We do not store comma-separated lists of members in the `groups` table.
- **2NF:** Mapped many-to-many relationships through a junction table (`group_members`) with composite primary keys `@@id([groupId, studentId])`.
- **3NF:** Student details (name, CGPA, branch) are strictly separated from group details. A student's CGPA update only modifies one row in the `students` table, preventing **update anomalies**.

### 3. Key Constraints & Cascade Rules (LEC-7 & 8)
- **Primary Keys (PK):** Every table uses an auto-incrementing surrogate primary key `id`.
- **Unique Constraints (`UNIQUE`):** Enforced on `Student.email`, `Group.groupCode`, and composite fields `@@unique([hostelId, roomNumber])` to prevent duplicate rooms.
- **Foreign Keys (FK) & Cascade Deletes (`ON DELETE CASCADE`):** Mapped relations so that deleting a `Group` automatically purges its memberships from `group_members`, and deleting a `Student` purges their requests.

### 4. Database Indexing (LEC-14)
To optimize read queries and join performance, we declared indexes on frequently searched columns:
- `idx_students_email` — speeds up login.
- `idx_group_members_student_id` & `idx_group_members_group_id` — optimizes group lookups.
- `idx_rooms_status` — speeds up available room searches.
- `idx_waiting_list_position` — ensures the waitlist promotion queries run in $O(1)$ or $O(\log N)$ time.

---

## 🚀 Setup & Running Locally

### 1. Backend Setup
1. Navigate to `/backend`.
2. Create a `.env` file from `.env.example`:
   ```env
   DATABASE_URL=postgresql://user:password@host:5432/dbname?schema=public
   JWT_SECRET=your_generated_jwt_secret_here
   PORT=5000
   CORS_ORIGIN=http://localhost:5173
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Run migrations to create the database tables:
   ```bash
   npx prisma migrate dev --name init
   ```
5. Seed the database with hostels (Boys Hostel A, B, C) and rooms:
   ```bash
   npx prisma db seed
   ```
6. Start the backend development server:
   ```bash
   npm run dev
   ```

### 2. Frontend Setup
1. Navigate to `/frontend`.
2. Create a `.env` file from `.env.example`:
   ```env
   VITE_API_URL=http://localhost:5000/api
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the frontend client:
   ```bash
   npm run dev
   ```

---

## 🧪 Testing Dataset (88 Students)
A test seeding script is provided in `/backend/prisma/seed_test_data.js` to populate a complete scenario:

```bash
# Inside the backend/ folder, run:
node prisma/seed_test_data.js
```

This generates **88 student records** (all passwords: `student123`) grouped as:
- **16 Complete Groups of 4:** Pre-submitted room preferences.
- **4 Groups of 3:** (Incomplete, in `FORMING` status).
- **3 Groups of 2:** (Incomplete, in `FORMING` status).
- **6 Ungrouped Students:** (No group memberships).

*(The full list of generated accounts, CGPAs, and emails is stored in [student_accounts.md](file:///home/vaibhav-chavan/Downloads/DBMS/Project/hostel-allocation/student_accounts.md) at the root of the project).*
