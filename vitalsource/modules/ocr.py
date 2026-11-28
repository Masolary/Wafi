import os

try:
    import pytesseract
    _TESSERACT_AVAILABLE = bool(pytesseract.get_tesseract_version())
except Exception:
    _TESSERACT_AVAILABLE = False

if not _TESSERACT_AVAILABLE:
    print("Note: Tesseract not found — PDFs will be image-only (no searchable text layer).")


class OCRManager:
    """
    Manages OCR processing and image-to-PDF conversion with compression.
    Falls back to image-only PDF when Tesseract is unavailable.
    """
    def __init__(self, target_width_inches=9.15):
        self.target_width_inches = target_width_inches

    def image_to_pdf(self, image_path: str):
        """Converts an image to a PDF page (searchable if Tesseract is available)."""
        from PIL import Image
        temp_jpg = image_path.replace(".png", ".jpg")
        output_pdf_path = image_path.replace(".png", ".pdf")
        try:
            with Image.open(image_path) as img:
                rgb_img = img.convert('RGB')
                target_dpi = int(img.width / self.target_width_inches)
                rgb_img.save(temp_jpg, "JPEG", quality=85, optimize=True, dpi=(target_dpi, target_dpi))

            if _TESSERACT_AVAILABLE:
                pdf_bytes = pytesseract.image_to_pdf_or_hocr(temp_jpg, extension='pdf')
                with open(output_pdf_path, "wb") as f:
                    f.write(pdf_bytes)
            else:
                # Image-only PDF via Pillow
                with Image.open(temp_jpg) as jpg_img:
                    jpg_img.save(output_pdf_path, "PDF", resolution=target_dpi)

            if os.path.exists(temp_jpg):
                os.remove(temp_jpg)
            return output_pdf_path
        except Exception as e:
            print(f"OCR Error: {e}")
            if os.path.exists(temp_jpg):
                os.remove(temp_jpg)
            return None
