// Records one sound input to a WAV file until “q” on stdin or an interrupt (scripts/record-playthrough.ts).
// audio-record <device name> <out.wav>
// ffmpeg keeps one buffer of sound at a time, so on a busy Mac it loses pieces: 49 seconds of a 278-second take on
// 2026-12-25. This queues over two seconds of buffers, so a stall is caught up instead of dropped.
import AudioToolbox
import CoreAudio
import Foundation

func fail(_ message: String) -> Never {
  FileHandle.standardError.write("\(message)\n".data(using: .utf8)!)
  exit(1)
}
func check(_ status: OSStatus, _ what: String) { if status != noErr { fail("\(what) failed (\(status)).") } }
func address(_ selector: AudioObjectPropertySelector) -> AudioObjectPropertyAddress {
  AudioObjectPropertyAddress(mSelector: selector, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
}
func text(_ id: AudioDeviceID, _ selector: AudioObjectPropertySelector) -> String {
  var a = address(selector)
  var value: Unmanaged<CFString>?
  var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
  guard AudioObjectGetPropertyData(id, &a, 0, nil, &size, &value) == noErr, let v = value else { return "" }
  return v.takeRetainedValue() as String
}
func deviceUID(named name: String) -> String? {
  var a = address(kAudioHardwarePropertyDevices)
  var size: UInt32 = 0
  let system = AudioObjectID(kAudioObjectSystemObject)
  AudioObjectGetPropertyDataSize(system, &a, 0, nil, &size)
  var ids = [AudioDeviceID](repeating: 0, count: Int(size) / MemoryLayout<AudioDeviceID>.size)
  AudioObjectGetPropertyData(system, &a, 0, nil, &size, &ids)
  return ids.first { text($0, kAudioObjectPropertyName) == name }.map { text($0, kAudioDevicePropertyDeviceUID) }
}

let args = CommandLine.arguments
guard args.count == 3 else { fail("usage: audio-record <device name> <out.wav>") }
guard let uid = deviceUID(named: args[1]) else { fail("No sound input named \(args[1]).") }

var format = AudioStreamBasicDescription(
  mSampleRate: 48000, mFormatID: kAudioFormatLinearPCM,
  mFormatFlags: kLinearPCMFormatFlagIsSignedInteger | kLinearPCMFormatFlagIsPacked,
  mBytesPerPacket: 4, mFramesPerPacket: 1, mBytesPerFrame: 4, mChannelsPerFrame: 2, mBitsPerChannel: 16, mReserved: 0)
var file: AudioFileID?
check(AudioFileCreateWithURL(URL(fileURLWithPath: args[2]) as CFURL, kAudioFileWAVEType, &format, .eraseFile, &file), "Making the file")
// Written only from the queue's own thread, and read after the queue has stopped.
var first: Float64?
var lost: Int64 = 0
var end: Int64 = 0

let onBuffer: AudioQueueInputCallback = { _, queue, buffer, time, _, _ in
  var count = buffer.pointee.mAudioDataByteSize / 4
  if count > 0 {
    if first == nil {
      first = time.pointee.mSampleTime
      FileHandle.standardError.write("recording\n".data(using: .utf8)!)
    }
    // Each buffer goes where its own clock says, so a piece that is lost anyway leaves silence and the rest keeps time.
    let at = max(end, Int64(time.pointee.mSampleTime - first!))
    if at > end {
      lost += at - end
      var gap = UInt32(at - end)
      let silence = [Int16](repeating: 0, count: Int(gap) * 2)
      AudioFileWritePackets(file!, false, gap * 4, nil, end, &gap, silence)
    }
    if AudioFileWritePackets(file!, false, buffer.pointee.mAudioDataByteSize, nil, at, &count, buffer.pointee.mAudioData) == noErr { end = at + Int64(count) }
  }
  AudioQueueEnqueueBuffer(queue, buffer, 0, nil)
}
var made: AudioQueueRef?
check(AudioQueueNewInput(&format, onBuffer, nil, nil, nil, 0, &made), "Opening the sound input")
let queue = made!
var device = uid as CFString
check(withUnsafePointer(to: &device) { AudioQueueSetProperty(queue, kAudioQueueProperty_CurrentDevice, $0, UInt32(MemoryLayout<CFString>.size)) }, "Choosing \(args[1])")
for _ in 0..<48 {
  var buffer: AudioQueueBufferRef?
  check(AudioQueueAllocateBuffer(queue, 2400 * 4, &buffer), "Making a buffer")
  AudioQueueEnqueueBuffer(queue, buffer!, 0, nil)
}
check(AudioQueueStart(queue, nil), "Starting")

let stop = DispatchSemaphore(value: 0)
signal(SIGINT, SIG_IGN)
signal(SIGTERM, SIG_IGN)
let signals = [SIGINT, SIGTERM].map { number -> DispatchSourceSignal in
  let source = DispatchSource.makeSignalSource(signal: number, queue: .global())
  source.setEventHandler { stop.signal() }
  source.resume()
  return source
}
DispatchQueue.global().async {
  _ = FileHandle.standardInput.readData(ofLength: 1)
  stop.signal()
}
stop.wait()
AudioQueueStop(queue, true)
AudioFileClose(file!)
if lost > 0 { FileHandle.standardError.write("lost \(lost * 1000 / 48000) ms of sound\n".data(using: .utf8)!) }
