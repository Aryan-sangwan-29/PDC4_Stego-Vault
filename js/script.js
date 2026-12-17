function getEl(id) {
  return document.getElementById(id);
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function showError(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function setStatus(element, text, extraClass) {
  element.textContent = text;
  element.className = "status";
  if (extraClass) {
    element.classList.add(extraClass);
  }
}

function downloadFile(url, fileName) {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function canvasToPng(canvas) {
  return new Promise(function (resolve, reject) {
    canvas.toBlob(function (blob) {
      if (blob) resolve(blob);
      else reject(new Error("Could not create PNG file."));
    }, "image/png");
  });
}

function loadImage(fileOrBlob) {
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error("Could not open this image file."));
    };
    img.src = url;
  });
}

function makeCanvas(img, maxSize, fillWhite) {
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;

  if (maxSize && Math.max(w, h) > maxSize) {
    const ratio = maxSize / Math.max(w, h);
    w = Math.max(1, Math.round(w * ratio));
    h = Math.max(1, Math.round(h * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  if (fillWhite) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

function setupPasswordToggle(button, input) {
  button.addEventListener("click", function () {
    if (input.type === "password") {
      input.type = "text";
      button.textContent = "Hide";
    } else {
      input.type = "password";
      button.textContent = "Show";
    }
  });
}

function setupDrop(box, input, onFile) {
  box.addEventListener("click", function () {
    input.click();
  });

  box.addEventListener("keydown", function (event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.click();
    }
  });

  input.addEventListener("change", function () {
    if (input.files && input.files[0]) {
      onFile(input.files[0]);
    }
  });

  box.addEventListener("dragover", function (event) {
    event.preventDefault();
    box.classList.add("dropOver");
  });

  box.addEventListener("dragleave", function () {
    box.classList.remove("dropOver");
  });

  box.addEventListener("drop", function (event) {
    event.preventDefault();
    box.classList.remove("dropOver");
    if (event.dataTransfer && event.dataTransfer.files[0]) {
      onFile(event.dataTransfer.files[0]);
    }
  });
}

const cryptoWarning = getEl("cryptoWarning");
if (cryptoWarning && !isCryptoAvailable()) {
  cryptoWarning.hidden = false;
}
// encrypt page 

if (getEl("encryptPage")) {
  const animToggle = getEl("animToggle");
  const resetBtn = getEl("resetBtn");
  const modeStego = getEl("modeStego");
  const modePhoto = getEl("modePhoto");
  const modeDesc = getEl("modeDesc");
  const uploadLabel = getEl("uploadLabel");
  const coverDrop = getEl("coverDrop");
  const coverInput = getEl("coverInput");
  const coverMeta = getEl("coverMeta");
  const stegoBox = getEl("stegoBox");
  const photoNote = getEl("photoNote");

  const typeText = getEl("typeText");
  const typeFile = getEl("typeFile");
  const textBox = getEl("textBox");
  const fileBox = getEl("fileBox");
  const secretText = getEl("secretText");
  const secretDrop = getEl("secretDrop");
  const secretInput = getEl("secretInput");
  const secretMeta = getEl("secretMeta");
  const capacityText = getEl("capacityText");
  const capacityFill = getEl("capacityFill");

  const encPass = getEl("encPass");
  const encShowBtn = getEl("encShowBtn");
  const encError = getEl("encError");
  const encBtn = getEl("encBtn");

  const encStatus = getEl("encStatus");
  const encCanvas = getEl("encCanvas");
  const encEmpty = getEl("encEmpty");
  const encFill = getEl("encFill");
  const encPercent = getEl("encPercent");
  const encLog = getEl("encLog");

  const encStats = getEl("encStats");
  const encResult = getEl("encResult");
  const verifyText = getEl("verifyText");
  const downloadEnc = getEl("downloadEnc");

  let currentMode = "stego";
  let secretType = "text";
  let coverImg = null;
  let coverCanvas = null;
  let coverData = null;
  let coverBaseName = "image";

  let secretFileName = "";
  let secretFileType = "";
  let secretFileBytes = null;

  let outputUrl = null;
  let outputName = "protected.png";

  function clearEncrypt() {
    if (outputUrl) {
      URL.revokeObjectURL(outputUrl);
      outputUrl = null;
    }
    encStats.hidden = true;
    encStats.innerHTML = "";
    encResult.hidden = true;
    encFill.style.width = "0%";
    encPercent.textContent = "0%";
    encLog.textContent = "Status: waiting for encryption task...";
    setStatus(encStatus, "Idle");
  }

  function updateCapacity() {
    if (!coverData) {
      capacityText.textContent = "Upload image first";
      capacityFill.style.width = "0%";
      capacityFill.className = "fill";
      return;
    }

    const maxBytes = getMaxStegoBytes(coverData.width, coverData.height);
    const overhead = HEADER_SIZE + TAG_SIZE + 1;
    let dataSize = 0;

    if (secretType === "text") {
      dataSize = new TextEncoder().encode(secretText.value).length;
    } else if (secretFileBytes) {
      dataSize = secretFileBytes.length + new TextEncoder().encode(secretFileName).length + 32;
    }

    const needed = dataSize + overhead;
    const usable = Math.max(0, maxBytes - overhead);
    const pct = dataSize === 0 ? 0 : Math.min(100, (needed / Math.max(1, maxBytes)) * 100);

    capacityFill.style.width = pct + "%";
    capacityFill.className = needed > maxBytes ? "fill fillDanger" : "fill";
    capacityText.textContent = formatSize(dataSize) + " / " + formatSize(usable);
  }

  function changeMode(mode) {
    currentMode = mode;
    const isStego = mode === "stego";
    modeStego.className = isStego ? "toggle toggleActive" : "toggle";
    modePhoto.className = isStego ? "toggle" : "toggle toggleActive";
    stegoBox.hidden = !isStego;
    photoNote.hidden = isStego;
    uploadLabel.textContent = isStego ? "1. Cover Image" : "1. Photo to Lock";
    modeDesc.textContent = isStego
      ? "Hides secret text or a small file inside a normal-looking PNG photo."
      : "Encrypts the full photo into an unreadable pixel-noise PNG.";
    clearEncrypt();
    updateCapacity();
  }

  function changeType(type) {
    secretType = type;
    const isText = type === "text";
    typeText.className = isText ? "mini miniActive" : "mini";
    typeFile.className = isText ? "mini" : "mini miniActive";
    textBox.hidden = !isText;
    fileBox.hidden = isText;
    updateCapacity();
  }

  function showStats(items) {
    encStats.innerHTML = "";
    for (let i = 0; i < items.length; i++) {
      const box = document.createElement("div");
      box.className = "stat";

      const name = document.createElement("div");
      name.className = "statName";
      name.textContent = items[i].label;

      const value = document.createElement("div");
      value.className = "statVal";
      value.textContent = items[i].value;

      box.appendChild(name);
      box.appendChild(value);
      encStats.appendChild(box);
    }
    encStats.hidden = false;
  }

  setupPasswordToggle(encShowBtn, encPass);
  modeStego.addEventListener("click", function () { changeMode("stego"); });
  modePhoto.addEventListener("click", function () { changeMode("photo"); });
  typeText.addEventListener("click", function () { changeType("text"); });
  typeFile.addEventListener("click", function () { changeType("file"); });
  secretText.addEventListener("input", updateCapacity);

  setupDrop(coverDrop, coverInput, async function (file) {
    showError(encError, "");
    clearEncrypt();
    try {
      const img = await loadImage(file);
      coverImg = img;
      coverBaseName = file.name.replace(/\.[^.]+$/, "") || "image";
      coverCanvas = makeCanvas(img, null, true);
      coverData = coverCanvas.getContext("2d", { willReadFrequently: true }).getImageData(
        0, 0, coverCanvas.width, coverCanvas.height
      );

      encCanvas.width = coverCanvas.width;
      encCanvas.height = coverCanvas.height;
      encCanvas.className = "canvas canvasShow";
      encCanvas.getContext("2d").drawImage(coverCanvas, 0, 0);
      encEmpty.hidden = true;

      coverMeta.textContent = file.name + " | " + coverCanvas.width + "x" + coverCanvas.height + " px";
      updateCapacity();
    } catch (err) {
      showError(encError, err.message);
    }
  });

  setupDrop(secretDrop, secretInput, async function (file) {
    showError(encError, "");
    const buffer = await file.arrayBuffer();
    secretFileName = file.name;
    secretFileType = file.type;
    secretFileBytes = new Uint8Array(buffer);
    secretMeta.textContent = file.name + " (" + formatSize(file.size) + ")";
    updateCapacity();
  });

  encBtn.addEventListener("click", async function () {
    showError(encError, "");
    if (!isCryptoAvailable()) {
      showError(encError, "Web Crypto API is unavailable in this browser context.");
      return;
    }
    if (!coverCanvas || !coverData) {
      showError(encError, "Please upload an image first.");
      return;
    }
    const password = encPass.value;
    if (!password || password.length < 4) {
      showError(encError, "Please enter a password (minimum 4 characters).");
      return;
    }

    encBtn.disabled = true;
    clearEncrypt();
    setStatus(encStatus, "Encrypting...", "statusWork");
    encLog.textContent = "Status: creating AES-256-GCM key from password...";

    try {
      const resultCanvas = document.createElement("canvas");
      let stats = [];
      let usedRows = 1;
      let ciphertext = null;
      let outBlob = null;

      if (currentMode === "stego") {
        let plainPayload;
        if (secretType === "text") {
          if (!secretText.value.trim()) throw new Error("Please enter a secret message.");
          plainPayload = packTextPayload(secretText.value);
        } else {
          if (!secretFileBytes) throw new Error("Please choose a secret file.");
          plainPayload = packFilePayload(secretFileName, secretFileType, secretFileBytes);
        }

        const encrypted = await encryptPacket(plainPayload, password, "stego");
        ciphertext = encrypted.ciphertext;

        const hidden = hideInLSB(coverData, encrypted.packet);
        usedRows = hidden.usedRows;
        resultCanvas.width = hidden.imageData.width;
        resultCanvas.height = hidden.imageData.height;
        const rCtx = resultCanvas.getContext("2d", { willReadFrequently: true });
        rCtx.putImageData(hidden.imageData, 0, 0);

        const checkData = rCtx.getImageData(0, 0, resultCanvas.width, resultCanvas.height);
        if (!checkRoundTrip(checkData, encrypted.packet, "stego")) {
          throw new Error("Verification failed after hiding data.");
        }

        const psnr = calculatePSNR(coverData, checkData);
        outBlob = await canvasToPng(resultCanvas);
        outputName = coverBaseName + "_stego.png";

        stats = [
          { label: "Packet", value: formatSize(encrypted.packet.length) },
          { label: "PSNR", value: Number.isFinite(psnr) ? psnr.toFixed(1) + " dB" : "Infinite" },
          { label: "Bits Changed", value: hidden.changedBits.toLocaleString() },
          { label: "Output PNG", value: formatSize(outBlob.size) },
        ];
      } else {
        const workCanvas = makeCanvas(coverImg, 1200, true);
        const jpegBlob = await new Promise(function (resolve, reject) {
          workCanvas.toBlob(function (b) {
            if (b) resolve(b);
            else reject(new Error("Could not prepare photo for locking."));
          }, "image/jpeg", 0.88);
        });

        const imgBytes = new Uint8Array(await jpegBlob.arrayBuffer());
        const plainPayload = packPhotoPayload(jpegBlob.type || "image/jpeg", imgBytes);
        const encrypted = await encryptPacket(plainPayload, password, "photo");
        ciphertext = encrypted.ciphertext;

        const ratio = workCanvas.width / Math.max(1, workCanvas.height);
        const packed = makeNoiseImage(encrypted.packet, ratio);
        resultCanvas.width = packed.width;
        resultCanvas.height = packed.height;
        const rCtx = resultCanvas.getContext("2d", { willReadFrequently: true });
        rCtx.putImageData(packed.imageData, 0, 0);

        const checkData = rCtx.getImageData(0, 0, packed.width, packed.height);
        if (!checkRoundTrip(checkData, encrypted.packet, "photo")) {
          throw new Error("Verification failed after packing locked photo.");
        }

        outBlob = await canvasToPng(resultCanvas);
        outputName = coverBaseName + "_locked.png";

        stats = [
          { label: "Original", value: workCanvas.width + "x" + workCanvas.height },
          { label: "Locked PNG", value: packed.width + "x" + packed.height },
          { label: "Cipher Size", value: formatSize(encrypted.packet.length) },
          { label: "File Size", value: formatSize(outBlob.size) },
        ];
      }

      outputUrl = URL.createObjectURL(outBlob);

      await runEncryptAnimation({
        canvas: encCanvas,
        origCanvas: coverCanvas,
        finalCanvas: resultCanvas,
        mode: currentMode,
        usedRows: usedRows,
        ciphertext: ciphertext,
        useAnimation: animToggle.checked,
        onProgress: function (p) {
          const pct = Math.round(p * 100);
          encFill.style.width = pct + "%";
          encPercent.textContent = pct + "%";
        },
        onHex: function (hex) {
          encLog.textContent = "Cipher bytes: " + hex;
        },
      });

      setStatus(encStatus, "Done", "statusOk");
      verifyText.textContent =
        "Verified. Mode: " + (currentMode === "stego" ? "Stego Vault (SVLT)" : "Photo Lock (PVLT)");
      showStats(stats);
      encResult.hidden = false;
    } catch (err) {
      setStatus(encStatus, "Error", "statusErr");
      showError(encError, err.message);
    } finally {
      encBtn.disabled = false;
    }
  });

  downloadEnc.addEventListener("click", function () {
    if (outputUrl) downloadFile(outputUrl, outputName);
  });

  resetBtn.addEventListener("click", function () {
    stopAnimation();
    clearEncrypt();
    coverInput.value = "";
    secretInput.value = "";
    secretText.value = "";
    encPass.value = "";
    coverImg = null;
    coverCanvas = null;
    coverData = null;
    secretFileName = "";
    secretFileType = "";
    secretFileBytes = null;
    coverMeta.textContent = "No image loaded yet.";
    secretMeta.textContent = "No secret file chosen.";
    encCanvas.getContext("2d").clearRect(0, 0, encCanvas.width, encCanvas.height);
    encCanvas.className = "canvas";
    encEmpty.hidden = false;
    showError(encError, "");
    updateCapacity();
  });
}

// DECRYPT PAGE
if (getEl("decryptPage")) {
  const animToggle = getEl("animToggle");
  const resetBtn = getEl("resetBtn");
  const decDrop = getEl("decDrop");
  const decInput = getEl("decInput");
  const detectBox = getEl("detectBox");
  const decPass = getEl("decPass");
  const decShowBtn = getEl("decShowBtn");
  const decError = getEl("decError");
  const decBtn = getEl("decBtn");

  const decStatus = getEl("decStatus");
  const decCanvas = getEl("decCanvas");
  const decEmpty = getEl("decEmpty");
  const decFill = getEl("decFill");
  const decPercent = getEl("decPercent");
  const decLog = getEl("decLog");

  const textOutBox = getEl("textOutBox");
  const revealedText = getEl("revealedText");
  const copyText = getEl("copyText");

  const fileOutBox = getEl("fileOutBox");
  const revealedFile = getEl("revealedFile");
  const downloadFileBtn = getEl("downloadFile");

  const photoOutBox = getEl("photoOutBox");
  const downloadPhoto = getEl("downloadPhoto");

  let sourceCanvas = null;
  let sourceData = null;
  let detectedInfo = null;
  let fileUrl = null;
  let fileNameOut = "secret.bin";
  let photoUrl = null;
  let photoNameOut = "restored_photo.jpg";

  function clearDecrypt() {
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
      fileUrl = null;
    }
    if (photoUrl) {
      URL.revokeObjectURL(photoUrl);
      photoUrl = null;
    }
    textOutBox.hidden = true;
    fileOutBox.hidden = true;
    photoOutBox.hidden = true;
    revealedText.textContent = "";
    decFill.style.width = "0%";
    decPercent.textContent = "0%";
    decLog.textContent = "Status: waiting for vault PNG...";
  }

  setupPasswordToggle(decShowBtn, decPass);

  setupDrop(decDrop, decInput, async function (file) {
    showError(decError, "");
    clearDecrypt();
    detectedInfo = null;
    decBtn.disabled = true;

    try {
      const img = await loadImage(file);
      sourceCanvas = makeCanvas(img, null, false);
      sourceData = sourceCanvas.getContext("2d", { willReadFrequently: true }).getImageData(
        0, 0, sourceCanvas.width, sourceCanvas.height
      );

      detectedInfo = detectVaultImage(sourceData);

      decCanvas.width = sourceCanvas.width;
      decCanvas.height = sourceCanvas.height;
      const isPhotoLock = Boolean(detectedInfo && detectedInfo.mode === "photo");
      decCanvas.className = isPhotoLock ? "canvas canvasShow canvasSharp" : "canvas canvasShow";

      const ctx = decCanvas.getContext("2d");
      ctx.imageSmoothingEnabled = !isPhotoLock;
      ctx.drawImage(sourceCanvas, 0, 0);
      decEmpty.hidden = true;

      if (detectedInfo && detectedInfo.mode === "photo") {
        detectBox.textContent = "Detected: Photo Lock (PVLT) | " + formatSize(detectedInfo.totalBytes);
        detectBox.className = "detect detectPhoto";
        decLog.textContent = "Status: PVLT header found. Enter password to restore photo.";
        setStatus(decStatus, "Ready");
        decBtn.disabled = false;
      } else if (detectedInfo && detectedInfo.mode === "stego") {
        detectBox.textContent = "Detected: Stego Vault (SVLT) | " + formatSize(detectedInfo.totalBytes);
        detectBox.className = "detect detectStego";
        decLog.textContent = "Status: SVLT header found. Enter password to reveal data.";
        setStatus(decStatus, "Ready");
        decBtn.disabled = false;
      } else {
        detectBox.textContent = "No SVLT or PVLT header found in this image.";
        detectBox.className = "detect detectBad";
        decLog.textContent = "Status: normal image or compressed/damaged file.";
        setStatus(decStatus, "No Vault", "statusErr");
      }
    } catch (err) {
      showError(decError, err.message);
      detectBox.textContent = "Could not inspect this file.";
      detectBox.className = "detect detectBad";
    }
  });

  decBtn.addEventListener("click", async function () {
    showError(decError, "");
    clearDecrypt();

    if (!detectedInfo || !sourceData) {
      showError(decError, "Please upload a valid vault PNG first.");
      return;
    }
    const password = decPass.value;
    if (!password) {
      showError(decError, "Please enter the password.");
      return;
    }

    decBtn.disabled = true;
    setStatus(decStatus, "Checking...", "statusWork");
    decLog.textContent = "Status: checking password and AES-GCM tag...";

    try {
      const packet = detectedInfo.mode === "photo"
        ? readFromRGB(sourceData, detectedInfo.totalBytes)
        : readFromLSB(sourceData, detectedInfo.totalBytes);

      const decrypted = await decryptPacket(packet, password);

      if (detectedInfo.mode === "photo") {
        const photoInfo = unpackPhotoPayload(decrypted.plainBytes);
        const photoBlob = new Blob([photoInfo.bytes], { type: photoInfo.mimeType });
        const restoredImg = await loadImage(photoBlob);
        const targetCanvas = makeCanvas(restoredImg, null, true);

        photoUrl = URL.createObjectURL(photoBlob);
        let ext = "jpg";
        if (photoInfo.mimeType.indexOf("png") !== -1) ext = "png";
        else if (photoInfo.mimeType.indexOf("webp") !== -1) ext = "webp";
        photoNameOut = "restored_photo." + ext;

        setStatus(decStatus, "Decrypting...", "statusWork");
        await runDecryptAnimation({
          canvas: decCanvas,
          startCanvas: sourceCanvas,
          targetCanvas: targetCanvas,
          mode: "photo",
          ciphertext: decrypted.ciphertext,
          useAnimation: animToggle.checked,
          onProgress: function (p) {
            const pct = Math.round(p * 100);
            decFill.style.width = pct + "%";
            decPercent.textContent = pct + "%";
          },
          onHex: function (hex) {
            decLog.textContent = "Reading bytes: " + hex;
          },
        });

        setStatus(decStatus, "Unlocked", "statusOk");
        photoOutBox.hidden = false;
      } else {
        const inner = unpackStegoPayload(decrypted.plainBytes);
        if (inner.type === "text") {
          textOutBox.hidden = false;
          revealedText.textContent = "";
        }

        setStatus(decStatus, "Extracting...", "statusWork");
        await runDecryptAnimation({
          canvas: decCanvas,
          startCanvas: sourceCanvas,
          targetCanvas: sourceCanvas,
          mode: "stego",
          ciphertext: decrypted.ciphertext,
          useAnimation: animToggle.checked,
          onProgress: function (p) {
            const pct = Math.round(p * 100);
            decFill.style.width = pct + "%";
            decPercent.textContent = pct + "%";
            if (inner.type === "text") {
              revealedText.textContent = inner.text.slice(0, Math.floor(inner.text.length * p));
            }
          },
          onHex: function (hex) {
            decLog.textContent = "Extracting bytes: " + hex;
          },
        });

        if (inner.type === "text") {
          revealedText.textContent = inner.text;
        } else {
          const blob = new Blob([inner.bytes], { type: inner.mimeType });
          fileUrl = URL.createObjectURL(blob);
          fileNameOut = inner.fileName;
          revealedFile.textContent = fileNameOut + " (" + formatSize(inner.bytes.length) + ")";
          fileOutBox.hidden = false;
        }

        setStatus(decStatus, "Revealed", "statusOk");
      }
    } catch (err) {
      setStatus(decStatus, "Access Denied", "statusErr");
      showError(decError, err.message);
      decLog.textContent = "Status: decryption failed (wrong password or damaged image).";
    } finally {
      decBtn.disabled = false;
    }
  });

  copyText.addEventListener("click", async function () {
    try {
      await navigator.clipboard.writeText(revealedText.textContent);
      copyText.textContent = "Copied!";
      setTimeout(function () {
        copyText.textContent = "Copy";
      }, 1400);
    } catch (err) {
      window.prompt("Copy message:", revealedText.textContent);
    }
  });

  downloadFileBtn.addEventListener("click", function () {
    if (fileUrl) downloadFile(fileUrl, fileNameOut);
  });

  downloadPhoto.addEventListener("click", function () {
    if (photoUrl) downloadFile(photoUrl, photoNameOut);
  });

  resetBtn.addEventListener("click", function () {
    stopAnimation();
    clearDecrypt();
    decInput.value = "";
    decPass.value = "";
    sourceCanvas = null;
    sourceData = null;
    detectedInfo = null;
    detectBox.textContent = "No file inspected yet.";
    detectBox.className = "detect";
    decBtn.disabled = true;
    decCanvas.getContext("2d").clearRect(0, 0, decCanvas.width, decCanvas.height);
    decCanvas.className = "canvas";
    decEmpty.hidden = false;
    showError(decError, "");
    setStatus(decStatus, "Idle");
  });
}