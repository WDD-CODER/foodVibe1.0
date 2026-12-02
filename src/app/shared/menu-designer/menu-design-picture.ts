/** The longest side of an uploaded background picture, in pixels: the designer's own upload and the AI's cleaned one. */
export const BACKGROUND_MAX_EDGE = 2400

/** A picture the server answered as raw base64, as a file ready for the upload. */
export function pictureFile({ base64, mimeType }: { base64: string; mimeType: string }): File {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  const extension = mimeType === 'image/png' ? 'png' : 'jpg'
  return new File([bytes], `menu-background.${extension}`, { type: mimeType })
}
