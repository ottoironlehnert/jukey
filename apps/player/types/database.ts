// Minimal DB types for the player app. We only access: venues (read for slug
// lookup), queue (realtime subscribe), and a few RPCs through our own
// /api/player/* routes (which use the service-role client internally).
// Regenerate alongside apps/web/types/database.ts when the schema changes:
//   supabase gen types typescript --linked > apps/web/types/database.ts
//   (copy the relevant subset here)

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type QueueStatus =
  | 'queued'
  | 'playing'
  | 'played'
  | 'skipped'
  | 'cancelled'
  | 'refunded';

export type Database = {
  public: {
    Tables: {
      venues: {
        Row: { id: string; slug: string; name: string; city: string; is_active: boolean };
        Insert: { id?: string; slug: string; name: string; city?: string; is_active?: boolean };
        Update: Partial<{ id: string; slug: string; name: string; city: string; is_active: boolean }>;
        Relationships: [];
      };
      queue: {
        Row: {
          id: string;
          venue_id: string;
          song_id: string;
          user_id: string;
          current_bid_cents: number;
          original_bid_cents: number;
          status: QueueStatus;
          queued_at: string;
          started_playing_at: string | null;
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          venue_id: string;
          song_id: string;
          user_id: string;
          current_bid_cents: number;
          original_bid_cents: number;
          status?: QueueStatus;
          queued_at?: string;
          started_playing_at?: string | null;
          finished_at?: string | null;
        };
        Update: Partial<{
          status: QueueStatus;
          current_bid_cents: number;
          started_playing_at: string | null;
          finished_at: string | null;
        }>;
        Relationships: [
          {
            foreignKeyName: 'queue_song_id_fkey';
            columns: ['song_id'];
            isOneToOne: false;
            referencedRelation: 'songs';
            referencedColumns: ['id'];
          },
        ];
      };
      songs: {
        Row: {
          id: string;
          external_id: string;
          title: string;
          artist: string;
          duration_seconds: number;
          thumbnail_url: string | null;
        };
        Insert: {
          id?: string;
          external_id: string;
          title: string;
          artist: string;
          duration_seconds: number;
          thumbnail_url?: string | null;
        };
        Update: Partial<{
          external_id: string;
          title: string;
          artist: string;
          duration_seconds: number;
          thumbnail_url: string | null;
        }>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      validate_player_token: {
        Args: { p_token: string };
        Returns: Array<{ token_id: string; venue_id: string }>;
      };
      claim_next_queue: { Args: { p_venue_id: string }; Returns: Json };
      complete_playing: { Args: { p_venue_id: string; p_queue_id: string }; Returns: Json };
      skip_playing: { Args: { p_venue_id: string; p_queue_id: string }; Returns: Json };
      heartbeat_player: {
        Args: { p_token_id: string; p_state: string; p_current_queue_id?: string | null };
        Returns: Json;
      };
    };
    Enums: { queue_status: QueueStatus };
    CompositeTypes: { [_ in never]: never };
  };
};
