# Stego Vault

A browser-based tool to hide secret text or small files inside normal images, and to lock full photos into unreadable noise PNGs. Everything runs locally in the browser using HTML, CSS, and JavaScript without any backend server or database.

**Live Demo:** https://your-vercel-link-here.vercel.app

## Problem Statement

When we need to send private info like passwords, recovery codes, personal notes, or sensitive photos online, we usually run into a few practical problems:

- **Sending plain encrypted text looks obvious:** Scrambled strings immediately tell anyone peeking at a chat or drive that you are hiding something important.
- **No privacy on shared devices or cloud storage:** Normal photos saved in a gallery or cloud folder can be opened by anyone who gets access.
- **Privacy risk with online tools:** Most free "encrypt/hide image" websites upload your file to their servers, so you have to trust a third party with your data.

## Solution

Stego Vault handles everything directly inside your browser so the image never leaves your device. It gives two simple options on the Encrypt page:

1. **Stego Vault mode (`SVLT`):** Hides an encrypted message or a small file inside the pixels of a normal-looking PNG photo.
2. **Photo Lock mode (`PVLT`):** Encrypts the entire photo into a scrambled RGB noise PNG that cannot be viewed without the password.

On the Decrypt page, you just drop the protected PNG file. The app reads its header automatically, figures out which mode was used, verifies the password, and restores the hidden text, file, or original photo.

## Folder Structure

```text
PDC4_Stego-Vault/
├── index.html          # Home page
├── encrypt.html        # Encrypt / hide page (Stego Vault & Photo Lock)
├── decrypt.html        # Auto-detect decrypt page
├── style.css           # Shared styling (full-width detective theme)
└── js/
    ├── crypto.js       # PBKDF2 key setup, AES-256-GCM encrypt/decrypt, packet header
    ├── stego.js        # LSB read/write, RGB noise packing, detection, PSNR check
    ├── animation.js    # Simple straight scanline animation
    └── script.js       # Page events, drag-and-drop, UI updates, downloads
```

## How It Works

### 1. Encryption Flow (`encrypt.html`)

- **Image reading:** When you upload an image, it is drawn onto an HTML5 `<canvas>` to read its raw pixel array (`R, G, B, A`).
- **Key generation:** Your password (minimum 4 characters) is combined with a random 16-byte salt using **PBKDF2 (SHA-256, 100,000 rounds)** to derive a 256-bit AES key.
- **Encryption:** The payload is encrypted using **AES-256-GCM** with a random 12-byte IV. AES-GCM also adds a 16-byte authentication tag, which helps catch wrong passwords or modified pixels later.
- **Header packaging:** A 38-byte header is placed before the ciphertext:
  - Bytes 0–3: Magic string (`SVLT` for Stego Vault, `PVLT` for Photo Lock)
  - Byte 4: Version (`1`)
  - Byte 5: Flag (`0`)
  - Bytes 6–21: Random Salt (16 bytes)
  - Bytes 22–33: Random IV (12 bytes)
  - Bytes 34–37: Ciphertext length (4 bytes)
- **Writing into pixels:**
  - In **Stego Vault** mode, each bit of the packet replaces the last bit (LSB) of the Red, Green, and Blue channels. Alpha is set to `255` so the browser does not alter RGB values during export. After embedding, the app calculates PSNR and checks that the packet reads back accurately before showing the download button.
  - In **Photo Lock** mode, large photos are resized down to a maximum of `1200 px` on the longest side and converted to JPEG (`0.88` quality) first. The encrypted packet is then written directly into RGB pixel values, padded with random noise bytes, and exported as a lossless PNG.
- **Scan animation:** A simple top-to-bottom scanline runs for about 1.8 seconds via `requestAnimationFrame` while showing ciphertext hex bytes (can be turned off with the "Scan animation" checkbox).

### 2. Decryption Flow (`decrypt.html`)

- Uploading a PNG triggers header detection (`detectVaultImage` in `js/stego.js`):
  - First checks sequential RGB bytes for `PVLT`.
  - If not found, checks the RGB LSB bits for `SVLT`.
- Once the password is entered, the app derives the same key and runs `AES-GCM` decryption.
- If the password is wrong or the image pixels were changed/compressed, decryption fails and shows an error.
- If verified, the reverse scanline runs and reveals the text message, file download, or restored photo.

## Tech Stack & Modules Used

No Python backend, npm packages, or external CDN libraries are used. The app relies on plain web files and built-in browser APIs:

- **Languages:** HTML5, CSS3, Vanilla JavaScript
- **Hosting:** Static site (ready for Vercel)
- **Built-in Browser APIs:**
  - **HTML5 Canvas 2D API** (`getImageData`, `putImageData`, `toBlob`) — pixel manipulation and lossless PNG export
  - **Web Crypto API** (`crypto.subtle` for `PBKDF2` & `AES-GCM`, `crypto.getRandomValues` in 64 KB chunks for random salt, IV, and padding)
  - **TextEncoder / TextDecoder** — UTF-8 text and filename conversion
  - **Uint8Array, Uint8ClampedArray & DataView** — packing/reading binary headers and payload bytes
  - **File, Blob & URL APIs** (`createObjectURL`, `revokeObjectURL`) — file uploads and downloads
  - **requestAnimationFrame** — lightweight scanline animation
  - **Clipboard API** — copy button for recovered secret text on the Decrypt page

