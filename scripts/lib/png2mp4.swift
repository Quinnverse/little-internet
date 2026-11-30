// PNG sequence -> H.264 mp4 with the system encoder (VideoToolbox). No ffmpeg with x264 needed.
// Build: swiftc -O scripts/lib/png2mp4.swift -o .e2e-play/png2mp4
// Usage: png2mp4 <frames-dir> <out.mp4> <fps>
import Foundation
import AVFoundation
import CoreGraphics
import ImageIO

let args = CommandLine.arguments
guard args.count >= 4 else {
  FileHandle.standardError.write("usage: png2mp4 <frames-dir> <out.mp4> <fps>\n".data(using: .utf8)!)
  exit(2)
}
let dir = args[1]
let outPath = args[2]
let fps = max(1, Int(args[3]) ?? 24)

let fm = FileManager.default
let files = (try? fm.contentsOfDirectory(atPath: dir))?
  .filter { $0.lowercased().hasSuffix(".png") }
  .sorted() ?? []
guard let first = files.first,
      let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: dir + "/" + first) as CFURL, nil),
      let img = CGImageSourceCreateImageAtIndex(src, 0, nil)
else {
  FileHandle.standardError.write("no frames\n".data(using: .utf8)!)
  exit(3)
}
let w = img.width
let h = img.height
try? fm.removeItem(atPath: outPath)

guard let writer = try? AVAssetWriter(outputURL: URL(fileURLWithPath: outPath), fileType: .mp4) else { exit(4) }
let settings: [String: Any] = [
  AVVideoCodecKey: AVVideoCodecType.h264,
  AVVideoWidthKey: w,
  AVVideoHeightKey: h,
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: w * h * 3,
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    AVVideoAllowFrameReorderingKey: false,
  ],
]
let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(
  assetWriterInput: input,
  sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: w,
    kCVPixelBufferHeightKey as String: h,
  ])
guard writer.canAdd(input) else { exit(5) }
writer.add(input)
guard writer.startWriting() else { exit(6) }
writer.startSession(atSourceTime: .zero)

func buffer(from image: CGImage) -> CVPixelBuffer? {
  var pb: CVPixelBuffer?
  let attrs = [kCVPixelBufferCGImageCompatibilityKey: true, kCVPixelBufferCGBitmapContextCompatibilityKey: true] as CFDictionary
  CVPixelBufferCreate(kCFAllocatorDefault, w, h, kCVPixelFormatType_32BGRA, attrs, &pb)
  guard let buf = pb else { return nil }
  CVPixelBufferLockBaseAddress(buf, [])
  defer { CVPixelBufferUnlockBaseAddress(buf, []) }
  guard let ctx = CGContext(
    data: CVPixelBufferGetBaseAddress(buf),
    width: w, height: h, bitsPerComponent: 8,
    bytesPerRow: CVPixelBufferGetBytesPerRow(buf),
    space: CGColorSpaceCreateDeviceRGB(),
    bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
  ) else { return nil }
  ctx.clear(CGRect(x: 0, y: 0, width: w, height: h))
  ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
  return buf
}

let timescale: Int32 = 600
for (i, f) in files.enumerated() {
  while !input.isReadyForMoreMediaData { usleep(3000) }
  let url = URL(fileURLWithPath: dir + "/" + f)
  guard let s = CGImageSourceCreateWithURL(url as CFURL, nil),
        let im = CGImageSourceCreateImageAtIndex(s, 0, nil),
        let buf = buffer(from: im) else { continue }
  let t = CMTime(value: Int64(i) * Int64(timescale) / Int64(fps), timescale: timescale)
  if !adaptor.append(buf, withPresentationTime: t) { break }
}
input.markAsFinished()
writer.endSession(atSourceTime: CMTime(value: Int64(files.count) * Int64(timescale) / Int64(fps), timescale: timescale))
writer.finishWriting {
  exit(writer.status == .completed ? 0 : 7)
}
RunLoop.main.run()
