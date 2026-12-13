export interface NewsItem {
  title: string;
  url: string;
  /** The website that published it, e.g. "dawn.com". */
  source: string;
  /** "2026-12-13". */
  date: string;
}
