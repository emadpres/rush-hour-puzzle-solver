// The phone's camera: opening it, taking pictures from it, closing it.
import { t } from "./i18n.js";

/** Why the camera could not be opened, in words for the person. */
export class CameraProblem extends Error {}

const REASONS = {
  NotAllowedError: t("The camera is blocked. Allow it for this app in your browser's settings, then try again."),
  NotFoundError: t("I can't find a camera on this device."),
  NotReadableError: t("Another app is using the camera. Close it, then try again."),
};

/**
 * Shows the back camera in `video`. The result has:
 *   grab(shape, width)  the middle of the current picture, `shape` = height
 *                       divided by width, at most `width` pixels wide
 *   close()             switches the camera off
 */
export async function openCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraProblem(t("The camera needs the app's own https address. It doesn't work here."));
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  } catch (error) {
    const framed = window.self !== window.top;
    throw new CameraProblem(framed
      ? t("The camera doesn't work in this preview. Open the app at its own address.")
      : REASONS[error.name] ?? t("The camera didn't start. Please try again."));
  }

  const close = () => {
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
  try {
    video.srcObject = stream;
    await video.play();
  } catch {
    close();
    throw new CameraProblem(t("The camera didn't start. Please try again."));
  }

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  function grab(shape, width) {
    const { videoWidth: w, videoHeight: h } = video;
    if (!w || !h) return null;
    // The same middle part that CSS `object-fit: cover` shows on the screen.
    const cutWidth = Math.min(w, h / shape);
    const cutHeight = cutWidth * shape;
    const scale = Math.min(1, width / cutWidth);
    canvas.width = Math.round(cutWidth * scale);
    canvas.height = Math.round(cutHeight * scale);
    context.drawImage(video, (w - cutWidth) / 2, (h - cutHeight) / 2, cutWidth, cutHeight,
      0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    return {
      data, width: canvas.width, height: canvas.height,
      longSide: Math.max(w, h) * scale, // tells vision.js how strong the lens is
    };
  }
  return { grab, close };
}
