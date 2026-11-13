import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import type { AssetType } from "./markdown.mts";

export type ToolRunner = (command: string, args: string[]) => string;

export const THUMBNAIL_EDGE = 640;

const JPEG_QUALITY = "80";

export const ASSET_TYPES: Record<string, AssetType> = {
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".webp": "image",
  ".heic": "image",
  ".svg": "image",
  ".gif": "gif",
  ".mp4": "video",
  ".mov": "video",
  ".m4v": "video",
  ".webm": "video",
};

const MIME_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".heic": "image/heic",
  ".svg": "image/svg+xml",
  ".gif": "image/gif",
};

export interface ImageInfo {
  width: number;
  height: number;
  alpha: boolean;
}

export const runTool: ToolRunner = (command, args) => execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

export function assetTypeOf(path: string): AssetType | null {
  return ASSET_TYPES[extname(path).toLowerCase()] ?? null;
}

export function inlineOriginal(path: string): string {
  const mime = MIME_TYPES[extname(path).toLowerCase()];
  if (!mime) {
    throw new Error(`${path} is a video, which cannot be inlined`);
  }
  return dataUri(path, mime);
}

export function parseImageInfo(sipsOutput: string): ImageInfo {
  const value = (key: string) => new RegExp(`${key}:\\s*(\\S+)`).exec(sipsOutput)?.[1];
  const width = Number(value("pixelWidth"));
  const height = Number(value("pixelHeight"));
  if (!(width > 0) || !(height > 0)) {
    throw new Error(`sips reported no image size: ${sipsOutput.trim()}`);
  }
  return { width, height, alpha: value("hasAlpha") === "yes" };
}

export function makeThumbnail(source: string, type: AssetType, run: ToolRunner): string {
  if (extname(source).toLowerCase() === ".svg") {
    return inlineOriginal(source);
  }
  const workDirectory = mkdtempSync(join(tmpdir(), "thumbnail-"));
  try {
    const picture = type === "video" ? posterFrame(source, workDirectory, run) : source;
    return thumbnailOf(picture, workDirectory, run, type === "video");
  } finally {
    rmSync(workDirectory, { recursive: true, force: true });
  }
}

function posterFrame(video: string, workDirectory: string, run: ToolRunner): string {
  run("qlmanage", ["-t", "-s", String(THUMBNAIL_EDGE), "-o", workDirectory, video]);
  const poster = join(workDirectory, `${basename(video)}.png`);
  if (!existsSync(poster)) {
    throw new Error("qlmanage made no poster frame");
  }
  return poster;
}

function thumbnailOf(picture: string, workDirectory: string, run: ToolRunner, opaque: boolean): string {
  const info = parseImageInfo(run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", "-g", "hasAlpha", picture]));
  const { width, height } = info;
  const alpha = info.alpha && !opaque;
  const target = join(workDirectory, alpha ? "thumbnail.png" : "thumbnail.jpg");
  const shrink = Math.max(width, height) > THUMBNAIL_EDGE ? ["-Z", String(THUMBNAIL_EDGE)] : [];
  const format = alpha ? ["-s", "format", "png"] : ["-s", "format", "jpeg", "-s", "formatOptions", JPEG_QUALITY];
  run("sips", [...shrink, ...format, picture, "--out", target]);
  return dataUri(target, alpha ? "image/png" : "image/jpeg");
}

function dataUri(path: string, mime: string): string {
  return `data:${mime};base64,${readFileSync(path).toString("base64")}`;
}
