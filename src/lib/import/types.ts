// A shared album or folder the site can look into. Google Drive is the only one
// built, because it is the only one of the three with an official way to read a
// folder without somebody picking the photos by hand each time
// (docs/line-journal-setup.md has the comparison). Another source only needs
// these two functions.

export type ImportKind = "journal" | "used" | "new";

export type AlbumFile = {
  /** Stable for the life of the file, e.g. "drive:1AbC". */
  key: string;
  kind: ImportKind;
  /** A folder of its own is one post, and its name is the sentence for it. */
  folder: { id: string; caption: string } | null;
  mimeType: string;
  size: number;
  /** When it was put in the album. */
  addedAt: number;
  /** When it was taken, for the order. */
  takenAt: number;
};

export interface AlbumSource {
  list(): Promise<AlbumFile[]>;
  download(file: AlbumFile): Promise<{ data: Buffer; mimeType: string }>;
}

/** The message is shown to the owner. */
export class AlbumError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AlbumError";
  }
}
