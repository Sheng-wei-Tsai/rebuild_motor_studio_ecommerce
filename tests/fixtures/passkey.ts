// A phone with a passkey, in software. Signs what a real authenticator signs, and
// can be told to do it wrong: another site, no face or finger, an old count.
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";

type Twist = { origin?: string; rpId?: string; verified?: boolean; count?: number; type?: string; challenge?: string; key?: SoftPasskey; crossOrigin?: boolean; userHandle?: string };
const b64 = (data: Uint8Array | string) => Buffer.from(data as Uint8Array).toString("base64url");
const sha = (data: Uint8Array | string) => createHash("sha256").update(data).digest();

export class SoftPasskey {
  readonly id = b64(randomBytes(32));
  count = 0;
  userHandle = "";
  private readonly pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
  /** `counts`: a key that lives on one device and counts up. Synced passkeys always say 0. */
  constructor(private readonly origin = "http://localhost:3231", private readonly rpId = "localhost", private readonly counts = false) {}

  private clientData(type: string, challenge: string, t: Twist) {
    return Buffer.from(JSON.stringify({ type: t.type ?? type, challenge: t.challenge ?? challenge, origin: t.origin ?? this.origin, crossOrigin: t.crossOrigin ?? false }));
  }
  private authData(t: Twist, extra = Buffer.alloc(0)) {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(t.count ?? (this.counts ? ++this.count : 0));
    // Present 1, verified 4, may sync 8, is synced 16, new key 64.
    const flags = 1 | (t.verified === false ? 0 : 4) | (this.counts ? 0 : 24) | (extra.length ? 64 : 0);
    return Buffer.concat([sha(t.rpId ?? this.rpId), Buffer.from([flags]), count, extra]);
  }

  create(options: { challenge: string; user: { id: string } }, t: Twist = {}) {
    this.userHandle = options.user.id;
    const { x, y } = this.pair.publicKey.export({ format: "jwk" });
    const key = isoCBOR.encode(new Map<number, number | Uint8Array>([[1, 2], [3, -7], [-1, 1], [-2, new Uint8Array(Buffer.from(x!, "base64url"))], [-3, new Uint8Array(Buffer.from(y!, "base64url"))]]));
    const raw = Buffer.from(this.id, "base64url");
    const length = Buffer.alloc(2);
    length.writeUInt16BE(raw.length);
    const authData = this.authData(t, Buffer.concat([Buffer.alloc(16), length, raw, key]));
    const attestation = isoCBOR.encode(new Map<string, unknown>([["fmt", "none"], ["attStmt", new Map()], ["authData", new Uint8Array(authData)]]) as never);
    return {
      id: this.id, rawId: this.id, type: "public-key", clientExtensionResults: {},
      response: { clientDataJSON: b64(this.clientData("webauthn.create", options.challenge, t)), attestationObject: b64(attestation), transports: ["internal", "made-up"] },
    };
  }

  get(options: { challenge: string }, t: Twist = {}) {
    const client = this.clientData("webauthn.get", options.challenge, t);
    const authData = this.authData(t);
    const signature = sign("sha256", Buffer.concat([authData, sha(client)]), (t.key ?? this).pair.privateKey);
    return {
      id: this.id, rawId: this.id, type: "public-key", clientExtensionResults: {},
      response: { clientDataJSON: b64(client), authenticatorData: b64(authData), signature: b64(signature), userHandle: t.userHandle ?? this.userHandle },
    };
  }
}
