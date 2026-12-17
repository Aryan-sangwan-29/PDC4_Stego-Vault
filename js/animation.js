let currentFrameId = null;

function stopAnimation() {
  if (currentFrameId !== null) {
    cancelAnimationFrame(currentFrameId);
    currentFrameId = null;
  }
}

function buildPreviewNoise(width, height, ciphertext) {
  const temp = document.createElement("canvas");
  temp.width = Math.min(width, 420);
  temp.height = Math.max(1, Math.round((temp.width / width) * height));

  const ctx = temp.getContext("2d");
  const imgData = ctx.createImageData(temp.width, temp.height);
  const pixels = imgData.data;
  const len = Math.max(1, ciphertext.length);
  let k = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = ciphertext[k % len];
    pixels[i + 1] = ciphertext[(k * 5 + 11) % len];
    pixels[i + 2] = ciphertext[(k * 9 + 23) % len];
    pixels[i + 3] = 255;
    k += 1;
  }

  ctx.putImageData(imgData, 0, 0);
  return temp;
}

function runEncryptAnimation(options) {
  stopAnimation();

  const canvas = options.canvas;
  const origCanvas = options.origCanvas;
  const finalCanvas = options.finalCanvas;
  const mode = options.mode;
  const usedRows = options.usedRows || 1;
  const ciphertext = options.ciphertext;
  const useAnimation = options.useAnimation;
  const onProgress = options.onProgress;
  const onHex = options.onHex;

  const ctx = canvas.getContext("2d");

  if (!useAnimation) {
    canvas.width = finalCanvas.width;
    canvas.height = finalCanvas.height;
    ctx.imageSmoothingEnabled = mode !== "photo";
    ctx.drawImage(finalCanvas, 0, 0);
    canvas.classList.toggle("canvasSharp", mode === "photo");
    if (onProgress) onProgress(1);
    if (onHex) onHex(bytesToHex(ciphertext, 16));
    return Promise.resolve();
  }

  const w = origCanvas.width;
  const h = origCanvas.height;
  canvas.width = w;
  canvas.height = h;
  canvas.classList.remove("canvasSharp");

  let noiseCanvas = null;
  if (mode === "photo") {
    noiseCanvas = buildPreviewNoise(w, h, ciphertext);
  }

  const ratio = mode === "stego" ? Math.max(0.06, Math.min(1, usedRows / h)) : 1;
  const duration = 1800;

  return new Promise(function (resolve) {
    const startTime = performance.now();

    function drawStep(now) {
      let progress = (now - startTime) / duration;
      if (progress > 1) progress = 1;

      const scanY = Math.round(progress * h);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(origCanvas, 0, 0, w, h);

      if (mode === "photo") {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, scanY);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(noiseCanvas, 0, 0, w, h);
        ctx.restore();
      } else {
        const tintHeight = Math.min(scanY, Math.round(h * ratio));
        ctx.fillStyle = "rgba(196, 161, 90, 0.22)";
        ctx.fillRect(0, 0, w, tintHeight);
      }

      ctx.fillStyle = "#8b2c2c";
      ctx.fillRect(0, Math.max(0, scanY - 2), w, 3);

      if (onProgress) onProgress(progress);
      if (onHex && ciphertext.length > 0) {
        const start = Math.floor(progress * Math.max(0, ciphertext.length - 16));
        onHex(bytesToHex(ciphertext.subarray(start, start + 16), 16));
      }

      if (progress < 1) {
        currentFrameId = requestAnimationFrame(drawStep);
      } else {
        currentFrameId = null;
        canvas.width = finalCanvas.width;
        canvas.height = finalCanvas.height;
        ctx.imageSmoothingEnabled = mode !== "photo";
        ctx.drawImage(finalCanvas, 0, 0);
        canvas.classList.toggle("canvasSharp", mode === "photo");
        resolve();
      }
    }

    currentFrameId = requestAnimationFrame(drawStep);
  });
}

function runDecryptAnimation(options) {
  stopAnimation();

  const canvas = options.canvas;
  const startCanvas = options.startCanvas;
  const targetCanvas = options.targetCanvas;
  const mode = options.mode;
  const ciphertext = options.ciphertext;
  const useAnimation = options.useAnimation;
  const onProgress = options.onProgress;
  const onHex = options.onHex;

  const ctx = canvas.getContext("2d");

  if (!useAnimation) {
    canvas.width = targetCanvas.width;
    canvas.height = targetCanvas.height;
    canvas.classList.remove("canvasSharp");
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(targetCanvas, 0, 0);
    if (onProgress) onProgress(1);
    if (onHex && ciphertext) onHex(bytesToHex(ciphertext, 16));
    return Promise.resolve();
  }

  const w = targetCanvas.width;
  const h = targetCanvas.height;
  canvas.width = w;
  canvas.height = h;
  canvas.classList.remove("canvasSharp");

  const duration = 1800;

  return new Promise(function (resolve) {
    const startTime = performance.now();

    function drawStep(now) {
      let progress = (now - startTime) / duration;
      if (progress > 1) progress = 1;

      const scanY = Math.round(progress * h);

      if (mode === "photo") {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(startCanvas, 0, 0, w, h);

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, scanY);
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(targetCanvas, 0, 0, w, h);
        ctx.restore();
      } else {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(startCanvas, 0, 0, w, h);
        ctx.fillStyle = "rgba(44, 91, 65, 0.18)";
        ctx.fillRect(0, 0, w, scanY);
      }

      ctx.fillStyle = "#2c5b41";
      ctx.fillRect(0, Math.max(0, scanY - 2), w, 3);

      if (onProgress) onProgress(progress);
      if (onHex && ciphertext && ciphertext.length > 0) {
        const start = Math.floor((1 - progress) * Math.max(0, ciphertext.length - 16));
        onHex(bytesToHex(ciphertext.subarray(start, start + 16), 16));
      }

      if (progress < 1) {
        currentFrameId = requestAnimationFrame(drawStep);
      } else {
        currentFrameId = null;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(targetCanvas, 0, 0);
        resolve();
      }
    }

    currentFrameId = requestAnimationFrame(drawStep);
  });
}