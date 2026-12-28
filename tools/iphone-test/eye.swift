// eye <picture.png> <text>: where a person sees the text, as whole percent from the top left, such as 83%,89%.
// Without the text: every line it did read, on stderr, and exit code 1.
import Foundation
import Vision

let text = CommandLine.arguments[2].lowercased()
let request = VNRecognizeTextRequest()
request.recognitionLanguages = ["en-US"]
request.usesLanguageCorrection = false
try VNImageRequestHandler(url: URL(fileURLWithPath: CommandLine.arguments[1])).perform([request])
let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first }

// A line that is only this text comes first. Else the last place in a line that has more words.
let line = lines.first { $0.string.lowercased().trimmingCharacters(in: .whitespaces) == text }
  ?? lines.first { $0.string.lowercased().contains(text) }
guard let line, let range = line.string.range(of: text, options: [.caseInsensitive, .backwards]),
  let box = try line.boundingBox(for: range)?.boundingBox
else {
  FileHandle.standardError.write(Data(lines.map(\.string).joined(separator: " | ").utf8))
  exit(1)
}
print("\(Int((box.midX * 100).rounded()))%,\(Int(((1 - box.midY) * 100).rounded()))%") // Vision counts from the bottom
