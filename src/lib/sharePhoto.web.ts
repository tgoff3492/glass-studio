// Web preview: browsers that can share files (Safari on iPhone and iPad) get the share
// sheet; others can't share a picture this way, so the button is hidden.

export const canSharePhotos = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';

export async function sharePhoto(ref: string, message: string): Promise<void> {
  const blob = await (await fetch(ref)).blob();
  const file = new File([blob], `${message.replace(/[^\w ]+/g, '').trim() || 'piece'}.jpg`, { type: 'image/jpeg' });
  if (!navigator.canShare?.({ files: [file] })) throw new Error("This browser can't share photos");
  await navigator.share({ files: [file], text: message });
}
