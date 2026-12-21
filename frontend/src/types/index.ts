export type UserRole = "STUDENT" | "TEACHER" | "ADMIN";
export type UserStatus = "ACTIVE" | "SUSPENDED" | "DELETED";
export type ProficiencyLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT";
export type LearningFormat = "ONLINE" | "IN_PERSON" | "HYBRID";
export type ExchangeStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED" | "COMPLETED";
export type VideoStatus = "PENDING" | "APPROVED" | "REJECTED";
export type HubRequestStatus = "PENDING" | "APPROVED" | "REJECTED";
export type EventStatus = "DRAFT" | "PUBLISHED" | "CANCELLED" | "COMPLETED";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  status: UserStatus;
  avatar_key?: string | null;
  created_at: string;
  student_profile?: {
    department?: string | null;
    year_of_study?: number | null;
    bio?: string | null;
    availability?: string | null;
    preferred_format?: string | null;
  } | null;
  teacher_profile?: {
    department?: string | null;
    designation?: string | null;
    bio?: string | null;
    expertise?: string | null;
  } | null;
}

export interface StudentSkill {
  id: string;
  user_id: string;
  skill_id: string;
  skill_name: string;
  category_name: string;
  skill_type: "TEACH" | "LEARN";
  proficiency_level: ProficiencyLevel;
  description?: string | null;
  preferred_format: LearningFormat;
  availability?: string | null;
  created_at: string;
}

export interface SkillMatch {
  student_id: string;
  full_name: string;
  department?: string | null;
  year_of_study?: number | null;
  can_teach: string[];
  wants_to_learn: string[];
  matched_teach_skills: string[];
  matched_learn_skills: string[];
  is_mutual_match: boolean;
  match_score: number;
}

export interface ExchangeRequest {
  id: string;
  sender_id: string;
  sender_name: string;
  receiver_id: string;
  receiver_name: string;
  skill_offered_id: string;
  skill_offered_name: string;
  skill_requested_id: string;
  skill_requested_name: string;
  message?: string | null;
  proposed_schedule?: string | null;
  status: ExchangeStatus;
  created_at: string;
  updated_at: string;
}

export interface Hub {
  id: string;
  name: string;
  description: string;
  category: string;
  cover_image_key?: string | null;
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED";
  max_capacity?: number | null;
  member_count: number;
  is_member: boolean;
  assigned_teachers: { id: string; full_name: string; email: string; department?: string | null }[];
  created_at: string;
}

export interface HubAnnouncement {
  id: string;
  hub_id: string;
  author_id: string;
  author_name: string;
  title: string;
  content: string;
  is_pinned: boolean;
  created_at: string;
}

export interface HubQuestion {
  id: string;
  hub_id: string;
  author_id: string;
  author_name: string;
  title: string;
  body: string;
  is_resolved: boolean;
  is_locked: boolean;
  answers: {
    id: string;
    author_id: string;
    author_name: string;
    author_role: string;
    body: string;
    is_accepted: boolean;
    created_at: string;
  }[];
  created_at: string;
}

export interface HubResource {
  id: string;
  hub_id: string;
  uploader_name: string;
  title: string;
  description?: string | null;
  file_name?: string | null;
  download_url?: string | null;
  external_url?: string | null;
  created_at: string;
}

export interface StudySession {
  id: string;
  hub_id: string;
  organizer_name: string;
  title: string;
  description?: string | null;
  session_date: string;
  start_time: string;
  end_time: string;
  location_or_link: string;
}

export interface HubRequest {
  id: string;
  requester_id: string;
  requester_name: string;
  proposed_name: string;
  category: string;
  description: string;
  justification: string;
  expected_interest?: string | null;
  status: HubRequestStatus;
  admin_remarks?: string | null;
  created_hub_id?: string | null;
  created_at: string;
}

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  organizer: string;
  category: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue: string;
  registration_deadline?: string | null;
  registration_url?: string | null;
  poster_url?: string | null;
  status: EventStatus;
  is_saved: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AdminDashboardStats {
  total_students: number;
  total_teachers: number;
  total_hubs: number;
  total_events: number;
  pending_hub_requests: number;
  active_memberships: number;
  open_reports: number;
}

export interface SkillVideo {
  id: string;
  uploader_id: string;
  uploader_name: string;
  uploader_department?: string | null;
  title: string;
  description?: string | null;
  skill_name: string;
  category: string;
  video_key?: string | null;
  external_url?: string | null;
  video_url: string;
  is_embed?: boolean;
  thumbnail_url?: string | null;
  status: VideoStatus;
  admin_remarks?: string | null;
  views_count: number;
  created_at: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}
