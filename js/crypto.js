const MAGIC_STEGO = [83, 86, 76, 84]; 
const MAGIC_PHOTO = [80, 86, 76, 84]; 
const PACKET_VERSION = 1;
const SALT_SIZE = 16;
const IV_SIZE = 12;
const HEADER_SIZE = 38;
const TAG_SIZE = 16;
const PBKDF2_ROUNDS = 100000;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function isCryptoAvailable() {
  return Boolean(window.crypto && window.crypto.subtle);
}

// chunks
function fillRandomBytes(buffer) {
  const maxChunk = 65536;
  for (let i = 0; i < buffer.length; i += maxChunk) {
    const end = Math.min(i + maxChunk, buffer.length);
    window.crypto.getRandomValues(buffer.subarray(i, end));
  }
  return buffer;
}

function checkMagic(bytes, magic) {
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== magic[i]) {
      return false;
    }
  }
  return true;
}

async function createKeyFromPassword(password, salt) {
  const rawKey = await window.crypto.subtle.importKey(
    "raw",
    textEncoder.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: PBKDF2_ROUNDS,
      hash: "SHA-256",
    },
    rawKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function buildHeader(mode, salt, iv, cipherLength) {
  const header = new Uint8Array(HEADER_SIZE);
  const magic = mode === "photo" ? MAGIC_PHOTO : MAGIC_STEGO;

  for (let i = 0; i < 4; i++) {
    header[i] = magic[i];
  }
  header[4] = PACKET_VERSION;
  header[5] = 0;
  header.set(salt, 6);
  header.set(iv, 22);

  const view = new DataView(header.buffer);
  view.setUint32(34, cipherLength, false);

  return header;
}

function readHeader(bytes) {
  if (!bytes || bytes.length < HEADER_SIZE) {
    return null;
  }

  let mode = null;
  if (checkMagic(bytes, MAGIC_STEGO)) {
    mode = "stego";
  } else if (checkMagic(bytes, MAGIC_PHOTO)) {
    mode = "photo";
  }

  if (!mode || bytes[4] !== PACKET_VERSION) {
    return null;
  }

  const salt = bytes.slice(6, 22);
  const iv = bytes.slice(22, 34);
  const view = new DataView(bytes.buffer, bytes.byteOffset + 34, 4);
  const cipherLength = view.getUint32(0, false);

  if (cipherLength < TAG_SIZE) {
    return null;
  }

  return {
    mode: mode,
    salt: salt,
    iv: iv,
    cipherLength: cipherLength,
  };
}

async function encryptPacket(plainBytes, password, mode) {
  const salt = fillRandomBytes(new Uint8Array(SALT_SIZE));
  const iv = fillRandomBytes(new Uint8Array(IV_SIZE));
  const key = await createKeyFromPassword(password, salt);

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv },
    key,
    plainBytes
  );

  const ciphertext = new Uint8Array(encryptedBuffer);
  const header = buildHeader(mode, salt, iv, ciphertext.length);

  const packet = new Uint8Array(HEADER_SIZE + ciphertext.length);
  packet.set(header, 0);
  packet.set(ciphertext, HEADER_SIZE);

  return { packet: packet, ciphertext: ciphertext };
}

async function decryptPacket(packetBytes, password) {
  const header = readHeader(packetBytes);
  if (!header) {
    throw new Error("Invalid vault header.");
  }

  const needed = HEADER_SIZE + header.cipherLength;
  if (packetBytes.length < needed) {
    throw new Error("Encrypted data looks incomplete or damaged.");
  }

  const ciphertext = packetBytes.slice(HEADER_SIZE, needed);
  const key = await createKeyFromPassword(password, header.salt);

  try {
    const plainBuffer = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: header.iv },
      key,
      ciphertext
    );
    return {
      mode: header.mode,
      plainBytes: new Uint8Array(plainBuffer),
      ciphertext: ciphertext,
    };
  } catch (err) {
    throw new Error("Wrong password or the image was modified/compressed.");
  }
}

//  Stego mode 

function packTextPayload(text) {
  const body = textEncoder.encode(text);
  const result = new Uint8Array(1 + body.length);
  result[0] = 0; // 0 = text
  result.set(body, 1);
  return result;
}

function packFilePayload(fileName, mimeType, fileBytes) {
  let nameBytes = textEncoder.encode((fileName || "secret.bin").slice(0, 120));
  if (nameBytes.length > 250) {
    nameBytes = nameBytes.slice(0, 250);
  }

  let mimeBytes = textEncoder.encode((mimeType || "application/octet-stream").slice(0, 120));
  if (mimeBytes.length > 200) {
    mimeBytes = mimeBytes.slice(0, 200);
  }

  const totalSize = 1 + 2 + nameBytes.length + 1 + mimeBytes.length + fileBytes.length;
  const result = new Uint8Array(totalSize);
  const view = new DataView(result.buffer);

  let pos = 0;
  result[pos] = 1; // 1 = file
  pos += 1;

  view.setUint16(pos, nameBytes.length, false);
  pos += 2;

  result.set(nameBytes, pos);
  pos += nameBytes.length;

  result[pos] = mimeBytes.length;
  pos += 1;

  result.set(mimeBytes, pos);
  pos += mimeBytes.length;

  result.set(fileBytes, pos);
  return result;
}

function unpackStegoPayload(bytes) {
  if (!bytes || bytes.length === 0) {
    throw new Error("Hidden data is empty.");
  }

  if (bytes[0] === 0) {
    return {
      type: "text",
      text: textDecoder.decode(bytes.subarray(1)),
    };
  }

  if (bytes[0] === 1) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let pos = 1;

    if (pos + 2 > bytes.length) throw new Error("Damaged file header.");
    const nameLen = view.getUint16(pos, false);
    pos += 2;

    if (pos + nameLen + 1 > bytes.length) throw new Error("Damaged file name.");
    const fileName = textDecoder.decode(bytes.subarray(pos, pos + nameLen));
    pos += nameLen;

    const mimeLen = bytes[pos];
    pos += 1;

    if (pos + mimeLen > bytes.length) throw new Error("Damaged file type.");
    const mimeType = textDecoder.decode(bytes.subarray(pos, pos + mimeLen));
    pos += mimeLen;

    return {
      type: "file",
      fileName: fileName || "secret.bin",
      mimeType: mimeType || "application/octet-stream",
      bytes: bytes.slice(pos),
    };
  }

  throw new Error("Unknown hidden data type.");
}

// Payload helpers for Photo Lock mode
function packPhotoPayload(mimeType, imgBytes) {
  let mimeBytes = textEncoder.encode((mimeType || "image/jpeg").slice(0, 120));
  if (mimeBytes.length > 200) {
    mimeBytes = mimeBytes.slice(0, 200);
  }

  const result = new Uint8Array(1 + mimeBytes.length + imgBytes.length);
  result[0] = mimeBytes.length;
  result.set(mimeBytes, 1);
  result.set(imgBytes, 1 + mimeBytes.length);
  return result;
}

function unpackPhotoPayload(bytes) {
  if (!bytes || bytes.length < 2) {
    throw new Error("Damaged photo data.");
  }

  const mimeLen = bytes[0];
  if (1 + mimeLen >= bytes.length) {
    throw new Error("Damaged photo type.");
  }

  const mimeType = textDecoder.decode(bytes.subarray(1, 1 + mimeLen)) || "image/jpeg";
  return {
    mimeType: mimeType,
    bytes: bytes.slice(1 + mimeLen),
  };
}

function bytesToHex(bytes, maxCount) {
  const count = Math.min(bytes.length, maxCount || 16);
  let output = "";
  for (let i = 0; i < count; i++) {
    output += bytes[i].toString(16).padStart(2, "0").toUpperCase();
    if (i < count - 1) {
      output += " ";
    }
  }
  return output;
}