import { createClient } from "@/lib/supabase/client";

const BUCKET = "place-photos";

export const photoUrl = (path: string) => createClient().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

/**
 * Shrink a phone photo and store it under the page's folder. Redrawing it also
 * drops the location a phone writes into the file.
 */
export async function uploadPlacePhoto(placeId: string, file: File): Promise<string> {
  const source = await createImageBitmap(file).catch(() => {
    throw new Error("That file isn't a photo we can read. Try a JPG or PNG.");
  });
  const scale = Math.min(1, 1800 / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("We couldn't save that photo. Try another one.");
  const path = `${placeId}/${crypto.randomUUID()}.jpg`;
  const { error } = await createClient().storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error("The photo didn't upload. Check your connection and try again.");
  return path;
}
