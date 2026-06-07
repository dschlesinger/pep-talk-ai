/**
 * Supabase database types. Hand-authored to match
 * `supabase/migrations/20260607000001_init.sql`; regenerate from the live
 * project with `supabase gen types typescript` once linked (see SETUP.md).
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
	public: {
		Tables: {
			profiles: {
				Row: {
					id: string;
					linkedin_url: string | null;
					github_url: string | null;
					resume_path: string | null;
					profile_text: string | null;
					profile_json: Json | null;
					index_dirty: boolean;
					updated_at: string;
				};
				Insert: {
					id: string;
					linkedin_url?: string | null;
					github_url?: string | null;
					resume_path?: string | null;
					profile_text?: string | null;
					profile_json?: Json | null;
					index_dirty?: boolean;
					updated_at?: string;
				};
				Update: {
					id?: string;
					linkedin_url?: string | null;
					github_url?: string | null;
					resume_path?: string | null;
					profile_text?: string | null;
					profile_json?: Json | null;
					index_dirty?: boolean;
					updated_at?: string;
				};
				Relationships: [];
			};
			sessions: {
				Row: {
					id: string;
					user_id: string;
					room_name: string | null;
					started_at: string;
					ended_at: string | null;
					hype_start: number | null;
					hype_end: number | null;
					summary: string | null;
					highlights: Json | null;
					transcript: Json | null;
					moss_session_index: string | null;
					is_public: boolean;
					share_slug: string | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					user_id: string;
					room_name?: string | null;
					started_at?: string;
					ended_at?: string | null;
					hype_start?: number | null;
					hype_end?: number | null;
					summary?: string | null;
					highlights?: Json | null;
					transcript?: Json | null;
					moss_session_index?: string | null;
					is_public?: boolean;
					share_slug?: string | null;
					created_at?: string;
				};
				Update: {
					id?: string;
					user_id?: string;
					room_name?: string | null;
					started_at?: string;
					ended_at?: string | null;
					hype_start?: number | null;
					hype_end?: number | null;
					summary?: string | null;
					highlights?: Json | null;
					transcript?: Json | null;
					moss_session_index?: string | null;
					is_public?: boolean;
					share_slug?: string | null;
					created_at?: string;
				};
				Relationships: [];
			};
		};
		Views: Record<string, never>;
		Functions: Record<string, never>;
		Enums: Record<string, never>;
		CompositeTypes: Record<string, never>;
	};
}
