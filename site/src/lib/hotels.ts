// One hotel from the live price search, shared by the server route and the Hotels page.
export interface Hotel {
  name: string;
  /** Hotel class, 1 to 5. */
  stars?: number;
  rating?: number;
  reviews?: number;
  /** Rupees for one night. */
  perNight: number;
  /** Rupees for the whole stay. */
  total?: number;
  image?: string;
  amenities: string[];
}

export interface HotelReply {
  enabled: boolean;
  hotels?: Hotel[];
}
