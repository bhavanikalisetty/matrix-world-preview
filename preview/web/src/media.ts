export type Scene = {
  name: string;
  image: string;
  thumbnail?: string;
  scene?: number;
  encoded?: string;
};
export const scenes: Scene[] = [
  {
    name: "Pine heath",
    image: "./assets/pine-heath.jpg",
    thumbnail: "./assets/pine-heath-thumb.webp",
    scene: 4,
  },
  {
    name: "Moonlit lake",
    image: "./assets/moonlake.jpg",
    thumbnail: "./assets/moonlake-thumb.webp",
    scene: 12,
  },
  {
    name: "Autumn road",
    image: "./assets/autumn-road.jpg",
    thumbnail: "./assets/autumn-road-thumb.webp",
    scene: 6,
  },
];

// Smaller than a 64 KiB SCTP message after base64 and JSON overhead.
export const maxImageBytes = 36 * 1024;
export async function prepareImage(file: File): Promise<Scene> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12_000_000
  ) {
    throw new Error("Choose a JPG, PNG or WebP up to 12 MB.");
  }
  const image = await createImageBitmap(file, {
    imageOrientation: "from-image",
  }).catch(() => {
    throw new Error("This browser could not read the image. Try another file.");
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 352;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare this image.");
    const scale = Math.max(640 / image.width, 352 / image.height);
    const w = image.width * scale,
      h = image.height * scale;
    context.fillStyle = "#000";
    context.fillRect(0, 0, 640, 352);
    context.drawImage(image, (640 - w) / 2, (352 - h) / 2, w, h);
    for (const quality of [0.86, 0.75, 0.62, 0.48, 0.33, 0.2, 0.1]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      const encoded = data.split(",")[1];
      if (encoded && encoded.length <= Math.floor(maxImageBytes / 3) * 4) {
        return { name: "Your image", image: data, encoded };
      }
    }
    throw new Error(
      "Try a simpler image. This one exceeds the live channel limit.",
    );
  } finally {
    image.close();
  }
}

export function readMarker(
  rgba: Uint8ClampedArray,
): { generation: number; sequence: number } | null {
  if (rgba.length < 192 * 4) return null;
  let value = 0;
  for (let i = 0; i < 24; i++) {
    const offset = (8 * i + 4) * 4;
    const intensity = (rgba[offset] + rgba[offset + 1] + rgba[offset + 2]) / 3;
    value = value * 2 + Number(intensity > 125);
  }
  return value >>> 20 === 10
    ? { generation: (value >>> 16) & 15, sequence: value & 65535 }
    : null;
}

export function formatElapsed(ms: number): string {
  if (ms < 1000) return Math.round(ms) + " ms";
  if (ms < 60_000) return (ms / 1000).toFixed(2) + " s";
  return (
    Math.floor(ms / 60_000) +
    "m " +
    String(Math.floor(ms / 1000) % 60).padStart(2, "0") +
    "s"
  );
}
