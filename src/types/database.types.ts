/**
 * Baseline TypeScript database types inferred from Architecture Document AVT-ARCH-001.
 * Regenerate from the official Supabase project via Supabase CLI once schema and RLS
 * policies are confirmed.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type TableDef<Row extends Record<string, unknown>, Insert extends Record<string, unknown>, Update extends Record<string, unknown>> = {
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
          created_at: string | null;
          updated_at: string | null;
        },
        {
          id: string;
          name?: string | null;
          title?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        },
        {
          id?: string;
          name?: string | null;
          title?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        }
      >;
      contact_information: TableDef<
        {
          user_id: string;
          email: string | null;
          country_code: string | null;
          phone: string | null;
          address: string | null;
          updated_at: string | null;
        },
        {
          user_id: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          updated_at?: string | null;
        },
        {
          user_id?: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          updated_at?: string | null;
        }
      >;
      social_links: TableDef<
        {
          id: string;
          user_id: string;
          platform: string;
          username: string;
          updated_at: string | null;
        },
        {
          id?: string;
          user_id: string;
          platform: string;
          username: string;
          updated_at?: string | null;
        },
        {
          id?: string;
          user_id?: string;
          platform?: string;
          username?: string;
          updated_at?: string | null;
        }
      >;
      profile_expertise_skills: TableDef<
        {
          user_id: string;
          services: Json | null;
          portfolio_links: Json | null;
          cover_letter: string | null;
          skills: Json | null;
          updated_at: string | null;
        },
        {
          user_id: string;
          services?: Json | null;
          portfolio_links?: Json | null;
          cover_letter?: string | null;
          skills?: Json | null;
          updated_at?: string | null;
        },
        {
          user_id?: string;
          services?: Json | null;
          portfolio_links?: Json | null;
          cover_letter?: string | null;
          skills?: Json | null;
          updated_at?: string | null;
        }
      >;
      user_settings: TableDef<
        {
          user_id: string;
          language: string | null;
          subscription_theme: string | null;
          vcard_theme: string | null;
          updated_at: string | null;
        },
        {
          user_id: string;
          language?: string | null;
          subscription_theme?: string | null;
          vcard_theme?: string | null;
          updated_at?: string | null;
        },
        {
          user_id?: string;
          language?: string | null;
          subscription_theme?: string | null;
          vcard_theme?: string | null;
          updated_at?: string | null;
        }
      >;
      company_profiles: TableDef<
        {
          user_id: string;
          company_name: string | null;
          website_url: string | null;
          title: string | null;
          description: string | null;
          logo_url: string | null;
          updated_at: string | null;
        },
        {
          user_id: string;
          company_name?: string | null;
          website_url?: string | null;
          title?: string | null;
          description?: string | null;
          logo_url?: string | null;
          updated_at?: string | null;
        },
        {
          user_id?: string;
          company_name?: string | null;
          website_url?: string | null;
          title?: string | null;
          description?: string | null;
          logo_url?: string | null;
          updated_at?: string | null;
        }
      >;
      company_contacts: TableDef<
        {
          user_id: string;
          email: string | null;
          country_code: string | null;
          phone: string | null;
          address: string | null;
          updated_at: string | null;
        },
        {
          user_id: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          updated_at?: string | null;
        },
        {
          user_id?: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          updated_at?: string | null;
        }
      >;
      company_social_links: TableDef<
        {
          id: string;
          user_id: string;
          platform: string;
          username: string;
          updated_at: string | null;
        },
        {
          id?: string;
          user_id: string;
          platform: string;
          username: string;
          updated_at?: string | null;
        },
        {
          id?: string;
          user_id?: string;
          platform?: string;
          username?: string;
          updated_at?: string | null;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};
