export interface ScrapedMetadata {
  title: string | null;
  year: number | null;
  genre: string | null;
  publisher: string | null;
  description: string | null;
  coverArtUrl: string | null;
  source: "screenscraper" | "thegamesdb";
}
