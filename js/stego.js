// Pixel functions for LSB steganography, Photo Lock packing, and image checks

function getMaxStegoBytes(width, height) {
  return Math.floor((width * height * 3) / 8);
}

// Hide bytes in the last bit (LSB) of R, G, and B channels
function hideInLSB(sourceImageData, packetBytes) {
  const width = sourceImageData.width;
  const height = sourceImageData.height;
  const maxSpace = getMaxStegoBytes(width, height);

  if (packetBytes.length > maxSpace) {
    throw new Error("Data is too big for this image. Please use a larger photo.");
  }

  const pixels = new Uint8ClampedArray(sourceImageData.data);

  // Keep alpha fully opaque so browser export does not alter RGB bytes
  for (let i = 3; i < pixels.length; i += 4) {
    pixels[i] = 255;
  }

  let step = 0;
  let changedBits = 0;

  for (let b = 0; b < packetBytes.length; b++) {
    const currentByte = packetBytes[b];
    for (let bitPos = 7; bitPos >= 0; bitPos--) {
      const bit = (currentByte >> bitPos) & 1;
      const pixelIndex = Math.floor(step / 3);
      const colorOffset = step % 3;
      const arrayIndex = pixelIndex * 4 + colorOffset;

      if ((pixels[arrayIndex] & 1) !== bit) {
        changedBits += 1;
      }

      pixels[arrayIndex] = (pixels[arrayIndex] & 254) | bit;
      step += 1;
    }
  }

  const usedPixels = Math.ceil(step / 3);
  const usedRows = Math.max(1, Math.ceil(usedPixels / width));

  return {
    imageData: new ImageData(pixels, width, height),
    changedBits: changedBits,
    usedRows: usedRows,
  };
}

function readFromLSB(imageData, byteCount) {
  const maxSpace = getMaxStegoBytes(imageData.width, imageData.height);
  if (byteCount > maxSpace) {
    throw new Error("Requested data is larger than image capacity.");
  }

  const pixels = imageData.data;
  const output = new Uint8Array(byteCount);
  let step = 0;

  for (let b = 0; b < byteCount; b++) {
    let value = 0;
    for (let bitPos = 7; bitPos >= 0; bitPos--) {
      const pixelIndex = Math.floor(step / 3);
      const colorOffset = step % 3;
      const arrayIndex = pixelIndex * 4 + colorOffset;
      value = (value << 1) | (pixels[arrayIndex] & 1);
      step += 1;
    }
    output[b] = value;
  }

  return output;
}

// Read raw RGB bytes sequentially (used by Photo Lock mode)
function readFromRGB(imageData, byteCount) {
  const maxBytes = imageData.width * imageData.height * 3;
  if (byteCount > maxBytes) {
    throw new Error("Requested data is larger than image RGB size.");
  }

  const pixels = imageData.data;
  const output = new Uint8Array(byteCount);
  let outIndex = 0;

  for (let i = 0; i < pixels.length && outIndex < byteCount; i += 4) {
    output[outIndex++] = pixels[i];
    if (outIndex < byteCount) output[outIndex++] = pixels[i + 1];
    if (outIndex < byteCount) output[outIndex++] = pixels[i + 2];
  }

  return output;
}

// Pack encrypted photo bytes into a noisy RGB image
function makeNoiseImage(packetBytes, aspectRatio) {
  let safeRatio = aspectRatio || 4 / 3;
  if (safeRatio < 0.5) safeRatio = 0.5;
  if (safeRatio > 2.2) safeRatio = 2.2;

  const neededPixels = Math.max(64, Math.ceil(packetBytes.length / 3));
  const width = Math.max(16, Math.ceil(Math.sqrt(neededPixels * safeRatio)));
  const height = Math.max(16, Math.ceil(neededPixels / width));
  const totalRgbBytes = width * height * 3;

  const rgbBuffer = new Uint8Array(totalRgbBytes);
  fillRandomBytes(rgbBuffer);
  rgbBuffer.set(packetBytes, 0);

  const rgba = new Uint8ClampedArray(width * height * 4);
  let rIndex = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = rgbBuffer[rIndex++];
    rgba[i + 1] = rgbBuffer[rIndex++];
    rgba[i + 2] = rgbBuffer[rIndex++];
    rgba[i + 3] = 255;
  }

  return {
    imageData: new ImageData(rgba, width, height),
    width: width,
    height: height,
  };
}

// Detect whether an uploaded image is Photo Lock (PVLT) or Stego Vault (SVLT)
function detectVaultImage(imageData) {
  const rgbCap = imageData.width * imageData.height * 3;
  if (rgbCap >= HEADER_SIZE) {
    const seqHeaderBytes = readFromRGB(imageData, HEADER_SIZE);
    const seqHeader = readHeader(seqHeaderBytes);
    if (seqHeader && seqHeader.mode === "photo") {
      const totalPhoto = HEADER_SIZE + seqHeader.cipherLength;
      if (totalPhoto <= rgbCap) {
        return { mode: "photo", header: seqHeader, totalBytes: totalPhoto };
      }
    }
  }

  const lsbCap = getMaxStegoBytes(imageData.width, imageData.height);
  if (lsbCap >= HEADER_SIZE) {
    const lsbHeaderBytes = readFromLSB(imageData, HEADER_SIZE);
    const lsbHeader = readHeader(lsbHeaderBytes);
    if (lsbHeader && lsbHeader.mode === "stego") {
      const totalStego = HEADER_SIZE + lsbHeader.cipherLength;
      if (totalStego <= lsbCap) {
        return { mode: "stego", header: lsbHeader, totalBytes: totalStego };
      }
    }
  }

  return null;
}

function checkRoundTrip(outputImageData, originalPacket, mode) {
  let checkBytes;
  if (mode === "photo") {
    checkBytes = readFromRGB(outputImageData, originalPacket.length);
  } else {
    checkBytes = readFromLSB(outputImageData, originalPacket.length);
  }

  for (let i = 0; i < originalPacket.length; i++) {
    if (checkBytes[i] !== originalPacket[i]) {
      return false;
    }
  }
  return true;
}

function calculatePSNR(originalData, stegoData) {
  const a = originalData.data;
  const b = stegoData.data;
  let errorSum = 0;
  const totalChannels = originalData.width * originalData.height * 3;

  for (let i = 0; i < a.length; i += 4) {
    const dr = a[i] - b[i];
    const dg = a[i + 1] - b[i + 1];
    const db = a[i + 2] - b[i + 2];
    errorSum += dr * dr + dg * dg + db * db;
  }

  const mse = errorSum / totalChannels;
  if (mse === 0) {
    return Infinity;
  }
  return 10 * Math.log10((255 * 255) / mse);
}