import ExpoModulesCore
import UIKit
import Vision
import VisionKit
import AVFoundation
import ImageIO

public final class SweetMateReceiptScannerModule: Module {
  private var session: ReceiptCameraSession?
  public func definition() -> ModuleDefinition {
    Name("SweetMateReceiptScanner")
    AsyncFunction("scan") { (promise: Promise) in
      guard self.session == nil else { promise.reject("E_BUSY", "A receipt scan is already open."); return }
      guard VNDocumentCameraViewController.isSupported else { promise.reject("E_SCANNER_UNAVAILABLE", "Use a receipt photo on this device."); return }
      guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized else { promise.reject("E_CAMERA_PERMISSION", "Allow camera access to scan a receipt."); return }
      guard var presenter = self.appContext?.utilities?.currentViewController() else { promise.reject("E_SCANNER_UNAVAILABLE", "The scanner could not open."); return }
      while let presented = presenter.presentedViewController, !presented.isBeingDismissed { presenter = presented }
      let session = ReceiptCameraSession(promise: promise) { [weak self] in self?.session = nil }
      self.session = session
      let controller = VNDocumentCameraViewController()
      controller.delegate = session
      presenter.present(controller, animated: true)
    }.runOnQueue(.main)
    AsyncFunction("recognize") { (uri: String, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        autoreleasepool {
          do {
            guard let url = URL(string: uri), url.isFileURL,
                  let source = CGImageSourceCreateWithURL(url as CFURL, nil),
                  let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                    kCGImageSourceCreateThumbnailFromImageAlways: true,
                    kCGImageSourceCreateThumbnailWithTransform: true,
                    kCGImageSourceThumbnailMaxPixelSize: 2400
                  ] as CFDictionary) else { throw ReceiptFailure.unreadable }
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = false
            request.automaticallyDetectsLanguage = true
            try VNImageRequestHandler(cgImage: cgImage, options: [:]).perform([request])
            let lines: [[String: Any]] = (request.results ?? []).compactMap { observation in
              guard let text = observation.topCandidates(1).first else { return nil }
              let box = observation.boundingBox
              return ["text": text.string, "x": box.minX, "y": 1 - box.maxY, "width": box.width, "height": box.height, "confidence": text.confidence]
            }
            promise.resolve(["lines": lines])
          } catch { promise.reject("E_RECEIPT_OCR", "This receipt could not be read. Try a clearer photo or enter the details manually.") }
        }
      }
    }
  }
}
private enum ReceiptFailure: Error { case unreadable }
private final class ReceiptCameraSession: NSObject, VNDocumentCameraViewControllerDelegate {
  private let promise: Promise
  private let finish: () -> Void
  init(promise: Promise, finish: @escaping () -> Void) { self.promise = promise; self.finish = finish }
  func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
    controller.dismiss(animated: true) { self.promise.resolve(nil); self.finish() }
  }
  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
    controller.dismiss(animated: true) { self.promise.reject("E_RECEIPT_CAMERA", "The receipt camera could not finish. Try a photo instead."); self.finish() }
  }
  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
    do {
      guard scan.pageCount == 1 else { throw ReceiptFailure.unreadable }
      guard let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else { throw ReceiptFailure.unreadable }
      let folder = cache.appendingPathComponent("sweetmate-receipts", isDirectory: true)
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      // Remove interrupted scans older than one day; successful sessions are deleted by JS.
      for file in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey])) ?? [] {
        if let modified = try? file.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate, modified.timeIntervalSinceNow < -86400 { try? FileManager.default.removeItem(at: file) }
      }
      let url = folder.appendingPathComponent(UUID().uuidString + ".jpg")
      guard let bytes = scan.imageOfPage(at: 0).jpegData(compressionQuality: 0.9) else { throw ReceiptFailure.unreadable }
      try bytes.write(to: url, options: [.atomic, .completeFileProtection])
      controller.dismiss(animated: true) { self.promise.resolve(url.absoluteString); self.finish() }
    } catch {
      controller.dismiss(animated: true) { self.promise.reject("E_RECEIPT_CAMERA", "Scan one receipt page at a time, or choose a photo."); self.finish() }
    }
  }
}
