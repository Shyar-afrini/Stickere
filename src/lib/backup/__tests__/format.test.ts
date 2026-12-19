import {
  BACKUP_VERSION,
  BackupFormatError,
  decodeBackup,
  encodeBackup,
  readManifest,
  type BackupManifest,
} from "@/lib/backup/format";

const bytesOf = (text: string) => new TextEncoder().encode(text);

const manifest = (files: BackupManifest["files"]): BackupManifest => ({
  version: BACKUP_VERSION,
  createdAt: 1_766_000_000_000,
  packs: [],
  stickers: [],
  tags: [{ id: 1, name: "trip" }] as BackupManifest["tags"],
  stickerTags: [],
  files,
});

const image = bytesOf("RIFF....WEBPVP8 image");
const sound = bytesOf("OggS sound");

function validBackup() {
  return encodeBackup(
    manifest([
      { path: "stickers/a.webp", size: image.length },
      { path: "stickers/a.opus", size: sound.length },
    ]),
    [image, sound],
  );
}

/** A backup whose header is right but whose manifest bytes are `json`. */
function withManifest(json: string) {
  const body = bytesOf(json);
  const header = new Uint8Array(20);
  header.set(bytesOf("STICKERE-BACKUP"), 0);
  header[15] = BACKUP_VERSION;
  new DataView(header.buffer).setUint32(16, body.length);
  const out = new Uint8Array(header.length + body.length);
  out.set(header);
  out.set(body, header.length);
  return out;
}

describe("backup format", () => {
  it("round-trips the manifest and every file, images and sounds alike", () => {
    const { manifest: read, files } = decodeBackup(validBackup());
    expect(read.tags).toEqual([{ id: 1, name: "trip" }]);
    expect(files.map((file) => file.path)).toEqual(["stickers/a.webp", "stickers/a.opus"]);
    expect(Array.from(files[0].data)).toEqual(Array.from(image));
    expect(Array.from(files[1].data)).toEqual(Array.from(sound));
  });

  it("round-trips an empty library", () => {
    const { manifest: read, files } = decodeBackup(encodeBackup(manifest([]), []));
    expect(read.files).toEqual([]);
    expect(files).toEqual([]);
  });

  it("reads the manifest of a backup inside a larger buffer", () => {
    const backup = validBackup();
    const padded = new Uint8Array(backup.length + 8);
    padded.set(backup, 8);
    expect(readManifest(padded.subarray(8)).manifest.files).toHaveLength(2);
  });

  describe("refuses damaged or foreign files", () => {
    const refuses = (bytes: Uint8Array) =>
      expect(() => decodeBackup(bytes)).toThrow(BackupFormatError);

    it("an empty file", () => refuses(new Uint8Array()));
    it("a file shorter than the header", () => refuses(bytesOf("STICKERE")));
    it("another file type", () => refuses(bytesOf("PK\u0003\u0004 a zip file with more bytes")));

    it("a newer format version", () => {
      const bytes = validBackup();
      bytes[15] = BACKUP_VERSION + 1;
      refuses(bytes);
    });

    it("a manifest cut short", () => refuses(validBackup().subarray(0, 30)));
    it("image data cut short", () => {
      const bytes = validBackup();
      refuses(bytes.subarray(0, bytes.length - 1));
    });

    it("a manifest that isn't JSON", () => refuses(withManifest("{not json")));
    it("a manifest that is JSON null", () => refuses(withManifest("null")));
    it("a manifest missing its lists", () => refuses(withManifest('{"version":1}')));

    it.each(["../outside.webp", "stickers/../x", "/etc/passwd", "stickers/sub/x.webp", "drafts/x.png"])(
      "a file path outside the stickers folder: %s",
      (path) => refuses(encodeBackup(manifest([{ path, size: 1 }]), [bytesOf("x")])),
    );

    it.each([-1, 1.5, Number.NaN])("a file with an impossible size: %s", (size) => {
      refuses(encodeBackup(manifest([{ path: "stickers/a.webp", size }]), [bytesOf("x")]));
    });
  });
});
