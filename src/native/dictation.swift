// hive-dictation: Hive's on-device speech helper, built on Apple's SpeechAnalyzer.
// Bun starts it and reads one JSON object per line from stdout.
//
//   hive-dictation status <language>...        model state for each language
//   hive-dictation download <language>         downloads the speech model for a language
//   hive-dictation listen <language> [words]   streams the mic until stdin gets "stop" or closes
//   hive-dictation file <language> <path>      transcribes an audio file (for testing)
//
// `listen` fails with "mic-denied" when Hive may not use the mic, and with
// "model-missing" when the language's speech model isn't downloaded.
// Languages: "en" (English), "hi" (Hindi, written in Devanagari), "mix"
// (English and Hindi mixed, written in Roman letters).
// `words` is the dictionary, joined with newlines, sent to the model as hints.
// Text events carry the whole session so far: `final` text never changes,
// `volatile` text is the model's current guess and may still change.

import AVFoundation
import Foundation
import Speech

func emit(_ object: [String: Any]) {
  let data = try! JSONSerialization.data(withJSONObject: object)
  FileHandle.standardOutput.write(data)
  FileHandle.standardOutput.write("\n".data(using: .utf8)!)
}

func fail(_ message: String) -> Never {
  emit(["type": "error", "message": message])
  exit(1)
}

// One result from either model: its text, and whether it is final.
typealias Piece = (text: String, isFinal: Bool)

// The speech model for a language. SpeechTranscriber keeps every word, so
// Hive's cleanup rules can run on it, but it writes Hindi in Roman letters.
// DictationTranscriber writes Hindi in Devanagari, so Hindi uses that.
struct Model {
  let module: any SpeechModule
  let locale: String
  let supported: () async -> [Locale]
  let results: () -> AsyncThrowingStream<Piece, Error>

  init(_ language: String) {
    switch language {
    case "hi":
      let m = DictationTranscriber(locale: Locale(identifier: "hi-IN"), preset: .progressiveLongDictation)
      module = m
      locale = "hi-IN"
      supported = { await DictationTranscriber.supportedLocales }
      results = { pieces(m.results) { (String($0.text.characters), $0.isFinal) } }
    default:
      let id = language == "mix" ? "mul-IN" : "en-IN"
      let m = SpeechTranscriber(locale: Locale(identifier: id), preset: .progressiveTranscription)
      module = m
      locale = id
      supported = { await SpeechTranscriber.supportedLocales }
      results = { pieces(m.results) { (String($0.text.characters), $0.isFinal) } }
    }
  }
}

func pieces<S: AsyncSequence & Sendable>(_ results: S, _ map: @escaping @Sendable (S.Element) -> Piece) -> AsyncThrowingStream<Piece, Error> {
  AsyncThrowingStream { continuation in
    let task = Task {
      do {
        for try await result in results { continuation.yield(map(result)) }
        continuation.finish()
      } catch {
        continuation.finish(throwing: error)
      }
    }
    continuation.onTermination = { _ in task.cancel() }
  }
}

// "unsupported", "supported" (not downloaded), "downloading" or "installed".
func modelStatus(_ language: String) async -> String {
  let model = Model(language)
  let locales = await model.supported().map { $0.identifier(.bcp47) }
  if !locales.contains(model.locale) { return "unsupported" }
  switch await AssetInventory.status(forModules: [model.module]) {
  case .unsupported: return "unsupported"
  case .supported: return "supported"
  case .downloading: return "downloading"
  case .installed: return "installed"
  @unknown default: return "unsupported"
  }
}

func download(_ language: String) async throws {
  if let request = try await AssetInventory.assetInstallationRequest(supporting: [Model(language).module]) {
    let progress = request.progress
    let timer = Timer(timeInterval: 0.5, repeats: true) { _ in
      emit(["type": "progress", "fraction": progress.fractionCompleted])
    }
    RunLoop.main.add(timer, forMode: .common)
    try await request.downloadAndInstall()
    timer.invalidate()
  }
  emit(["type": "status", "language": language, "status": await modelStatus(language)])
}

// Prints the session's text each time the model sends a result.
func streamResults(_ model: Model) async throws {
  var final = ""
  for try await piece in model.results() {
    if piece.isFinal {
      final += piece.text
      emit(["type": "text", "final": final, "volatile": ""])
    } else {
      emit(["type": "text", "final": final, "volatile": piece.text])
    }
  }
}

func makeAnalyzer(_ language: String, words: [String]) async throws -> (SpeechAnalyzer, Model) {
  guard await modelStatus(language) == "installed" else { fail("model-missing") }
  let model = Model(language)
  let analyzer = SpeechAnalyzer(modules: [model.module])
  if !words.isEmpty {
    let context = AnalysisContext()
    context.contextualStrings[.general] = words
    try await analyzer.setContext(context)
  }
  return (analyzer, model)
}

func transcribeFile(_ language: String, path: String) async throws {
  let (analyzer, model) = try await makeAnalyzer(language, words: [])
  let results = Task { try await streamResults(model) }
  let file = try AVAudioFile(forReading: URL(fileURLWithPath: path))
  try await analyzer.start(inputAudioFile: file, finishAfterFile: true)
  try await results.value
  emit(["type": "done"])
}

// Asks for the mic the first time. Without permission macOS hands over
// silent audio instead of an error, so this check must come first.
func checkMicAccess() async {
  switch AVCaptureDevice.authorizationStatus(for: .audio) {
  case .authorized: return
  case .notDetermined:
    if await AVCaptureDevice.requestAccess(for: .audio) { return }
    fail("mic-denied")
  default:
    fail("mic-denied")
  }
}

func listen(_ language: String, words: [String]) async throws {
  await checkMicAccess()
  // Start the mic first and queue its audio, so no words are lost while the model loads.
  let engine = AVAudioEngine()
  let input = engine.inputNode
  let micFormat = input.outputFormat(forBus: 0)
  let (stream, feed) = AsyncStream<AnalyzerInput>.makeStream()
  var converter: AVAudioConverter?
  var targetFormat: AVAudioFormat?
  var pending: [AVAudioPCMBuffer] = []
  let lock = NSLock()

  func convert(_ buffer: AVAudioPCMBuffer, _ format: AVAudioFormat) -> AVAudioPCMBuffer? {
    if converter == nil { converter = AVAudioConverter(from: micFormat, to: format) }
    let ratio = format.sampleRate / micFormat.sampleRate
    let capacity = AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 1
    guard let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: capacity) else { return nil }
    var used = false
    var error: NSError?
    converter!.convert(to: out, error: &error) { _, status in
      if used { status.pointee = .noDataNow; return nil }
      used = true
      status.pointee = .haveData
      return buffer
    }
    return error == nil ? out : nil
  }

  input.installTap(onBus: 0, bufferSize: 4096, format: micFormat) { buffer, _ in
    var peak: Float = 0
    if let samples = buffer.floatChannelData?[0] {
      for i in 0..<Int(buffer.frameLength) { peak = max(peak, abs(samples[i])) }
    }
    emit(["type": "level", "peak": peak])
    lock.withLock {
      if let format = targetFormat {
        if let out = convert(buffer, format) { feed.yield(AnalyzerInput(buffer: out)) }
      } else if let copy = AVAudioPCMBuffer(pcmFormat: micFormat, frameCapacity: buffer.frameLength) {
        copy.frameLength = buffer.frameLength
        for ch in 0..<Int(micFormat.channelCount) {
          memcpy(copy.floatChannelData![ch], buffer.floatChannelData![ch], Int(buffer.frameLength) * 4)
        }
        pending.append(copy)
      }
    }
  }
  engine.prepare()
  do { try engine.start() } catch { fail("mic: \(error.localizedDescription)") }
  emit(["type": "listening"])

  let (analyzer, model) = try await makeAnalyzer(language, words: words)
  guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [model.module]) else {
    fail("no audio format")
  }
  lock.withLock {
    targetFormat = format
    for buffer in pending {
      if let out = convert(buffer, format) { feed.yield(AnalyzerInput(buffer: out)) }
    }
    pending = []
  }

  let results = Task { try await streamResults(model) }
  try await analyzer.start(inputSequence: stream)

  // Wait for "stop" or the end of stdin, then let the model finish what it heard.
  await Task.detached {
    while let line = readLine() {
      if line.trimmingCharacters(in: .whitespaces) == "stop" { break }
    }
  }.value
  engine.stop()
  input.removeTap(onBus: 0)
  feed.finish()
  try await analyzer.finalizeAndFinishThroughEndOfInput()
  try await results.value
  emit(["type": "done"])
}

let args = Array(CommandLine.arguments.dropFirst())
Task {
  do {
    switch args.first {
    case "status":
      var statuses: [String: String] = [:]
      for language in args.dropFirst() { statuses[language] = await modelStatus(language) }
      emit(["type": "statuses", "statuses": statuses])
    case "download" where args.count == 2:
      try await download(args[1])
    case "listen" where args.count >= 2:
      let words = args.count > 2 ? args[2].split(separator: "\n").map(String.init) : []
      try await listen(args[1], words: words)
    case "file" where args.count == 3:
      try await transcribeFile(args[1], path: args[2])
    default:
      fail("usage: hive-dictation status|download|listen|file <language> ...")
    }
    exit(0)
  } catch {
    fail(error.localizedDescription)
  }
}
RunLoop.main.run()
