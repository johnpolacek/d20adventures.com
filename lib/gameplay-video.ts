export const MIDNIGHT_SUMMONS_VIDEO = "QYJKc8mU-Jc"

export function youtubeThumbnail(id: string, size: "maxresdefault" | "hqdefault" = "maxresdefault") {
  return `https://i.ytimg.com/vi/${id}/${size}.jpg`
}
