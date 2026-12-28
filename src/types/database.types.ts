/**
 * TypeScript database schema aligned with the versioned SQL migrations in
 * supabase/migrations/202612090001_core_application_tables.sql.
 * Regenerate with Supabase CLI (`supabase gen types typescript`) after applying
 * approved migrations to verify exact live parity.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type TableDef<
  Row extends Record<string, unknown>,
  Insert extends Record<string, unknown>,
  Update extends Record<string, unknown>,
> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: TableDef<
        {
          id: string;
          name: string | null;
          title: string | null;
          about: string | null;
          avatar_url: string | null;
          cover_url: string | null;
          username_slug: string | null;
          is_public: boolean;
          organization: string | null;
          city: string | null;
          country: string | null;
          location: string | null;
          visibility_config: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          name?: string | null;
          title?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          username_slug?: string | null;
          is_public?: boolean;
          organization?: string | null;
          city?: string | null;
          country?: string | null;
          location?: string | null;
          visibility_config?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          name?: string | null;
          title?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          username_slug?: string | null;
          is_public?: boolean;
          organization?: string | null;
          city?: string | null;
          country?: string | null;
          location?: string | null;
          visibility_config?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      contact_information: TableDef<
        {
          id: string;
          user_id: string;
          email: string | null;
          country_code: string | null;
          phone: string | null;
          address: string | null;
          website: string | null;
          additional_emails: Json;
          additional_phones: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          website?: string | null;
          additional_emails?: Json;
          additional_phones?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          website?: string | null;
          additional_emails?: Json;
          additional_phones?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      social_links: TableDef<
        {
          id: string;
          user_id: string;
          platform: string;
          username: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          platform: string;
          username: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          platform?: string;
          username?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      profile_expertise_skills: TableDef<
        {
          id: string;
          user_id: string;
          services: Json;
          portfolio_links: Json;
          cover_letter: string | null;
          skills: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          services?: Json;
          portfolio_links?: Json;
          cover_letter?: string | null;
          skills?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          services?: Json;
          portfolio_links?: Json;
          cover_letter?: string | null;
          skills?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      user_settings: TableDef<
        {
          id: string;
          user_id: string;
          language: string;
          subscription_theme: string;
          vcard_theme: string;
          pending_connection_reminder_enabled: boolean;
          pending_connection_reminder_delay_minutes: number;
          active_workspace_id: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          language?: string;
          subscription_theme?: string;
          vcard_theme?: string;
          pending_connection_reminder_enabled?: boolean;
          pending_connection_reminder_delay_minutes?: number;
          active_workspace_id?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          language?: string;
          subscription_theme?: string;
          vcard_theme?: string;
          pending_connection_reminder_enabled?: boolean;
          pending_connection_reminder_delay_minutes?: number;
          active_workspace_id?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      user_entitlements: TableDef<
        {
          user_id: string;
          tier: string;
          created_at: string;
          updated_at: string;
        },
        {
          user_id: string;
          tier?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          tier?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      sharing_configs: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          qr_color: string;
          qr_style: string;
          qr_logo_url: string | null;
          badge_type: string;
          badge_fields: Json;
          badge_cta: string;
          vb_color: string;
          vb_fields: Json;
          vb_source: string;
          vb_image_url: string;
          sig_avatar_url: string | null;
          sig_banner_url: string | null;
          sig_link_url: string | null;
          sig_fields: Json;
          sig_disclaimer: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          qr_color?: string;
          qr_style?: string;
          qr_logo_url?: string | null;
          badge_type?: string;
          badge_fields?: Json;
          badge_cta?: string;
          vb_color?: string;
          vb_fields?: Json;
          vb_source?: string;
          vb_image_url?: string;
          sig_avatar_url?: string | null;
          sig_banner_url?: string | null;
          sig_link_url?: string | null;
          sig_fields?: Json;
          sig_disclaimer?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          qr_color?: string;
          qr_style?: string;
          qr_logo_url?: string | null;
          badge_type?: string;
          badge_fields?: Json;
          badge_cta?: string;
          vb_color?: string;
          vb_fields?: Json;
          vb_source?: string;
          vb_image_url?: string;
          sig_avatar_url?: string | null;
          sig_banner_url?: string | null;
          sig_link_url?: string | null;
          sig_fields?: Json;
          sig_disclaimer?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      company_profiles: TableDef<
        {
          id: string;
          user_id: string;
          company_name: string | null;
          website_url: string | null;
          title: string | null;
          description: string | null;
          logo_url: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          company_name?: string | null;
          website_url?: string | null;
          title?: string | null;
          description?: string | null;
          logo_url?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          company_name?: string | null;
          website_url?: string | null;
          title?: string | null;
          description?: string | null;
          logo_url?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      company_contacts: TableDef<
        {
          id: string;
          user_id: string;
          email: string | null;
          country_code: string | null;
          phone: string | null;
          address: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      company_social_links: TableDef<
        {
          id: string;
          user_id: string;
          platform: string;
          username: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          platform: string;
          username: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          platform?: string;
          username?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      connections: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          contact_name: string;
          contact_title: string | null;
          contact_company: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          contact_website: string | null;
          contact_handle: string | null;
          location: string | null;
          meeting_at: string;
          source: string;
          status: string;
          follow_up_status: string;
          notes: string | null;
          card_scan_image_path: string | null;
          dedupe_key: string | null;
          response_token_hash: string | null;
          responded_at: string | null;
          department_name: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          contact_name: string;
          contact_title?: string | null;
          contact_company?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          contact_website?: string | null;
          contact_handle?: string | null;
          location?: string | null;
          meeting_at?: string;
          source: string;
          status?: string;
          follow_up_status?: string;
          notes?: string | null;
          card_scan_image_path?: string | null;
          dedupe_key?: string | null;
          response_token_hash?: string | null;
          responded_at?: string | null;
          department_name?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          contact_name?: string;
          contact_title?: string | null;
          contact_company?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          contact_website?: string | null;
          contact_handle?: string | null;
          location?: string | null;
          meeting_at?: string;
          source?: string;
          status?: string;
          follow_up_status?: string;
          notes?: string | null;
          card_scan_image_path?: string | null;
          dedupe_key?: string | null;
          response_token_hash?: string | null;
          responded_at?: string | null;
          department_name?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      lead_capture_configs: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          enabled: boolean;
          header_text: string;
          disclaimer_text: string;
          button_text: string;
          fields: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          enabled?: boolean;
          header_text?: string;
          disclaimer_text?: string;
          button_text?: string;
          fields?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          enabled?: boolean;
          header_text?: string;
          disclaimer_text?: string;
          button_text?: string;
          fields?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      lead_submissions: TableDef<
        {
          id: string;
          owner_user_id: string;
          connection_id: string | null;
          source: string;
          client_submission_id: string;
          visitor_name: string;
          visitor_email: string | null;
          visitor_phone: string | null;
          custom_fields: Json;
          communication_consent: boolean;
          opted_out_at: string | null;
          submitted_offline_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          owner_user_id: string;
          connection_id?: string | null;
          source: string;
          client_submission_id: string;
          visitor_name: string;
          visitor_email?: string | null;
          visitor_phone?: string | null;
          custom_fields?: Json;
          communication_consent?: boolean;
          opted_out_at?: string | null;
          submitted_offline_at?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          owner_user_id?: string;
          connection_id?: string | null;
          source?: string;
          client_submission_id?: string;
          visitor_name?: string;
          visitor_email?: string | null;
          visitor_phone?: string | null;
          custom_fields?: Json;
          communication_consent?: boolean;
          opted_out_at?: string | null;
          submitted_offline_at?: string | null;
          created_at?: string;
        }
      >;
      follow_up_configs: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          message_enabled: boolean;
          message_platform: string;
          message_from_header: string;
          message_body: string;
          message_cta: string;
          message_delay_minutes: number;
          message_extra_fields: Json;
          email_enabled: boolean;
          email_to: string;
          email_cc: string;
          email_subject: string;
          email_body: string;
          email_delay_minutes: number;
          email_extra_fields: Json;
          email_attachments: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          message_enabled?: boolean;
          message_platform?: string;
          message_from_header?: string;
          message_body?: string;
          message_cta?: string;
          message_delay_minutes?: number;
          message_extra_fields?: Json;
          email_enabled?: boolean;
          email_to?: string;
          email_cc?: string;
          email_subject?: string;
          email_body?: string;
          email_delay_minutes?: number;
          email_extra_fields?: Json;
          email_attachments?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          message_enabled?: boolean;
          message_platform?: string;
          message_from_header?: string;
          message_body?: string;
          message_cta?: string;
          message_delay_minutes?: number;
          message_extra_fields?: Json;
          email_enabled?: boolean;
          email_to?: string;
          email_cc?: string;
          email_subject?: string;
          email_body?: string;
          email_delay_minutes?: number;
          email_extra_fields?: Json;
          email_attachments?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      reminders: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          department_name: string | null;
          reminder_type: string;
          connection_id: string | null;
          source_note_id: string | null;
          contact_id: string | null;
          assigned_to_user_id: string | null;
          commitment_category: string | null;
          completed_at: string | null;
          person_name: string;
          title: string | null;
          remind_at: string;
          status: string;
          error_message: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          department_name?: string | null;
          reminder_type: string;
          connection_id?: string | null;
          source_note_id?: string | null;
          contact_id?: string | null;
          assigned_to_user_id?: string | null;
          commitment_category?: string | null;
          completed_at?: string | null;
          person_name: string;
          title?: string | null;
          remind_at: string;
          status?: string;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          department_name?: string | null;
          reminder_type?: string;
          connection_id?: string | null;
          source_note_id?: string | null;
          contact_id?: string | null;
          assigned_to_user_id?: string | null;
          commitment_category?: string | null;
          completed_at?: string | null;
          person_name?: string;
          title?: string | null;
          remind_at?: string;
          status?: string;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      scheduled_jobs: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          job_type: string;
          connection_id: string | null;
          lead_submission_id: string | null;
          reminder_id: string | null;
          idempotency_key: string;
          scheduled_for: string;
          status: string;
          attempts: number;
          last_error: string | null;
          payload: Json;
          processed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          job_type: string;
          connection_id?: string | null;
          lead_submission_id?: string | null;
          reminder_id?: string | null;
          idempotency_key: string;
          scheduled_for: string;
          status?: string;
          attempts?: number;
          last_error?: string | null;
          payload?: Json;
          processed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          job_type?: string;
          connection_id?: string | null;
          lead_submission_id?: string | null;
          reminder_id?: string | null;
          idempotency_key?: string;
          scheduled_for?: string;
          status?: string;
          attempts?: number;
          last_error?: string | null;
          payload?: Json;
          processed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      notifications: TableDef<
        {
          id: string;
          user_id: string;
          type: string;
          title: string;
          body: string;
          connection_id: string | null;
          read_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          type: string;
          title: string;
          body: string;
          connection_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          type?: string;
          title?: string;
          body?: string;
          connection_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        }
      >;
      public_rate_limits: TableDef<
        {
          bucket_key: string;
          window_start: string;
          hit_count: number;
        },
        {
          bucket_key: string;
          window_start?: string;
          hit_count?: number;
        },
        {
          bucket_key?: string;
          window_start?: string;
          hit_count?: number;
        }
      >;
      meeting_notes: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          connection_id: string | null;
          department_name: string | null;
          title: string;
          meeting_date: string;
          raw_input: string;
          structured_notes: Json;
          ai_people: Json;
          ai_opportunities: Json;
          ai_follow_up_suggestions: Json;
          provider_used: string | null;
          external_source: string | null;
          external_id: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          connection_id?: string | null;
          department_name?: string | null;
          title: string;
          meeting_date?: string;
          raw_input: string;
          structured_notes?: Json;
          ai_people?: Json;
          ai_opportunities?: Json;
          ai_follow_up_suggestions?: Json;
          provider_used?: string | null;
          external_source?: string | null;
          external_id?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          connection_id?: string | null;
          department_name?: string | null;
          title?: string;
          meeting_date?: string;
          raw_input?: string;
          structured_notes?: Json;
          ai_people?: Json;
          ai_opportunities?: Json;
          ai_follow_up_suggestions?: Json;
          provider_used?: string | null;
          external_source?: string | null;
          external_id?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      linked_accounts: TableDef<
        {
          id: string;
          user_id: string;
          provider: string;
          provider_account_id: string;
          account_handle: string | null;
          profile_url: string | null;
          status: string;
          connected_at: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          provider: string;
          provider_account_id: string;
          account_handle?: string | null;
          profile_url?: string | null;
          status?: string;
          connected_at?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          provider?: string;
          provider_account_id?: string;
          account_handle?: string | null;
          profile_url?: string | null;
          status?: string;
          connected_at?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      linked_account_secrets: TableDef<
        {
          id: string;
          linked_account_id: string;
          encrypted_access_token: string;
          encrypted_refresh_token: string | null;
          expires_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          linked_account_id: string;
          encrypted_access_token: string;
          encrypted_refresh_token?: string | null;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          linked_account_id?: string;
          encrypted_access_token?: string;
          encrypted_refresh_token?: string | null;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      workspaces: TableDef<
        {
          id: string;
          owner_user_id: string;
          name: string;
          slug: string;
          workspace_type: string;
          description: string | null;
          icon_url: string | null;
          is_personal: boolean;
          status: string;
          deactivated_at: string | null;
          deletion_requested_at: string | null;
          scheduled_purge_at: string | null;
          archived_at: string | null;
          allow_member_invite_sharing: boolean;
          share_invite_token_hash: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          owner_user_id: string;
          name: string;
          slug: string;
          workspace_type?: string;
          description?: string | null;
          icon_url?: string | null;
          is_personal?: boolean;
          status?: string;
          deactivated_at?: string | null;
          deletion_requested_at?: string | null;
          scheduled_purge_at?: string | null;
          archived_at?: string | null;
          allow_member_invite_sharing?: boolean;
          share_invite_token_hash?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          owner_user_id?: string;
          name?: string;
          slug?: string;
          workspace_type?: string;
          description?: string | null;
          icon_url?: string | null;
          is_personal?: boolean;
          status?: string;
          deactivated_at?: string | null;
          deletion_requested_at?: string | null;
          scheduled_purge_at?: string | null;
          archived_at?: string | null;
          allow_member_invite_sharing?: boolean;
          share_invite_token_hash?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      workspace_members: TableDef<
        {
          id: string;
          workspace_id: string;
          user_id: string;
          role: string;
          department_name: string | null;
          module_permissions: Json;
          data_access_since: string | null;
          invited_by: string | null;
          joined_at: string;
        },
        {
          id?: string;
          workspace_id: string;
          user_id: string;
          role: string;
          department_name?: string | null;
          module_permissions?: Json;
          data_access_since?: string | null;
          invited_by?: string | null;
          joined_at?: string;
        },
        {
          id?: string;
          workspace_id?: string;
          user_id?: string;
          role?: string;
          department_name?: string | null;
          module_permissions?: Json;
          data_access_since?: string | null;
          invited_by?: string | null;
          joined_at?: string;
        }
      >;
      workspace_invitations: TableDef<
        {
          id: string;
          workspace_id: string;
          email: string;
          role: string;
          department_name: string | null;
          module_permissions: Json;
          grant_prior_data_access: boolean;
          token_hash: string;
          invited_by: string;
          status: string;
          expires_at: string;
          responded_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          workspace_id: string;
          email: string;
          role: string;
          department_name?: string | null;
          module_permissions?: Json;
          grant_prior_data_access?: boolean;
          token_hash: string;
          invited_by: string;
          status?: string;
          expires_at: string;
          responded_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          workspace_id?: string;
          email?: string;
          role?: string;
          department_name?: string | null;
          module_permissions?: Json;
          grant_prior_data_access?: boolean;
          token_hash?: string;
          invited_by?: string;
          status?: string;
          expires_at?: string;
          responded_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      workspace_join_requests: TableDef<
        {
          id: string;
          workspace_id: string;
          user_id: string;
          requested_role: string;
          status: string;
          message: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          expires_at: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          workspace_id: string;
          user_id: string;
          requested_role?: string;
          status?: string;
          message?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          workspace_id?: string;
          user_id?: string;
          requested_role?: string;
          status?: string;
          message?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      workspace_removed_members: TableDef<
        {
          id: string;
          workspace_id: string;
          user_id: string;
          email: string | null;
          removed_by: string | null;
          removed_at: string;
        },
        {
          id?: string;
          workspace_id: string;
          user_id: string;
          email?: string | null;
          removed_by?: string | null;
          removed_at?: string;
        },
        {
          id?: string;
          workspace_id?: string;
          user_id?: string;
          email?: string | null;
          removed_by?: string | null;
          removed_at?: string;
        }
      >;
      workspace_viewer_shares: TableDef<
        {
          id: string;
          workspace_id: string;
          viewer_user_id: string;
          shared_by_user_id: string;
          module_key: string;
          record_id: string | null;
          allowed_actions: Json;
          notify_on_revoke: boolean;
          revoked_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          workspace_id: string;
          viewer_user_id: string;
          shared_by_user_id: string;
          module_key: string;
          record_id?: string | null;
          allowed_actions?: Json;
          notify_on_revoke?: boolean;
          revoked_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          workspace_id?: string;
          viewer_user_id?: string;
          shared_by_user_id?: string;
          module_key?: string;
          record_id?: string | null;
          allowed_actions?: Json;
          notify_on_revoke?: boolean;
          revoked_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      workspace_cards: TableDef<
        {
          id: string;
          workspace_id: string;
          username_slug: string | null;
          is_public: boolean;
          name: string | null;
          title: string | null;
          organization: string | null;
          city: string | null;
          country: string | null;
          location: string | null;
          about: string | null;
          avatar_url: string | null;
          cover_url: string | null;
          vcard_theme: string;
          visibility_config: Json;
          contact_email: string | null;
          contact_country_code: string | null;
          contact_phone: string | null;
          contact_address: string | null;
          contact_website: string | null;
          additional_emails: Json;
          additional_phones: Json;
          social_links: Json;
          services: Json;
          skills: Json;
          portfolio_links: Json;
          cover_letter: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          workspace_id: string;
          username_slug?: string | null;
          is_public?: boolean;
          name?: string | null;
          title?: string | null;
          organization?: string | null;
          city?: string | null;
          country?: string | null;
          location?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          vcard_theme?: string;
          visibility_config?: Json;
          contact_email?: string | null;
          contact_country_code?: string | null;
          contact_phone?: string | null;
          contact_address?: string | null;
          contact_website?: string | null;
          additional_emails?: Json;
          additional_phones?: Json;
          social_links?: Json;
          services?: Json;
          skills?: Json;
          portfolio_links?: Json;
          cover_letter?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          workspace_id?: string;
          username_slug?: string | null;
          is_public?: boolean;
          name?: string | null;
          title?: string | null;
          organization?: string | null;
          city?: string | null;
          country?: string | null;
          location?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          vcard_theme?: string;
          visibility_config?: Json;
          contact_email?: string | null;
          contact_country_code?: string | null;
          contact_phone?: string | null;
          contact_address?: string | null;
          contact_website?: string | null;
          additional_emails?: Json;
          additional_phones?: Json;
          social_links?: Json;
          services?: Json;
          skills?: Json;
          portfolio_links?: Json;
          cover_letter?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      contacts: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          connection_id: string | null;
          matched_avtive_user_id: string | null;
          relationship_type: string;
          full_name: string;
          title: string | null;
          company: string | null;
          email: string | null;
          phone: string | null;
          website: string | null;
          handle: string | null;
          location: string | null;
          category: string | null;
          notes: string | null;
          source: string;
          is_disconnected: boolean;
          disconnected_at: string | null;
          department_name: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          connection_id?: string | null;
          matched_avtive_user_id?: string | null;
          relationship_type?: string;
          full_name: string;
          title?: string | null;
          company?: string | null;
          email?: string | null;
          phone?: string | null;
          website?: string | null;
          handle?: string | null;
          location?: string | null;
          category?: string | null;
          notes?: string | null;
          source?: string;
          is_disconnected?: boolean;
          disconnected_at?: string | null;
          department_name?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          connection_id?: string | null;
          matched_avtive_user_id?: string | null;
          relationship_type?: string;
          full_name?: string;
          title?: string | null;
          company?: string | null;
          email?: string | null;
          phone?: string | null;
          website?: string | null;
          handle?: string | null;
          location?: string | null;
          category?: string | null;
          notes?: string | null;
          source?: string;
          is_disconnected?: boolean;
          disconnected_at?: string | null;
          department_name?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      contact_tags: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          name: string;
          color: string;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          name: string;
          color?: string;
          created_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          name?: string;
          color?: string;
          created_at?: string;
        }
      >;
      contact_tag_assignments: TableDef<
        {
          contact_id: string;
          tag_id: string;
          created_at: string;
        },
        {
          contact_id: string;
          tag_id: string;
          created_at?: string;
        },
        {
          contact_id?: string;
          tag_id?: string;
          created_at?: string;
        }
      >;
      meeting_recordings: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          meeting_note_id: string | null;
          connection_id: string | null;
          storage_path: string;
          mime_type: string;
          file_size_bytes: number;
          duration_seconds: number | null;
          consent_confirmed: boolean;
          consent_confirmed_at: string;
          consent_note: string | null;
          transcript: string | null;
          status: string;
          retention_expires_at: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          meeting_note_id?: string | null;
          connection_id?: string | null;
          storage_path: string;
          mime_type: string;
          file_size_bytes: number;
          duration_seconds?: number | null;
          consent_confirmed: boolean;
          consent_confirmed_at?: string;
          consent_note?: string | null;
          transcript?: string | null;
          status?: string;
          retention_expires_at?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          meeting_note_id?: string | null;
          connection_id?: string | null;
          storage_path?: string;
          mime_type?: string;
          file_size_bytes?: number;
          duration_seconds?: number | null;
          consent_confirmed?: boolean;
          consent_confirmed_at?: string;
          consent_note?: string | null;
          transcript?: string | null;
          status?: string;
          retention_expires_at?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      ai_action_items: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          meeting_note_id: string | null;
          connection_id: string | null;
          contact_id: string | null;
          description: string;
          category: string;
          responsible_party: string;
          responsible_label: string | null;
          assigned_to_user_id: string | null;
          department_name: string | null;
          due_at: string | null;
          status: string;
          reminder_id: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          meeting_note_id?: string | null;
          connection_id?: string | null;
          contact_id?: string | null;
          description: string;
          category?: string;
          responsible_party?: string;
          responsible_label?: string | null;
          assigned_to_user_id?: string | null;
          department_name?: string | null;
          due_at?: string | null;
          status?: string;
          reminder_id?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          meeting_note_id?: string | null;
          connection_id?: string | null;
          contact_id?: string | null;
          description?: string;
          category?: string;
          responsible_party?: string;
          responsible_label?: string | null;
          assigned_to_user_id?: string | null;
          department_name?: string | null;
          due_at?: string | null;
          status?: string;
          reminder_id?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      recommendation_requests: TableDef<
        {
          id: string;
          owner_user_id: string;
          workspace_id: string | null;
          recommender_email: string;
          recommender_name: string | null;
          relationship: string;
          position: string;
          request_message: string | null;
          token_hash: string;
          status: string;
          expires_at: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          owner_user_id: string;
          workspace_id?: string | null;
          recommender_email: string;
          recommender_name?: string | null;
          relationship: string;
          position: string;
          request_message?: string | null;
          token_hash: string;
          status?: string;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          owner_user_id?: string;
          workspace_id?: string | null;
          recommender_email?: string;
          recommender_name?: string | null;
          relationship?: string;
          position?: string;
          request_message?: string | null;
          token_hash?: string;
          status?: string;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      recommendations: TableDef<
        {
          id: string;
          request_id: string | null;
          owner_user_id: string;
          workspace_id: string | null;
          recommender_name: string;
          recommender_email: string;
          recommender_position: string;
          relationship: string;
          rating: number;
          content: string;
          status: string;
          reviewed_at: string | null;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          request_id?: string | null;
          owner_user_id: string;
          workspace_id?: string | null;
          recommender_name: string;
          recommender_email: string;
          recommender_position: string;
          relationship: string;
          rating: number;
          content: string;
          status?: string;
          reviewed_at?: string | null;
          published_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          request_id?: string | null;
          owner_user_id?: string;
          workspace_id?: string | null;
          recommender_name?: string;
          recommender_email?: string;
          recommender_position?: string;
          relationship?: string;
          rating?: number;
          content?: string;
          status?: string;
          reviewed_at?: string | null;
          published_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      identity_verifications: TableDef<
        {
          id: string;
          user_id: string;
          method: string;
          document_front_path: string | null;
          document_back_path: string | null;
          selfie_path: string | null;
          address_proof_path: string | null;
          linkedin_url: string | null;
          submission_notes: string | null;
          status: string;
          reviewer_id: string | null;
          reviewer_notes: string | null;
          submitted_at: string;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          method: string;
          document_front_path?: string | null;
          document_back_path?: string | null;
          selfie_path?: string | null;
          address_proof_path?: string | null;
          linkedin_url?: string | null;
          submission_notes?: string | null;
          status?: string;
          reviewer_id?: string | null;
          reviewer_notes?: string | null;
          submitted_at?: string;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          method?: string;
          document_front_path?: string | null;
          document_back_path?: string | null;
          selfie_path?: string | null;
          address_proof_path?: string | null;
          linkedin_url?: string | null;
          submission_notes?: string | null;
          status?: string;
          reviewer_id?: string | null;
          reviewer_notes?: string | null;
          submitted_at?: string;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      notification_preferences: TableDef<
        {
          user_id: string;
          in_app_enabled: boolean;
          email_enabled: boolean;
          workspace_events_in_app: boolean;
          workspace_events_email: boolean;
          networking_events_in_app: boolean;
          networking_events_email: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          user_id: string;
          in_app_enabled?: boolean;
          email_enabled?: boolean;
          workspace_events_in_app?: boolean;
          workspace_events_email?: boolean;
          networking_events_in_app?: boolean;
          networking_events_email?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          in_app_enabled?: boolean;
          email_enabled?: boolean;
          workspace_events_in_app?: boolean;
          workspace_events_email?: boolean;
          networking_events_in_app?: boolean;
          networking_events_email?: boolean;
          created_at?: string;
          updated_at?: string;
        }
      >;
      export_requests: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          scope: Json;
          format: string;
          status: string;
          storage_path: string | null;
          file_name: string | null;
          file_size_bytes: number | null;
          expires_at: string | null;
          error_message: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          scope?: Json;
          format: string;
          status?: string;
          storage_path?: string | null;
          file_name?: string | null;
          file_size_bytes?: number | null;
          expires_at?: string | null;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          scope?: Json;
          format?: string;
          status?: string;
          storage_path?: string | null;
          file_name?: string | null;
          file_size_bytes?: number | null;
          expires_at?: string | null;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      platform_admins: TableDef<
        {
          user_id: string;
          admin_role: string;
          granted_by: string | null;
          created_at: string;
        },
        {
          user_id: string;
          admin_role?: string;
          granted_by?: string | null;
          created_at?: string;
        },
        {
          user_id?: string;
          admin_role?: string;
          granted_by?: string | null;
          created_at?: string;
        }
      >;
      account_suspensions: TableDef<
        {
          id: string;
          user_id: string;
          reason: string;
          status: string;
          suspended_by: string | null;
          suspended_at: string;
          lifted_at: string | null;
          lifted_by: string | null;
        },
        {
          id?: string;
          user_id: string;
          reason: string;
          status?: string;
          suspended_by?: string | null;
          suspended_at?: string;
          lifted_at?: string | null;
          lifted_by?: string | null;
        },
        {
          id?: string;
          user_id?: string;
          reason?: string;
          status?: string;
          suspended_by?: string | null;
          suspended_at?: string;
          lifted_at?: string | null;
          lifted_by?: string | null;
        }
      >;
      profile_reports: TableDef<
        {
          id: string;
          reported_slug: string;
          reported_user_id: string | null;
          reported_workspace_id: string | null;
          reporter_user_id: string | null;
          reporter_email: string | null;
          reason: string;
          details: string | null;
          status: string;
          moderation_action: string | null;
          moderator_notes: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          reported_slug: string;
          reported_user_id?: string | null;
          reported_workspace_id?: string | null;
          reporter_user_id?: string | null;
          reporter_email?: string | null;
          reason: string;
          details?: string | null;
          status?: string;
          moderation_action?: string | null;
          moderator_notes?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          reported_slug?: string;
          reported_user_id?: string | null;
          reported_workspace_id?: string | null;
          reporter_user_id?: string | null;
          reporter_email?: string | null;
          reason?: string;
          details?: string | null;
          status?: string;
          moderation_action?: string | null;
          moderator_notes?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      platform_admin_actions: TableDef<
        {
          id: string;
          admin_user_id: string;
          action_type: string;
          target_type: string;
          target_id: string;
          details: Json;
          created_at: string;
        },
        {
          id?: string;
          admin_user_id: string;
          action_type: string;
          target_type: string;
          target_id: string;
          details?: Json;
          created_at?: string;
        },
        {
          id?: string;
          admin_user_id?: string;
          action_type?: string;
          target_type?: string;
          target_id?: string;
          details?: Json;
          created_at?: string;
        }
      >;
      account_lifecycle_requests: TableDef<
        {
          id: string;
          user_id: string;
          request_type: string;
          reason: string | null;
          status: string;
          requested_at: string;
          processed_at: string | null;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          request_type: string;
          reason?: string | null;
          status?: string;
          requested_at?: string;
          processed_at?: string | null;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          request_type?: string;
          reason?: string | null;
          status?: string;
          requested_at?: string;
          processed_at?: string | null;
          updated_at?: string;
        }
      >;
      onboarding_resume_drafts: TableDef<
        {
          user_id: string;
          source: string;
          file_name: string | null;
          file_size: number | null;
          mime_type: string | null;
          extraction_method: string | null;
          storage_path: string | null;
          parsed_fields: Json;
          edited_fields: Json;
          warnings: Json;
          missing_fields: Json;
          selected_theme: string;
          expires_at: string;
          created_at: string;
          updated_at: string;
        },
        {
          user_id: string;
          source?: string;
          file_name?: string | null;
          file_size?: number | null;
          mime_type?: string | null;
          extraction_method?: string | null;
          storage_path?: string | null;
          parsed_fields?: Json;
          edited_fields?: Json;
          warnings?: Json;
          missing_fields?: Json;
          selected_theme?: string;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          source?: string;
          file_name?: string | null;
          file_size?: number | null;
          mime_type?: string | null;
          extraction_method?: string | null;
          storage_path?: string | null;
          parsed_fields?: Json;
          edited_fields?: Json;
          warnings?: Json;
          missing_fields?: Json;
          selected_theme?: string;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      legacy_import_runs: TableDef<
        {
          id: string;
          source_format:
            | "csv"
            | "json"
            | "ndjson"
            | "firestore_json"
            | "sql";
          source_filename: string;
          source_sha256: string;
          mode: "dry_run" | "commit";
          status: "completed" | "failed" | "rolled_back";
          total_rows: number;
          created_count: number;
          updated_count: number;
          skipped_count: number;
          failed_count: number;
          error_summary: Json;
          initiated_by: string;
          started_at: string;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          source_format:
            | "csv"
            | "json"
            | "ndjson"
            | "firestore_json"
            | "sql";
          source_filename: string;
          source_sha256: string;
          mode: "dry_run" | "commit";
          status?: "completed" | "failed" | "rolled_back";
          total_rows?: number;
          created_count?: number;
          updated_count?: number;
          skipped_count?: number;
          failed_count?: number;
          error_summary?: Json;
          initiated_by?: string;
          started_at?: string;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          source_format?:
            | "csv"
            | "json"
            | "ndjson"
            | "firestore_json"
            | "sql";
          source_filename?: string;
          source_sha256?: string;
          mode?: "dry_run" | "commit";
          status?: "completed" | "failed" | "rolled_back";
          total_rows?: number;
          created_count?: number;
          updated_count?: number;
          skipped_count?: number;
          failed_count?: number;
          error_summary?: Json;
          initiated_by?: string;
          started_at?: string;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      marketing_waitlist_leads: TableDef<
        {
          id: string;
          full_name: string;
          email: string;
          email_normalized: string;
          phone: string | null;
          phone_normalized: string | null;
          role: string | null;
          source_system:
            | "web_marketing"
            | "legacy_firebase_export"
            | "legacy_csv_export"
            | "legacy_json_export"
            | "legacy_sql_export";
          legacy_source_id: string | null;
          consent_source: string | null;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          utm_term: string | null;
          utm_content: string | null;
          ref_code: string | null;
          is_subscribed: boolean;
          unsubscribe_reason: string | null;
          unsubscribed_at: string | null;
          unsubscribe_token_hash: string | null;
          legacy_raw_payload: Json;
          legacy_created_at: string | null;
          import_run_id: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          full_name: string;
          email: string;
          email_normalized: string;
          phone?: string | null;
          phone_normalized?: string | null;
          role?: string | null;
          source_system?:
            | "web_marketing"
            | "legacy_firebase_export"
            | "legacy_csv_export"
            | "legacy_json_export"
            | "legacy_sql_export";
          legacy_source_id?: string | null;
          consent_source?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_term?: string | null;
          utm_content?: string | null;
          ref_code?: string | null;
          is_subscribed?: boolean;
          unsubscribe_reason?: string | null;
          unsubscribed_at?: string | null;
          unsubscribe_token_hash?: string | null;
          legacy_raw_payload?: Json;
          legacy_created_at?: string | null;
          import_run_id?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          full_name?: string;
          email?: string;
          email_normalized?: string;
          phone?: string | null;
          phone_normalized?: string | null;
          role?: string | null;
          source_system?:
            | "web_marketing"
            | "legacy_firebase_export"
            | "legacy_csv_export"
            | "legacy_json_export"
            | "legacy_sql_export";
          legacy_source_id?: string | null;
          consent_source?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_term?: string | null;
          utm_content?: string | null;
          ref_code?: string | null;
          is_subscribed?: boolean;
          unsubscribe_reason?: string | null;
          unsubscribed_at?: string | null;
          unsubscribe_token_hash?: string | null;
          legacy_raw_payload?: Json;
          legacy_created_at?: string | null;
          import_run_id?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      get_public_card: {
        Args: { p_slug: string };
        Returns: Json;
      };
      submit_public_lead: {
        Args: {
          p_slug: string;
          p_rate_key: string;
          p_source: string;
          p_client_submission_id: string;
          p_visitor_name: string;
          p_visitor_email?: string | null;
          p_visitor_phone?: string | null;
          p_location?: string | null;
          p_custom_fields?: Json;
          p_communication_consent?: boolean;
          p_submitted_offline_at?: string | null;
          p_response_token_hash?: string | null;
        };
        Returns: Json;
      };
      get_connection_invite_summary: {
        Args: { p_token_hash: string };
        Returns: Json;
      };
      respond_to_connection: {
        Args: {
          p_token_hash: string;
          p_decision: string;
        };
        Returns: Json;
      };
      match_public_profile_from_card: {
        Args: {
          p_avtive_slug?: string | null;
          p_email?: string | null;
          p_phone?: string | null;
        };
        Returns: Json;
      };
      get_workspace_invitation_preview: {
        Args: { p_token_hash: string };
        Returns: Json;
      };
      respond_to_workspace_invitation: {
        Args: {
          p_token_hash: string;
          p_decision: string;
        };
        Returns: Json;
      };
      approve_workspace_join_request: {
        Args: {
          p_request_id: string;
        };
        Returns: Json;
      };
      reject_workspace_join_request: {
        Args: {
          p_request_id: string;
        };
        Returns: Json;
      };
      get_workspace_member_directory: {
        Args: { p_workspace_id: string };
        Returns: Json;
      };
      create_workspace_enforced: {
        Args: {
          p_name: string;
          p_slug: string;
          p_workspace_type?: string;
          p_description?: string | null;
          p_icon_url?: string | null;
        };
        Returns: Json;
      };
      ensure_personal_workspace: {
        Args: {
          p_default_name?: string | null;
        };
        Returns: Json;
      };
      transfer_workspace_ownership: {
        Args: {
          p_workspace_id: string;
          p_target_admin_user_id: string;
        };
        Returns: Json;
      };
      set_workspace_lifecycle_state: {
        Args: {
          p_workspace_id: string;
          p_action: string;
        };
        Returns: Json;
      };
      get_recommendation_request_preview: {
        Args: { p_token_hash: string };
        Returns: Json;
      };
      submit_public_recommendation: {
        Args: {
          p_token_hash: string;
          p_rate_key: string;
          p_recommender_name: string;
          p_recommender_position: string;
          p_rating: number;
          p_content: string;
        };
        Returns: Json;
      };
      is_platform_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_user_suspended: {
        Args: { p_user_id: string };
        Returns: boolean;
      };
      check_public_rate_limit: {
        Args: {
          p_bucket_key: string;
          p_max_hits?: number;
          p_window_seconds?: number;
        };
        Returns: Json;
      };
    };
  };
};
