package expo.modules.receiptscanner

import android.app.Activity
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

class SweetMateReceiptScannerModule : Module() {
  private var pending: Promise? = null
  private val requestCode = 45873
  override fun definition() = ModuleDefinition {
    Name("SweetMateReceiptScanner")
    AsyncFunction("scan") { promise: Promise ->
      if (pending != null) { promise.reject("E_BUSY", "A receipt scan is already open.", null); return@AsyncFunction }
      val activity = appContext.currentActivity
      if (activity == null) { promise.reject("E_SCANNER_UNAVAILABLE", "Use a photo instead.", null); return@AsyncFunction }
      pending = promise
      val options = GmsDocumentScannerOptions.Builder()
        .setGalleryImportAllowed(false).setPageLimit(1)
        .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
        .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_BASE).build()
      try { GmsDocumentScanning.getClient(options).getStartScanIntent(activity)
        .addOnSuccessListener { sender ->
          if (pending !== promise) return@addOnSuccessListener
          try { activity.startIntentSenderForResult(sender, requestCode, null, 0, 0, 0) }
          catch (error: Exception) { pending = null; promise.reject("E_SCANNER_UNAVAILABLE", "Use a receipt photo instead.", null) }
        }
        .addOnFailureListener { if (pending === promise) { pending = null; promise.reject("E_SCANNER_UNAVAILABLE", "The document scanner is unavailable. Use a receipt photo instead.", null) } }
      } catch (error: Exception) { pending = null; promise.reject("E_SCANNER_UNAVAILABLE", "Use a receipt photo instead.", null) }
    }.runOnQueue(Queues.MAIN)
    OnActivityResult { _, payload ->
      if (payload.requestCode == requestCode) {
        val promise = pending
        pending = null
        if (promise != null) {
          if (payload.resultCode == Activity.RESULT_CANCELED) promise.resolve(null)
          else if (payload.resultCode != Activity.RESULT_OK) promise.reject("E_RECEIPT_CAMERA", "The receipt scan did not finish.", null)
          else {
          var temporary: File? = null
          try {
            val data = payload.data ?: throw IllegalStateException()
            val page = GmsDocumentScanningResult.fromActivityResultIntent(data)?.pages?.firstOrNull()
            val context = appContext.reactContext ?: throw IllegalStateException()
            val folder = File(context.cacheDir, "sweetmate-receipts").apply { mkdirs() }
            folder.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 86400000 }?.forEach { it.delete() }
            val image = File(folder, UUID.randomUUID().toString() + ".jpg")
            temporary = image
            val uri = page?.imageUri ?: throw IllegalStateException()
            context.contentResolver.openInputStream(uri)?.use { input -> image.outputStream().use { output -> input.copyTo(output) } } ?: throw IllegalStateException()
            promise.resolve(Uri.fromFile(image).toString())
          } catch (error: Exception) { temporary?.delete(); promise.reject("E_RECEIPT_CAMERA", "The scanned image could not be opened.", null) }
          }
        }
      }
    }
    AsyncFunction("recognize") { uri: String, promise: Promise ->
      try {
        val context = appContext.reactContext ?: throw IllegalStateException()
        val image = InputImage.fromFilePath(context, Uri.parse(uri))
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        recognizer.process(image).addOnSuccessListener { result ->
          val rotated = image.rotationDegrees % 180 != 0
          val width = (if (rotated) image.height else image.width).toDouble().coerceAtLeast(1.0)
          val height = (if (rotated) image.width else image.height).toDouble().coerceAtLeast(1.0)
          val lines = result.textBlocks.flatMap { it.lines }.map { line ->
            val box = line.boundingBox
            mapOf("text" to line.text, "x" to (box?.left ?: 0) / width, "y" to (box?.top ?: 0) / height,
              "width" to (box?.width() ?: 0) / width, "height" to (box?.height() ?: 0) / height)
          }
          promise.resolve(mapOf("lines" to lines))
        }.addOnFailureListener { promise.reject("E_RECEIPT_OCR", "This receipt could not be read. Try a clearer photo.", null) }
          .addOnCompleteListener { recognizer.close() }
      } catch (error: Exception) { promise.reject("E_RECEIPT_OCR", "The receipt image could not be opened.", null) }
    }
    OnDestroy { pending?.reject("E_RECEIPT_CLOSED", "The receipt scanner was closed.", null); pending = null }
  }
}
