# SkillSwap — API Specification (`/api/v1`)

All endpoints return consistent JSON responses and use standard HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `422`). OpenAPI docs are served at `/docs` and `/openapi.json`.

## 1. Authentication & Users
- `POST /api/v1/auth/register` — Register user (local dev mode or Cognito sync)
- `POST /api/v1/auth/login` — Authenticate and receive access + refresh tokens
- `POST /api/v1/auth/refresh` — Refresh access token
- `GET /api/v1/users/me` — Get current authenticated user & profile
- `PUT /api/v1/users/profile` — Update student/teacher profile
- `GET /api/v1/users/me/export` — Export personal data JSON (privacy control)
- `DELETE /api/v1/users/me` — Soft-delete & anonymize current account

## 2. Skills & Skill Exchange (Core)
- `GET /api/v1/skills/categories` — List skill categories
- `GET /api/v1/skills` — List/search catalog skills
- `GET /api/v1/skills/offered` — List current student's taught skills
- `POST /api/v1/skills/offered` — Add a skill I can teach
- `DELETE /api/v1/skills/offered/{id}` — Remove a taught skill
- `GET /api/v1/skills/wanted` — List current student's wanted skills
- `POST /api/v1/skills/wanted` — Add a skill I want to learn
- `DELETE /api/v1/skills/wanted/{id}` — Remove a wanted skill
- `GET /api/v1/skills/matches` — Rule-based mutual & partial skill matching (filters: `skill`, `proficiency`, `department`, pagination)
- `GET /api/v1/exchange/requests` — List incoming & outgoing requests (`direction=incoming|outgoing|all`, `status`)
- `POST /api/v1/exchange/requests` — Send skill exchange request
- `POST /api/v1/exchange/requests/{id}/accept` — Receiver accepts request
- `POST /api/v1/exchange/requests/{id}/reject` — Receiver rejects request
- `POST /api/v1/exchange/requests/{id}/cancel` — Sender cancels pending request
- `POST /api/v1/exchange/requests/{id}/complete` — Mark accepted exchange as completed

## 3. Learning Hubs
- `GET /api/v1/hubs` — Browse active hubs (search, category, pagination)
- `GET /api/v1/hubs/{id}` — Hub details, assigned teachers, member count, membership status
- `POST /api/v1/hubs/{id}/join` — Student joins hub (respecting capacity)
- `POST /api/v1/hubs/{id}/leave` — Student leaves hub
- `GET /api/v1/hubs/{id}/members` — List members
- `GET /api/v1/hubs/{id}/announcements` — List announcements
- `POST /api/v1/hubs/{id}/announcements` — Assigned teacher/admin posts announcement
- `GET /api/v1/hubs/{id}/questions` — List Q&A questions
- `POST /api/v1/hubs/{id}/questions` — Member/teacher asks a question
- `POST /api/v1/hubs/{id}/questions/{question_id}/answers` — Reply to a question
- `PATCH /api/v1/hubs/{id}/questions/{question_id}/moderate` — Assigned teacher/admin resolves/locks question
- `GET /api/v1/hubs/{id}/resources` — List hub resources
- `POST /api/v1/hubs/{id}/resources` — Upload/attach learning resource
- `GET /api/v1/hubs/{id}/sessions` — List study sessions
- `POST /api/v1/hubs/{id}/sessions` — Assigned teacher/admin schedules study session

## 4. Hub Creation Requests
- `POST /api/v1/hub-requests` — Student submits new hub request
- `GET /api/v1/hub-requests/mine` — Student views own hub requests
- `GET /api/v1/admin/hub-requests` — Admin lists hub requests (filter by status)
- `POST /api/v1/admin/hub-requests/{id}/approve` — Admin approves & auto-creates hub
- `POST /api/v1/admin/hub-requests/{id}/reject` — Admin rejects with remarks

## 5. Teacher Scope
- `GET /api/v1/teacher/hubs` — Teacher's assigned hubs only
- `PATCH /api/v1/teacher/hubs/{id}` — Teacher updates permitted hub info (description/category)
- `GET /api/v1/teacher/hubs/{id}/students` — Students in assigned hub
- `GET /api/v1/teacher/hubs/{id}/questions` — Questions in assigned hub
- `GET /api/v1/teacher/dashboard` — Teacher analytics for assigned hubs

## 6. Campus Events
- `GET /api/v1/events` — Browse published events (search, category, upcoming filter, pagination)
- `GET /api/v1/events/{id}` — Event details
- `POST /api/v1/events/{id}/save` — Save/bookmark event
- `DELETE /api/v1/events/{id}/save` — Unsave event
- `GET /api/v1/events/saved/mine` — List saved events
- `GET /api/v1/admin/events` — Admin list all events (including DRAFT)
- `POST /api/v1/admin/events` — Admin creates event
- `PATCH /api/v1/admin/events/{id}` — Admin edits/publishes/cancels event

## 7. Notifications, Uploads & Governance
- `GET /api/v1/notifications` — List user's notifications
- `POST /api/v1/notifications/{id}/read` — Mark read
- `POST /api/v1/notifications/read-all` — Mark all read
- `POST /api/v1/uploads/presign` — Generate validated S3/local presigned upload URL (`profiles/`, `events/`, `hubs/`, `resources/`)
- `POST /api/v1/reports` — Report user or content

## 8. Admin Platform Management
- `GET /api/v1/admin/dashboard` — Platform summary counts & recent activity
- `GET /api/v1/admin/students` — Search/paginate students
- `GET /api/v1/admin/teachers` — Search/paginate teachers
- `PATCH /api/v1/admin/users/{id}/status` — Activate/suspend user
- `POST /api/v1/admin/hubs` — Create official hub
- `PATCH /api/v1/admin/hubs/{id}` — Edit/deactivate hub
- `POST /api/v1/admin/hubs/{id}/teachers` — Assign teacher to hub
- `DELETE /api/v1/admin/hubs/{id}/teachers/{teacher_id}` — Remove teacher from hub
- `GET /api/v1/admin/reports` — View content/user reports
- `PATCH /api/v1/admin/reports/{id}` — Resolve/dismiss report
- `GET /api/v1/admin/audit-logs` — View admin audit trail
