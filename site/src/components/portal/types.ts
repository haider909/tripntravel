import type { Right, StaffPerson } from '@/lib/staff-roles';
import type { RequestOptions } from '@/lib/supabase';

export type DbFn = <T = unknown>(path: string, options?: RequestOptions) => Promise<T>;

export interface PortalTools {
  db: DbFn;
  change: (path: string, method: string, body?: unknown) => Promise<void>;
  log: (action: string, ref?: string) => Promise<void>;
  run: (action: () => Promise<void>) => Promise<void>;
  redraw: () => Promise<void>;
  token: () => Promise<string>;
  finishTasks: (ref: string | null | undefined, stage: string) => Promise<void>;
  saved: (text?: string) => void;
  /** Only the owner may change the payment details. The database enforces this too. */
  isOwner: boolean;
  /** Who is signed in, for the rules in staff-roles.ts. */
  person: StaffPerson;
  /** What this person's role allows. The server refuses the rest too. */
  can: (right: Right) => boolean;
}

export interface StaffBookingRow {
  id: string;
  user_id: string;
  ref: string;
  product_type: string;
  product_title: string;
  travel_date: string | null;
  travellers: number;
  lead_name: string;
  phone: string;
  amount: number;
  status: string;
  receipt_path: string | null;
  payment_method?: string | null;
  /** The transaction number the customer typed. */
  payment_ref?: string | null;
  /** Why the last receipt was refused. */
  payment_problem?: string | null;
  /** Another booking with the same receipt file or transaction number. */
  receipt_twin?: string;
  details: { lines?: string[]; parts?: Array<{ title: string; price: number }>; notice?: { kind: string; message: string; at: string }; ticket_link?: { url: string; page?: string; expires: string } } | null;
  created_at: string;
  /** The subject of an email about this booking that did not go out. */
  mail_unsent?: string;
}

export interface StaffBookingOffer {
  booking_id: string;
  options: Array<{ text: string; price: number }> | null;
  payment_instructions: string | null;
  chosen: number | null;
  /** The first ticket file; all of them are in ticket_files. */
  ticket_path: string | null;
  ticket_files?: string[] | null;
  updated_at?: string;
}

export interface QuoteRequestRow {
  id: string;
  ref: string | null;
  status: string;
  service: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  company: string | null;
  details: string | null;
  created_at: string;
  mail_unsent?: string;
}

export interface StaffTaskRow {
  id: string;
  title: string;
  status: 'todo' | 'doing' | 'done';
  priority: 'normal' | 'high' | 'low';
  assignee: string | null;
  due: string | null;
  ref: string | null;
  created_by: string | null;
  created_at: string;
}

