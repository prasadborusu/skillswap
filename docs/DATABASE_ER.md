# SkillSwap — Database ER Diagram & Schema Design

All 21 required PostgreSQL tables use `UUID` primary keys, `created_at` and `updated_at` timestamps, foreign key constraints, and targeted indexes. Passwords are never stored in PostgreSQL; `users.cognito_sub` links to Amazon Cognito (or local dev identity subject).

```mermaid
erDiagram
    users ||--o| student_profiles : has
    users ||--o| teacher_profiles : has
    users ||--o{ student_skills : owns
    users ||--o{ skill_exchange_requests : sends
    users ||--o{ skill_exchange_requests : receives
    users ||--o{ hub_teachers : assigned
    users ||--o{ hub_members : joins
    users ||--o{ hub_requests : submits
    users ||--o{ notifications : receives
    users ||--o{ saved_events : saves
    users ||--o{ user_reports : files
    users ||--o{ audit_logs : performs

    skill_categories ||--o{ skills : groups
    skills ||--o{ student_skills : referenced_by

    hubs ||--o{ hub_teachers : has
    hubs ||--o{ hub_members : contains
    hubs ||--o{ hub_announcements : posts
    hubs ||--o{ hub_questions : hosts
    hubs ||--o{ hub_resources : stores
    hubs ||--o{ study_sessions : schedules

    hub_questions ||--o{ hub_answers : receives
    events ||--o{ saved_events : bookmarked_in
```

## Table Inventory (21 Tables)

1. `users`: `id (UUID PK)`, `cognito_sub (unique)`, `email (unique)`, `full_name`, `role (STUDENT|TEACHER|ADMIN)`, `status (ACTIVE|SUSPENDED|DELETED)`, `avatar_key`, `deleted_at`, `created_at`, `updated_at`.
2. `student_profiles`: `id`, `user_id (FK, unique)`, `department`, `year_of_study`, `bio`, `availability`, `preferred_format`, `created_at`, `updated_at`.
3. `teacher_profiles`: `id`, `user_id (FK, unique)`, `department`, `designation`, `bio`, `expertise`, `created_at`, `updated_at`.
4. `skill_categories`: `id`, `name (unique)`, `description`, `created_at`, `updated_at`.
5. `skills`: `id`, `category_id (FK)`, `name (unique)`, `description`, `created_at`, `updated_at`.
6. `student_skills`: `id`, `user_id (FK)`, `skill_id (FK)`, `skill_type (TEACH|LEARN)`, `proficiency_level (BEGINNER|INTERMEDIATE|ADVANCED|EXPERT)`, `description`, `preferred_format (ONLINE|IN_PERSON|HYBRID)`, `availability`, `created_at`, `updated_at`. Unique `(user_id, skill_id, skill_type)`.
7. `skill_exchange_requests`: `id`, `sender_id (FK)`, `receiver_id (FK)`, `skill_offered_id (FK)`, `skill_requested_id (FK)`, `message`, `proposed_schedule`, `status (PENDING|ACCEPTED|REJECTED|CANCELLED|COMPLETED)`, `created_at`, `updated_at`.
8. `hubs`: `id`, `name (unique)`, `description`, `category`, `cover_image_key`, `status (ACTIVE|INACTIVE|ARCHIVED)`, `max_capacity`, `created_by (FK)`, `deleted_at`, `created_at`, `updated_at`.
9. `hub_teachers`: `id`, `hub_id (FK)`, `teacher_id (FK)`, `assigned_by (FK)`, `created_at`, `updated_at`. Unique `(hub_id, teacher_id)`.
10. `hub_members`: `id`, `hub_id (FK)`, `student_id (FK)`, `status (ACTIVE|LEFT)`, `created_at`, `updated_at`. Unique `(hub_id, student_id)`.
11. `hub_requests`: `id`, `requester_id (FK)`, `proposed_name`, `category`, `description`, `justification`, `expected_interest`, `status (PENDING|APPROVED|REJECTED)`, `admin_remarks`, `reviewed_by (FK)`, `created_hub_id (FK)`, `created_at`, `updated_at`.
12. `hub_announcements`: `id`, `hub_id (FK)`, `author_id (FK)`, `title`, `content`, `is_pinned`, `created_at`, `updated_at`.
13. `hub_questions`: `id`, `hub_id (FK)`, `author_id (FK)`, `title`, `body`, `is_resolved`, `is_locked`, `created_at`, `updated_at`.
14. `hub_answers`: `id`, `question_id (FK)`, `author_id (FK)`, `body`, `is_accepted`, `created_at`, `updated_at`.
15. `hub_resources`: `id`, `hub_id (FK)`, `uploader_id (FK)`, `title`, `description`, `file_key`, `file_name`, `mime_type`, `file_size`, `external_url`, `created_at`, `updated_at`.
16. `study_sessions`: `id`, `hub_id (FK)`, `organizer_id (FK)`, `title`, `description`, `session_date`, `start_time`, `end_time`, `location_or_link`, `created_at`, `updated_at`.
17. `events`: `id`, `title`, `description`, `organizer`, `category`, `event_date`, `start_time`, `end_time`, `venue`, `registration_deadline`, `registration_url`, `poster_key`, `status (DRAFT|PUBLISHED|CANCELLED|COMPLETED)`, `created_by (FK)`, `deleted_at`, `created_at`, `updated_at`.
18. `saved_events`: `id`, `user_id (FK)`, `event_id (FK)`, `created_at`, `updated_at`. Unique `(user_id, event_id)`.
19. `notifications`: `id`, `user_id (FK)`, `type`, `title`, `message`, `link`, `is_read`, `created_at`, `updated_at`.
20. `user_reports`: `id`, `reporter_id (FK)`, `reported_user_id (FK)`, `target_type (USER|QUESTION|ANSWER|RESOURCE)`, `target_id`, `reason`, `status (OPEN|REVIEWED|RESOLVED|DISMISSED)`, `admin_notes`, `resolved_by (FK)`, `created_at`, `updated_at`.
21. `audit_logs`: `id`, `actor_id (FK)`, `action`, `entity_type`, `entity_id`, `details (JSONB/JSON)`, `created_at`, `updated_at`.
